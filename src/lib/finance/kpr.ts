// KPR (mortgage) schedule. Pure logic.
// annuity = fixed installment (anuitas). flat = equal principal each month, interest on remaining balance.
// A rate change (floating) recalculates over the remaining scheduled months.
// ponytail: extra payments shorten the loan and keep the installment; no prepayment penalty modelled. Add when a bank's fee rule is needed.

export type KprMethod = 'annuity' | 'flat'
/** annualRate as a fraction (0.1 = 10%). First step must start at month 1. */
export interface RateStep { fromMonth: number; annualRate: number }
export interface KprInput { principal: number; years: number; method: KprMethod; rates: RateStep[]; extraMonthly: number }
export interface KprRow { month: number; payment: number; interest: number; principal: number; extra: number; balance: number }
export interface KprResult { months: number; firstPayment: number; totalPaid: number; totalInterest: number; rows: KprRow[] }

/** Installment for principal p, monthly rate r, n months. */
export function pmt(p: number, r: number, n: number): number {
  return r === 0 ? p / n : (p * r) / (1 - (1 + r) ** -n)
}

/** Returns null when inputs are invalid (principal or term not above 0, no month-1 rate). */
export function kprSchedule(inp: KprInput): KprResult | null {
  const n = Math.round(inp.years * 12)
  const steps = [...inp.rates].sort((a, b) => a.fromMonth - b.fromMonth)
  if (!(inp.principal > 0) || !(n > 0) || steps.length === 0 || steps[0].fromMonth > 1) return null

  const rows: KprRow[] = []
  let bal = inp.principal
  let rate = NaN
  let pay = 0
  let flatPrin = 0
  let totalInterest = 0
  for (let m = 1; m <= n && bal > 0.005; m++) {
    let annual = steps[0].annualRate
    for (const s of steps) if (s.fromMonth <= m) annual = s.annualRate
    const r = annual / 12
    const left = n - m + 1
    if (annual !== rate) {
      rate = annual
      pay = pmt(bal, r, left)
      flatPrin = bal / left
    }
    const interest = bal * r
    let principal = inp.method === 'annuity' ? pay - interest : flatPrin
    if (m === n || principal > bal) principal = bal
    const extra = Math.min(Math.max(inp.extraMonthly, 0), bal - principal)
    bal -= principal + extra
    totalInterest += interest
    rows.push({ month: m, payment: principal + interest, interest, principal, extra, balance: Math.max(bal, 0) })
  }
  const totalPaid = rows.reduce((s, row) => s + row.payment + row.extra, 0)
  return { months: rows.length, firstPayment: rows[0]?.payment ?? 0, totalPaid, totalInterest, rows }
}
