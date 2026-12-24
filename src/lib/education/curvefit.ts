// Least-squares curve fitting. Pure TS (custom expressions load mathjs lazily).
export type ModelId = 'linear' | 'poly' | 'exp' | 'power' | 'log' | 'logistic' | 'custom'
export interface Fit {
  id: ModelId
  name: string
  params: number[]
  paramNames: string[]
  /** number of fitted parameters */
  k: number
  predict: (x: number) => number
  equation: string
  sse: number; sst: number; r2: number; adjR2: number; rmse: number; aic: number; n: number
}
export type FitOutcome = Fit | string

const sig = (v: number) => (Number.isFinite(v) ? String(parseFloat(v.toPrecision(5))) : 'NaN')

/** Parse "x,y" lines (comma, tab, semicolon or space). One column means x = 1, 2, 3... */
export function parseXY(text: string): { x: number[]; y: number[]; errors: string[] } {
  const x: number[] = [], y: number[] = [], errors: string[] = []
  const lines = text.split(/\r?\n/)
  lines.forEach((line, i) => {
    const s = line.trim()
    if (!s) return
    const cells = s.split(/[,;\t ]+/).filter(Boolean)
    const nums = cells.map(Number)
    if (nums.some((v) => !Number.isFinite(v))) { if (i === 0 || x.length === 0) return; errors.push(`Line ${i + 1}: "${s}" is not numeric`); return }
    if (nums.length === 1) { x.push(x.length + 1); y.push(nums[0]) } else { x.push(nums[0]); y.push(nums[1]) }
  })
  return { x, y, errors }
}

// ---- linear algebra ----
/** Least squares via Householder QR. A is m x n (row major rows), m >= n. */
export function lstsq(A: number[][], b: number[]): number[] | null {
  const m = A.length, n = A[0].length
  const R = A.map((r) => r.slice()), y = b.slice()
  for (let k = 0; k < n; k++) {
    let norm = 0
    for (let i = k; i < m; i++) norm += R[i][k] ** 2
    norm = Math.sqrt(norm)
    if (norm < 1e-300) return null
    const alpha = R[k][k] > 0 ? -norm : norm
    const v = new Array(m).fill(0)
    for (let i = k; i < m; i++) v[i] = R[i][k]
    v[k] -= alpha
    let vn = 0
    for (let i = k; i < m; i++) vn += v[i] ** 2
    if (vn < 1e-300) continue
    for (let j = k; j < n; j++) {
      let d = 0
      for (let i = k; i < m; i++) d += v[i] * R[i][j]
      const f = (2 * d) / vn
      for (let i = k; i < m; i++) R[i][j] -= f * v[i]
    }
    let d = 0
    for (let i = k; i < m; i++) d += v[i] * y[i]
    const f = (2 * d) / vn
    for (let i = k; i < m; i++) y[i] -= f * v[i]
  }
  const sol = new Array(n).fill(0)
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i]
    for (let j = i + 1; j < n; j++) s -= R[i][j] * sol[j]
    if (Math.abs(R[i][i]) < 1e-12 * (Math.abs(R[0][0]) + 1e-300)) return null
    sol[i] = s / R[i][i]
  }
  return sol
}

function solveSym(M: number[][], b: number[]): number[] | null {
  const n = b.length
  const A = M.map((r, i) => [...r, b[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r
    if (Math.abs(A[p][c]) < 1e-300) return null
    ;[A[c], A[p]] = [A[p], A[c]]
    for (let r = c + 1; r < n; r++) { const f = A[r][c] / A[c][c]; for (let j = c; j <= n; j++) A[r][j] -= f * A[c][j] }
  }
  const x = new Array(n).fill(0)
  for (let i = n - 1; i >= 0; i--) { let s = A[i][n]; for (let j = i + 1; j < n; j++) s -= A[i][j] * x[j]; x[i] = s / A[i][i] }
  return x.every(Number.isFinite) ? x : null
}

/** Polynomial fit with x scaled to [-1,1]. Returns coefficients low -> high in original x, plus a stable predictor. */
export function polyfit(x: number[], y: number[], deg: number): { coef: number[]; predict: (x: number) => number } | null {
  const lo = Math.min(...x), hi = Math.max(...x)
  const c = (lo + hi) / 2, s = (hi - lo) / 2 || 1
  const A = x.map((xi) => { const t = (xi - c) / s; return Array.from({ length: deg + 1 }, (_, j) => t ** j) })
  const q = lstsq(A, y)
  if (!q) return null
  // expand sum q_j ((x-c)/s)^j into powers of x
  let coef = new Array(deg + 1).fill(0)
  for (let j = 0; j <= deg; j++) {
    // ((x - c)/s)^j = s^-j * sum_i C(j,i) x^i (-c)^(j-i)
    let binom = 1
    for (let i = 0; i <= j; i++) {
      coef[i] += (q[j] / s ** j) * binom * (-c) ** (j - i)
      binom = (binom * (j - i)) / (i + 1)
    }
  }
  coef = coef.map((v) => v)
  return { coef, predict: (xv) => { const t = (xv - c) / s; let r = 0; for (let j = deg; j >= 0; j--) r = r * t + q[j]; return r } }
}

type Fn = (x: number, p: number[]) => number
/** Levenberg-Marquardt with a numeric Jacobian. */
export function lm(f: Fn, x: number[], y: number[], p0: number[], maxIter = 200): { p: number[]; sse: number } | null {
  const n = x.length, k = p0.length
  let p = p0.slice()
  const sseOf = (q: number[]) => { let s = 0; for (let i = 0; i < n; i++) { const r = y[i] - f(x[i], q); s += r * r }; return s }
  let sse = sseOf(p)
  if (!Number.isFinite(sse)) return null
  let lam = 1e-3
  for (let it = 0; it < maxIter; it++) {
    const J: number[][] = [], r: number[] = []
    for (let i = 0; i < n; i++) {
      r.push(y[i] - f(x[i], p))
      const row: number[] = []
      for (let j = 0; j < k; j++) {
        const h = 1e-6 * Math.max(1, Math.abs(p[j]))
        const a = p.slice(), b = p.slice(); a[j] += h; b[j] -= h
        row.push((f(x[i], a) - f(x[i], b)) / (2 * h))
      }
      J.push(row)
    }
    const JTJ = Array.from({ length: k }, () => new Array(k).fill(0)), g = new Array(k).fill(0)
    for (let i = 0; i < n; i++) for (let a = 0; a < k; a++) { g[a] += J[i][a] * r[i]; for (let b = 0; b < k; b++) JTJ[a][b] += J[i][a] * J[i][b] }
    let improved = false
    for (let tries = 0; tries < 30; tries++) {
      const M = JTJ.map((row, a) => row.map((v, b) => (a === b ? v + lam * (v || 1) : v)))
      const d = solveSym(M, g)
      if (d) {
        const q = p.map((v, j) => v + d[j]), s2 = sseOf(q)
        if (Number.isFinite(s2) && s2 < sse) {
          const rel = (sse - s2) / (sse || 1)
          p = q; sse = s2; lam = Math.max(lam / 5, 1e-12); improved = true
          if (rel < 1e-14 || sse < 1e-28) return { p, sse }
          break
        }
      }
      lam *= 5
    }
    if (!improved) break
  }
  return { p, sse }
}

function finish(id: ModelId, name: string, paramNames: string[], params: number[], predict: (x: number) => number, equation: string, x: number[], y: number[]): FitOutcome {
  const n = x.length, k = params.length
  if (!params.every(Number.isFinite)) return 'The fit did not converge to finite numbers.'
  const my = y.reduce((a, b) => a + b, 0) / n
  let sse = 0, sst = 0
  for (let i = 0; i < n; i++) { const e = y[i] - predict(x[i]); sse += e * e; sst += (y[i] - my) ** 2 }
  if (!Number.isFinite(sse)) return 'The model gives non-finite values on this data.'
  const r2 = sst > 0 ? 1 - sse / sst : sse < 1e-24 ? 1 : 0
  return {
    id, name, params, paramNames, k, predict, equation, sse, sst, r2, n,
    adjR2: n - k > 0 ? 1 - ((1 - r2) * (n - 1)) / (n - k) : NaN,
    rmse: Math.sqrt(sse / n),
    aic: n * Math.log(Math.max(sse / n, 1e-300)) + 2 * k,
  }
}

function polyEq(c: number[], v = 'x') {
  const t = c.map((a, j) => ({ a, j })).filter(({ a }) => a !== 0 || c.length === 1).reverse()
  return 'y = ' + (t.map(({ a, j }, i) => {
    const mag = sig(Math.abs(a)), term = j === 0 ? mag : `${mag}${v}${j > 1 ? '^' + j : ''}`
    return i === 0 ? (a < 0 ? '-' : '') + term : (a < 0 ? ' - ' : ' + ') + term
  }).join('') || '0')
}

export interface FitOptions { degree?: number; expr?: string; fn?: (x: number, a: number, b: number, c: number) => number }
const need = (x: number[], k: number) => (x.length < k ? `Need at least ${k} points for this model.` : null)

export function fitModel(id: ModelId, x: number[], y: number[], opt: FitOptions = {}): FitOutcome {
  if (x.length !== y.length) return 'x and y must have the same length.'
  const n = x.length
  if (id === 'linear' || id === 'poly') {
    const deg = id === 'linear' ? 1 : Math.max(2, Math.min(8, Math.round(opt.degree ?? 2)))
    const e = need(x, deg + 1); if (e) return e
    if (new Set(x).size < deg + 1) return `Need at least ${deg + 1} different x values.`
    const f = polyfit(x, y, deg)
    if (!f) return 'Could not solve this fit (x values too close together).'
    const names = Array.from({ length: deg + 1 }, (_, j) => 'abcdefghi'[j])
    return finish(id, id === 'linear' ? 'Linear' : `Polynomial (degree ${deg})`, names, f.coef, f.predict, polyEq(f.coef), x, y)
  }
  if (id === 'log') {
    const e = need(x, 3); if (e) return e
    if (x.some((v) => !(v > 0))) return 'Logarithmic fit needs every x to be greater than 0.'
    const f = polyfit(x.map(Math.log), y, 1)
    if (!f) return 'Could not solve this fit.'
    const [a, b] = f.coef
    return finish(id, 'Logarithmic', ['a', 'b'], [a, b], (v) => a + b * Math.log(v), `y = ${sig(a)} ${b < 0 ? '-' : '+'} ${sig(Math.abs(b))} ln(x)`, x, y)
  }
  if (id === 'exp') {
    const e = need(x, 3); if (e) return e
    if (y.some((v) => !(v > 0))) return 'Exponential fit needs every y to be greater than 0.'
    const f = polyfit(x, y.map(Math.log), 1)
    if (!f) return 'Could not solve this fit.'
    const fn: Fn = (v, p) => p[0] * Math.exp(p[1] * v)
    const r = lm(fn, x, y, [Math.exp(f.coef[0]), f.coef[1]])
    const p = r?.p ?? [Math.exp(f.coef[0]), f.coef[1]]
    return finish(id, 'Exponential', ['a', 'b'], p, (v) => fn(v, p), `y = ${sig(p[0])} e^(${sig(p[1])}x)`, x, y)
  }
  if (id === 'power') {
    const e = need(x, 3); if (e) return e
    if (x.some((v) => !(v > 0)) || y.some((v) => !(v > 0))) return 'Power fit needs every x and y to be greater than 0.'
    const f = polyfit(x.map(Math.log), y.map(Math.log), 1)
    if (!f) return 'Could not solve this fit.'
    const fn: Fn = (v, p) => p[0] * v ** p[1]
    const r = lm(fn, x, y, [Math.exp(f.coef[0]), f.coef[1]])
    const p = r?.p ?? [Math.exp(f.coef[0]), f.coef[1]]
    return finish(id, 'Power', ['a', 'b'], p, (v) => fn(v, p), `y = ${sig(p[0])} x^${sig(p[1])}`, x, y)
  }
  if (id === 'logistic') {
    const e = need(x, 5); if (e) return e
    const fn: Fn = (v, p) => p[0] / (1 + Math.exp(-p[1] * (v - p[2])))
    const ymax = Math.max(...y), ymin = Math.min(...y), xs = [...x].sort((a, b) => a - b)
    const span = xs[n - 1] - xs[0]
    if (!(span > 0) || !(ymax > ymin)) return 'Logistic fit needs varying x and y.'
    // ponytail: 3-parameter curve from 0 to L; add an offset parameter when data does not start at 0
    const starts: number[][] = []
    const xm = x.reduce((s, v, i) => s + (Math.abs(y[i] - (ymax + ymin) / 2) < (ymax - ymin) * 0.25 ? v : 0), 0)
    const cnt = y.filter((v) => Math.abs(v - (ymax + ymin) / 2) < (ymax - ymin) * 0.25).length
    const x0 = cnt ? xm / cnt : xs[0] + span / 2
    const up = (y[x.indexOf(xs[n - 1])] ?? 0) >= (y[x.indexOf(xs[0])] ?? 0) ? 1 : -1
    for (const Lm of [1.05, 1.5, 1]) for (const kk of [4, 10, 1]) starts.push([ymax * Lm, (up * kk) / span, x0])
    let best: { p: number[]; sse: number } | null = null
    for (const s of starts) { const r = lm(fn, x, y, s, 300); if (r && (!best || r.sse < best.sse)) best = r; if (best && best.sse < 1e-18) break }
    if (!best) return 'The logistic fit did not converge. Try data that levels off at the top.'
    const p = best.p
    return finish(id, 'Logistic', ['L', 'k', 'x0'], p, (v) => fn(v, p), `y = ${sig(p[0])} / (1 + e^(-${sig(p[1])}(x - ${sig(p[2])})))`, x, y)
  }
  // custom
  const fn = opt.fn
  if (!fn) return 'Enter an expression in x using a, b and c, for example a*exp(b*x)+c.'
  const e = need(x, 4); if (e) return e
  const f: Fn = (v, p) => fn(v, p[0], p[1], p[2])
  let best: { p: number[]; sse: number } | null = null
  for (const s of [[1, 1, 1], [1, 0.1, 0], [-1, 1, 1], [10, 0.5, 1], [0.1, 0.1, 0.1], [1, -1, 1]]) {
    const r = lm(f, x, y, s, 300)
    if (r && (!best || r.sse < best.sse)) best = r
    if (best && best.sse < 1e-18) break
  }
  if (!best) return 'The custom model did not converge. Try a simpler expression.'
  const p = best.p
  return finish('custom', 'Custom', ['a', 'b', 'c'], p, (v) => f(v, p), `y = ${opt.expr ?? ''}  with a = ${sig(p[0])}, b = ${sig(p[1])}, c = ${sig(p[2])}`, x, y)
}

/** Compile "a*exp(b*x)+c" with mathjs (loaded lazily). Returns an error string for bad input. */
export async function compileCustom(expr: string): Promise<((x: number, a: number, b: number, c: number) => number) | string> {
  if (!expr.trim()) return 'Enter an expression.'
  if (expr.length > 200) return 'Expression is too long.'
  try {
    const { compile } = await import('mathjs')
    const code = compile(expr)
    const f = (x: number, a: number, b: number, c: number) => { const r = code.evaluate({ x, a, b, c }); return typeof r === 'number' ? r : Number(r) }
    const t = f(1, 1, 1, 1)
    if (typeof t !== 'number' || Number.isNaN(t)) return 'Expression must return a number. Use only x, a, b and c.'
    return f
  } catch (e) {
    return 'Cannot read the expression: ' + (e instanceof Error ? e.message : 'invalid')
  }
}

export interface CompareRow { fit: Fit; dAic: number }
/** Fit every applicable model, ranked by AIC (lower is better). */
export function compareAll(x: number[], y: number[], extra: FitOptions = {}): { rows: CompareRow[]; skipped: { name: string; why: string }[] } {
  const fits: Fit[] = [], skipped: { name: string; why: string }[] = []
  const ids: [ModelId, FitOptions][] = [['linear', {}], ['poly', { degree: 2 }], ['poly', { degree: 3 }], ['exp', {}], ['power', {}], ['log', {}], ['logistic', {}]]
  if (extra.fn) ids.push(['custom', extra])
  for (const [id, o] of ids) {
    const r = fitModel(id, x, y, o)
    if (typeof r === 'string') skipped.push({ name: id === 'poly' ? `Polynomial ${o.degree}` : id, why: r }); else fits.push(r)
  }
  fits.sort((a, b) => a.aic - b.aic)
  return { rows: fits.map((fit) => ({ fit, dAic: fit.aic - (fits[0]?.aic ?? 0) })), skipped }
}

export function fittedCsv(x: number[], y: number[], include: boolean[], fit: Fit): string {
  const rows = ['x,y,fitted,residual,included']
  for (let i = 0; i < x.length; i++) { const f = fit.predict(x[i]); rows.push([x[i], y[i], f, y[i] - f, include[i] ? 1 : 0].join(',')) }
  return rows.join('\n')
}
