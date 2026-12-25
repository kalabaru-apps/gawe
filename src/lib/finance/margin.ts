// Cost, price, markup, margin, discount and tax maths. Pure logic.
// Rates are fractions (0.25 = 25%). PPN rate is an input in the UI (11% under UU No. 7 Tahun 2021, verify the current rate).

export interface MarginOut { profit: number; markup: number; margin: number }

/** Null when cost is not above 0 or price is negative. */
export function marginOf(cost: number, price: number): MarginOut | null {
  if (!(cost > 0) || !(price >= 0)) return null
  const profit = price - cost
  return { profit, markup: profit / cost, margin: price > 0 ? profit / price : 0 }
}

/** Price that gives the markup over cost. */
export function priceForMarkup(cost: number, markup: number): number {
  return cost * (1 + markup)
}

/** Price that gives the margin on sales. Null when margin is 100% or more. */
export function priceForMargin(cost: number, margin: number): number | null {
  return margin >= 1 ? null : cost / (1 - margin)
}

export function afterDiscount(price: number, discount: number): number {
  return price * (1 - discount)
}

export function withTax(amount: number, rate: number): { tax: number; total: number } {
  return { tax: amount * rate, total: amount * (1 + rate) }
}
