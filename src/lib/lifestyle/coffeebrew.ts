// Pure logic for pour-over scaling and baker's hydration.
// Bloom timing and pour pacing are rules of thumb, not lab values.

export const RATIO_PRESETS = [15, 16, 17] as const

/** Bloom = 2 x coffee grams, held 30-45 s. Remaining water split into 4 equal pours. */
export function pourPlan(coffeeG: number, ratio: number) {
  if (!(coffeeG > 0) || !(ratio > 0)) return null
  const water = coffeeG * ratio
  const bloom = 2 * coffeeG
  const rem = water - bloom
  if (rem <= 0) return null
  const each = rem / 4
  const r1 = (n: number) => Math.round(n * 10) / 10
  const steps: { step: string; cumulative: number; time: string }[] = [
    { step: 'Bloom', cumulative: r1(bloom), time: '0:00' },
  ]
  // ponytail: fixed 30 s pour pacing, add per-step timing inputs when a recipe needs it.
  // Pour 1 starts at 0:45, then every 30 s.
  for (let i = 1; i <= 4; i++) {
    const cum = i === 4 ? water : bloom + each * i
    steps.push({ step: `Pour ${i}`, cumulative: r1(cum), time: fmtSec(45 + 30 * (i - 1)) })
  }
  return { water: r1(water), bloom: r1(bloom), steps }
}

function fmtSec(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export type Ingredient = { name: string; grams: number; hydrationPct?: number }

/**
 * Baker's percentages. Starter is split into flour and water using its own hydration:
 * starterFlour = starter / (1 + h/100), starterWater = starter - starterFlour.
 */
export function bakersHydration(flour: number, water: number, starter: number, starterHydration: number, salt: number) {
  const starterFlour = starter / (1 + starterHydration / 100)
  const starterWater = starter - starterFlour
  const totalFlour = flour + starterFlour
  const totalWater = water + starterWater
  if (!(totalFlour > 0)) return null
  return {
    totalFlour,
    totalWater,
    hydration: (totalWater / totalFlour) * 100,
    saltPct: (salt / totalFlour) * 100,
    starterFlour,
    starterWater,
  }
}
