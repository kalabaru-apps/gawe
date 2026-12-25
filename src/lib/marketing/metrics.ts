/** Marketing ratios. Every division returns null on zero or missing denominators instead of Infinity. */

const div = (a: number, b: number): number | null => (b === 0 || !Number.isFinite(b) || !Number.isFinite(a) ? null : a / b)
const times = (v: number | null, k: number): number | null => (v == null ? null : v * k)

export interface MetricsInput {
  impressions: number
  clicks: number
  cost: number
  conversions: number
  revenue: number
  newCustomers: number
  /** average revenue per customer per period */
  arpc: number
  /** gross margin, percent */
  grossMarginPct: number
  /** churn per period, percent */
  churnPct: number
  /** funnel stage counts, top first */
  funnel: number[]
}

export function computeMetrics(i: MetricsInput) {
  const gm = i.grossMarginPct / 100
  const churn = i.churnPct / 100
  const ltv = churn > 0 && Number.isFinite(i.arpc) ? (i.arpc * gm) / churn : null
  const cac = div(i.cost, i.newCustomers)
  const n = i.funnel.length
  return {
    ctr: times(div(i.clicks, i.impressions), 100),
    cpc: div(i.cost, i.clicks),
    cpm: times(div(i.cost, i.impressions), 1000),
    cpa: div(i.cost, i.conversions),
    roas: div(i.revenue, i.cost),
    cac,
    ltv,
    ltvCac: ltv != null && cac != null ? div(ltv, cac) : null,
    breakEvenRoas: gm > 0 ? 1 / gm : null,
    funnelSteps: i.funnel.slice(1).map((v, k) => times(div(v, i.funnel[k]), 100)),
    funnelOverall: n > 1 ? times(div(i.funnel[n - 1], i.funnel[0]), 100) : null,
  }
}
