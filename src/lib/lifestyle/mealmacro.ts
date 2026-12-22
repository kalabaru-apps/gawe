// Pure logic for the TDEE and macro planner. Own implementation, not shared with bodycalc.

export const ACTIVITY = [
  { value: 1.2, label: 'Sedentary (little or no exercise)' },
  { value: 1.375, label: 'Light (1-3 days a week)' },
  { value: 1.55, label: 'Moderate (3-5 days a week)' },
  { value: 1.725, label: 'Very active (6-7 days a week)' },
] as const

export const GOAL_FACTOR = { cut: 0.8, maintain: 1, gain: 1.1 } as const
export type Goal = keyof typeof GOAL_FACTOR

/** Mifflin-St Jeor. Rough estimate; not a clinical measure. */
export function bmrMifflin(sex: 'male' | 'female', kg: number, cm: number, age: number): number {
  return 10 * kg + 6.25 * cm - 5 * age + (sex === 'male' ? 5 : -161)
}

export function tdee(bmr: number, activity: number): number {
  return bmr * activity
}

export type Split = { protein: number; carb: number; fat: number }

/**
 * Set one macro to v (0-100) and rebalance the other two so the total stays 100.
 * The remainder is split in proportion to their current values (or equally if both are 0).
 */
export function rebalance(split: Split, key: keyof Split, v: number): Split {
  const value = Math.round(Math.min(100, Math.max(0, v)))
  const others = (Object.keys(split) as (keyof Split)[]).filter((k) => k !== key)
  const rem = 100 - value
  const [a, b] = others
  const s = split[a] + split[b]
  const na = s === 0 ? Math.round(rem / 2) : Math.round((rem * split[a]) / s)
  const nb = rem - na
  return { ...split, [key]: value, [a]: na, [b]: nb } as Split
}

/** Grams and kcal per macro for a daily kcal target. Protein 4 kcal/g, carb 4, fat 9. */
export function macroGrams(kcal: number, split: Split) {
  const g = (pct: number, kcalPerG: number) => Math.round((kcal * pct) / 100 / kcalPerG)
  return {
    protein: { g: g(split.protein, 4), kcal: Math.round((kcal * split.protein) / 100) },
    carb: { g: g(split.carb, 4), kcal: Math.round((kcal * split.carb) / 100) },
    fat: { g: g(split.fat, 9), kcal: Math.round((kcal * split.fat) / 100) },
  }
}
