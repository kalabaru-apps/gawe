// Pure logic for body metrics, hydration and race splits. BMR/TDEE is its own implementation.

// Same as wellness.ts fmtHms; inlined so this file imports nothing (keeps tsc and Node happy).
function fmtHms(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`
}

export const KM_PER_MI = 1.609344
export const RACES = [
  { id: '5k', label: '5K', km: 5 },
  { id: '10k', label: '10K', km: 10 },
  { id: 'half', label: 'Half', km: 21.0975 },
  { id: 'marathon', label: 'Marathon', km: 42.195 },
] as const

export function toKg(value: number, unit: 'metric' | 'imperial'): number {
  return unit === 'imperial' ? value * 0.45359237 : value
}
export function toCm(value: number, unit: 'metric' | 'imperial'): number {
  return unit === 'imperial' ? value * 2.54 : value
}

/** BMI with WHO adult categories. Rough guide only; not valid for every body type or age. */
export function bmi(kg: number, cm: number) {
  const m = cm / 100
  const value = kg / (m * m)
  const category = value < 18.5 ? 'Underweight' : value < 25 ? 'Healthy weight' : value < 30 ? 'Overweight' : 'Obese'
  return { value: Math.round(value * 10) / 10, category }
}

export function bmr(sex: 'male' | 'female', kg: number, cm: number, age: number): number {
  return 10 * kg + 6.25 * cm - 5 * age + (sex === 'male' ? 5 : -161)
}

export const ACTIVITY_FACTORS = [1.2, 1.375, 1.55, 1.725] as const

/** Rough guide: 35 ml per kg body weight per day. Adjust for heat, exercise, climate. */
export function hydrationMl(kg: number): number {
  return Math.round(kg * 35)
}

/**
 * Race split table. paceSecPerKm = target / distance. Splits every `splitKm`
 * (1 km or 1 mile); the final row is the finish. Cumulative times are clock time from start.
 */
export function raceSplits(distanceKm: number, targetSec: number, splitKm: number) {
  const paceSecPerKm = targetSec / distanceKm
  const n = Math.ceil(distanceKm / splitKm - 1e-9)
  const rows = []
  for (let i = 1; i <= n; i++) {
    const km = Math.min(distanceKm, i * splitKm)
    rows.push({ index: i, distance: Math.round(km * 100) / 100, cumulative: fmtHms(km * paceSecPerKm), lap: fmtHms((km - (i - 1) * splitKm) * paceSecPerKm) })
  }
  return { paceSecPerKm, rows }
}

export type Split = { protein: number; carb: number; fat: number }
const KCAL_PER_G = { protein: 4, carb: 4, fat: 9 } as const

// ponytail: own copy of the rebalance rule (mealmacro.ts is another tool), add a shared module when a third tool needs it.
/** Set one macro to v (0-100); the other two share the remainder in proportion to their values. Total stays 100. */
export function rebalanceSplit(split: Split, key: keyof Split, v: number): Split {
  const value = Math.round(Math.min(100, Math.max(0, v)))
  const [a, b] = (Object.keys(split) as (keyof Split)[]).filter((k) => k !== key)
  const rem = 100 - value
  const s = split[a] + split[b]
  const na = s === 0 ? Math.round(rem / 2) : Math.round((rem * split[a]) / s)
  return { ...split, [key]: value, [a]: na, [b]: rem - na } as Split
}

/** Grams and kcal per macro for a daily kcal figure (here TDEE, i.e. maintenance). */
export function macroSplitAt(kcal: number, split: Split) {
  const out = {} as Record<keyof Split, { g: number; kcal: number }>
  for (const k of Object.keys(split) as (keyof Split)[]) {
    const kc = (kcal * split[k]) / 100
    out[k] = { g: Math.round(kc / KCAL_PER_G[k]), kcal: Math.round(kc) }
  }
  return out
}
