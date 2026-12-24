import { parse, derivative, simplify } from 'mathjs'
import { compileExpr } from './grapher.ts'

type Fn = (x: number) => number
export type Deriv = { ok: true; text: string; f: Fn } | { ok: false; error: string }

/** n-th symbolic derivative in x, simplified. mathjs knows the rules; this is not a full CAS. */
export function derivativeOf(src: string, order = 1): Deriv {
  try {
    const c0 = compileExpr(src)
    if (!c0.ok) return { ok: false, error: c0.error }
    let node = parse(src)
    for (let i = 0; i < order; i++) node = simplify(derivative(node, 'x'))
    const text = node.toString()
    const c = compileExpr(text)
    if (!c.ok) return { ok: false, error: 'Derivative contains something this tool cannot evaluate: ' + c.error }
    return { ok: true, text, f: (x) => c.f(x) }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Cannot differentiate this' }
  }
}

/** Central difference with Richardson step, used when no symbolic derivative is available. */
export function numDeriv(f: Fn, x: number, h = 1e-4 * Math.max(1, Math.abs(x))): number {
  const d = (s: number) => (f(x + s) - f(x - s)) / (2 * s)
  return (4 * d(h / 2) - d(h)) / 3
}

export interface Tangent { slope: number; value: number; text: string }
export function tangentAt(f: Fn, df: Fn, a: number): Tangent | null {
  const value = f(a), slope = df(a)
  if (!isFinite(value) || !isFinite(slope)) return null
  const q = (v: number) => +v.toPrecision(6)
  return { slope, value, text: `y = ${q(slope)}(x ${a < 0 ? '+ ' + q(-a) : a > 0 ? '- ' + q(a) : ''}) + ${q(value)}`.replace('(x )', 'x') }
}

export interface Simpson { value: number; err: number; evals: number; ok: boolean }

/** Adaptive Simpson. err is the sum of local |S2 - S1| / 15 estimates. */
export function adaptiveSimpson(f: Fn, a: number, b: number, tol = 1e-10, maxEvals = 400000): Simpson {
  let evals = 0, err = 0, ok = true
  const F = (x: number) => { evals++; return f(x) }
  const simp = (fa: number, fm: number, fb: number, l: number, r: number) => ((r - l) / 6) * (fa + 4 * fm + fb)
  const rec = (l: number, r: number, fl: number, fm: number, fr: number, whole: number, t: number, depth: number): number => {
    const m = (l + r) / 2
    const lm = F((l + m) / 2), rm = F((m + r) / 2)
    const left = simp(fl, lm, fm, l, m), right = simp(fm, rm, fr, m, r)
    const delta = left + right - whole
    if (depth <= 0 || evals > maxEvals) { err += Math.abs(delta) / 15; if (evals > maxEvals) ok = false; return left + right + delta / 15 }
    if (Math.abs(delta) <= 15 * t) { err += Math.abs(delta) / 15; return left + right + delta / 15 }
    return rec(l, m, fl, lm, fm, left, t / 2, depth - 1) + rec(m, r, fm, rm, fr, right, t / 2, depth - 1)
  }
  if (a === b) return { value: 0, err: 0, evals: 0, ok: true }
  const fa = F(a), fb = F(b), fm = F((a + b) / 2)
  const value = rec(a, b, fa, fm, fb, simp(fa, fm, fb, a, b), tol, 40)
  return { value, err, evals, ok: ok && isFinite(value) }
}

export interface QuadRow { n: number; trap: number; mid: number; simpson: number }
/** Trapezoid, midpoint and Simpson with n equal pieces (n even). */
export function quadTable(f: Fn, a: number, b: number, ns = [2, 4, 8, 16, 32, 64]): QuadRow[] {
  return ns.map((n) => {
    const h = (b - a) / n
    let trap = (f(a) + f(b)) / 2, mid = 0, odd = 0, even = 0
    for (let i = 1; i < n; i++) { const y = f(a + i * h); trap += y; if (i % 2) odd += y; else even += y }
    for (let i = 0; i < n; i++) mid += f(a + (i + 0.5) * h)
    return { n, trap: trap * h, mid: mid * h, simpson: (h / 3) * (f(a) + f(b) + 4 * odd + 2 * even) }
  })
}

/** Running integral F(x) = integral of f from a to x on n cells (Simpson per cell). */
export function cumulative(f: Fn, a: number, b: number, n = 400): [number, number][] {
  const h = (b - a) / n
  const out: [number, number][] = [[a, 0]]
  let acc = 0
  for (let i = 0; i < n; i++) {
    const x = a + i * h
    acc += (h / 6) * (f(x) + 4 * f(x + h / 2) + f(x + h))
    out.push([x + h, acc])
  }
  return out
}

export interface LimitInfo {
  left: number; right: number; exists: boolean; value: number | null; note: string
  table: { h: number; left: number; right: number }[]
}
/** Numeric two-sided limit of f at a using h = 10^-1 .. 10^-7. A hint, not a proof. */
export function numericLimit(f: Fn, a: number): LimitInfo {
  const hs = [1, 2, 3, 4, 5, 6, 7].map((k) => 10 ** -k)
  const table = hs.map((h) => ({ h, left: f(a - h), right: f(a + h) }))
  const pick = (v: number[]) => {
    let bi = 1, bd = Infinity
    for (let k = 1; k < 6; k++) { const d = Math.abs(v[k + 1] - v[k]); if (d < bd) { bd = d; bi = k } }
    return v[bi + 1]
  }
  const L = table.map((r) => r.left), R = table.map((r) => r.right)
  const left = pick(L), right = pick(R)
  const blow = (v: number[]) => !v.every(isFinite) || (Math.abs(v[6]) > 1e5 && Math.abs(v[6]) > 5 * Math.abs(v[4]))
  if (blow(L) || blow(R)) {
    const same = Math.sign(L[6]) === Math.sign(R[6])
    return { left, right, exists: false, value: null, table, note: same && isFinite(L[6]) ? `Grows without bound towards ${L[6] > 0 ? '+' : '-'}infinity from both sides.` : 'Values blow up or are undefined near this point; the limit does not exist as a finite number.' }
  }
  if (Math.abs(left - right) > 1e-4 * (1 + Math.abs(left))) return { left, right, exists: false, value: null, table, note: 'Left and right sides approach different values, so the two-sided limit does not exist.' }
  const value = (left + right) / 2
  return { left, right, exists: true, value, table, note: 'Both sides settle on the same value.' }
}

export interface Taylor { coeffs: number[]; poly: Fn; text: string }
/** Taylor polynomial of order n about a, from exact symbolic derivatives. */
export function taylor(src: string, a: number, n: number): { ok: true; t: Taylor } | { ok: false; error: string } {
  try {
    const c = compileExpr(src)
    if (!c.ok) return { ok: false, error: c.error }
    n = Math.max(0, Math.min(12, Math.floor(n)))
    let node = parse(src)
    const coeffs: number[] = []
    let fact = 1
    for (let k = 0; k <= n; k++) {
      if (k > 0) { node = simplify(derivative(node, 'x')); fact *= k }
      const ck = compileExpr(node.toString())
      if (!ck.ok) return { ok: false, error: 'A derivative is outside what this tool can evaluate.' }
      const v = ck.f(a) / fact
      if (!isFinite(v)) return { ok: false, error: `Derivative number ${k} is not defined at x = ${a}.` }
      coeffs.push(v)
    }
    const poly: Fn = (x) => { let s = 0; for (let k = n; k >= 0; k--) s = s * (x - a) + coeffs[k]; return s }
    const q = (v: number) => +v.toPrecision(5)
    const base = a === 0 ? 'x' : `(x ${a < 0 ? '+' : '-'} ${Math.abs(a)})`
    const text = coeffs.map((v, k) => (k === 0 ? `${q(v)}` : `${q(v)}${k === 1 ? ' ' : ' '}${base}${k > 1 ? '^' + k : ''}`)).join(' + ').replace(/\+ -/g, '- ')
    return { ok: true, t: { coeffs, poly, text } }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Cannot build the series' }
  }
}

export interface IterRow { iter: number; x: number; fx: number; err: number }
export interface RootRun { rows: IterRow[]; root: number | null; converged: boolean; message: string }

const finish = (rows: IterRow[], tol: number, bad?: string): RootRun => {
  const last = rows[rows.length - 1]
  if (bad) return { rows, root: null, converged: false, message: bad }
  const converged = !!last && isFinite(last.x) && last.err <= tol
  return { rows, root: converged ? last.x : null, converged, message: converged ? `Converged: step size below ${tol} after ${rows.length - 1} iterations.` : 'Did not converge within the iteration limit. Try another start value.' }
}

export function newton(f: Fn, df: Fn, x0: number, tol = 1e-12, maxIter = 50): RootRun {
  const rows: IterRow[] = [{ iter: 0, x: x0, fx: f(x0), err: NaN }]
  let x = x0
  for (let i = 1; i <= maxIter; i++) {
    const fx = f(x), d = df(x)
    if (!isFinite(fx) || !isFinite(d)) return finish(rows, tol, 'f or its derivative is undefined here. Pick a different start value.')
    if (Math.abs(d) < 1e-14) return finish(rows, tol, `The slope f'(x) is zero at x = ${+x.toPrecision(6)}, so the tangent never reaches the x-axis. Pick a different start value.`)
    const nx = x - fx / d
    rows.push({ iter: i, x: nx, fx: f(nx), err: Math.abs(nx - x) })
    x = nx
    if (Math.abs(nx - rows[i - 1].x) <= tol) break
    if (Math.abs(nx) > 1e12) return finish(rows, tol, 'The iterates run off to infinity. Pick a different start value.')
  }
  return finish(rows, tol)
}

export function bisection(f: Fn, a: number, b: number, tol = 1e-12, maxIter = 200): RootRun {
  let fa = f(a), fb = f(b)
  if (!isFinite(fa) || !isFinite(fb)) return finish([], tol, 'f is undefined at an end of the bracket.')
  if (fa * fb > 0) return finish([], tol, 'f(a) and f(b) have the same sign, so a root is not guaranteed between them. Choose a bracket where the sign changes.')
  const rows: IterRow[] = []
  let prev = NaN
  for (let i = 0; i <= maxIter; i++) {
    const m = (a + b) / 2, fm = f(m)
    rows.push({ iter: i, x: m, fx: fm, err: (b - a) / 2 })
    if (fm === 0 || (b - a) / 2 <= tol) break
    if (fa * fm < 0) { b = m; fb = fm } else { a = m; fa = fm }
    prev = m
  }
  void prev; void fb
  return finish(rows, tol)
}

export function secant(f: Fn, x0: number, x1: number, tol = 1e-12, maxIter = 60): RootRun {
  const rows: IterRow[] = [{ iter: 0, x: x0, fx: f(x0), err: NaN }, { iter: 1, x: x1, fx: f(x1), err: Math.abs(x1 - x0) }]
  let a = x0, b = x1
  for (let i = 2; i <= maxIter; i++) {
    const fa = f(a), fb = f(b)
    if (!isFinite(fa) || !isFinite(fb)) return finish(rows, tol, 'f is undefined here. Pick different start values.')
    if (fb === fa) return finish(rows, tol, 'The two latest values of f are equal, so the secant line is flat. Pick different start values.')
    const c = b - (fb * (b - a)) / (fb - fa)
    rows.push({ iter: i, x: c, fx: f(c), err: Math.abs(c - b) })
    a = b; b = c
    if (Math.abs(c - a) <= tol) break
    if (Math.abs(c) > 1e12) return finish(rows, tol, 'The iterates run off to infinity. Pick different start values.')
  }
  return finish(rows, tol)
}
