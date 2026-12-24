// Classical time series forecasting. Pure TS.
import { normQuantile, mulberry32 } from './dist.ts'

export type Method = 'naive' | 'snaive' | 'ma' | 'ses' | 'holt' | 'hwadd' | 'hwmul'
export interface Params { alpha: number; beta: number; gamma: number; window: number; season: number }
export interface Run { fitted: number[]; forecast: (h: number) => number[]; sigmaAt: (h: number) => number; sse: number; resid: number[]; start: number }

export function parseSeries(text: string): { values: number[]; labels: string[]; errors: string[] } {
  const values: number[] = [], labels: string[] = [], errors: string[] = []
  const flat = text.trim().split(/\s+/).map(Number)
  if (flat.length > 1 && flat.every(Number.isFinite) && !/[\r\n]/.test(text.trim())) return { values: flat, labels: flat.map((_, i) => String(i + 1)), errors }
  text.split(/\r?\n/).forEach((line, i) => {
    const s = line.trim()
    if (!s) return
    const cells = s.split(/[,;\t]+/).map((c) => c.trim()).filter((c) => c !== '')
    const last = Number(cells[cells.length - 1])
    if (!cells.length || !Number.isFinite(last)) { if (values.length === 0 && i === 0) return; errors.push(`Line ${i + 1}: "${s}" has no number`); return }
    values.push(last)
    labels.push(cells.length > 1 ? cells.slice(0, -1).join(' ') : String(values.length))
  })
  return { values, labels, errors }
}

const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length

/** Autocorrelation at lags 0..maxLag of the linearly detrended series. */
export function acf(y: number[], maxLag: number): number[] {
  const n = y.length, tm = (n - 1) / 2, ym = mean(y)
  let sxy = 0, sxx = 0
  for (let i = 0; i < n; i++) { sxy += (i - tm) * (y[i] - ym); sxx += (i - tm) ** 2 }
  const b = sxx > 0 ? sxy / sxx : 0
  const d = y.map((v, i) => v - ym - b * (i - tm))
  const c0 = d.reduce((s, v) => s + v * v, 0)
  const out = [1]
  for (let k = 1; k <= maxLag; k++) { let s = 0; for (let i = k; i < n; i++) s += d[i] * d[i - k]; out.push(c0 > 0 ? s / c0 : 0) }
  return out
}
/** Suggest a season length: the first strong autocorrelation peak. Returns 0 when none. */
export function suggestSeason(y: number[]): number {
  const n = y.length
  if (n < 8) return 0
  const maxLag = Math.min(Math.floor(n / 2), 120)
  const r = acf(y, maxLag + 1)
  let best = 0
  for (let k = 2; k <= maxLag; k++) if (r[k] > r[k - 1] && r[k] >= r[k + 1] && r[k] > 0.3) best = Math.max(best, r[k])
  if (!best) return 0
  for (let k = 2; k <= maxLag; k++) if (r[k] > r[k - 1] && r[k] >= r[k + 1] && r[k] >= 0.9 * best && r[k] > 0.3) return k
  return 0
}

function finishRun(y: number[], fitted: number[], start: number, forecast: (h: number) => number[], c: (j: number) => number): Run {
  const resid: number[] = []
  let sse = 0
  for (let t = start; t < y.length; t++) { const e = y[t] - fitted[t]; resid.push(e); sse += e * e }
  const sd = resid.length > 1 ? Math.sqrt(sse / resid.length) : 0
  return {
    fitted, forecast, sse, resid, start,
    sigmaAt: (h) => { let v = 1; for (let j = 1; j < h; j++) v += c(j) ** 2; return sd * Math.sqrt(v) },
  }
}

/** Run one method over y. Returns a message for invalid setups. */
export function run(method: Method, y: number[], p: Params): Run | string {
  const n = y.length, m = Math.round(p.season)
  if (n < 3) return 'Need at least 3 values.'
  if (y.some((v) => !Number.isFinite(v))) return 'All values must be numbers.'
  const { alpha: a, beta: b, gamma: g } = p
  if (method === 'naive') {
    const fitted = y.map((_, t) => (t === 0 ? y[0] : y[t - 1]))
    return finishRun(y, fitted, 1, (h) => Array(h).fill(y[n - 1]), () => 1)
  }
  if (method === 'snaive') {
    if (!(m >= 2) || m >= n) return 'Season length must be 2 or more and shorter than the series.'
    const fitted = y.map((_, t) => (t >= m ? y[t - m] : y[t]))
    return finishRun(y, fitted, m, (h) => Array.from({ length: h }, (_, i) => y[n - m + (i % m)]), (j) => (j % m === 0 ? 1 : 0))
  }
  if (method === 'ma') {
    const w = Math.round(p.window)
    if (!(w >= 1) || w >= n) return 'Window must be 1 or more and shorter than the series.'
    const fitted = y.map((_, t) => (t < w ? y[t] : mean(y.slice(t - w, t))))
    const f = mean(y.slice(n - w))
    return finishRun(y, fitted, w, (h) => Array(h).fill(f), () => 0)
  }
  if (!(a >= 0 && a <= 1 && b >= 0 && b <= 1 && g >= 0 && g <= 1)) return 'Smoothing weights must be between 0 and 1.'
  if (method === 'ses') {
    let l = y[0]
    const fitted = [y[0]]
    for (let t = 1; t < n; t++) { fitted.push(l); l = a * y[t] + (1 - a) * l }
    const L = l
    return finishRun(y, fitted, 1, (h) => Array(h).fill(L), () => a)
  }
  if (method === 'holt') {
    let l = y[0], bb = y[1] - y[0]
    const fitted = [y[0]]
    for (let t = 1; t < n; t++) {
      fitted.push(l + bb)
      const ln = a * y[t] + (1 - a) * (l + bb)
      bb = b * (ln - l) + (1 - b) * bb
      l = ln
    }
    const L = l, B = bb
    return finishRun(y, fitted, 1, (h) => Array.from({ length: h }, (_, i) => L + (i + 1) * B), (j) => a * (1 + j * b))
  }
  // Holt-Winters
  const mult = method === 'hwmul'
  if (!(m >= 2)) return 'Season length must be 2 or more.'
  if (n < 2 * m) return `Holt-Winters needs at least 2 full seasons (${2 * m} values) for season length ${m}.`
  if (mult && y.some((v) => !(v > 0))) return 'Multiplicative seasonality needs every value to be greater than 0.'
  const m1 = mean(y.slice(0, m)), m2 = mean(y.slice(m, 2 * m))
  let bb = (m2 - m1) / m
  let l = m1 + (bb * (m - 1)) / 2
  const s: number[] = []
  for (let i = 0; i < m; i++) { const tr = m1 + bb * (i - (m - 1) / 2); s.push(mult ? y[i] / tr : y[i] - tr) }
  const fitted = y.slice(0, m)
  for (let t = m; t < n; t++) {
    const st = s[t - m], base = l + bb
    fitted.push(mult ? base * st : base + st)
    const ln = mult ? a * (y[t] / st) + (1 - a) * base : a * (y[t] - st) + (1 - a) * base
    const bn = b * (ln - l) + (1 - b) * bb
    s.push(mult ? g * (y[t] / (base)) + (1 - g) * st : g * (y[t] - base) + (1 - g) * st)
    l = ln; bb = bn
  }
  const L = l, B = bb
  return finishRun(y, fitted, m, (h) => Array.from({ length: h }, (_, i) => { const base = L + (i + 1) * B, st = s[n - m + (i % m)]; return mult ? base * st : base + st }), (j) => a * (1 + j * b) + (j % m === 0 ? g * (1 - a) : 0))
}

export const needs = (method: Method) => ({ alpha: ['ses', 'holt', 'hwadd', 'hwmul'].includes(method), beta: ['holt', 'hwadd', 'hwmul'].includes(method), gamma: ['hwadd', 'hwmul'].includes(method), window: method === 'ma', season: ['snaive', 'hwadd', 'hwmul'].includes(method) })

/** Grid search then coordinate refinement of the smoothing weights, minimising in-sample SSE. */
export function autoFit(method: Method, y: number[], p: Params): Params {
  const nd = needs(method)
  const keys = (['alpha', 'beta', 'gamma'] as const).filter((k) => nd[k])
  if (!keys.length) return p
  const sse = (q: Params) => { const r = run(method, y, q); return typeof r === 'string' ? Infinity : r.sse }
  let best = { ...p }, bs = sse(best)
  const grid = [0.05, 0.15, 0.25, 0.35, 0.5, 0.65, 0.8, 0.95]
  const rec = (i: number, cur: Params) => {
    if (i === keys.length) { const s = sse(cur); if (s < bs) { bs = s; best = { ...cur } }; return }
    for (const v of grid) rec(i + 1, { ...cur, [keys[i]]: v })
  }
  rec(0, { ...p })
  for (let step = 0.1; step > 0.004; step /= 2) {
    for (let pass = 0; pass < 3; pass++) for (const k of keys) for (const d of [-step, step]) {
      const v = Math.min(1, Math.max(0, best[k] + d)), q = { ...best, [k]: v }, s = sse(q)
      if (s < bs - 1e-12) { bs = s; best = q }
    }
  }
  return best
}

export interface Metrics { mae: number; rmse: number; mape: number }
export function metrics(actual: number[], pred: number[]): Metrics {
  const n = Math.min(actual.length, pred.length)
  if (!n) return { mae: NaN, rmse: NaN, mape: NaN }
  let ae = 0, se = 0, pe = 0, pc = 0
  for (let i = 0; i < n; i++) {
    const e = actual[i] - pred[i]
    ae += Math.abs(e); se += e * e
    if (actual[i] !== 0) { pe += Math.abs(e / actual[i]); pc++ }
  }
  return { mae: ae / n, rmse: Math.sqrt(se / n), mape: pc ? (100 * pe) / pc : NaN }
}

export interface ForecastOut {
  params: Params
  fitted: number[]
  forecast: { h: number; value: number; lo80: number; hi80: number; lo95: number; hi95: number }[]
  inSample: { mae: number; rmse: number; mape: number }
  holdout: (Metrics & { k: number; predicted: number[] }) | null
}
/** Fit (optionally tuning on the training part when holdout > 0), score the holdout, then forecast beyond the full series. */
export function forecast(method: Method, y: number[], p: Params, horizon: number, holdout: number, auto: boolean): ForecastOut | string {
  const k = Math.max(0, Math.round(holdout))
  if (k >= y.length - 2) return 'Holdout leaves too few points to fit.'
  const train = k ? y.slice(0, y.length - k) : y
  const prm = auto ? autoFit(method, train, p) : p
  let ho: ForecastOut['holdout'] = null
  if (k) {
    const r = run(method, train, prm)
    if (typeof r === 'string') return r
    const pred = r.forecast(k)
    ho = { ...metrics(y.slice(y.length - k), pred), k, predicted: pred }
  }
  const r = run(method, y, prm)
  if (typeof r === 'string') return r
  const h = Math.max(1, Math.min(1000, Math.round(horizon)))
  const f = r.forecast(h)
  const z80 = normQuantile(0.9), z95 = normQuantile(0.975)
  const inS = metrics(y.slice(r.start), r.fitted.slice(r.start))
  return {
    params: prm, fitted: r.fitted, inSample: inS, holdout: ho,
    forecast: f.map((value, i) => { const sd = r.sigmaAt(i + 1); return { h: i + 1, value, lo80: value - z80 * sd, hi80: value + z80 * sd, lo95: value - z95 * sd, hi95: value + z95 * sd } }),
  }
}

export function forecastCsv(out: ForecastOut, startIndex: number): string {
  const rows = ['step,index,forecast,lo80,hi80,lo95,hi95']
  for (const r of out.forecast) rows.push([r.h, startIndex + r.h, r.value, r.lo80, r.hi80, r.lo95, r.hi95].join(','))
  return rows.join('\n')
}

// ---- sample data ----
export const AIRLINE = [112, 118, 132, 129, 121, 135, 148, 148, 136, 119, 104, 118, 115, 126, 141, 135, 125, 149, 170, 170, 158, 133, 114, 140, 145, 150, 178, 163, 172, 178, 199, 199, 184, 162, 146, 166, 171, 180, 193, 181, 183, 218, 230, 242, 209, 191, 172, 194]
export function sampleTrend(): number[] { const r = mulberry32(7); return Array.from({ length: 40 }, (_, i) => +(20 + 2.5 * i + (r() - 0.5) * 8).toFixed(2)) }
export function sampleFlat(): number[] { const r = mulberry32(11); return Array.from({ length: 40 }, () => +(50 + (r() - 0.5) * 12).toFixed(2)) }
