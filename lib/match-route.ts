import type { Dish, Meal, SampleReason } from "./food-data";
import type { ReviewedSwipe } from "./swipe-review";

type Result = { dish: Dish; code?: string; meal?: Meal; sample?: SampleReason; swipes?: ReviewedSwipe[] };
let pending: Result | undefined;

// Result routes carry no room code so browser URLs and history stay free of
// active codes. A reload or content-free push rejoins via tab storage or the
// push payload's code to retrieve a live result.
export function matchRoute(result: Result | { code: string; dish?: undefined }) {
  pending = result.dish ? result : undefined;
  if (!result.dish) return { pathname: "/swipe/[code]", params: { code: result.code } } as const;
  return { pathname: "/match" } as const;
}

export function resultFor(code?: string) {
  if (!pending) return undefined;
  if (code !== undefined) return pending.code === code ? pending : undefined;
  return pending;
}

// Once mounted, the screen owns the only review copy. A later visit must
// rejoin the room, even when the same tab goes back through its history.
export function releaseResult(result: Result | undefined) {
  if (pending === result) pending = undefined;
}
