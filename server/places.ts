import type { Deck, Dish, Meal, PlacePhotoAuthor, SampleReason } from "../lib/food-data";
import { shuffleDishes } from "../lib/food-data";
import { chainMenusEnabled, fetchChainDishes, type ChainDish } from "./chain-menus";
import { CUISINE_DISHES } from "./cuisine-dishes";
import { curatedChainDishes } from "./curated-chains";
import { examplePhotoFor, type DishPhoto } from "./dish-photos";
import { acquirePlacesSlot } from "./limits";
import { dealDeck, openAt, pickRandom, type OpeningPeriod } from "./matching";
import { fetchPopularDishes, menuGroundingEnabled, type GroundedMenu } from "./menu-grounding";
import { safeGoogleMapsUrl, safeHttpsUrl, safeWebUrl } from "../shared/safe-url";

const GOOGLE_API_KEY = process.env.GOOGLE_PLACES_API_KEY || "";
const PLACES_API_BASE = "https://places.googleapis.com/v1";
const PLACES_SEARCH_TIMEOUT_MS = 10_000;
const PHOTO_RESOLVE_TIMEOUT_MS = 6_000;

// Each new round of a dine-out room searches this much farther out (up to
// Places' 50 km limit), so it has places the last round didn't.
const ROUND_RADIUS_GROWTH = 2;
export const MAX_RADIUS_METERS = 50000;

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

/**
 * Sanitizes Google Places photo author links while preserving display names
 * required for photo attribution.
 */
export function sanitizePhotoAuthors(
  authors: { displayName?: unknown; uri?: unknown; photoUri?: unknown }[] | undefined
): PlacePhotoAuthor[] {
  const sanitized: PlacePhotoAuthor[] = [];
  for (const author of authors ?? []) {
    const displayName = typeof author?.displayName === "string" ? author.displayName.trim() : "";
    if (!displayName) continue;
    const uri = safeGoogleMapsUrl(author.uri, { allowProtocolRelative: true });
    const photoUri = safeHttpsUrl(author.photoUri, { allowProtocolRelative: true });
    sanitized.push({
      displayName,
      ...(uri ? { uri } : {}),
      ...(photoUri ? { photoUri } : {}),
    });
  }
  return sanitized;
}

/**
 * Sanitizes third-party place attributions while preserving provider text.
 */
export function sanitizePlaceAttributions(
  attributions: { provider?: unknown; providerUri?: unknown }[] | undefined
): { provider: string; providerUri?: string }[] | undefined {
  const sanitized: { provider: string; providerUri?: string }[] = [];
  for (const attr of attributions ?? []) {
    const provider = typeof attr?.provider === "string" ? attr.provider.trim() : "";
    if (!provider) continue;
    const providerUri = safeWebUrl(attr.providerUri);
    sanitized.push({
      provider,
      ...(providerUri ? { providerUri } : {}),
    });
  }
  return sanitized.length > 0 ? sanitized : undefined;
}

async function resolvePhotoUrl(photoName: string): Promise<string> {
  const url = `${PLACES_API_BASE}/${photoName}/media?maxHeightPx=${CARD_PHOTO_HEIGHT_PX}&maxWidthPx=${CARD_PHOTO_WIDTH_PX}&key=${GOOGLE_API_KEY}`;
  try {
    const res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(PHOTO_RESOLVE_TIMEOUT_MS),
    });
    // Only the redirect target (a googleusercontent URL) is safe to hand to
    // clients. The request URL carries our API key, so never fall back to it;
    // an unresolved photo is skipped instead.
    const location = safeHttpsUrl(res.headers.get("location"));
    if (location && !location.includes(GOOGLE_API_KEY)) return location;
    return "";
  } catch {
    return "";
  }
}

export function logIntegrations() {
  // Which optional integrations this process can see. Missing keys fall back
  // silently at request time, so this is the one place a misconfigured env
  // shows up in the logs. Never logs the keys themselves.
  console.log(
    `Integrations: Google Places ${GOOGLE_API_KEY ? "on" : "OFF (curated fallback)"}, ` +
      `Gemini menu grounding ${menuGroundingEnabled() ? "on" : "OFF (suggested dishes)"}, ` +
      `spoonacular chain menus ${chainMenusEnabled() ? "on" : "OFF (suggested dishes)"}`
  );
}

export async function fetchNearbyRestaurants(
  lat: number,
  lng: number,
  radiusMeters: number,
  meal: Meal,
  when: { day: number; minutes: number } | null,
  // Place ids and lowercased names to leave out: ones an earlier round of
  // the room already dealt.
  exclude?: Set<string>,
  clientKey = "global"
): Promise<{ dishes: Dish[]; sample?: SampleReason }> {
  if (!GOOGLE_API_KEY) {
    console.warn("No Google Places API key set, using fallback dishes");
    return { dishes: shuffleDishes(meal), sample: "lookup-failed" };
  }

  const release = await acquirePlacesSlot(clientKey);
  if (!release) {
    console.warn("Dine Out lookup budget exhausted, using fallback dishes");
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
      signal: AbortSignal.timeout(PLACES_SEARCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      // Never log the body: Google's error messages can quote the request,
      // coordinates included, and the privacy policy says those are never logged.
      void response.body?.cancel().catch(() => {});
      console.error(`Google Places API error: HTTP ${response.status}`);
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
    await Promise.all(
      places.map(
        async (
          place: {
            photos?: {
              name: string;
              widthPx?: number;
              heightPx?: number;
              googleMapsUri?: string;
              authorAttributions?: PlacePhotoAuthor[];
            }[];
          },
          pi: number
        ) => {
          if (!place.photos?.length) return;
          const eligible = place.photos.filter((p) => Boolean(safeGoogleMapsUrl(p.googleMapsUri)));
          if (!eligible.length) {
            placePhotos.set(pi, { image: "" });
            return;
          }
          const photo = eligible[pickPhotoIndex(eligible)];
          const url = await resolvePhotoUrl(photo.name);
          if (!url) return;
          const safePhotoMapsUri = safeGoogleMapsUrl(photo.googleMapsUri);
          const authors = sanitizePhotoAuthors(photo.authorAttributions);
          placePhotos.set(pi, {
            image: url,
            photoAuthors: authors.map((author) => author.displayName),
            placePhotoCredit: { googleMapsUri: safePhotoMapsUri, authors },
          });
        }
      )
    );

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
        placeAttributions: sanitizePlaceAttributions(place.attributions),
        mapsUrl: safeGoogleMapsUrl(place.googleMapsUri),
        phone: place.nationalPhoneNumber || undefined,
        website: safeWebUrl(place.websiteUri),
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
    // Type only: a JSON parse error's message quotes the response body.
    console.error(
      "Error fetching restaurants:",
      error instanceof Error ? error.name : typeof error
    );
    return { dishes: shuffleDishes(meal), sample: "lookup-failed" };
  } finally {
    release();
  }
}

export interface RoundSearch {
  lat: number;
  lng: number;
  radius: number;
  meal: Meal;
  when: { day: number; minutes: number } | null;
}

export interface RoundSession {
  round: number;
  dishes: Dish[];
  deck?: Deck;
  radius?: number;
  search?: RoundSearch;
  seenPlaces: Set<string>;
}

// The next round's deck: places farther out that haven't been dealt yet, or,
// when there are none (or it's cook-in, or a sample room), the same deck
// reshuffled.
export async function dealNextRound(
  session: RoundSession,
  clientKey = "global"
): Promise<{ dishes: Dish[]; repeat: boolean }> {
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
      session.seenPlaces,
      clientKey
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
