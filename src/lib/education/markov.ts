// Finite Markov chains. Rows of P sum to 1. Pure logic.

export type Matrix = number[][]

export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const TOL = 1e-9

/** Divide each row by its sum. A row of zeros becomes a self-loop. */
export function normaliseRows(P: Matrix): Matrix {
  return P.map((row, i) => {
    const clean = row.map((v) => (Number.isFinite(v) && v > 0 ? v : 0))
    const s = clean.reduce((a, b) => a + b, 0)
    if (s <= 0) return row.map((_, j) => (i === j ? 1 : 0))
    return clean.map((v) => v / s)
  })
}

/** Plain-word problems per row (empty array means valid). */
export function validateRows(P: Matrix): string[] {
  return P.map((row) => {
    if (row.some((v) => !Number.isFinite(v))) return 'has a value that is not a number'
    if (row.some((v) => v < 0)) return 'has a negative probability'
    const s = row.reduce((a, b) => a + b, 0)
    if (Math.abs(s - 1) > 1e-6) return `sums to ${+s.toFixed(6)}, not 1`
    return ''
  })
}

export const isValid = (P: Matrix) => P.length > 0 && validateRows(P).every((e) => !e)

/** Gaussian elimination with partial pivoting. Returns null if singular. */
export function solveLinear(A: Matrix, b: number[]): number[] | null {
  const n = A.length
  const M = A.map((r, i) => [...r, b[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    if (Math.abs(M[p][c]) < 1e-12) return null
    ;[M[c], M[p]] = [M[p], M[c]]
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const f = M[r][c] / M[c][c]
      if (f !== 0) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]
    }
  }
  return M.map((r, i) => r[n] / r[i])
}

export function invert(A: Matrix): Matrix | null {
  const n = A.length
  const cols: number[][] = []
  for (let j = 0; j < n; j++) {
    const e = Array.from({ length: n }, (_, i) => (i === j ? 1 : 0))
    const x = solveLinear(A, e)
    if (!x) return null
    cols.push(x)
  }
  return Array.from({ length: n }, (_, i) => cols.map((c) => c[i]))
}

export function step(pi: number[], P: Matrix): number[] {
  const n = P.length
  const out = new Array(n).fill(0)
  for (let i = 0; i < n; i++) if (pi[i] !== 0) for (let j = 0; j < n; j++) out[j] += pi[i] * P[i][j]
  return out
}

/** Distributions pi_0..pi_N. */
export function nStep(pi0: number[], P: Matrix, N: number): number[][] {
  const out = [pi0.slice()]
  for (let k = 0; k < N; k++) out.push(step(out[k], P))
  return out
}

export interface Classes {
  /** communicating classes as state-index lists */
  classes: number[][]
  /** class index per state */
  of: number[]
  closed: boolean[]
  /** period per class (0 if the class is a single state with no self-loop and cannot return) */
  period: number[]
  absorbing: number[]
  irreducible: boolean
  /** state is recurrent (member of a closed class) */
  recurrent: boolean[]
}

const gcdI = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcdI(b, a % b))

export function classify(P: Matrix): Classes {
  const n = P.length
  const reach: boolean[][] = P.map((r, i) => r.map((v, j) => v > 0 || i === j))
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) if (reach[i][k]) for (let j = 0; j < n; j++) if (reach[k][j]) reach[i][j] = true
  const of = new Array(n).fill(-1)
  const classes: number[][] = []
  for (let i = 0; i < n; i++) {
    if (of[i] >= 0) continue
    const cls = [i]
    of[i] = classes.length
    for (let j = i + 1; j < n; j++) if (of[j] < 0 && reach[i][j] && reach[j][i]) { of[j] = classes.length; cls.push(j) }
    classes.push(cls)
  }
  const closed = classes.map((cls) => cls.every((i) => P[i].every((v, j) => v <= 0 || of[j] === of[i])))
  const period = classes.map((cls, ci) => {
    // BFS levels inside the class; period = gcd of (level[u]+1-level[v]) over class edges
    const level = new Map<number, number>([[cls[0], 0]])
    const queue = [cls[0]]
    for (let h = 0; h < queue.length; h++) {
      const u = queue[h]
      for (let v = 0; v < n; v++) if (P[u][v] > 0 && of[v] === ci && !level.has(v)) { level.set(v, (level.get(u) as number) + 1); queue.push(v) }
    }
    let g = 0
    for (const u of cls) for (let v = 0; v < n; v++) if (P[u][v] > 0 && of[v] === ci) g = gcdI(g, (level.get(u) as number) + 1 - (level.get(v) as number))
    return g
  })
  const absorbing = P.map((r, i) => (Math.abs(r[i] - 1) < TOL ? i : -1)).filter((i) => i >= 0)
  const recurrent = of.map((c) => closed[c])
  return { classes, of, closed, period, absorbing, irreducible: classes.length === 1, recurrent }
}

export interface Stationary { pi: number[]; method: 'exact' | 'power'; unique: boolean; note: string }

/** Solve pi P = pi, sum pi = 1. Falls back to Cesaro-averaged power iteration from `start`. */
export function stationary(P: Matrix, start?: number[]): Stationary {
  const n = P.length
  const cl = classify(P)
  const closedCount = cl.closed.filter(Boolean).length
  if (closedCount === 1) {
    // (P^T - I) pi = 0 with the last equation replaced by sum = 1
    const A: Matrix = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => P[j][i] - (i === j ? 1 : 0)))
    A[n - 1] = new Array(n).fill(1)
    const b = new Array(n).fill(0)
    b[n - 1] = 1
    const x = solveLinear(A, b)
    if (x) {
      const pi = x.map((v) => (Math.abs(v) < 1e-12 ? 0 : v))
      return { pi, method: 'exact', unique: true, note: cl.closed.length === 1 && cl.irreducible ? 'Unique: the chain is irreducible.' : 'Unique: one closed class; transient states get probability 0.' }
    }
  }
  // Cesaro average of pi_k handles periodic chains and several closed classes (answer then depends on the start).
  let cur = start && start.length === n ? start.slice() : new Array(n).fill(1 / n)
  const avg = new Array(n).fill(0)
  const K = 20000
  for (let k = 0; k < K; k++) {
    for (let i = 0; i < n; i++) avg[i] += cur[i]
    cur = step(cur, P)
  }
  return {
    pi: avg.map((v) => v / K),
    method: 'power',
    unique: closedCount === 1,
    note: closedCount > 1 ? 'Several closed classes: there is no single stationary distribution. Shown is the long-run average from your start distribution.' : 'Found by averaging many steps.',
  }
}

/** Expected number of steps to first reach `target` from each state. Infinity when not certain to arrive. */
export function hittingTimes(P: Matrix, target: number): number[] {
  const n = P.length
  const reach: boolean[][] = P.map((r, i) => r.map((v, j) => v > 0 || i === j))
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) if (reach[i][k]) for (let j = 0; j < n; j++) if (reach[k][j]) reach[i][j] = true
  // finite iff everything reachable from i can still reach the target
  const finite = P.map((_, i) => reach[i].every((r, j) => !r || reach[j][target]))
  const idx = [...Array(n).keys()].filter((i) => i !== target && finite[i])
  const out = new Array(n).fill(Infinity)
  out[target] = 0
  if (!idx.length) return out
  const A: Matrix = idx.map((i) => idx.map((j) => (i === j ? 1 : 0) - P[i][j]))
  const x = solveLinear(A, idx.map(() => 1))
  if (x) idx.forEach((i, k) => { out[i] = x[k] })
  return out
}

export interface Absorption {
  transient: number[]
  absorbing: number[]
  /** B[t][a]: probability that, starting in transient[t], the chain ends in absorbing[a] */
  B: Matrix
  /** expected steps before absorption per transient state */
  steps: number[]
  /** fundamental matrix N = (I-Q)^-1 */
  N: Matrix
}

/** Only for chains whose every closed class is a single absorbing state and at least one state is transient. */
export function absorption(P: Matrix): Absorption | null {
  const cl = classify(P)
  if (!cl.absorbing.length) return null
  const allClosedAbsorbing = cl.classes.every((c, i) => !cl.closed[i] || (c.length === 1 && cl.absorbing.includes(c[0])))
  if (!allClosedAbsorbing) return null
  const abs = cl.absorbing
  const transient = [...Array(P.length).keys()].filter((i) => !abs.includes(i))
  if (!transient.length) return null
  const IQ: Matrix = transient.map((i) => transient.map((j) => (i === j ? 1 : 0) - P[i][j]))
  const N = invert(IQ)
  if (!N) return null
  const R: Matrix = transient.map((i) => abs.map((a) => P[i][a]))
  const B = N.map((row) => abs.map((_, a) => row.reduce((s, v, k) => s + v * R[k][a], 0)))
  const steps = N.map((row) => row.reduce((s, v) => s + v, 0))
  return { transient, absorbing: abs, B, steps, N }
}

/** Simulate `steps` transitions from `start`. Returns visit counts (including the start) and the first 60 states. */
export function simulate(P: Matrix, start: number, steps: number, seed: number): { counts: number[]; path: number[]; last: number } {
  const n = P.length
  const rnd = mulberry32(seed)
  const cum = P.map((row) => { let s = 0; return row.map((v) => (s += v)) })
  const counts = new Array(n).fill(0)
  const path: number[] = [start]
  let s = start
  counts[s]++
  for (let k = 0; k < steps; k++) {
    const u = rnd()
    const c = cum[s]
    let j = 0
    while (j < n - 1 && u >= c[j]) j++
    s = j
    counts[s]++
    if (path.length < 60) path.push(s)
  }
  return { counts, path, last: s }
}

// ---- presets
export interface Preset { id: string; label: string; names: string[]; P: Matrix; start: number[]; note: string }

export function gamblersRuin(N: number, p: number): Matrix {
  const P: Matrix = Array.from({ length: N + 1 }, () => new Array(N + 1).fill(0))
  P[0][0] = 1
  P[N][N] = 1
  for (let i = 1; i < N; i++) { P[i][i + 1] = p; P[i][i - 1] = 1 - p }
  return P
}

export function lineWalk(n: number, p: number): Matrix {
  // reflecting walk: ends bounce back
  const P: Matrix = Array.from({ length: n }, () => new Array(n).fill(0))
  for (let i = 0; i < n; i++) {
    if (i === 0) P[i][1] = 1
    else if (i === n - 1) P[i][n - 2] = 1
    else { P[i][i + 1] = p; P[i][i - 1] = 1 - p }
  }
  return P
}

export function ehrenfest(N: number): Matrix {
  const P: Matrix = Array.from({ length: N + 1 }, () => new Array(N + 1).fill(0))
  for (let i = 0; i <= N; i++) { if (i > 0) P[i][i - 1] = i / N; if (i < N) P[i][i + 1] = (N - i) / N }
  return P
}

const unit = (n: number, i = 0) => Array.from({ length: n }, (_, k) => (k === i ? 1 : 0))

export const PRESETS: Preset[] = [
  { id: 'weather', label: 'Weather', names: ['Sunny', 'Rainy'], P: [[0.9, 0.1], [0.5, 0.5]], start: unit(2), note: 'Textbook two-state weather chain.' },
  {
    id: 'pagerank', label: 'PageRank toy', names: ['A', 'B', 'C', 'D'],
    // damping 0.85 on links A->B,C ; B->C ; C->A ; D->C. Row = 0.85 * link share + 0.15/4.
    P: [[0, 0.5, 0.5, 0], [0, 0, 1, 0], [1, 0, 0, 0], [0, 0, 1, 0]].map((r) => r.map((v) => 0.85 * v + 0.15 / 4)),
    start: [0.25, 0.25, 0.25, 0.25], note: 'Four web pages, damping 0.85. The stationary distribution is the PageRank.',
  },
  { id: 'ruin', label: "Gambler's ruin", names: ['0', '1', '2', '3', '4'], P: gamblersRuin(4, 0.5), start: unit(5, 2), note: 'Fair coin, win 1 or lose 1, stop at 0 or 4 dollars.' },
  { id: 'ehrenfest', label: 'Ehrenfest urn', names: ['0', '1', '2', '3', '4'], P: ehrenfest(4), start: unit(5, 0), note: 'Four balls in two urns; state = balls in urn A. Period 2, stationary = Binomial(4, 1/2).' },
  { id: 'line', label: 'Walk on a line', names: ['0', '1', '2', '3', '4', '5'], P: lineWalk(6, 0.5), start: unit(6, 0), note: 'Fair walk on 6 points, ends bounce back.' },
]
