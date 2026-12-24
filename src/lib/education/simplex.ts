// Two-phase tableau simplex with Bland's rule. One algorithm, two number fields: floats (tolerance) or exact fractions (bigint).

export type Num = number | string
export type Op = '<=' | '>=' | '='
export interface LP { sense: 'max' | 'min'; c: Num[]; rows: { a: Num[]; op: Op; b: Num }[] }
export type Status = 'optimal' | 'infeasible' | 'unbounded' | 'iteration-limit'

export interface Snapshot { phase: 1 | 2; title: string; labels: string[]; basis: string[]; cells: string[][]; enter: number; leave: number }
export interface LPResult {
  status: Status
  message: string
  x: number[]
  xText: string[]
  objective: number | null
  objectiveText: string
  slack: number[]
  duals: number[]
  reducedCosts: number[]
  basis: string[]
  iterations: number
  snapshots: Snapshot[]
}

/** Parse "3", "-0.5", "1/3", " 2 / 6 " to a float. NaN when invalid. */
export function parseNum(s: Num): number {
  if (typeof s === 'number') return s
  const t = s.trim()
  if (!t) return NaN
  const m = t.split('/')
  if (m.length === 2) { const a = Number(m[0]), b = Number(m[1]); return m[0].trim() && m[1].trim() && b !== 0 ? a / b : NaN }
  return m.length === 1 ? Number(t) : NaN
}

interface Field<T> {
  from: (v: Num) => T; add: (a: T, b: T) => T; sub: (a: T, b: T) => T; mul: (a: T, b: T) => T; div: (a: T, b: T) => T
  neg: (a: T) => T; sign: (a: T) => -1 | 0 | 1; num: (a: T) => number; fmt: (a: T) => string; zero: T; one: T
}

const TOL = 1e-9
const floatField: Field<number> = {
  from: (v) => parseNum(v), add: (a, b) => a + b, sub: (a, b) => a - b, mul: (a, b) => a * b, div: (a, b) => a / b, neg: (a) => -a,
  sign: (a) => (a > TOL ? 1 : a < -TOL ? -1 : 0), num: (a) => a,
  fmt: (a) => (Math.abs(a) < TOL ? '0' : String(+a.toPrecision(6))), zero: 0, one: 1,
}

type Q = { n: bigint; d: bigint }
const B0 = BigInt(0), B1 = BigInt(1)
const gcd = (a: bigint, b: bigint): bigint => { a = a < B0 ? -a : a; b = b < B0 ? -b : b; while (b) { [a, b] = [b, a % b] } return a }
const mk = (n: bigint, d: bigint): Q => { if (d < B0) { n = -n; d = -d } const g = gcd(n, d) || B1; return { n: n / g, d: d / g } }
function decimalToQ(s: string): Q {
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(s.trim())
  if (!m) return { n: B0, d: B1 }
  const frac = m[3] ?? ''
  let n = BigInt((m[2] || '0') + frac), d = BigInt('1' + '0'.repeat(frac.length))
  const ex = m[4] ? parseInt(m[4], 10) : 0
  if (ex > 0) n *= BigInt('1' + '0'.repeat(ex)); else if (ex < 0) d *= BigInt('1' + '0'.repeat(-ex))
  return mk(m[1] === '-' ? -n : n, d)
}
const qField: Field<Q> = {
  from: (v) => {
    const s = typeof v === 'number' ? String(v) : v.trim()
    const [a, b] = s.split('/')
    const qa = decimalToQ(a)
    if (b === undefined) return qa
    const qb = decimalToQ(b)
    return mk(qa.n * qb.d, qa.d * qb.n)
  },
  add: (a, b) => mk(a.n * b.d + b.n * a.d, a.d * b.d), sub: (a, b) => mk(a.n * b.d - b.n * a.d, a.d * b.d),
  mul: (a, b) => mk(a.n * b.n, a.d * b.d), div: (a, b) => mk(a.n * b.d, a.d * b.n), neg: (a) => ({ n: -a.n, d: a.d }),
  sign: (a) => (a.n > B0 ? 1 : a.n < B0 ? -1 : 0), num: (a) => Number(a.n) / Number(a.d),
  fmt: (a) => (a.d === B1 ? a.n.toString() : `${a.n}/${a.d}`), zero: { n: B0, d: B1 }, one: { n: B1, d: B1 },
}

export function validate(p: LP): string | null {
  const n = p.c.length
  if (n < 1 || n > 6) return 'Use 1 to 6 variables.'
  if (p.rows.length < 1) return 'Add at least one constraint.'
  if (p.c.some((v) => !isFinite(parseNum(v)))) return 'Every objective coefficient must be a number (fractions like 1/3 are fine).'
  for (let i = 0; i < p.rows.length; i++) {
    const r = p.rows[i]
    if (r.a.length !== n || r.a.some((v) => !isFinite(parseNum(v))) || !isFinite(parseNum(r.b))) return `Constraint ${i + 1} has an empty or invalid number.`
  }
  return null
}

export function solveLP(p: LP, opts: { exact?: boolean; maxIter?: number } = {}): LPResult {
  return opts.exact ? run(p, qField, opts.maxIter ?? 500) : run(p, floatField, opts.maxIter ?? 500)
}

function run<T>(p: LP, F: Field<T>, maxIter: number): LPResult {
  const bad = validate(p)
  const n = p.c.length, m = p.rows.length
  const empty: LPResult = { status: 'infeasible', message: bad ?? '', x: Array(n).fill(0), xText: Array(n).fill('0'), objective: null, objectiveText: '', slack: [], duals: [], reducedCosts: [], basis: [], iterations: 0, snapshots: [] }
  if (bad) return empty
  const sgn = p.sense === 'max' ? 1 : -1
  // standard form rows, b >= 0
  const flip: boolean[] = [], ops: Op[] = [], A: T[][] = [], b: T[] = []
  for (let i = 0; i < m; i++) {
    const r = p.rows[i]
    const neg = F.sign(F.from(r.b)) < 0
    flip.push(neg)
    ops.push(neg ? (r.op === '<=' ? '>=' : r.op === '>=' ? '<=' : '=') : r.op)
    A.push(r.a.map((v) => (neg ? F.neg(F.from(v)) : F.from(v))))
    b.push(neg ? F.neg(F.from(r.b)) : F.from(r.b))
  }
  // columns
  const labels: string[] = Array.from({ length: n }, (_, j) => `x${j + 1}`)
  const slackCol: number[] = Array(m).fill(-1), artCol: number[] = Array(m).fill(-1)
  for (let i = 0; i < m; i++) if (ops[i] !== '=') { slackCol[i] = labels.length; labels.push(`s${i + 1}`) }
  const firstArt = labels.length
  for (let i = 0; i < m; i++) if (ops[i] !== '<=') { artCol[i] = labels.length; labels.push(`a${i + 1}`) }
  const W = labels.length
  const T: T[][] = []
  const basis: number[] = []
  for (let i = 0; i < m; i++) {
    const row: T[] = Array(W + 1).fill(F.zero)
    for (let j = 0; j < n; j++) row[j] = A[i][j]
    if (slackCol[i] >= 0) row[slackCol[i]] = ops[i] === '<=' ? F.one : F.neg(F.one)
    if (artCol[i] >= 0) row[artCol[i]] = F.one
    row[W] = b[i]
    T.push(row)
    basis.push(ops[i] === '<=' ? slackCol[i] : artCol[i])
  }
  const snapshots: Snapshot[] = []
  let iterations = 0
  const snap = (phase: 1 | 2, title: string, obj: T[], enter: number, leave: number) => {
    if (snapshots.length >= 60) return
    snapshots.push({ phase, title, labels: labels.slice(), basis: basis.map((j) => labels[j]), cells: [...T, obj].map((r) => r.map(F.fmt)), enter, leave })
  }
  const pivot = (obj: T[], pr: number, pc: number) => {
    const pv = T[pr][pc]
    T[pr] = T[pr].map((v) => F.div(v, pv))
    const elim = (row: T[]) => {
      const f = row[pc]
      if (F.sign(f) === 0) return row
      return row.map((v, j) => F.sub(v, F.mul(f, T[pr][j])))
    }
    for (let i = 0; i < m; i++) if (i !== pr) T[i] = elim(T[i])
    obj[0] = obj[0]
    const o = elim(obj)
    for (let j = 0; j <= W; j++) obj[j] = o[j]
    basis[pr] = pc
  }
  const makeObj = (cost: T[]): T[] => {
    const o: T[] = Array(W + 1).fill(F.zero)
    for (let j = 0; j < W; j++) o[j] = F.neg(cost[j])
    for (let i = 0; i < m; i++) {
      const f = o[basis[i]]
      if (F.sign(f) !== 0) for (let j = 0; j <= W; j++) o[j] = F.sub(o[j], F.mul(f, T[i][j]))
    }
    return o
  }
  /** returns 'optimal' | 'unbounded' | 'limit' */
  const optimise = (obj: T[], phase: 1 | 2, allowArt: boolean): 'optimal' | 'unbounded' | 'limit' => {
    const lim = allowArt ? W : firstArt
    for (;;) {
      let enter = -1
      for (let j = 0; j < lim; j++) if (F.sign(obj[j]) < 0) { enter = j; break }
      if (enter < 0) { snap(phase, `Phase ${phase}: optimal`, obj, -1, -1); return 'optimal' }
      let leave = -1
      let best: T | null = null
      for (let i = 0; i < m; i++) {
        if (F.sign(T[i][enter]) <= 0) continue
        const ratio = F.div(T[i][W], T[i][enter])
        if (best === null) { best = ratio; leave = i; continue }
        const c = F.sign(F.sub(ratio, best))
        if (c < 0 || (c === 0 && basis[i] < basis[leave])) { best = ratio; leave = i }
      }
      if (leave < 0) { snap(phase, `Phase ${phase}: column ${labels[enter]} can grow forever`, obj, enter, -1); return 'unbounded' }
      if (iterations >= maxIter) return 'limit'
      snap(phase, `Phase ${phase}, iteration ${iterations + 1}: ${labels[enter]} enters, ${labels[basis[leave]]} leaves`, obj, enter, leave)
      pivot(obj, leave, enter)
      iterations++
    }
  }
  const res = (status: Status, message: string): LPResult => ({ ...empty, status, message, snapshots, iterations, basis: basis.map((j) => labels[j]) })

  // phase 1
  if (artCol.some((c) => c >= 0)) {
    const cost: T[] = Array(W).fill(F.zero)
    for (let j = firstArt; j < W; j++) cost[j] = F.neg(F.one)
    const o1 = makeObj(cost)
    const r1 = optimise(o1, 1, true)
    if (r1 === 'limit') return res('iteration-limit', 'Stopped after too many steps.')
    if (F.sign(o1[W]) < 0) return res('infeasible', 'No point satisfies every constraint at once, so there is no feasible solution. Relax or remove a constraint.')
    for (let i = 0; i < m; i++) if (basis[i] >= firstArt) {
      let j = 0
      while (j < firstArt && F.sign(T[i][j]) === 0) j++
      if (j < firstArt) pivot(o1, i, j)
    }
  }
  // phase 2
  const cost: T[] = Array(W).fill(F.zero)
  for (let j = 0; j < n; j++) cost[j] = sgn === 1 ? F.from(p.c[j]) : F.neg(F.from(p.c[j]))
  const o2 = makeObj(cost)
  const r2 = optimise(o2, 2, false)
  if (r2 === 'limit') return res('iteration-limit', 'Stopped after too many steps.')
  if (r2 === 'unbounded') return res('unbounded', 'The objective can be improved forever: some variable can grow without any constraint stopping it. Add a limiting constraint.')

  const xs: T[] = Array(n).fill(F.zero)
  for (let i = 0; i < m; i++) if (basis[i] < n) xs[basis[i]] = T[i][W]
  let obj = F.zero
  for (let j = 0; j < n; j++) obj = F.add(obj, F.mul(F.from(p.c[j]), xs[j]))
  const slack: number[] = [], duals: number[] = []
  for (let i = 0; i < m; i++) {
    let lhs = F.zero
    for (let j = 0; j < n; j++) lhs = F.add(lhs, F.mul(F.from(p.rows[i].a[j]), xs[j]))
    const d = F.sub(F.from(p.rows[i].b), lhs)
    slack.push(F.num(p.rows[i].op === '>=' ? F.neg(d) : p.rows[i].op === '=' ? F.zero : d))
    // dual of the (sign-normalised) row, then undo the row flip and the min->max flip
    let y = ops[i] === '<=' ? o2[slackCol[i]] : ops[i] === '>=' ? F.neg(o2[slackCol[i]]) : o2[artCol[i]]
    if (flip[i]) y = F.neg(y)
    duals.push(F.num(sgn === 1 ? y : F.neg(y)))
  }
  const reducedCosts = Array.from({ length: n }, (_, j) => F.num(sgn === 1 ? F.neg(o2[j]) : o2[j]))
  const clean = (v: number) => (Math.abs(v) < TOL ? 0 : v)
  return {
    status: 'optimal', message: 'Optimal solution found.',
    x: xs.map((v) => clean(F.num(v))), xText: xs.map(F.fmt), objective: clean(F.num(obj)), objectiveText: F.fmt(obj),
    slack: slack.map(clean), duals: duals.map(clean), reducedCosts: reducedCosts.map(clean),
    basis: basis.map((j) => labels[j]), iterations, snapshots,
  }
}

export interface Vertex { x: number; y: number; onBox: boolean }

/** Feasible region of a 2-variable LP (x,y >= 0) clipped to a box, by half-plane clipping. */
export function region2D(p: LP, box: { x0: number; x1: number; y0: number; y1: number }): Vertex[] {
  if (p.c.length !== 2) return []
  type P = [number, number]
  let poly: P[] = [[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]]
  const clip = (a: number, bb: number, c: number) => { // keep a*x + b*y <= c
    const out: P[] = []
    const val = (q: P) => a * q[0] + bb * q[1] - c
    for (let i = 0; i < poly.length; i++) {
      const P1 = poly[i], P2 = poly[(i + 1) % poly.length]
      const v1 = val(P1), v2 = val(P2)
      const in1 = v1 <= 1e-12, in2 = v2 <= 1e-12
      if (in1) out.push(P1)
      if (in1 !== in2) { const t = v1 / (v1 - v2); out.push([P1[0] + t * (P2[0] - P1[0]), P1[1] + t * (P2[1] - P1[1])]) }
    }
    poly = out
  }
  clip(-1, 0, 0); clip(0, -1, 0)
  for (const r of p.rows) {
    const a = parseNum(r.a[0]), bb = parseNum(r.a[1]), c = parseNum(r.b)
    if (r.op === '<=' || r.op === '=') clip(a, bb, c)
    if (r.op === '>=' || r.op === '=') clip(-a, -bb, -c)
  }
  const eps = 1e-9 * (1 + Math.abs(box.x1 - box.x0))
  const res: Vertex[] = []
  for (const q of poly) {
    const last = res[res.length - 1]
    if (last && Math.hypot(last.x - q[0], last.y - q[1]) < eps) continue
    res.push({ x: q[0], y: q[1], onBox: Math.abs(q[0] - box.x1) < eps || Math.abs(q[1] - box.y1) < eps })
  }
  if (res.length > 1 && Math.hypot(res[0].x - res[res.length - 1].x, res[0].y - res[res.length - 1].y) < eps) res.pop()
  return res
}

export const polyArea = (v: { x: number; y: number }[]) => {
  let s = 0
  for (let i = 0; i < v.length; i++) { const a = v[i], b = v[(i + 1) % v.length]; s += a.x * b.y - b.x * a.y }
  return Math.abs(s) / 2
}
