// Kitchen quantities: "2", "0.5", ".5", "1/3", "1 1/2". Rounded to nearest 1/8 for display.

export interface Ingredient { qty: string; unit: string; name: string }
/** servings: the count the user last scaled to; used for the grocery list. */
export interface Recipe { id: string; name: string; baseServings: number; ingredients: Ingredient[]; servings?: number }

/** Parse "2", "0.5", "1/3", "1 1/2" to a number. Null when not a valid quantity. */
export function parseQuantity(text: string): number | null {
  const s = text.trim()
  if (!s) return null
  const mixed = /^(\d+)\s+(\d+)\s*\/\s*(\d+)$/.exec(s)
  if (mixed) {
    const den = +mixed[3]
    return den === 0 ? null : +mixed[1] + +mixed[2] / den
  }
  const frac = /^(\d+)\s*\/\s*(\d+)$/.exec(s)
  if (frac) {
    const den = +frac[2]
    return den === 0 ? null : +frac[1] / den
  }
  if (/^(\d+\.?\d*|\.\d+)$/.test(s)) return Number(s)
  return null
}

/** Round to nearest 1/8, write as kitchen fraction: 1.5 -> "1 1/2", 0.375 -> "3/8". Note 1/3 rounds to 3/8, so it shows "3/8". */
export function formatQuantity(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0'
  const eighths = Math.round(n * 8)
  const whole = Math.floor(eighths / 8)
  let rem = eighths % 8
  if (rem === 0) return String(whole)
  // Reduce 2/8 -> 1/4, 4/8 -> 1/2, 6/8 -> 3/4.
  let den = 8
  while (rem % 2 === 0 && den > 1) { rem /= 2; den /= 2 }
  const frac = `${rem}/${den}`
  return whole ? `${whole} ${frac}` : frac
}

/** Scale one recipe to a target servings count. Ingredients that do not parse keep their raw text. */
export function scaleRecipe(recipe: Recipe, target: number) {
  const factor = recipe.baseServings > 0 ? target / recipe.baseServings : 1
  return recipe.ingredients.map((ing) => {
    const q = parseQuantity(ing.qty)
    return { ...ing, display: q === null ? ing.qty : formatQuantity(q * factor) }
  })
}

/** Recipe with ingredient quantities rewritten for a servings count; unparseable quantities are kept as-is. */
export function atServings(recipe: Recipe, target: number): Recipe {
  const factor = recipe.baseServings > 0 ? target / recipe.baseServings : 1
  return {
    ...recipe,
    ingredients: recipe.ingredients.map((ing) => {
      const q = parseQuantity(ing.qty)
      return q === null ? ing : { ...ing, qty: String(Math.round(q * factor * 1000) / 1000) }
    }),
  }
}

export interface GroceryLine { name: string; unit: string; qty: number }

/**
 * Merge ingredients across recipes. Lines match on name + unit (case and spaces ignored).
 * Quantities that do not parse are skipped and listed in `skipped`.
 */
export function mergeGrocery(recipes: Recipe[]): { lines: GroceryLine[]; skipped: string[] } {
  const map = new Map<string, GroceryLine>()
  const skipped: string[] = []
  for (const r of recipes) {
    for (const ing of r.ingredients) {
      const q = parseQuantity(ing.qty)
      if (q === null) { skipped.push(`${ing.qty} ${ing.unit} ${ing.name}`.trim()); continue }
      const name = ing.name.trim()
      const unit = ing.unit.trim()
      const key = `${name.toLowerCase()}|${unit.toLowerCase()}`
      const hit = map.get(key)
      if (hit) hit.qty += q
      else map.set(key, { name, unit, qty: q })
    }
  }
  const lines = [...map.values()].sort((a, b) => a.name.localeCompare(b.name))
  return { lines, skipped }
}
