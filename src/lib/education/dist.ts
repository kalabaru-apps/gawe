// Distributions and special functions. Pure TS, no DOM.

const LG = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]

export function lgamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x)
  x -= 1
  let a = LG[0]
  const t = x + 7.5
  for (let i = 1; i < 9; i++) a += LG[i] / (x + i)
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a)
}
export const lbeta = (a: number, b: number) => lgamma(a) + lgamma(b) - lgamma(a + b)
export const lchoose = (n: number, k: number) => lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1)

const EPS = 1e-15
const FPMIN = 1e-300

/** Regularised lower incomplete gamma P(a,x). */
export function gammaP(a: number, x: number): number {
  if (x <= 0) return 0
  if (x < a + 1) {
    let ap = a, del = 1 / a, sum = del
    for (let n = 0; n < 1000; n++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * EPS) break }
    return sum * Math.exp(-x + a * Math.log(x) - lgamma(a))
  }
  return 1 - gammaQ(a, x)
}
/** Regularised upper incomplete gamma Q(a,x) = 1 - P(a,x), accurate in the tail. */
export function gammaQ(a: number, x: number): number {
  if (x <= 0) return 1
  if (x < a + 1) return 1 - gammaP(a, x)
  let b = x + 1 - a, c = 1 / FPMIN, d = 1 / b, h = d
  for (let i = 1; i < 1000; i++) {
    const an = -i * (i - a)
    b += 2
    d = an * d + b; if (Math.abs(d) < FPMIN) d = FPMIN
    c = b + an / c; if (Math.abs(c) < FPMIN) c = FPMIN
    d = 1 / d
    const del = d * c
    h *= del
    if (Math.abs(del - 1) < EPS) break
  }
  return Math.exp(-x + a * Math.log(x) - lgamma(a)) * h
}

function betacf(x: number, a: number, b: number): number {
  const qab = a + b, qap = a + 1, qam = a - 1
  let c = 1, d = 1 - (qab * x) / qap
  if (Math.abs(d) < FPMIN) d = FPMIN
  d = 1 / d
  let h = d
  for (let m = 1; m <= 5000; m++) {
    const m2 = 2 * m
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2))
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN
    d = 1 / d; h *= d * c
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2))
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN
    d = 1 / d
    const del = d * c
    h *= del
    if (Math.abs(del - 1) < EPS) break
  }
  return h
}
/** Regularised incomplete beta I_x(a,b). */
export function betaI(x: number, a: number, b: number): number {
  if (x <= 0) return 0
  if (x >= 1) return 1
  const bt = Math.exp(-lbeta(a, b) + a * Math.log(x) + b * Math.log1p(-x))
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(x, a, b)) / a : 1 - (bt * betacf(1 - x, b, a)) / b
}

// ---- normal ----
export const normPdf = (x: number, mu = 0, s = 1) => Math.exp(-0.5 * ((x - mu) / s) ** 2) / (s * Math.sqrt(2 * Math.PI))
export function normCdf(x: number, mu = 0, s = 1): number {
  const z = (x - mu) / s
  if (!isFinite(z)) return z > 0 ? 1 : 0
  const tail = 0.5 * gammaQ(0.5, (z * z) / 2)
  return z < 0 ? tail : 1 - tail
}
export const normSf = (x: number, mu = 0, s = 1) => normCdf(-(x - mu) / s + 0) // symmetric: P(Z>z)=P(Z<-z)
export function normQuantile(p: number, mu = 0, s = 1): number {
  if (!(p > 0)) return p === 0 ? -Infinity : NaN
  if (!(p < 1)) return p === 1 ? Infinity : NaN
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239]
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1]
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783]
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416]
  let x: number
  if (p < 0.02425) {
    const q = Math.sqrt(-2 * Math.log(p))
    x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  } else if (p > 1 - 0.02425) {
    const q = Math.sqrt(-2 * Math.log(1 - p))
    x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  } else {
    const q = p - 0.5, r = q * q
    x = ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
  }
  for (let i = 0; i < 2; i++) {
    const e = normCdf(x) - p
    const u = e * Math.sqrt(2 * Math.PI) * Math.exp((x * x) / 2)
    x -= u / (1 + (x * u) / 2)
  }
  return mu + s * x
}

// ---- t, chi-square, F ----
export const tPdf = (x: number, v: number) => Math.exp(lgamma((v + 1) / 2) - lgamma(v / 2) - 0.5 * Math.log(v * Math.PI) - ((v + 1) / 2) * Math.log1p((x * x) / v))
export function tCdf(x: number, v: number): number {
  if (!isFinite(v)) return normCdf(x)
  if (x === 0) return 0.5
  const p = 0.5 * betaI(v / (v + x * x), v / 2, 0.5)
  return x > 0 ? 1 - p : p
}
export const tSf = (x: number, v: number) => tCdf(-x, v)
export const chi2Pdf = (x: number, k: number) => (x < 0 ? 0 : x === 0 ? (k === 2 ? 0.5 : k < 2 ? Infinity : 0) : Math.exp((k / 2 - 1) * Math.log(x) - x / 2 - (k / 2) * Math.LN2 - lgamma(k / 2)))
export const chi2Cdf = (x: number, k: number) => (x <= 0 ? 0 : gammaP(k / 2, x / 2))
export const chi2Sf = (x: number, k: number) => (x <= 0 ? 1 : gammaQ(k / 2, x / 2))
export function fPdf(x: number, d1: number, d2: number): number {
  if (x < 0) return 0
  if (x === 0) return d1 === 2 ? 1 : d1 < 2 ? Infinity : 0
  return Math.exp(0.5 * (d1 * Math.log(d1 * x) + d2 * Math.log(d2) - (d1 + d2) * Math.log(d1 * x + d2)) - Math.log(x) - lbeta(d1 / 2, d2 / 2))
}
export const fCdf = (x: number, d1: number, d2: number) => (x <= 0 ? 0 : betaI((d1 * x) / (d1 * x + d2), d1 / 2, d2 / 2))
export const fSf = (x: number, d1: number, d2: number) => (x <= 0 ? 1 : betaI(d2 / (d1 * x + d2), d2 / 2, d1 / 2))

// ---- beta ----
export function betaPdf(x: number, a: number, b: number): number {
  if (x < 0 || x > 1) return 0
  if (x === 0) return a === 1 ? b : a < 1 ? Infinity : 0
  if (x === 1) return b === 1 ? a : b < 1 ? Infinity : 0
  return Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log1p(-x) - lbeta(a, b))
}
export const betaCdf = (x: number, a: number, b: number) => betaI(x, a, b)

/** Invert a continuous increasing cdf by bracketing + bisection. */
export function invertCdf(cdf: (x: number) => number, p: number, lo: number, hi: number): number {
  if (!(p >= 0 && p <= 1)) return NaN
  if (p === 0) return lo
  if (p === 1) return hi
  let a = isFinite(lo) ? lo : -1, b = isFinite(hi) ? hi : 1
  if (!isFinite(lo)) { while (cdf(a) > p && a > -1e300) a *= 2 }
  if (!isFinite(hi)) { while (cdf(b) < p && b < 1e300) b *= 2 }
  for (let i = 0; i < 300; i++) {
    const m = 0.5 * (a + b)
    if (m === a || m === b) break
    if (cdf(m) < p) a = m; else b = m
  }
  return 0.5 * (a + b)
}
export const betaQuantile = (p: number, a: number, b: number) => invertCdf((x) => betaI(x, a, b), p, 0, 1)
export const tQuantile = (p: number, v: number) => (!isFinite(v) ? normQuantile(p) : p === 0.5 ? 0 : invertCdf((x) => tCdf(x, v), p, -Infinity, Infinity))
export const chi2Quantile = (p: number, k: number) => invertCdf((x) => chi2Cdf(x, k), p, 0, Infinity)
export const fQuantile = (p: number, d1: number, d2: number) => invertCdf((x) => fCdf(x, d1, d2), p, 0, Infinity)

// ---- generic distribution objects ----
export type DistName = 'normal' | 't' | 'chisq' | 'f' | 'binomial' | 'poisson' | 'exponential' | 'uniform'
export interface Dist {
  name: string
  discrete: boolean
  /** density (continuous) or mass (discrete) */
  pdf: (x: number) => number
  /** P(X <= x) */
  cdf: (x: number) => number
  quantile: (p: number) => number
  mean: number
  variance: number
}
export interface ParamSpec { key: string; label: string; def: number; min?: number; max?: number; step?: number; integer?: boolean }
export const DIST_PARAMS: Record<DistName, { label: string; params: ParamSpec[] }> = {
  normal: { label: 'Normal', params: [{ key: 'mu', label: 'Mean (mu)', def: 0 }, { key: 'sigma', label: 'Std dev (sigma)', def: 1, min: 0 }] },
  t: { label: 'Student t', params: [{ key: 'df', label: 'Degrees of freedom', def: 10, min: 0 }] },
  chisq: { label: 'Chi-square', params: [{ key: 'df', label: 'Degrees of freedom', def: 4, min: 0 }] },
  f: { label: 'F', params: [{ key: 'd1', label: 'df numerator', def: 5, min: 0 }, { key: 'd2', label: 'df denominator', def: 10, min: 0 }] },
  binomial: { label: 'Binomial', params: [{ key: 'n', label: 'Trials (n)', def: 10, min: 0, integer: true }, { key: 'p', label: 'Success prob. (p)', def: 0.5, min: 0, max: 1 }] },
  poisson: { label: 'Poisson', params: [{ key: 'lambda', label: 'Rate (lambda)', def: 4, min: 0 }] },
  exponential: { label: 'Exponential', params: [{ key: 'rate', label: 'Rate (lambda)', def: 1, min: 0 }] },
  uniform: { label: 'Uniform', params: [{ key: 'a', label: 'Minimum (a)', def: 0 }, { key: 'b', label: 'Maximum (b)', def: 1 }] },
}

function discreteQuantile(cdf: (k: number) => number, p: number, maxK: number): number {
  if (!(p >= 0 && p <= 1)) return NaN
  if (p === 0) return 0
  if (p === 1) return isFinite(maxK) ? maxK : Infinity
  let hi = isFinite(maxK) ? maxK : 1
  if (!isFinite(maxK)) while (cdf(hi) < p && hi < 1e12) hi *= 2
  let lo = 0
  while (lo < hi) { const m = Math.floor((lo + hi) / 2); if (cdf(m) >= p * (1 - 1e-12)) hi = m; else lo = m + 1 }
  return lo
}

/** Build a distribution. Returns an error string for bad parameters. */
export function makeDist(name: DistName, q: Record<string, number>): Dist | string {
  const bad = (m: string) => m
  switch (name) {
    case 'normal': {
      const { mu, sigma } = q
      if (!isFinite(mu) || !(sigma > 0)) return bad('Standard deviation must be greater than 0.')
      return { name: 'Normal', discrete: false, pdf: (x) => normPdf(x, mu, sigma), cdf: (x) => normCdf(x, mu, sigma), quantile: (p) => normQuantile(p, mu, sigma), mean: mu, variance: sigma * sigma }
    }
    case 't': {
      const v = q.df
      if (!(v > 0)) return bad('Degrees of freedom must be greater than 0.')
      return { name: 't', discrete: false, pdf: (x) => tPdf(x, v), cdf: (x) => tCdf(x, v), quantile: (p) => tQuantile(p, v), mean: v > 1 ? 0 : NaN, variance: v > 2 ? v / (v - 2) : v > 1 ? Infinity : NaN }
    }
    case 'chisq': {
      const k = q.df
      if (!(k > 0)) return bad('Degrees of freedom must be greater than 0.')
      return { name: 'Chi-square', discrete: false, pdf: (x) => chi2Pdf(x, k), cdf: (x) => chi2Cdf(x, k), quantile: (p) => chi2Quantile(p, k), mean: k, variance: 2 * k }
    }
    case 'f': {
      const { d1, d2 } = q
      if (!(d1 > 0) || !(d2 > 0)) return bad('Both degrees of freedom must be greater than 0.')
      return {
        name: 'F', discrete: false, pdf: (x) => fPdf(x, d1, d2), cdf: (x) => fCdf(x, d1, d2), quantile: (p) => fQuantile(p, d1, d2),
        mean: d2 > 2 ? d2 / (d2 - 2) : NaN,
        variance: d2 > 4 ? (2 * d2 * d2 * (d1 + d2 - 2)) / (d1 * (d2 - 2) ** 2 * (d2 - 4)) : d2 > 2 ? Infinity : NaN,
      }
    }
    case 'binomial': {
      const { n, p } = q
      if (!(n >= 0) || !Number.isInteger(n)) return bad('n must be a whole number, 0 or more.')
      if (n > 1e6) return bad('n up to 1,000,000 is supported.')
      if (!(p >= 0 && p <= 1)) return bad('p must be between 0 and 1.')
      const cdf = (x: number) => { const k = Math.floor(x + 1e-9); return k < 0 ? 0 : k >= n ? 1 : p === 0 ? 1 : p === 1 ? 0 : betaI(1 - p, n - k, k + 1) }
      return {
        name: 'Binomial', discrete: true,
        pdf: (x) => (!Number.isInteger(x) || x < 0 || x > n ? 0 : p === 0 ? (x === 0 ? 1 : 0) : p === 1 ? (x === n ? 1 : 0) : Math.exp(lchoose(n, x) + x * Math.log(p) + (n - x) * Math.log1p(-p))),
        cdf, quantile: (pr) => discreteQuantile(cdf, pr, n), mean: n * p, variance: n * p * (1 - p),
      }
    }
    case 'poisson': {
      const l = q.lambda
      if (!(l > 0)) return bad('Rate must be greater than 0.')
      if (l > 1e7) return bad('Rate up to 10,000,000 is supported.')
      const cdf = (x: number) => { const k = Math.floor(x + 1e-9); return k < 0 ? 0 : gammaQ(k + 1, l) }
      return { name: 'Poisson', discrete: true, pdf: (x) => (!Number.isInteger(x) || x < 0 ? 0 : Math.exp(x * Math.log(l) - l - lgamma(x + 1))), cdf, quantile: (pr) => discreteQuantile(cdf, pr, Infinity), mean: l, variance: l }
    }
    case 'exponential': {
      const r = q.rate
      if (!(r > 0)) return bad('Rate must be greater than 0.')
      return { name: 'Exponential', discrete: false, pdf: (x) => (x < 0 ? 0 : r * Math.exp(-r * x)), cdf: (x) => (x < 0 ? 0 : 1 - Math.exp(-r * x)), quantile: (p) => (p >= 1 ? Infinity : p < 0 ? NaN : -Math.log1p(-p) / r), mean: 1 / r, variance: 1 / (r * r) }
    }
    case 'uniform': {
      const { a, b } = q
      if (!isFinite(a) || !isFinite(b) || !(b > a)) return bad('Maximum must be greater than minimum.')
      return { name: 'Uniform', discrete: false, pdf: (x) => (x >= a && x <= b ? 1 / (b - a) : 0), cdf: (x) => (x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a)), quantile: (p) => (p >= 0 && p <= 1 ? a + p * (b - a) : NaN), mean: (a + b) / 2, variance: ((b - a) ** 2) / 12 }
    }
  }
}

/** Display number: `sig` significant figures, plain notation for reasonable sizes. */
export function fmt(x: number, sig = 5): string {
  if (x === Infinity) return 'infinity'
  if (x === -Infinity) return '-infinity'
  if (!Number.isFinite(x)) return 'undefined'
  if (x === 0) return '0'
  const a = Math.abs(x)
  if (a >= 1e9 || a < 1e-4) return x.toExponential(sig - 1)
  return String(parseFloat(x.toPrecision(sig)))
}

/** Seeded PRNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
