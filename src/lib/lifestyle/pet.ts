// Rough guides only. Breed, size and health change every number here. Verify with a vet.

export type Species = 'dog' | 'cat'
export type LifeStage = 'neutered' | 'intact' | 'senior' | 'growing'
export type ChocType = 'milk' | 'dark' | 'baking' | 'white'

/**
 * Human-age approximation, same rule for both species: 15 human years for
 * year 1, 9 for year 2, then 4 per year. Rough estimate; breed and size matter.
 */
export function humanAge(_species: Species, years: number): number {
  const y = Math.max(0, years)
  if (y <= 1) return 15 * y
  if (y <= 2) return 15 + 9 * (y - 1)
  return 24 + 4 * (y - 2)
}

/** Resting energy requirement, kcal/day. RER = 70 x kg^0.75. */
export function rer(kg: number): number {
  return 70 * Math.pow(kg, 0.75)
}

/** DER multiplier. Dog: neutered adult 1.6, intact adult 1.8, senior 1.4, growing 3.0. Cat (indoor neutered 1.2, intact 1.4, growing 2.5). Cat senior is not in the brief, reuses 1.2. */
export function derMultiplier(species: Species, stage: LifeStage): number {
  if (species === 'dog') {
    return { neutered: 1.6, intact: 1.8, senior: 1.4, growing: 3.0 }[stage]
  }
  // ponytail: cat senior uses the indoor neutered factor; add a dedicated cat senior factor when a source is chosen.
  return { neutered: 1.2, intact: 1.4, senior: 1.2, growing: 2.5 }[stage]
}

/** Daily kcal = RER x multiplier. */
export function dailyKcal(kg: number, species: Species, stage: LifeStage): { kcal: number; multiplier: number } {
  const multiplier = derMultiplier(species, stage)
  return { kcal: rer(kg) * multiplier, multiplier }
}

/** Cups per day, rounded to nearest 1/4. */
export function cupsPerDay(kcal: number, kcalPerCup: number): number {
  if (!(kcalPerCup > 0)) return 0
  return Math.round((kcal / kcalPerCup) * 4) / 4
}

/** Approximate theobromine mg per gram (rough, varies by brand). */
export const THEOBROMINE_MG_PER_G: Record<ChocType, number> = { milk: 2, dark: 5, baking: 14, white: 0 }

export type ChocBand = 'low' | 'moderate' | 'high'

/** mg/kg bands: below 20 low, 20 to 40 moderate, above 40 high. */
export function chocolateRisk(type: ChocType, grams: number, petKg: number): { mgPerKg: number; band: ChocBand } {
  const total = THEOBROMINE_MG_PER_G[type] * Math.max(0, grams)
  const mgPerKg = petKg > 0 ? total / petKg : 0
  const band: ChocBand = mgPerKg < 20 ? 'low' : mgPerKg <= 40 ? 'moderate' : 'high'
  return { mgPerKg, band }
}

export const BAND_WORDS: Record<ChocBand, string> = {
  low: 'Low: probably mild at this dose, still call a vet if unsure.',
  moderate: 'Moderate: may cause vomiting, restlessness or a racing heart.',
  high: 'High: risk of serious signs such as seizures or heart problems.',
}
