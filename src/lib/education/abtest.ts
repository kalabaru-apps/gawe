// A/B test maths: frequentist z-test, Bayesian beta-binomial, sample size. Pure TS.
import { normCdf, normQuantile, betaI, betaPdf, betaQuantile } from './dist.ts'

export interface AbInput { nA: number; xA: number; nB: number; xB: number; alpha: number; twoSided: boolean; priorA?: number; priorB?: number }
export interface AbResult {
  pA: number; pB: number
  absLift: number; absCI: [number, number]
  relLift: number; relCI: [number, number] | null
  z: number; pValue: number; significant: boolean
  /** Bayesian: Beta(1+x, 1+n-x) posteriors (uniform prior) */
  postA: [number, number]; postB: [number, number]
  probBBeatsA: number
  lossChooseB: number; lossChooseA: number
  credA: [number, number]; credB: [number, number]
  verdict: string
}

/** P(B > A) = integral of pdf_B(p) * cdf_A(p) dp, Simpson on a window around both posteriors. */
export function probBBeatsA(a: [number, number], b: [number, number]): number {
  return integrate(a, b, (p) => betaPdf(p, b[0], b[1]) * betaI(p, a[0], a[1]))
}
/** Expected loss (in conversion rate) if you ship B and A was actually better. */
export function expectedLoss(a: [number, number], b: [number, number]): number {
  // E[max(pA - pB, 0)] = int f_A(a) [a F_B(a) - mean_B * I_a(alphaB+1, betaB)] da
  const mB = b[0] / (b[0] + b[1])
  return Math.max(0, integrate(a, b, (p) => betaPdf(p, a[0], a[1]) * (p * betaI(p, b[0], b[1]) - mB * betaI(p, b[0] + 1, b[1]))))
}
function window(a: [number, number], b: [number, number]): [number, number] {
  const lo = Math.min(betaQuantile(1e-9, a[0], a[1]), betaQuantile(1e-9, b[0], b[1]))
  const hi = Math.max(betaQuantile(1 - 1e-9, a[0], a[1]), betaQuantile(1 - 1e-9, b[0], b[1]))
  return [Math.max(0, lo), Math.min(1, hi)]
}
function integrate(a: [number, number], b: [number, number], f: (p: number) => number): number {
  const [lo, hi] = window(a, b)
  const n = 2000, h = (hi - lo) / n
  let s = 0
  for (let i = 0; i <= n; i++) {
    const p = lo + i * h
    let v = f(p)
    if (!isFinite(v)) v = 0
    s += v * (i === 0 || i === n ? 1 : i % 2 ? 4 : 2)
  }
  return (s * h) / 3
}

export function validate(i: AbInput): string | null {
  const w = (v: number) => Number.isInteger(v) && v >= 0
  if (!w(i.nA) || !w(i.nB) || !w(i.xA) || !w(i.xB)) return 'Visitors and conversions must be whole numbers, 0 or more.'
  if (i.nA < 1 || i.nB < 1) return 'Each variant needs at least 1 visitor.'
  if (i.xA > i.nA || i.xB > i.nB) return 'Conversions cannot exceed visitors.'
  if (!(i.alpha > 0 && i.alpha < 1)) return 'Alpha must be between 0 and 1, for example 0.05.'
  return null
}

export function analyse(i: AbInput): AbResult | string {
  const e = validate(i)
  if (e) return e
  const pA = i.xA / i.nA, pB = i.xB / i.nB
  const pp = (i.xA + i.xB) / (i.nA + i.nB)
  const se = Math.sqrt(pp * (1 - pp) * (1 / i.nA + 1 / i.nB))
  const z = se > 0 ? (pB - pA) / se : 0
  const pValue = se > 0 ? (i.twoSided ? 2 * normCdf(-Math.abs(z)) : normCdf(-z)) : 1
  const seU = Math.sqrt((pA * (1 - pA)) / i.nA + (pB * (1 - pB)) / i.nB)
  const q = normQuantile(1 - i.alpha / 2)
  const absLift = pB - pA
  let relCI: [number, number] | null = null
  if (pA > 0 && pB > 0) {
    const sl = Math.sqrt((1 - pA) / (i.xA) + (1 - pB) / i.xB), l = Math.log(pB / pA)
    relCI = [Math.exp(l - q * sl) - 1, Math.exp(l + q * sl) - 1]
  }
  const postA: [number, number] = [1 + i.xA, 1 + i.nA - i.xA]
  const postB: [number, number] = [1 + i.xB, 1 + i.nB - i.xB]
  const pb = probBBeatsA(postA, postB)
  const significant = pValue < i.alpha
  const dir = absLift > 0 ? 'B is better than A' : 'A is better than B'
  const verdict = significant
    ? `${dir}: p = ${pValue < 0.0001 ? '<0.0001' : pValue.toFixed(4)} is below alpha ${i.alpha}. Check the lift is big enough to matter before shipping.`
    : `Not enough evidence of a difference: p = ${pValue.toFixed(4)} is not below alpha ${i.alpha}. Keep collecting data up to the planned sample size, do not stop early.`
  return {
    pA, pB, absLift, absCI: [absLift - q * seU, absLift + q * seU], relLift: pA > 0 ? pB / pA - 1 : NaN, relCI,
    z, pValue, significant, postA, postB, probBBeatsA: pb,
    lossChooseB: expectedLoss(postA, postB), lossChooseA: expectedLoss(postB, postA),
    credA: [betaQuantile(0.025, ...postA), betaQuantile(0.975, ...postA)], credB: [betaQuantile(0.025, ...postB), betaQuantile(0.975, ...postB)],
    verdict,
  }
}

/** Visitors needed per variant (two-proportion test, normal approximation). */
export function sampleSize(baseline: number, mde: number, relative: boolean, alpha: number, power: number, twoSided: boolean): { n: number; p2: number } | string {
  if (!(baseline > 0 && baseline < 1)) return 'Baseline rate must be between 0% and 100%.'
  if (!(mde > 0)) return 'Minimum detectable effect must be greater than 0.'
  const p2 = relative ? baseline * (1 + mde) : baseline + mde
  if (!(p2 > 0 && p2 < 1)) return 'Baseline plus effect must stay between 0% and 100%.'
  if (!(alpha > 0 && alpha < 1) || !(power > 0 && power < 1)) return 'Alpha and power must be between 0 and 1.'
  const za = normQuantile(1 - (twoSided ? alpha / 2 : alpha)), zb = normQuantile(power)
  const pb = (baseline + p2) / 2
  const num = za * Math.sqrt(2 * pb * (1 - pb)) + zb * Math.sqrt(baseline * (1 - baseline) + p2 * (1 - p2))
  return { n: Math.ceil((num * num) / (p2 - baseline) ** 2), p2 }
}
export const daysToFinish = (nPerVariant: number, variants: number, dailyVisitors: number) => (dailyVisitors > 0 ? Math.ceil((nPerVariant * variants) / dailyVisitors) : NaN)
