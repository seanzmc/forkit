import type { Dish, Meal, SampleReason } from "./food-data";

type Result = { dish: Dish; code?: string; meal?: Meal; sample?: SampleReason };
let latest: Result | undefined;

// Routes carry only the room code. A reload or an intentionally content-free
// push rejoins with the same device credential to retrieve a live result.
export function matchRoute(result: Result | { code: string; dish?: undefined }) {
  if (!result.dish) return { pathname: "/swipe/[code]", params: { code: result.code } } as const;
  latest = result;
  return { pathname: "/match", params: { code: result.code } } as const;
}

export function resultFor(code?: string) {
  return latest?.code === code ? latest : undefined;
}
