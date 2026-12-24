// Bayes' rule helpers. Pure TS.
import { betaQuantile } from './dist.ts'

export interface Diagnostic {
  ppv: number; npv: number; lrPos: number; lrNeg: number; fpr: number; fnr: number
  /** natural frequencies out of `total`, rounded to sum exactly to total */
  tp: number; fp: number; fn: number; tn: number; total: number
  positives: number
}
export function diagnostic(prev: number, sens: number, spec: number, total = 1000): Diagnostic | string {
  for (const v of [prev, sens, spec]) if (!(v >= 0 && v <= 1)) return 'Prevalence, sensitivity and specificity must be between 0% and 100%.'
  const pTP = prev * sens, pFN = prev * (1 - sens), pFP = (1 - prev) * (1 - spec), pTN = (1 - prev) * spec
  const raw = [pTP, pFP, pFN, pTN].map((v) => v * total)
  const fl = raw.map(Math.floor)
  let left = total - fl.reduce((a, b) => a + b, 0)
  const order = raw.map((v, i) => [v - Math.floor(v), i] as const).sort((a, b) => b[0] - a[0])
  for (const [, i] of order) { if (left <= 0) break; fl[i]++; left-- }
  const [tp, fp, fn, tn] = fl
  return {
    ppv: pTP + pFP > 0 ? pTP / (pTP + pFP) : NaN,
    npv: pTN + pFN > 0 ? pTN / (pTN + pFN) : NaN,
    lrPos: spec < 1 ? sens / (1 - spec) : Infinity,
    lrNeg: spec > 0 ? (1 - sens) / spec : Infinity,
    fpr: 1 - spec, fnr: 1 - sens, tp, fp, fn, tn, total, positives: tp + fp,
  }
}

export const oddsOf = (p: number) => (p >= 1 ? Infinity : p / (1 - p))
export const probOf = (o: number) => (o === Infinity ? 1 : o / (1 + o))

export interface Evidence { label: string; mode: 'lr' | 'pair'; lr: number; pH: number; pNotH: number }
export function evidenceLR(e: Evidence): number {
  if (e.mode === 'lr') return e.lr
  if (e.pNotH === 0) return e.pH === 0 ? NaN : Infinity
  return e.pH / e.pNotH
}
export function sequential(prior: number, ev: Evidence[]): { steps: { lr: number; odds: number; post: number }[]; priorOdds: number; bayesFactor: number; postOdds: number; post: number } | string {
  if (!(prior > 0 && prior < 1)) return 'Prior must be strictly between 0% and 100%.'
  let odds = oddsOf(prior), bf = 1
  const steps = []
  for (let i = 0; i < ev.length; i++) {
    const lr = evidenceLR(ev[i])
    if (!(lr >= 0) || Number.isNaN(lr)) return `Evidence ${i + 1}: likelihood ratio must be 0 or more (check the probabilities).`
    odds *= lr; bf *= lr
    steps.push({ lr, odds, post: probOf(odds) })
  }
  return { steps, priorOdds: oddsOf(prior), bayesFactor: bf, postOdds: odds, post: probOf(odds) }
}
/** Jeffreys' scale wording for a Bayes factor in favour of H. */
export function jeffreys(bf: number): string {
  if (!isFinite(bf)) return bf > 0 ? 'Decisive evidence for H' : 'Invalid'
  const f = bf >= 1 ? bf : bf === 0 ? Infinity : 1 / bf
  const dir = bf >= 1 ? 'for' : 'against'
  const w = f < 3.16 ? 'Barely worth mentioning' : f < 10 ? 'Substantial' : f < 31.6 ? 'Strong' : f < 100 ? 'Very strong' : 'Decisive'
  return f < 1.0001 ? 'No evidence either way' : w === 'Barely worth mentioning' ? `Barely worth mentioning, ${dir} H` : `${w} evidence ${dir} H`
}

export function betaPosterior(a: number, b: number, heads: number, tails: number, level = 0.95) {
  if (!(a > 0 && b > 0)) return 'Prior parameters must be greater than 0.'
  if (!(heads >= 0 && tails >= 0) || !Number.isInteger(heads) || !Number.isInteger(tails)) return 'Heads and tails must be whole numbers, 0 or more.'
  const A = a + heads, B = b + tails, tail = (1 - level) / 2
  return {
    a: A, b: B, mean: A / (A + B), mode: A > 1 && B > 1 ? (A - 1) / (A + B - 2) : NaN,
    lo: betaQuantile(tail, A, B), hi: betaQuantile(1 - tail, A, B), sd: Math.sqrt((A * B) / ((A + B) ** 2 * (A + B + 1))),
  }
}
