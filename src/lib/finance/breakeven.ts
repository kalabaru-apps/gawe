// Break-even and unit economics. Pure logic.
// ponytail: single product, fixed costs constant in the period. No step costs or capacity limits.

export interface BreakEvenInput { fixed: number; price: number; variable: number; targetProfit: number }
export interface BreakEvenOut {
  contribution: number
  contributionRatio: number
  units: number
  revenue: number
  /** Units to reach break-even plus target profit */
  unitsWithTarget: number
}

/** Null when price is not above variable cost (no contribution, never breaks even). */
export function breakEven(inp: BreakEvenInput): BreakEvenOut | null {
  const contribution = inp.price - inp.variable
  if (!(contribution > 0) || !(inp.fixed >= 0)) return null
  const units = inp.fixed / contribution
  return {
    contribution,
    contributionRatio: contribution / inp.price,
    units,
    revenue: units * inp.price,
    unitsWithTarget: (inp.fixed + Math.max(inp.targetProfit, 0)) / contribution,
  }
}
