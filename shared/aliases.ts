export const PRESET_ALIASES = [
  "Crispy Taco",
  "Warm Pretzel",
  "Golden Waffle",
  "Garlic Knot",
  "Sesame Bagel",
  "Cheesy Arepa",
  "Pesto Pasta",
  "Curly Fries",
  "Poke Bowl",
  "Cinnamon Roll",
  "Mango Sorbet",
  "Matcha Mochi",
  "Velvet Cupcake",
  "Lemon Risotto",
  "Steamed Bao",
  "Grilled Panini",
  "Sizzling Gyoza",
  "Toasted Naan",
  "Maple Pancake",
  "Basil Focaccia",
  "Caramel Flan",
  "Ginger Pho",
  "Buttered Scone",
  "Sweet Churro",
  "Berry Parfait",
  "Spiced Chai",
  "Glazed Donut",
  "Herb Flatbread",
  "Savory Falafel",
  "Honey Croissant",
  "Crunchy Nachos",
  "Peach Cobbler",
] as const;

export type PresetAlias = (typeof PRESET_ALIASES)[number];

const PRESET_ALIAS_SET = new Set<string>(PRESET_ALIASES);

/**
 * Returns true if the supplied value matches one of the preset food aliases.
 */
export function isPresetAlias(value: unknown): value is PresetAlias {
  return typeof value === "string" && PRESET_ALIAS_SET.has(value);
}

/**
 * Picks a random unused preset food alias for a room, falling back to numbered
 * suffixes if all base aliases are currently occupied.
 */
export function pickUnusedAlias(
  usedAliases: Iterable<string>,
  options?: { exclude?: string; random?: () => number }
): string {
  const used = new Set(usedAliases);
  const exclude = options?.exclude;
  const rng = options?.random ?? Math.random;

  const pickRandom = (items: readonly string[]): string => {
    const index = Math.floor(Math.max(0, Math.min(0.9999999, rng())) * items.length);
    return items[index];
  };

  const available = PRESET_ALIASES.filter((alias) => !used.has(alias) && alias !== exclude);
  if (available.length > 0) {
    return pickRandom(available);
  }

  for (let suffix = 2; ; suffix += 1) {
    const candidates = PRESET_ALIASES.map((base) => `${base} ${suffix}`).filter(
      (candidate) => !used.has(candidate) && candidate !== exclude
    );
    if (candidates.length > 0) {
      return pickRandom(candidates);
    }
  }
}
