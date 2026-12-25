// Withholding tax maths. Rates come from src/data/withholding-id.ts (draft, verify).
import { data } from '../../data/withholding-id.ts'

export const WITHHOLDING_ROWS = data.values.rows
export const NO_NPWP_MULTIPLIER = data.values.noNpwpMultiplier

/** Tax rate after the no-NPWP surcharge, if it applies. */
export function effectiveRate(rate: number, noNpwp: boolean): number {
  return noNpwp ? rate * NO_NPWP_MULTIPLIER : rate
}

export interface WithholdingOut { gross: number; rate: number; tax: number; net: number }

/**
 * mode gross: amount is the gross payment, tax = gross x rate.
 * mode net: amount is the net amount to receive, gross = net / (1 - rate) (gross-up).
 * Returns null when rate is outside 0 to below 1.
 */
export function withhold(amount: number, rate: number, mode: 'gross' | 'net'): WithholdingOut | null {
  if (!(rate >= 0) || rate >= 1 || !(amount >= 0)) return null
  const gross = mode === 'gross' ? amount : amount / (1 - rate)
  const tax = gross * rate
  return { gross, rate, tax, net: gross - tax }
}
