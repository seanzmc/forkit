import type { Express } from "express";
import { createServer, type Server } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import type { Deck, Dish, Meal, PlacePhotoAuthor, SampleReason, SessionMode } from "../lib/food-data";
import { DECKS, MEALS, shuffleDishes, shuffleRecipes } from "../lib/food-data";
import {
  fetchPopularDishes,
  menuGroundingEnabled,
  type GroundedMenu,
} from "./menu-grounding";
import { matchPushTarget, sendMatchPush, type PushTarget } from "./push";
import { CUISINE_DISHES } from "./cuisine-dishes";
import { examplePhotoFor, type DishPhoto } from "./dish-photos";
import { chainMenusEnabled, fetchChainDishes, type ChainDish } from "./chain-menus";
import { curatedChainDishes } from "./curated-chains";

const GOOGLE_API_KEY = process.env.GOOGLE_PLACES_API_KEY || "";
const PLACES_API_BASE = "https://places.googleapis.com/v1";
// How long a member whose socket closed (app backgrounded, killed, or lost
// signal) stays in the room as "away": their swipes still count and they still
// count toward the majority, so a quick trip to another app can neither close
// the room nor let the others decide without them. Leaving on purpose drops
// them at once.
const AWAY_GRACE_MS = 15 * 60_000;
// Rooms nobody has touched for this long are swept, matched ones included (a
// matched room stays so members coming back to the app still see the result).
const IDLE_SESSION_MS = 60 * 60_000;
// Each new round of a dine-out room searches this much farther out (up to
// Places' 50 km limit), so it has places the last round didn't.
const ROUND_RADIUS_GROWTH = 2;
const MAX_RADIUS_METERS = 50000;

interface SessionMember {
  id: string;
  name: string;
  ws: WebSocket;
  supportsSwipeCounts: boolean;
  swipes: Record<string, "like" | "pass">;
  // Set while the member's socket is closed; drops them when it fires.
  awayTimer?: ReturnType<typeof setTimeout>;
}

interface Session {
  code: string;
  hostId: string;
  members: Map<string, SessionMember>;
  dishes: Dish[];
  status: "lobby" | "swiping" | "matched";
  mode: SessionMode;
  meal?: Meal;
  // Dine-out only: one card per place (its dishes flipped through on it) or
  // one per dish. Cook-in is always one card per recipe.
  deck?: Deck;
  radius?: number;
  // Set when a dine-out room fell back to the made-up DISHES restaurants:
  // the host sent no location, or Places found nothing (or failed).
  sample?: SampleReason;
  matchedRestaurant?: string;
  matchedDish?: Dish;
  createdAt: number;
  // Last message or join from anyone, for the idle sweep.
  lastActive: number;
  // Expo push tokens by member id. Kept when a member disconnects (away),
  // since members who backgrounded the app are who match notifications are
  // for; removed when a member explicitly leaves the group.
  pushTokens: Map<string, PushTarget>;
  // Starts at 1; a room where everyone swiped through without a match can
  // ask for another round with fresh places (or the same deck reshuffled).
  round: number;
  // Whether this round's deck is the last one's reshuffled, because there
  // were no new places (or it's cook-in, or sample restaurants).
  repeat?: boolean;
  // Set while the next round's places are being fetched.
  refreshing?: boolean;
  // Where a real dine-out room searched, for the next round's search.
  search?: {
    lat: number;
    lng: number;
    radius: number;
    meal: Meal;
    when: { day: number; minutes: number } | null;
  };
  // Place ids and lowercased names already dealt in this room, so a new
  // round doesn't deal them again.
  seenPlaces: Set<string>;
}

const sessions = new Map<string, Session>();

function generateCode(): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function broadcastToSession(session: Session, message: object, excludeId?: string) {
  const payload = JSON.stringify(message);
  session.members.forEach((member) => {
    if (member.id !== excludeId && member.ws.readyState === WebSocket.OPEN) {
      member.ws.send(payload);
    }
  });
}

function cleanMemberName(name: unknown): string {
  return typeof name === "string" ? name.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 24) || "Guest" : "Guest";
}

function getSessionState(session: Session) {
  return {
    code: session.code,
    hostId: session.hostId,
    status: session.status,
    mode: session.mode,
    meal: session.meal,
    deck: session.deck,
    radius: session.radius,
    sample: session.sample,
    round: session.round,
    repeat: session.repeat,
    members: Array.from(session.members.values()).map((m) => ({
      id: m.id,
      name: m.name,
      // Lets a client that reconnects, or missed swipe_updates while its
      // socket was down, resync everyone's progress.
      swiped: Object.keys(m.swipes).length,
      away: !!m.awayTimer,
    })),
    matchedRestaurant: session.matchedRestaurant,
    matchedDish: session.matchedDish,
  };
}

function broadcastSwipeCount(session: Session, member: SessionMember, decreased = false) {
  const progress = JSON.stringify({
    type: "swipe_update",
    memberId: member.id,
    swiped: Object.keys(member.swipes).length,
  });
  let snapshot: string | undefined;
  for (const peer of session.members.values()) {
    if (peer === member || peer.ws.readyState !== WebSocket.OPEN) continue;
    // Build 9 increments on swipe_update. For an undo it can already read
    // absolute counts from the same public snapshot it uses on a rejoin.
    if (decreased && !peer.supportsSwipeCounts) {
      snapshot ??= JSON.stringify({ type: "member_joined", session: getSessionState(session) });
      peer.ws.send(snapshot);
    } else {
      peer.ws.send(progress);
    }
  }
}

function checkForMatch(session: Session): boolean {
  const memberCount = session.members.size;
  // Strict majority: more than half, not half. Math.ceil(n / 2) let exactly
  // half decide on every even group size — in a 2-person session a single
  // like ended the game before the other person had voted at all.
  const majority = Math.max(2, Math.floor(memberCount / 2) + 1);

  if (session.mode === "cook-in") {
    const dishLikes = new Map<string, { dish: Dish; likers: Set<string> }>();

    session.members.forEach((member) => {
      Object.entries(member.swipes).forEach(([dishId, vote]) => {
        if (vote === "like") {
          const dish = session.dishes.find((d) => d.id === dishId);
          if (!dish) return;
          if (!dishLikes.has(dishId)) {
            dishLikes.set(dishId, { dish, likers: new Set() });
          }
          dishLikes.get(dishId)!.likers.add(member.id);
        }
      });
    });

    for (const [, { dish, likers }] of dishLikes) {
      if (likers.size >= majority) {
        session.status = "matched";
        session.matchedRestaurant = dish.name;
        session.matchedDish = dish;
        return true;
      }
    }

    return false;
  }

  const restaurantLikes = new Map<string, Set<string>>();
  const dishMatches = new Map<string, { dish: Dish; likers: Set<string> }>();

  session.members.forEach((member) => {
    Object.entries(member.swipes).forEach(([dishId, vote]) => {
      if (vote === "like") {
        const dish = session.dishes.find((d) => d.id === dishId);
        if (!dish) return;

        if (!restaurantLikes.has(dish.restaurant)) {
          restaurantLikes.set(dish.restaurant, new Set());
        }
        restaurantLikes.get(dish.restaurant)!.add(member.id);

        if (!dishMatches.has(dishId)) {
          dishMatches.set(dishId, { dish, likers: new Set() });
        }
        dishMatches.get(dishId)!.likers.add(member.id);
      }
    });
  });

  for (const [restaurant, likers] of restaurantLikes) {
    if (likers.size >= majority) {
      let bestDish: Dish | undefined;
      let bestLikers = 0;

      dishMatches.forEach(({ dish, likers: dl }) => {
        if (dish.restaurant === restaurant && dl.size > bestLikers) {
          bestDish = dish;
          bestLikers = dl.size;
        }
      });

      if (bestDish) {
        session.status = "matched";
        session.matchedRestaurant = restaurant;
        session.matchedDish = bestDish;
        return true;
      }
    }
  }

  return false;
}

// Swipes a reconnecting swipe screen replays in its join. Only votes on this
// room's dishes count; anything else in the message is ignored.
function replayedSwipes(session: Session, raw: unknown): Record<string, "like" | "pass"> {
  const swipes: Record<string, "like" | "pass"> = {};
  if (session.status !== "swiping" || !raw || typeof raw !== "object") return swipes;
  for (const [dishId, vote] of Object.entries(raw)) {
    if ((vote === "like" || vote === "pass") && session.dishes.some((d) => d.id === dishId)) {
      swipes[dishId] = vote;
    }
  }
  return swipes;
}

// Which card a dish is on in a deck dealt by place: its restaurant's (sample
// restaurants have no placeId), or its own for a cook-in recipe.
const placeKey = (d: Dish) => (d.mode === "cook-in" ? d.id : (d.placeId ?? d.restaurant));

// How many cards the deck has: one per dish in a dish deck, one per
// restaurant in a place deck (the app shows a place's dishes together), one
// per recipe in cook-in.
function cardCount(session: Session): number {
  if (session.deck === "dishes") return session.dishes.length;
  return new Set(session.dishes.map(placeKey)).size;
}

// Everyone still in the room has swiped every card (each swipe is one card),
// and nothing matched.
function roundFinished(session: Session): boolean {
  const cards = cardCount(session);
  return (
    session.status === "swiping" &&
    session.members.size > 0 &&
    [...session.members.values()].every((m) => Object.keys(m.swipes).length >= cards)
  );
}

// The places in a shuffled order, each with its dishes in their order.
function shuffledPlaces(dishes: Dish[]): Dish[][] {
  const byPlace = new Map<string, Dish[]>();
  for (const dish of dishes) {
    const key = placeKey(dish);
    if (!byPlace.has(key)) byPlace.set(key, []);
    byPlace.get(key)!.push(dish);
  }
  return pickRandom([...byPlace.values()], byPlace.size);
}

// Whether dishes still to deal can go out with no place twice in a row when
// the next one can't be `banned` (the place just dealt): no place may have
// more dishes left than the others have to go between them.
function canSpread(left: number[], banned: number): boolean {
  const total = left.reduce((a, b) => a + b, 0);
  return left.every((n, p) => n <= total - n + (p === banned ? 0 : 1));
}

// A deck in the order to deal it. By place: the places shuffled, each one's
// dishes kept together for its card. By dish: one dish from each place in
// turn, so the same place (and its photo, often the same storefront) never
// comes up twice in a row unless it's the only one left. A place with more
// dishes than the rest jumps its turn when waiting would leave it alone at
// the end.
function dealDeck(dishes: Dish[], deck: Deck | undefined): Dish[] {
  const places = shuffledPlaces(dishes);
  if (deck !== "dishes") return places.flat();
  const left = places.map((p) => p.length);
  const dealt: Dish[] = [];
  let turn = 0;
  let last = -1;
  while (dealt.length < dishes.length) {
    const order = places.map((_, i) => (turn + i) % places.length);
    const open = order.filter((p) => left[p] > 0 && p !== last);
    // With no way around a repeat (one place has most of the deck), the
    // biggest goes first so it's split up as much as it can be.
    const pick =
      open.find((p) => {
        left[p]--;
        const ok = canSpread(left, p);
        left[p]++;
        return ok;
      }) ??
      open.reduce<number | undefined>((a, p) => (a === undefined || left[p] > left[a] ? p : a), undefined) ??
      last;
    dealt.push(places[pick][places[pick].length - left[pick]]);
    left[pick]--;
    last = pick;
    turn = pick + 1;
  }
  return dealt;
}

function rememberPlaces(session: Session) {
  for (const d of session.dishes) {
    if (d.placeId) session.seenPlaces.add(d.placeId);
    session.seenPlaces.add(d.restaurant.trim().toLowerCase());
  }
}

// The next round's deck: places farther out that haven't been dealt yet, or,
// when there are none (or it's cook-in, or a sample room), the same deck
// reshuffled.
async function dealNextRound(session: Session): Promise<{ dishes: Dish[]; repeat: boolean }> {
  const search = session.search;
  if (search) {
    const radius = Math.min(search.radius * ROUND_RADIUS_GROWTH, MAX_RADIUS_METERS);
    console.log(`Round ${session.round + 1}: ${search.meal} restaurants within ${radius}m`);
    const { dishes, sample } = await fetchNearbyRestaurants(
      search.lat,
      search.lng,
      radius,
      search.meal,
      search.when,
      session.seenPlaces
    );
    search.radius = radius;
    // A sample result means nothing new was found (or the lookup failed):
    // keep the real places from before rather than switch to made-up ones.
    if (!sample && dishes.length > 0) {
      session.radius = radius;
      return { dishes: dealDeck(dishes, session.deck), repeat: false };
    }
  }
  return { dishes: dealDeck(session.dishes, session.deck), repeat: true };
}

function announceMatch(session: Session) {
  // No excludeId, so this already reaches the member who triggered it
  broadcastToSession(session, {
    type: "match",
    session: getSessionState(session),
    dish: session.matchedDish,
  });
  // Everyone with a token, including connected members: the app hides the
  // banner in the foreground, and a backgrounded phone's socket can look open
  // for a while after iOS suspends it.
  void sendMatchPush(
    session.pushTokens.values(),
    session.code,
    session.matchedDish!,
    session.meal,
    session.sample
  );
}

function cleanupStaleSessions() {
  const now = Date.now();
  sessions.forEach((session, code) => {
    if (now - session.lastActive > IDLE_SESSION_MS) {
      session.members.forEach((m) => clearTimeout(m.awayTimer));
      sessions.delete(code);
    }
  });
}

// Hosting only matters in the lobby (only the host can start), so it moves
// to a connected member when the host goes away or leaves there. Once the
// game is on, the host's lobby socket closing just before their swipe screen
// rejoins would otherwise hand the role to someone else.
function passHostIfAway(session: Session) {
  if (session.status !== "lobby") return;
  const host = session.members.get(session.hostId);
  if (host && !host.awayTimer) return;
  const next = [...session.members.values()].find((m) => !m.awayTimer);
  if (next) session.hostId = next.id;
}

// Takes a member out of the room for good: they left on purpose, or stayed
// away too long. An empty room closes, unless it matched: members coming back
// to it still get the result, until the idle sweep.
function removeMember(session: Session, memberId: string) {
  const member = session.members.get(memberId);
  if (!member) return;
  clearTimeout(member.awayTimer);
  session.members.delete(memberId);

  if (session.members.size === 0) {
    if (session.status !== "matched") sessions.delete(session.code);
    return;
  }

  passHostIfAway(session);
  broadcastToSession(session, {
    type: "member_left",
    memberId,
    session: getSessionState(session),
  });
  // One fewer member lowers the majority, so the likes already in may now
  // be enough.
  if (session.status === "swiping" && !session.refreshing && checkForMatch(session)) {
    announceMatch(session);
  }
}

const PRICE_MAP: Record<string, string> = {
  PRICE_LEVEL_FREE: "Free",
  PRICE_LEVEL_INEXPENSIVE: "$",
  PRICE_LEVEL_MODERATE: "$$",
  PRICE_LEVEL_EXPENSIVE: "$$$",
  PRICE_LEVEL_VERY_EXPENSIVE: "$$$$",
};

const TYPE_TO_CUISINE: Record<string, string> = {
  italian_restaurant: "Italian",
  chinese_restaurant: "Chinese",
  japanese_restaurant: "Japanese",
  mexican_restaurant: "Mexican",
  taco_restaurant: "Mexican",
  burrito_restaurant: "Mexican",
  indian_restaurant: "Indian",
  thai_restaurant: "Thai",
  french_restaurant: "French",
  korean_restaurant: "Korean",
  vietnamese_restaurant: "Vietnamese",
  greek_restaurant: "Greek",
  mediterranean_restaurant: "Mediterranean",
  middle_eastern_restaurant: "Mediterranean",
  lebanese_restaurant: "Mediterranean",
  turkish_restaurant: "Turkish",
  american_restaurant: "American",
  hamburger_restaurant: "Burgers",
  pizza_restaurant: "Pizza",
  seafood_restaurant: "Seafood",
  steak_house: "Steakhouse",
  sushi_restaurant: "Sushi",
  ramen_restaurant: "Ramen",
  barbecue_restaurant: "BBQ",
  breakfast_restaurant: "Breakfast",
  brunch_restaurant: "Brunch",
  cafe: "Cafe",
  coffee_shop: "Coffee",
  bakery: "Bakery",
  ice_cream_shop: "Ice Cream",
  sandwich_shop: "Sandwiches",
  vegetarian_restaurant: "Vegetarian",
  vegan_restaurant: "Vegan",
};

function extractCuisine(types: string[]): string {
  for (const type of types) {
    if (TYPE_TO_CUISINE[type]) return TYPE_TO_CUISINE[type];
  }
  return "Restaurant";
}


// Dishes worth suggesting for a place, or null when any guess would be a
// reach. Fast-food chains have their own fixed menus ("House Appetizer
// Sampler" at McDonald's), and places with no known cuisine get nothing:
// those become restaurant-only cards instead of invented dishes.
// Places formats US addresses as "..., City, ST 12345, USA".
const isUsAddress = (address?: string) => /,\s*(USA|United States)\s*$/i.test(address || "");

// Which meals each place type's suggested dishes suit. The morning types'
// dishes (pancakes, eggs Benedict, avocado toast) are only for breakfast
// rooms, and the rest only for lunch and dinner: a place typed both
// breakfast_restaurant and american_restaurant (Golden Corral) gets its
// American dishes at dinner and its breakfast ones in the morning.
const MORNING_TYPES = new Set(["breakfast_restaurant", "brunch_restaurant", "cafe", "coffee_shop", "bakery"]);
const typeServes = (type: string, meal: Meal) => MORNING_TYPES.has(type) === (meal === "breakfast");

// When a room's meal is: today at the meal's usual hour, or right now when
// that falls within the meal, or tomorrow when today's has passed. In the
// client's local time, which is the nearby places' time too.
const MEAL_WINDOWS: Record<Meal, { from: number; to: number; usual: number }> = {
  breakfast: { from: 4 * 60, to: 10 * 60 + 30, usual: 8 * 60 + 30 },
  lunch: { from: 10 * 60 + 30, to: 15 * 60, usual: 12 * 60 + 30 },
  dinner: { from: 15 * 60, to: 24 * 60, usual: 18 * 60 + 30 },
};
function mealTime(meal: Meal, day: number, minutes: number): { day: number; minutes: number } {
  const w = MEAL_WINDOWS[meal];
  if (minutes >= w.from && minutes < w.to) return { day, minutes };
  // Just past midnight still counts as the evening before.
  if (meal === "dinner" && minutes < 2 * 60) return { day, minutes };
  if (minutes < w.from) return { day, minutes: w.usual };
  return { day: (day + 1) % 7, minutes: w.usual };
}

interface OpeningPeriod {
  open?: { day: number; hour?: number; minute?: number };
  close?: { day: number; hour?: number; minute?: number };
}
const WEEK = 7 * 24 * 60;
// Whether a place is open at a time of the week, from Places'
// regularOpeningHours periods (day 0 = Sunday, like Date.getDay()). No
// hours listed counts as open: better a card than a missing restaurant.
function openAt(periods: OpeningPeriod[] | undefined, at: { day: number; minutes: number }): boolean {
  if (!periods?.length) return true;
  const t = at.day * 24 * 60 + at.minutes;
  const toWeek = (p: { day: number; hour?: number; minute?: number }) =>
    p.day * 24 * 60 + (p.hour ?? 0) * 60 + (p.minute ?? 0);
  return periods.some((p) => {
    if (!p.open) return false;
    // An open with no close is open around the clock.
    if (!p.close) return true;
    const open = toWeek(p.open);
    let close = toWeek(p.close);
    if (close <= open) close += WEEK;
    return (t >= open && t < close) || (t + WEEK >= open && t + WEEK < close);
  });
}

// Suggested dishes per place, preferring ones no other place in this room
// has been given yet.
const SUGGESTIONS_PER_PLACE = 3;
function pickSuggestions<T extends { name: string }>(pool: T[], used: Set<string>): T[] {
  const fresh = pickRandom(pool.filter((d) => !used.has(d.name)), SUGGESTIONS_PER_PLACE);
  const picked = [
    ...fresh,
    ...pickRandom(pool.filter((d) => used.has(d.name)), SUGGESTIONS_PER_PLACE - fresh.length),
  ];
  picked.forEach((d) => used.add(d.name));
  return picked;
}

function suggestedDishesFor(
  types: string[],
  cuisineLabel: string,
  meal: Meal
): { name: string; desc: string }[] | null {
  if (types.includes("fast_food_restaurant")) return null;
  for (const type of types.filter((t) => typeServes(t, meal))) {
    const dishes = CUISINE_DISHES[TYPE_TO_CUISINE[type]];
    if (dishes) return dishes;
  }
  // Places' display label ("Breakfast Restaurant") when no type matched;
  // same meal rule, by the type the label stands for.
  const label = cuisineLabel.toLowerCase();
  for (const [type, cuisine] of Object.entries(TYPE_TO_CUISINE)) {
    if (label.includes(cuisine.toLowerCase()) && typeServes(type, meal)) {
      return CUISINE_DISHES[cuisine] ?? null;
    }
  }
  return null;
}

function pickRandom<T>(arr: T[], count: number): T[] {
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(count, shuffled.length));
}

// An example photo of the dish and the credit its license requires.
function exampleImage(example: DishPhoto) {
  return {
    image: `/assets/${example.file}?v=${example.version}`,
    photoCredit: {
      author: example.author,
      license: example.license,
      licenseUrl: example.licenseUrl,
      pageUrl: example.pageUrl,
    },
  };
}

// The swipe card is portrait, about 360x500 pt (1100x1500 px on a 3x
// phone, more on the largest), and crops a landscape photo to its height.
// An 800x600 request was stretched 2.5x to fill it, so ask for enough
// height to fill the card; the width cap only bounds panoramas. Every size
// is the same one billed request.
const CARD_PHOTO_HEIGHT_PX = 1600;
const CARD_PHOTO_WIDTH_PX = 2400;
// A place's photo whose shorter side is under this would still be blown up
// on the card. Wawa's first photo, its own storefront shot, is 500x400.
const MIN_CARD_PHOTO_PX = 1000;

// Which of a place's photos to resolve: Google's first (its pick) unless
// it is too small for the card, then the first big enough one, else the
// biggest. Places lists each photo's size, so this costs nothing.
function pickPhotoIndex(photos: { widthPx?: number; heightPx?: number }[]): number {
  const shortSide = (p: { widthPx?: number; heightPx?: number }) =>
    Math.min(p.widthPx || 0, p.heightPx || 0);
  const sharp = photos.findIndex((p) => shortSide(p) >= MIN_CARD_PHOTO_PX);
  if (sharp >= 0) return sharp;
  let best = 0;
  photos.forEach((p, i) => {
    if (shortSide(p) > shortSide(photos[best])) best = i;
  });
  return best;
}

async function resolvePhotoUrl(photoName: string): Promise<string> {
  const url = `${PLACES_API_BASE}/${photoName}/media?maxHeightPx=${CARD_PHOTO_HEIGHT_PX}&maxWidthPx=${CARD_PHOTO_WIDTH_PX}&key=${GOOGLE_API_KEY}`;
  try {
    const res = await fetch(url, { redirect: "manual" });
    // Only the redirect target (a googleusercontent URL) is safe to hand to
    // clients. The request URL carries our API key, so never fall back to it;
    // an unresolved photo is skipped instead.
    const location = res.headers.get("location");
    if (location && !location.includes(GOOGLE_API_KEY)) return location;
    return "";
  } catch {
    return "";
  }
}

async function fetchNearbyRestaurants(
  lat: number,
  lng: number,
  radiusMeters: number,
  meal: Meal,
  when: { day: number; minutes: number } | null,
  // Place ids and lowercased names to leave out: ones an earlier round of
  // the room already dealt.
  exclude?: Set<string>
): Promise<{ dishes: Dish[]; sample?: SampleReason }> {
  if (!GOOGLE_API_KEY) {
    console.warn("No Google Places API key set, using fallback dishes");
    return { dishes: shuffleDishes(meal), sample: "lookup-failed" };
  }

  try {
    const response = await fetch(`${PLACES_API_BASE}/places:searchNearby`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": GOOGLE_API_KEY,
        // editorialSummary already bills this call at the Enterprise +
        // Atmosphere SKU, so the phone, website, Maps URL and opening hours
        // cost nothing extra.
        "X-Goog-FieldMask":
          "places.id,places.displayName,places.formattedAddress,places.location,places.types,places.rating,places.userRatingCount,places.priceLevel,places.attributions,places.photos,places.editorialSummary,places.primaryTypeDisplayName,places.googleMapsUri,places.nationalPhoneNumber,places.websiteUri,places.regularOpeningHours",
      },
      body: JSON.stringify({
        includedPrimaryTypes: ["restaurant"],
        maxResultCount: 20,
        locationRestriction: {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius: radiusMeters,
          },
        },
        rankPreference: "POPULARITY",
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Google Places API error:", response.status, errorText);
      return { dishes: shuffleDishes(meal), sample: "lookup-failed" };
    }

    const data = await response.json();
    // Only places open for the meal: no breakfast spot that closes at 2 pm in
    // a dinner room, no dinner-only place at breakfast.
    const places = (data.places || []).filter(
      (p: {
        id?: string;
        displayName?: { text?: string };
        regularOpeningHours?: { periods?: OpeningPeriod[] };
      }) =>
        (!when || openAt(p.regularOpeningHours?.periods, when)) &&
        !(exclude && p.id && exclude.has(p.id)) &&
        !exclude?.has((p.displayName?.text || "").trim().toLowerCase())
    );

    if (places.length === 0) {
      console.warn("No restaurants found, using fallback dishes");
      return { dishes: shuffleDishes(meal), sample: "no-restaurants" };
    }

    const dishes: Dish[] = [];
    // Use only photos that users can open at their individual Google Maps
    // source. A restaurant can still supply cards when none has such a link.
    const placePhotos = new Map<number, Pick<Dish, "image" | "photoAuthors" | "placePhotoCredit">>();
    await Promise.all(places.map(async (place: { photos?: {
      name: string; widthPx?: number; heightPx?: number; googleMapsUri?: string;
      authorAttributions?: PlacePhotoAuthor[];
    }[] }, pi: number) => {
      if (!place.photos?.length) return;
      const eligible = place.photos.filter((p) => p.googleMapsUri);
      if (!eligible.length) {
        placePhotos.set(pi, { image: "" });
        return;
      }
      const photo = eligible[pickPhotoIndex(eligible)];
      const url = await resolvePhotoUrl(photo.name);
      if (!url) return;
      const authors = (photo.authorAttributions ?? [])
        .filter((author) => !!author.displayName)
        .map(({ displayName, uri, photoUri }) => ({ displayName, uri, photoUri }));
      placePhotos.set(pi, {
        image: url,
        photoAuthors: authors.map((author) => author.displayName),
        placePhotoCredit: { googleMapsUri: photo.googleMapsUri, authors },
      });
    }));

    // Two locations of one chain (two Chick-fil-As nearby) would put the
    // same dishes in the deck twice, and matching is by restaurant name
    // anyway, so keep one per name: the first (most popular) that has a
    // usable photo. Done after photos resolve so a location without one
    // doesn't knock the chain out entirely.
    const seenNames = new Set<string>();
    for (let pi = 0; pi < places.length; pi++) {
      if (!placePhotos.has(pi)) continue;
      const key = (places[pi].displayName?.text || "").trim().toLowerCase();
      if (!key) continue;
      if (seenNames.has(key)) placePhotos.delete(pi);
      else seenNames.add(key);
    }

    // Ask Gemini (grounded in Google Maps) for real popular dishes at every
    // place that will produce cards, in parallel. Places it can't answer for
    // fall back to cuisine-based suggestions below.
    const grounded = new Map<number, GroundedMenu>();
    await Promise.all(
      [...placePhotos.keys()].map(async (pi) => {
        const place = places[pi];
        const menu = await fetchPopularDishes(
          {
            id: place.id,
            name: place.displayName?.text || "",
            address: place.formattedAddress || "",
            // The restaurant's own coordinates, never the user's: App Review
            // guideline 5.1.2(i) requires explicit permission to share
            // personal data with third-party AI.
            lat: place.location?.latitude,
            lng: place.location?.longitude,
          },
          meal
        );
        if (menu) grounded.set(pi, menu);
      })
    );
    if (grounded.size > 0) {
      console.log(`Grounded dishes for ${grounded.size}/${placePhotos.size} places`);
    }

    // Real menu items for chains, only where grounding found nothing and
    // only in the US (a UK McDonald's serves something else): our own list
    // of the big chains first, then spoonacular for the rest (lookups cost
    // quota points). A chain with nothing for this meal gets [] and no cards.
    const chainMenus = new Map<
      number,
      (ChainDish & { source: "curated" | "spoonacular" })[]
    >();
    await Promise.all(
      [...placePhotos.keys()]
        .filter((pi) => !grounded.has(pi) && isUsAddress(places[pi].formattedAddress))
        .map(async (pi) => {
          const name = places[pi].displayName?.text || "";
          const curated = curatedChainDishes(name, meal);
          if (curated) {
            chainMenus.set(
              pi,
              curated.map((c) => ({
                name: c.name,
                breakfast: !!c.breakfast,
                image: null,
                source: "curated",
              }))
            );
            return;
          }
          const items = await fetchChainDishes(name, meal);
          if (items) chainMenus.set(pi, items.map((i) => ({ ...i, source: "spoonacular" })));
        })
    );
    if (chainMenusEnabled()) {
      console.log(`Chain menu items for ${chainMenus.size}/${placePhotos.size} places`);
    }

    // Suggested dishes already given to a place in this room: several
    // "American" places would otherwise all get Mac & Cheese with the same
    // example photo.
    const usedSuggestions = new Set<string>();

    for (let pi = 0; pi < places.length; pi++) {
      const place = places[pi];
      const ownPhoto = placePhotos.get(pi);
      if (!ownPhoto) continue;

      const types = place.types || [];
      const cuisine = place.primaryTypeDisplayName?.text || extractCuisine(types);
      const price = PRICE_MAP[place.priceLevel] || "$$";
      const restaurantName = place.displayName?.text || "Unknown";
      const rating = place.rating || 0;
      const address = place.formattedAddress || "";

      const shared = {
        restaurant: restaurantName,
        cuisine,
        price,
        rating,
        ratingCount: place.userRatingCount || 0,
        address,
        placeId: place.id,
        placeAttributions: place.attributions?.length ? place.attributions : undefined,
        mapsUrl: place.googleMapsUri || undefined,
        phone: place.nationalPhoneNumber || undefined,
        website: place.websiteUri || undefined,
      };

      const menu = grounded.get(pi);
      const chainItems = menu ? undefined : chainMenus.get(pi);

      if (chainItems) {
        // Real dishes from this chain's menu, with spoonacular's photo of
        // the item when it has a sharp one, else the place's own photo,
        // labeled as such. Never a generic example photo: everyone knows
        // what a Big Mac looks like, and a stock cheeseburger isn't it.
        chainItems.forEach((item, di) => {
          dishes.push({
            ...shared,
            id: `${place.id}_${di}`,
            name: item.name,
            description: "",
            ...(item.image ? { image: item.image } : ownPhoto),
            menuSource: item.source,
          });
        });
        continue;
      }

      const suggestions = menu ? null : suggestedDishesFor(types, cuisine, meal);

      // No dish to show (fast food we have no menu for, a cuisine with no
      // suggestions, nothing for this meal): leave the place out rather
      // than show a card with no dish on it.
      if (!menu && !suggestions) continue;

      const selectedDishes = menu ? menu.dishes : pickSuggestions(suggestions!, usedSuggestions);

      selectedDishes.forEach((dish, di) => {
        // A suggested dish shows an example photo of that dish; anything
        // else (or a dish with no example photo) shows the place's own.
        const example = menu ? undefined : examplePhotoFor(dish.name);
        dishes.push({
          ...shared,
          id: `${place.id}_${di}`,
          name: dish.name,
          description: dish.desc || `Popular at ${restaurantName}`,
          ...(example ? exampleImage(example) : ownPhoto),
          suggested: !menu,
          groundedSources: menu?.sources,
        });
      });
    }

    if (dishes.length === 0) {
      return { dishes: shuffleDishes(meal), sample: "no-restaurants" };
    }

    // Each place's dishes together; the room deals them in its deck's order.
    return { dishes };
  } catch (error) {
    console.error("Error fetching restaurants:", error);
    return { dishes: shuffleDishes(meal), sample: "lookup-failed" };
  }
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Which optional integrations this process can see. Missing keys fall back
  // silently at request time, so this is the one place a misconfigured env
  // shows up in the logs. Never logs the keys themselves.
  console.log(
    `Integrations: Google Places ${GOOGLE_API_KEY ? "on" : "OFF (curated fallback)"}, ` +
      `Gemini menu grounding ${menuGroundingEnabled() ? "on" : "OFF (suggested dishes)"}, ` +
      `spoonacular chain menus ${chainMenusEnabled() ? "on" : "OFF (suggested dishes)"}`
  );

  const httpServer = createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  setInterval(cleanupStaleSessions, 300000);

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      sessions: sessions.size,
      uptime: Math.round(process.uptime()),
      // Set by Railway for deploys from GitHub. The verify-deploy workflow
      // compares it with main so a stalled deploy can't go unnoticed.
      commit: process.env.RAILWAY_GIT_COMMIT_SHA || null,
    });
  });

  app.post("/api/sessions", async (req, res) => {
    const {
      lat,
      lng,
      radius,
      mode: reqMode,
      meal: reqMeal,
      deck: reqDeck,
      day,
      minutes,
      swipeFirst,
      recipeOrder,
    } = req.body || {};
    const mode: SessionMode = reqMode === "cook-in" ? "cook-in" : "dine-out";
    // Older app builds send no meal: they get dinner, as before.
    const meal: Meal = MEALS.includes(reqMeal) ? reqMeal : "dinner";
    // Older app builds send no deck: they deal by place, as before.
    const deck: Deck = DECKS.includes(reqDeck) ? reqDeck : "places";
    // The client's local weekday and minute of the day, to check opening
    // hours against. Without them no place is left out for being closed.
    const when =
      Number.isInteger(day) && day >= 0 && day < 7 &&
      Number.isInteger(minutes) && minutes >= 0 && minutes < 24 * 60
        ? mealTime(meal, day, minutes)
        : null;
    let dishes: Dish[];
    let sample: SampleReason | undefined;
    let search: Session["search"];

    if (mode === "cook-in") {
      dishes = shuffleRecipes();
      if (swipeFirst === true && recipeOrder !== undefined) {
        // Keep this device's existing deck. Only the ordering comes from the
        // client; names, photos and recipe contents come from our catalog.
        const ranks = new Map<string, number>();
        if (!Array.isArray(recipeOrder) || !recipeOrder.length || recipeOrder.length > dishes.length ||
            recipeOrder.some((id) => !dishes.some((dish) => dish.id === id)) ||
            new Set(recipeOrder).size !== recipeOrder.length) {
          return res.status(400).json({ error: "This recipe deck cannot be shared." });
        }
        recipeOrder.forEach((id, i) => ranks.set(id, i));
        // Recipes added on a newer server follow the client's existing cards.
        dishes.sort((a, b) => (ranks.get(a.id) ?? ranks.size) - (ranks.get(b.id) ?? ranks.size));
      }
      console.log(`Created cook-in session with ${dishes.length} recipes`);
    } else if (Number.isFinite(lat) && Number.isFinite(lng) && Number.isFinite(radius) && radius > 0) {
      const radiusMeters = Math.min(Math.max(radius, 500), 50000);
      console.log(
        `Fetching ${meal} restaurants within ${radiusMeters}m`
      );
      ({ dishes, sample } = await fetchNearbyRestaurants(lat, lng, radiusMeters, meal, when));
      console.log(`Found ${dishes.length} dishes from nearby restaurants`);
      if (!sample) search = { lat, lng, radius: radiusMeters, meal, when };
    } else {
      dishes = shuffleDishes(meal);
      sample = "no-location";
    }
    if (mode === "dine-out") dishes = dealDeck(dishes, deck);

    let code = generateCode();
    while (sessions.has(code)) code = generateCode();
    const session: Session = {
      code,
      hostId: "",
      members: new Map(),
      dishes,
      status: swipeFirst === true ? "swiping" : "lobby",
      mode,
      meal: mode === "dine-out" ? meal : undefined,
      deck: mode === "dine-out" ? deck : undefined,
      radius: mode === "dine-out" && Number.isFinite(radius) ? Math.min(Math.max(radius, 500), MAX_RADIUS_METERS) : undefined,
      sample,
      createdAt: Date.now(),
      lastActive: Date.now(),
      pushTokens: new Map(),
      round: 1,
      search,
      seenPlaces: new Set(),
    };
    rememberPlaces(session);

    sessions.set(code, session);
    res.json(swipeFirst === true
      ? { code, session: getSessionState(session), dishes }
      : { code, mode, dishCount: dishes.length });
  });

  app.get("/api/sessions/:code", (req, res) => {
    const session = sessions.get(req.params.code.toUpperCase());
    if (!session) {
      return res.status(404).json({ error: "Session not found" });
    }
    res.json(getSessionState(session));
  });

  wss.on("connection", (ws) => {
    let memberId = "";
    let sessionCode = "";

    ws.on("message", (data) => {
      try {
        const msg = JSON.parse(data.toString());
        const current = sessions.get(sessionCode);
        if (current) current.lastActive = Date.now();

        if (msg.type === "join") {
          const session = sessions.get(msg.code?.toUpperCase());
          if (!session) {
            ws.send(
              JSON.stringify({ type: "error", message: "Session not found" })
            );
            return;
          }

          if (session.status === "matched") {
            ws.send(
              JSON.stringify({
                type: "match",
                replayed: true,
                session: getSessionState(session),
                dish: session.matchedDish,
              })
            );
            return;
          }

          if (typeof msg.userId !== "string" || !msg.userId || msg.userId.length > 64) {
            ws.send(
              JSON.stringify({ type: "error", message: "Invalid user id" })
            );
            return;
          }

          memberId = msg.userId;
          sessionCode = session.code;
          session.lastActive = Date.now();
          const target = matchPushTarget(msg.pushToken, msg.matchChannel);
          if (target) session.pushTokens.set(memberId, target);

          const existing = session.members.get(memberId);
          clearTimeout(existing?.awayTimer);

          // A swipe screen that lost its socket rejoins with every swipe it
          // has made, so the server doesn't forget the ones from before the
          // drop (closing the socket removed the member) or the ones made
          // while offline. A first join sends none.
          // Swipes from an earlier round don't count in this one; apps from
          // before rounds send no round, and only knew round 1.
          // A join that sends no swipes at all (the lobby's, or a swipe
          // screen's first after the app was restarted) keeps what the server
          // already holds for this member; an empty set (everything undone
          // while offline) replaces it.
          const replayed =
            (msg.round ?? 1) === session.round ? replayedSwipes(session, msg.swipes) : {};
          const swipes = msg.swipes === undefined || (msg.round ?? 1) !== session.round
            ? (existing?.swipes ?? {}) : replayed;
          session.members.set(memberId, {
            id: memberId,
            name: cleanMemberName(msg.name),
            ws,
            supportsSwipeCounts: msg.supportsSwipeCounts === true,
            swipes,
          });

          // The first one in hosts; so does whoever arrives while the host
          // is away from the lobby, so the room can still start.
          if (!session.members.has(session.hostId)) session.hostId = memberId;
          passHostIfAway(session);

          ws.send(
            JSON.stringify({
              type: "joined",
              session: getSessionState(session),
              dishes: session.dishes,
              isHost: session.hostId === memberId,
            })
          );

          broadcastToSession(
            session,
            {
              type: "member_joined",
              session: getSessionState(session),
            },
            memberId
          );

          if (Object.keys(replayed).length > 0 && checkForMatch(session)) {
            announceMatch(session);
          }
        } else if (msg.type === "leave") {
          // Left the room on purpose: don't hold their place or send them a
          // match notification if the rest of the group matches.
          const session = sessions.get(sessionCode);
          if (session && session.members.get(memberId)?.ws === ws) {
            session.pushTokens.delete(memberId);
            removeMember(session, memberId);
          }
          memberId = "";
        } else if (msg.type === "start") {
          const session = sessions.get(sessionCode);
          if (!session || session.status !== "lobby" || session.hostId !== memberId) return;
          if (session.members.size < 1) return;

          session.status = "swiping";

          // No excludeId, so this already reaches the host who sent "start"
          broadcastToSession(session, {
            type: "game_started",
            session: getSessionState(session),
            dishes: session.dishes,
          });
        } else if (msg.type === "swipe") {
          const session = sessions.get(sessionCode);
          if (!session || session.status !== "swiping" || session.refreshing) return;
          // A swipe on an earlier round's deck, sent before this member's
          // screen caught up with the new round, must not count in this one.
          if ((msg.round ?? 1) !== session.round) return;

          const member = session.members.get(memberId);
          if (!member || member.ws !== ws) return;
          if (msg.vote !== "like" && msg.vote !== "pass") return;
          if (!session.dishes.some((dish) => dish.id === msg.dishId)) return;
          const previous = member.swipes[msg.dishId];
          if (previous === msg.vote) return;
          member.swipes[msg.dishId] = msg.vote;
          if (previous === undefined) broadcastSwipeCount(session, member);
          if (checkForMatch(session)) announceMatch(session);
        } else if (msg.type === "undo") {
          const session = sessions.get(sessionCode);
          if (!session || session.status !== "swiping" || session.refreshing) return;
          if ((msg.round ?? 1) !== session.round) return;

          const member = session.members.get(memberId);
          if (!member || member.ws !== ws || !Object.hasOwn(member.swipes, msg.dishId)) return;
          delete member.swipes[msg.dishId];
          broadcastSwipeCount(session, member, true);
        } else if (msg.type === "new_round") {
          // Anyone can ask once everyone has swiped through with no match;
          // a second ask while the first is dealing is ignored.
          const session = sessions.get(sessionCode);
          if (!session || !session.members.has(memberId) || session.refreshing) return;
          if (!roundFinished(session)) return;

          session.refreshing = true;
          broadcastToSession(session, { type: "round_loading" });
          void dealNextRound(session)
            .catch((err) => {
              console.error("New round error:", err);
              return { dishes: dealDeck(session.dishes, session.deck), repeat: true };
            })
            .then(({ dishes, repeat }) => {
              session.refreshing = false;
              if (sessions.get(session.code) !== session || session.status !== "swiping") return;
              session.dishes = dishes;
              session.round += 1;
              session.repeat = repeat;
              rememberPlaces(session);
              session.members.forEach((m) => (m.swipes = {}));
              broadcastToSession(session, {
                type: "new_round",
                session: getSessionState(session),
                dishes: session.dishes,
              });
            });
        } else if (msg.type === "set_name") {
          const session = sessions.get(sessionCode);
          const member = session?.members.get(memberId);
          if (!session || member?.ws !== ws || typeof msg.name !== "string") return;
          member.name = cleanMemberName(msg.name);
          broadcastToSession(session, { type: "member_joined", session: getSessionState(session) });
        } else if (msg.type === "push_token") {
          // Sent after join, once the device has a token (it can take a
          // while on iOS, or wait on the permission prompt).
          const session = sessions.get(sessionCode);
          const target = matchPushTarget(msg.pushToken, msg.matchChannel);
          if (session && memberId && target) session.pushTokens.set(memberId, target);
        } else if (msg.type === "ping") {
          ws.send(JSON.stringify({ type: "pong" }));
        }
      } catch (err) {
        console.error("WS message error:", err);
      }
    });

    ws.on("close", () => {
      if (!sessionCode || !memberId) return;
      const session = sessions.get(sessionCode);
      if (!session) return;

      // The lobby and swipe screens each open their own socket with the same
      // userId, and the swipe screen's join replaces the member's socket. When
      // the lobby socket closes afterwards it must not remove the member the
      // swipe screen is now using (that deleted the session and silently
      // dropped every swipe).
      if (session.members.get(memberId)?.ws !== ws) return;

      // Away, not gone: they keep their place (and their swipes) until they
      // rejoin with the same userId or the grace period runs out.
      const member = session.members.get(memberId)!;
      const id = memberId;
      clearTimeout(member.awayTimer);
      member.awayTimer = setTimeout(() => {
        if (sessions.get(session.code) === session && session.members.get(id) === member) {
          removeMember(session, id);
        }
      }, AWAY_GRACE_MS);

      passHostIfAway(session);
      broadcastToSession(session, {
        type: "member_left",
        memberId,
        session: getSessionState(session),
      });
    });
  });

  return httpServer;
}
