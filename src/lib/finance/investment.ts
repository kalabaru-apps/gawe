// NPV, IRR, CAGR and ROI. Pure logic.
// Cash flows: index 0 is today (t = 0), index t is after t periods.
// ponytail: IRR by bisection between -99% and 1000%; returns null if no sign change. Add a Newton solver when speed matters.

export function npv(rate: number, flows: number[]): number {
  return flows.reduce((s, cf, t) => s + cf / (1 + rate) ** t, 0)
}

export function irr(flows: number[]): number | null {
  const hasNeg = flows.some((x) => x < 0)
  const hasPos = flows.some((x) => x > 0)
  if (!hasNeg || !hasPos) return null
  let lo = -0.99
  let hi = 10
  let fLo = npv(lo, flows)
  if (fLo * npv(hi, flows) > 0) return null
  for (let k = 0; k < 300; k++) {
    const mid = (lo + hi) / 2
    const fMid = npv(mid, flows)
    if (fMid === 0) return mid
    if (fLo * fMid < 0) hi = mid
    else { lo = mid; fLo = fMid }
  }
  return (lo + hi) / 2
}

/** Compound annual growth rate. Null when start or end is not above 0, or years is 0. */
export function cagr(start: number, end: number, years: number): number | null {
  if (!(start > 0) || !(end > 0) || !(years > 0)) return null
  return (end / start) ** (1 / years) - 1
}

/** Return on investment as a fraction of cost. Null when cost is 0. */
export function roi(cost: number, gain: number): number | null {
  return cost === 0 ? null : gain / cost
}
