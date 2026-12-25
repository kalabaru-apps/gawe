// Freelance hourly rate and quote totals. Pure logic.
// ponytail: tax buffer is a flat percentage on the target, not a tax calculation. Use the PPh tool for exact tax.

export interface RateInput { targetMonthly: number; overheadMonthly: number; taxBufferPct: number; billableHours: number }

/** Hourly rate = (target income + overhead) x (1 + tax buffer) / billable hours. Null when hours is 0. */
export function hourlyRate(inp: RateInput): number | null {
  if (!(inp.billableHours > 0)) return null
  return ((inp.targetMonthly + inp.overheadMonthly) * (1 + inp.taxBufferPct / 100)) / inp.billableHours
}

export interface QuoteItem { desc: string; qty: number; unitPrice: number }

/** ppnRate as a fraction (0.11 = 11%). Pass 0 when PPN does not apply. */
export function quoteTotals(items: QuoteItem[], ppnRate: number): { subtotal: number; ppn: number; total: number } {
  const subtotal = items.reduce((s, it) => s + it.qty * it.unitPrice, 0)
  const ppn = subtotal * ppnRate
  return { subtotal, ppn, total: subtotal + ppn }
}
