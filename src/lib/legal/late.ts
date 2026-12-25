import { diffDays } from './dates.ts'

export interface LateInput {
  principal: number
  due: string
  paid: string
  /** annual rate in percent, entered by the user from the rule in force for that year */
  ratePct: number
  mode: 'simple' | 'compound'
  basis: 365 | 360
}

export type LateResult =
  | { ok: false; error: 'principal' | 'date' | 'rate' }
  | { ok: true; days: number; interest: number; total: number; late: boolean; factor: number }

// ponytail: compound uses continuous-year exponent (days / basis) with annual compounding. Monthly or daily compounding not modelled.
export function lateInterest(i: LateInput): LateResult {
  if (!Number.isFinite(i.principal) || i.principal < 0) return { ok: false, error: 'principal' }
  const days = diffDays(i.due, i.paid)
  if (Number.isNaN(days)) return { ok: false, error: 'date' }
  if (!Number.isFinite(i.ratePct) || i.ratePct < 0) return { ok: false, error: 'rate' }
  const r = i.ratePct / 100
  const late = days > 0
  const d = late ? days : 0
  const factor = i.mode === 'simple' ? r * d / i.basis : Math.pow(1 + r, d / i.basis) - 1
  const interest = Math.round(i.principal * factor)
  return { ok: true, days: d, interest, total: Math.round(i.principal) + interest, late, factor }
}
