import type { Dish } from "../lib/food-data";

// A recipe wins by ID. A real restaurant wins by location, never by its
// display name. Only the fictional examples lack a Google Place ID.
export function winnerKey(dish: Dish): string {
  return dish.mode === "cook-in" ? dish.id : dish.placeId ?? "sample:" + dish.restaurant;
}

export function cardKey(dish: Dish, byDish: boolean): string {
  return byDish ? dish.id : winnerKey(dish);
}

export function groupCards(dishes: Dish[], byDish: boolean): Dish[][] {
  const groups = new Map<string, Dish[]>();
  for (const dish of dishes) {
    const key = cardKey(dish, byDish);
    const group = groups.get(key);
    if (group) group.push(dish);
    else groups.set(key, [dish]);
  }
  return [...groups.values()];
}

export function likesNeeded(joined: number): number {
  return Math.max(2, Math.floor(joined / 2) + 1);
}
