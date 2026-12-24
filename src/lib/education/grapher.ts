import { parse } from 'mathjs'

// ponytail: real numbers only (no complex), whitelisted functions, add more entries to FUNCS when needed.

type Ev = (a: number[]) => number
export type Compiled = { ok: true; f: (...args: number[]) => number } | { ok: false; error: string }

const CONSTS: Record<string, number> = { pi: Math.PI, e: Math.E, tau: 2 * Math.PI, phi: (1 + Math.sqrt(5)) / 2 }
const FUNCS: Record<string, (...a: number[]) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, exp: Math.exp,
  log: (x, b) => (b === undefined ? Math.log(x) : Math.log(x) / Math.log(b)), ln: Math.log, log10: Math.log10, log2: Math.log2,
  floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign, min: Math.min, max: Math.max, pow: Math.pow,
  sec: (x) => 1 / Math.cos(x), csc: (x) => 1 / Math.sin(x), cot: (x) => 1 / Math.tan(x),
  nthRoot: (x, n = 2) => (x < 0 && Math.abs(n) % 2 === 1 ? -Math.pow(-x, 1 / n) : Math.pow(x, 1 / n)),
  mod: (a, b) => a - b * Math.floor(a / b),
}
const OPS: Record<string, (...a: number[]) => number> = {
  add: (a, b) => a + b, subtract: (a, b) => a - b, multiply: (a, b) => a * b, divide: (a, b) => a / b,
  pow: Math.pow, mod: FUNCS.mod, unaryMinus: (a) => -a, unaryPlus: (a) => a,
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Node = any

/** Turn a parsed mathjs node into a closure, accepting only a small whitelist of node types. */
export function nodeToFn(node: Node, names: string[]): Ev {
  switch (node.type) {
    case 'ConstantNode': {
      if (typeof node.value !== 'number') throw new Error('Only numbers are allowed')
      const v = node.value as number
      return () => v
    }
    case 'SymbolNode': {
      const i = names.indexOf(node.name)
      if (i >= 0) return (a) => a[i]
      if (node.name in CONSTS) { const v = CONSTS[node.name]; return () => v }
      throw new Error(`Unknown name "${node.name}"`)
    }
    case 'ParenthesisNode': return nodeToFn(node.content, names)
    case 'OperatorNode': {
      const op = OPS[node.fn as string]
      if (!op) throw new Error(`Operator "${node.op}" is not supported`)
      const args = (node.args as Node[]).map((n) => nodeToFn(n, names))
      if (args.length === 1) { const a0 = args[0]; return (a) => op(a0(a)) }
      const [a0, a1] = args
      return (a) => op(a0(a), a1(a))
    }
    case 'FunctionNode': {
      const name = node.fn?.name as string | undefined
      const fn = name !== undefined && Object.prototype.hasOwnProperty.call(FUNCS, name) ? FUNCS[name] : undefined
      if (!fn) throw new Error(`Function "${name ?? '?'}" is not supported`)
      const args = (node.args as Node[]).map((n) => nodeToFn(n, names))
      return (a) => fn(...args.map((g) => g(a)))
    }
    default: throw new Error('Only plain expressions are allowed (no assignments, definitions or lists)')
  }
}

const cache = new Map<string, Compiled>()

/** Compile an expression in the named variables. Cached. Never throws. */
export function compileExpr(src: string, names: string[] = ['x']): Compiled {
  const key = names.join(',') + '|' + src
  const hit = cache.get(key)
  if (hit) return hit
  let out: Compiled
  try {
    if (!src.trim()) throw new Error('Type an expression')
    if (src.length > 400) throw new Error('Expression is too long')
    const g = nodeToFn(parse(src), names)
    out = { ok: true, f: (...args) => { const v = g(args); return typeof v === 'number' ? v : NaN } }
  } catch (e) {
    out = { ok: false, error: e instanceof Error ? e.message : 'Cannot read this expression' }
  }
  if (cache.size > 500) cache.clear()
  cache.set(key, out)
  return out
}

/** Sign-change roots of f on [a,b] by bisection. Poles (huge |f|) are rejected. */
export function findRoots(f: (x: number) => number, a: number, b: number, n = 2000): number[] {
  const out: number[] = []
  if (!(b > a)) return out
  const h = (b - a) / n
  let x0 = a, y0 = f(a)
  for (let i = 1; i <= n; i++) {
    const x1 = a + i * h, y1 = f(x1)
    if (isFinite(y0) && isFinite(y1)) {
      if (y0 === 0) out.push(x0)
      else if (y0 * y1 < 0) {
        let lo = x0, hi = x1, flo = y0
        for (let k = 0; k < 100; k++) {
          const m = (lo + hi) / 2, fm = f(m)
          if (fm === 0) { lo = hi = m; break }
          if (flo * fm < 0) hi = m; else { lo = m; flo = fm }
        }
        const r = (lo + hi) / 2
        if (Math.abs(f(r)) < 1e-6) out.push(r)
      }
    }
    x0 = x1; y0 = y1
  }
  if (isFinite(y0) && y0 === 0 && (out.length === 0 || out[out.length - 1] !== x0)) out.push(x0)
  return out
}

/** x where f(x) = g(x). */
export const findIntersections = (f: (x: number) => number, g: (x: number) => number, a: number, b: number) =>
  findRoots((x) => f(x) - g(x), a, b)

export interface Extremum { x: number; y: number; kind: 'min' | 'max' }

/** Local minima/maxima: sign changes of the numerical slope. */
export function findExtrema(f: (x: number) => number, a: number, b: number, n = 1000): Extremum[] {
  const h = 1e-5 * Math.max(1, Math.abs(b - a))
  const d = (x: number) => (f(x + h) - f(x - h)) / (2 * h)
  const out: Extremum[] = []
  const step = (b - a) / n
  let x0 = a, d0 = d(a)
  for (let i = 1; i <= n; i++) {
    const x1 = a + i * step, d1 = d(x1)
    if (isFinite(d0) && isFinite(d1) && ((d0 > 0 && d1 <= 0) || (d0 < 0 && d1 >= 0))) {
      let lo = x0, hi = x1, dlo = d0
      for (let k = 0; k < 60; k++) {
        const m = (lo + hi) / 2, dm = d(m)
        if (dlo * dm <= 0) hi = m; else { lo = m; dlo = dm }
      }
      const x = (lo + hi) / 2, y = f(x)
      const near = Math.abs(f(x - step) - y) + Math.abs(f(x + step) - y)
      if (isFinite(y) && isFinite(near) && near < 1e6 * step + 1e3) out.push({ x, y, kind: d0 > 0 ? 'max' : 'min' })
    }
    x0 = x1; d0 = d1
  }
  return out
}

export type Pt = [number, number]

/** Polylines for y=f(x). Breaks at non-finite values and at jumps bigger than `jump` that change sign (poles). */
export function sampleSegments(f: (x: number) => number, x0: number, x1: number, n: number, jump: number): Pt[][] {
  const segs: Pt[][] = []
  let cur: Pt[] = []
  let py = NaN
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, y = f(x)
    if (!isFinite(y)) { if (cur.length) segs.push(cur); cur = []; py = NaN; continue }
    if (cur.length && Math.abs(y - py) > jump && y * py < 0) { segs.push(cur); cur = [] }
    cur.push([x, y]); py = y
  }
  if (cur.length) segs.push(cur)
  return segs
}

/** Parametric curve (x(t), y(t)) as polylines, broken at non-finite points. */
export function sampleParametric(fx: (t: number) => number, fy: (t: number) => number, t0: number, t1: number, n: number): Pt[][] {
  const segs: Pt[][] = []
  let cur: Pt[] = []
  for (let i = 0; i <= n; i++) {
    const t = t0 + ((t1 - t0) * i) / n, x = fx(t), y = fy(t)
    if (!isFinite(x) || !isFinite(y)) { if (cur.length) segs.push(cur); cur = []; continue }
    cur.push([x, y])
  }
  if (cur.length) segs.push(cur)
  return segs
}

/** Polar curve r(theta) as x,y polylines. Negative r is plotted on the opposite side. */
export function samplePolar(r: (t: number) => number, t0: number, t1: number, n: number): Pt[][] {
  return sampleParametric((t) => r(t) * Math.cos(t), (t) => r(t) * Math.sin(t), t0, t1, n)
}
