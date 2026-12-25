// Compound interest and savings goal. Pure logic.
// Nominal annual rate compounded perYear times (1, 4 or 12). Contributions are monthly, paid at month end.
// ponytail: no inflation, no tax on interest, no withdrawals. Add when the user needs real return or tax.

/** Effective monthly rate from a nominal annual rate compounded perYear times. */
export function monthlyRate(annual: number, perYear: number): number {
  return (1 + annual / perYear) ** (perYear / 12) - 1
}

/** Future value of a lump sum plus monthly contributions over years. */
export function futureValue(lump: number, monthly: number, annual: number, years: number, perYear: number): number {
  const i = monthlyRate(annual, perYear)
  const n = Math.round(years * 12)
  const growth = (1 + i) ** n
  const annuity = i === 0 ? monthly * n : (monthly * (growth - 1)) / i
  return lump * growth + annuity
}

/** Monthly contribution needed to reach goal, given the lump sum. Null if the term is zero. */
export function monthlyNeeded(goal: number, lump: number, annual: number, years: number, perYear: number): number | null {
  const i = monthlyRate(annual, perYear)
  const n = Math.round(years * 12)
  if (n <= 0) return null
  const growth = (1 + i) ** n
  const gap = goal - lump * growth
  return i === 0 ? gap / n : (gap * i) / (growth - 1)
}
