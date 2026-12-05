import type { Deck, Dish, Meal, SessionMode } from "../lib/food-data";

export interface MatchableMember {
  id: string;
  swipes: Record<string, "like" | "pass">;
}

export interface MatchableSession {
  mode: SessionMode;
  deck?: Deck;
  dishes: Dish[];
  members: Map<string, MatchableMember>;
  status: "lobby" | "swiping" | "matched";
  matchedRestaurant?: string;
  matchedDish?: Dish;
}

export interface OpeningPeriod {
  open?: { day: number; hour?: number; minute?: number };
  close?: { day: number; hour?: number; minute?: number };
}

export function pickRandom<T>(arr: T[], count: number): T[] {
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(count, shuffled.length));
}

export function checkForMatch(session: MatchableSession): boolean {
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
export function replayedSwipes(
  session: Pick<MatchableSession, "status" | "dishes">,
  raw: unknown
): Record<string, "like" | "pass"> {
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
export const placeKey = (d: Dish) => (d.mode === "cook-in" ? d.id : (d.placeId ?? d.restaurant));

// How many cards the deck has: one per dish in a dish deck, one per
// restaurant in a place deck (the app shows a place's dishes together), one
// per recipe in cook-in.
export function cardCount(session: Pick<MatchableSession, "deck" | "dishes">): number {
  if (session.deck === "dishes") return session.dishes.length;
  return new Set(session.dishes.map(placeKey)).size;
}

// Everyone still in the room has swiped every card (each swipe is one card),
// and nothing matched.
export function roundFinished(
  session: Pick<MatchableSession, "status" | "deck" | "dishes" | "members">
): boolean {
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
export function dealDeck(dishes: Dish[], deck: Deck | undefined): Dish[] {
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

// When a room's meal is: today at the meal's usual hour, or right now when
// that falls within the meal, or tomorrow when today's has passed. In the
// client's local time, which is the nearby places' time too.
const MEAL_WINDOWS: Record<Meal, { from: number; to: number; usual: number }> = {
  breakfast: { from: 4 * 60, to: 10 * 60 + 30, usual: 8 * 60 + 30 },
  lunch: { from: 10 * 60 + 30, to: 15 * 60, usual: 12 * 60 + 30 },
  dinner: { from: 15 * 60, to: 24 * 60, usual: 18 * 60 + 30 },
};

export function mealTime(meal: Meal, day: number, minutes: number): { day: number; minutes: number } {
  const w = MEAL_WINDOWS[meal];
  if (minutes >= w.from && minutes < w.to) return { day, minutes };
  // Just past midnight still counts as the evening before.
  if (meal === "dinner" && minutes < 2 * 60) return { day, minutes };
  if (minutes < w.from) return { day, minutes: w.usual };
  return { day: (day + 1) % 7, minutes: w.usual };
}

const WEEK = 7 * 24 * 60;

// Whether a place is open at a time of the week, from Places'
// regularOpeningHours periods (day 0 = Sunday, like Date.getDay()). No
// hours listed counts as open: better a card than a missing restaurant.
export function openAt(periods: OpeningPeriod[] | undefined, at: { day: number; minutes: number }): boolean {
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
