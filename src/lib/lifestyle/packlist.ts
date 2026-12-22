// Gear weight math. Store grams; convert only at the edges.

export const CATEGORIES = ['Shelter', 'Sleep', 'Cook', 'Clothing', 'Electronics', 'Other'] as const
export type Category = (typeof CATEGORIES)[number]

export interface GearItem {
  id: string
  name: string
  category: Category
  grams: number
  worn: boolean
  packed: boolean
}

const G_PER_OZ = 28.349523125

/** Input value in g or oz to grams. Non-finite or negative input becomes 0. */
export function toGrams(value: number, unit: 'g' | 'oz'): number {
  if (!Number.isFinite(value) || value < 0) return 0
  return unit === 'oz' ? value * G_PER_OZ : value
}

/** Grams to kg or lb for display. */
export function fromGrams(grams: number, unit: 'kg' | 'lb'): number {
  return unit === 'kg' ? grams / 1000 : grams / (G_PER_OZ * 16)
}

/** Base = carried (not worn), worn = worn, total = both. Worn items count toward total. */
export function subtotals(items: GearItem[]) {
  let base = 0
  let worn = 0
  for (const it of items) {
    if (it.worn) worn += it.grams
    else base += it.grams
  }
  return { base, worn, total: base + worn }
}

/** Per-category totals in the fixed category order. Zero categories included. */
export function categoryTotals(items: GearItem[]): Record<Category, number> {
  const out = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>
  for (const it of items) out[it.category] += it.grams
  return out
}

/** Packed count and share of items (0 when empty). */
export function packedProgress(items: GearItem[]): { done: number; all: number; ratio: number } {
  const done = items.filter((i) => i.packed).length
  return { done, all: items.length, ratio: items.length ? done / items.length : 0 }
}

/** Items grouped by category in fixed order, empty groups dropped. */
export function groupByCategory(items: GearItem[]): { category: Category; items: GearItem[] }[] {
  return CATEGORIES.map((category) => ({ category, items: items.filter((i) => i.category === category) }))
    .filter((g) => g.items.length > 0)
}
