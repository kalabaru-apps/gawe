// SLA uptime, error budget and burn-rate maths. Pure. Periods: month = 30 d, quarter = 90 d, year = 365 d.

export const PERIODS = [
  { key: 'day', minutes: 1440 },
  { key: 'week', minutes: 10080 },
  { key: 'month', minutes: 43200 },
  { key: 'quarter', minutes: 129600 },
  { key: 'year', minutes: 525600 },
] as const
export type PeriodKey = (typeof PERIODS)[number]['key']

/** Allowed downtime in minutes for an uptime percent over a period. */
export function downtimeMinutes(uptimePct: number, periodMinutes: number): number {
  if (!(uptimePct >= 0 && uptimePct <= 100) || !(periodMinutes > 0)) return NaN
  return periodMinutes * (1 - uptimePct / 100)
}
/** Uptime percent that corresponds to `downMinutes` of downtime in a period. */
export function uptimeFromDowntime(downMinutes: number, periodMinutes: number): number {
  if (!(downMinutes >= 0) || !(periodMinutes > 0) || downMinutes > periodMinutes) return NaN
  return (1 - downMinutes / periodMinutes) * 100
}
/** Serial chain: every component must be up. Percent in, percent out. */
export function serialAvailability(pcts: number[]): number {
  if (!pcts.length || pcts.some((p) => !(p >= 0 && p <= 100))) return NaN
  return pcts.reduce((a, p) => a * (p / 100), 1) * 100
}
/** Parallel (redundant) set: down only when all are down. */
export function parallelAvailability(pcts: number[]): number {
  if (!pcts.length || pcts.some((p) => !(p >= 0 && p <= 100))) return NaN
  return (1 - pcts.reduce((a, p) => a * (1 - p / 100), 1)) * 100
}

/** "9 min 5 s" style. Seconds are kept below one hour so 99.999 percent stays readable. */
export function formatMinutes(min: number): string {
  if (!Number.isFinite(min) || min < 0) return '-'
  if (min > 0 && min * 60 < 1) return `${+(min * 60000).toPrecision(2)} ms`
  const totalSec = Math.round(min * 60)
  if (totalSec < 60) return `${totalSec} s`
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  if (h >= 24) { const d = Math.floor(h / 24); return `${d} d ${h % 24} h ${m} min` }
  if (h > 0) return `${h} h ${m} min`
  return `${m} min${s ? ` ${s} s` : ''}`
}

export interface Budget { budget: number; burned: number; remaining: number; usedPct: number; exhausted: boolean }
/** Error budget (minutes) for a target over a window and the share burned by incidents. */
export function errorBudget(targetPct: number, windowMinutes: number, incidentMinutes: number[]): Budget {
  const budget = downtimeMinutes(targetPct, windowMinutes)
  const burned = incidentMinutes.filter((m) => m > 0).reduce((a, b) => a + b, 0)
  return {
    budget, burned, remaining: budget - burned,
    usedPct: budget > 0 ? (burned / budget) * 100 : burned > 0 ? Infinity : 0,
    exhausted: burned >= budget,
  }
}
/** Burn rate: 1 means the budget lasts exactly the SLO window. badMinutes happened within windowMinutes. */
export function burnRate(targetPct: number, badMinutes: number, windowMinutes: number): number {
  const allowedRatio = 1 - targetPct / 100
  if (!(allowedRatio > 0) || !(windowMinutes > 0)) return NaN
  return badMinutes / windowMinutes / allowedRatio
}

/** Multiwindow alert guidance from the Google SRE Workbook (alerting on SLOs). Budget share is derived: rate x long window / SLO window. */
export const BURN_ALERTS = [
  { rate: 14.4, longHours: 1, shortMinutes: 5 },
  { rate: 6, longHours: 6, shortMinutes: 30 },
  { rate: 3, longHours: 24, shortMinutes: 120 },
  { rate: 1, longHours: 72, shortMinutes: 360 },
] as const

export function burnAlertRows(sloWindowDays: number, targetPct: number) {
  const windowH = sloWindowDays * 24
  return BURN_ALERTS.map((a) => ({
    ...a,
    budgetPct: (a.rate * a.longHours) / windowH * 100,
    // minutes of full outage in the long window that trips this alert
    tripMinutes: a.rate * (1 - targetPct / 100) * a.longHours * 60,
  }))
}

export interface CreditTier { belowPct: number; creditPct: number }
/** Highest credit among tiers whose threshold the measured uptime falls below. 0 when none. */
export function creditFor(measuredPct: number, tiers: CreditTier[]): number {
  if (!(measuredPct >= 0 && measuredPct <= 100)) return NaN
  let best = 0
  for (const t of tiers) if (measuredPct < t.belowPct && t.creditPct > best) best = t.creditPct
  return best
}
