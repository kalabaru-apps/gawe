// Euler-Bernoulli beam: Hermite finite elements for deflection and reactions,
// closed-form equilibrium sums for shear and moment. Internal units: kN, m.
// Sign convention: loads positive DOWN, applied moments positive CLOCKWISE,
// shear V positive when the left part pushes up, bending M positive when sagging.

export type SupportType = 'pin' | 'fixed'
export interface Support { x: number; type: SupportType }
export type LoadKind = 'point' | 'udl' | 'lin' | 'moment'
export interface Load { id: number; kind: LoadKind; a: number; b: number; w1: number; w2: number; p: number }
export interface BeamInput { L: number; EI: number; supports: Support[]; loads: Load[] }
export interface Reaction { x: number; force: number; moment: number }
export interface BeamResult {
  ok: boolean
  error?: string
  reactions: Reaction[]
  x: number[]; V: number[]; M: number[]; y: number[]
  maxV: { v: number; x: number }; maxM: { v: number; x: number }; minM: { v: number; x: number }; maxY: { v: number; x: number }
  sumForce: number
}

/** Beam-type presets. a/b are the overhang support positions (fractions of L ignored for the first four). */
export function supportsFor(kind: 'simple' | 'cantilever' | 'fixedfixed' | 'propped' | 'overhang', L: number, a = 0.2 * L, b = 0.8 * L): Support[] {
  switch (kind) {
    case 'simple': return [{ x: 0, type: 'pin' }, { x: L, type: 'pin' }]
    case 'cantilever': return [{ x: 0, type: 'fixed' }]
    case 'fixedfixed': return [{ x: 0, type: 'fixed' }, { x: L, type: 'fixed' }]
    case 'propped': return [{ x: 0, type: 'fixed' }, { x: L, type: 'pin' }]
    default: return [{ x: a, type: 'pin' }, { x: b, type: 'pin' }]
  }
}

const loadEnds = (l: Load) => (l.kind === 'udl' || l.kind === 'lin' ? [l.a, l.b] : [l.a])
const w1of = (l: Load) => l.w1
const w2of = (l: Load) => (l.kind === 'udl' ? l.w1 : l.w2)

function solveDense(A: Float64Array, b: Float64Array, n: number): Float64Array | null {
  for (let c = 0; c < n; c++) {
    let p = c, best = Math.abs(A[c * n + c])
    for (let r = c + 1; r < n; r++) { const v = Math.abs(A[r * n + c]); if (v > best) { best = v; p = r } }
    if (best < 1e-300) return null
    if (p !== c) {
      for (let k = 0; k < n; k++) { const t = A[c * n + k]; A[c * n + k] = A[p * n + k]; A[p * n + k] = t }
      const t = b[c]; b[c] = b[p]; b[p] = t
    }
    const d = A[c * n + c]
    for (let r = c + 1; r < n; r++) {
      const f = A[r * n + c] / d
      if (f === 0) continue
      for (let k = c; k < n; k++) A[r * n + k] -= f * A[c * n + k]
      b[r] -= f * b[c]
    }
  }
  const x = new Float64Array(n)
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r]
    for (let k = r + 1; k < n; k++) s -= A[r * n + k] * x[k]
    x[r] = s / A[r * n + r]
  }
  return x
}

export function analyzeBeam(inp: BeamInput, plotPoints = 600): BeamResult {
  const empty: BeamResult = {
    ok: false, reactions: [], x: [], V: [], M: [], y: [],
    maxV: { v: 0, x: 0 }, maxM: { v: 0, x: 0 }, minM: { v: 0, x: 0 }, maxY: { v: 0, x: 0 }, sumForce: 0,
  }
  const { L, EI, supports } = inp
  const loads = inp.loads.filter((l) => isFinite(l.a) && (l.kind === 'point' || l.kind === 'moment' ? isFinite(l.p) : isFinite(l.b) && isFinite(l.w1)))
  if (!(L > 0) || !isFinite(L)) return { ...empty, error: 'Beam length must be greater than zero.' }
  if (!(EI > 0) || !isFinite(EI)) return { ...empty, error: 'E and I must be greater than zero.' }
  if (supports.length === 0) return { ...empty, error: 'Add at least one support.' }
  const pins = supports.filter((s) => s.type === 'pin').length, fixed = supports.some((s) => s.type === 'fixed')
  if (!fixed && pins < 2) return { ...empty, error: 'Beam is a mechanism: use a fixed support or at least two supports.' }
  for (const s of supports) if (s.x < -1e-9 || s.x > L + 1e-9) return { ...empty, error: 'Supports must lie on the beam.' }
  for (const l of loads) {
    for (const e of loadEnds(l)) if (e < -1e-9 || e > L + 1e-9) return { ...empty, error: 'Every load must lie on the beam.' }
    if ((l.kind === 'udl' || l.kind === 'lin') && !(l.b > l.a)) return { ...empty, error: 'A distributed load needs end greater than start.' }
  }

  // mesh
  const bp = new Set<number>([0, L])
  for (const s of supports) bp.add(clamp(s.x, 0, L))
  for (const l of loads) for (const e of loadEnds(l)) bp.add(clamp(e, 0, L))
  const pts = [...bp].sort((a, b) => a - b)
  const nodes: number[] = [pts[0]]
  const per = 160
  for (let i = 1; i < pts.length; i++) {
    const seg = pts[i] - pts[i - 1]
    if (seg < 1e-12) continue
    const k = Math.max(2, Math.ceil((per * seg) / L))
    for (let j = 1; j <= k; j++) nodes.push(pts[i - 1] + (seg * j) / k)
    nodes[nodes.length - 1] = pts[i]
  }
  const nn = nodes.length, nd = 2 * nn
  const idx = (x: number) => { let best = 0; for (let i = 0; i < nn; i++) if (Math.abs(nodes[i] - x) < Math.abs(nodes[best] - x)) best = i; return best }
  const K = new Float64Array(nd * nd)
  const F = new Float64Array(nd) // upward / CCW
  for (let e = 0; e < nn - 1; e++) {
    const l = nodes[e + 1] - nodes[e], c = EI / l ** 3, d = 2 * e
    const k = [
      [12, 6 * l, -12, 6 * l], [6 * l, 4 * l * l, -6 * l, 2 * l * l],
      [-12, -6 * l, 12, -6 * l], [6 * l, 2 * l * l, -6 * l, 4 * l * l],
    ]
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) K[(d + i) * nd + d + j] += c * k[i][j]
    const xm = (nodes[e] + nodes[e + 1]) / 2
    for (const ld of loads) {
      if (ld.kind !== 'udl' && ld.kind !== 'lin') continue
      if (xm < ld.a || xm > ld.b) continue
      const s = (x: number) => w1of(ld) + ((w2of(ld) - w1of(ld)) * (x - ld.a)) / (ld.b - ld.a)
      const q1 = -s(nodes[e]), q2 = -s(nodes[e + 1])
      F[d] += (l * (7 * q1 + 3 * q2)) / 20
      F[d + 1] += (l * l * (3 * q1 + 2 * q2)) / 60
      F[d + 2] += (l * (3 * q1 + 7 * q2)) / 20
      F[d + 3] -= (l * l * (2 * q1 + 3 * q2)) / 60
    }
  }
  for (const ld of loads) {
    if (ld.kind === 'point') F[2 * idx(ld.a)] -= ld.p
    else if (ld.kind === 'moment') F[2 * idx(ld.a) + 1] -= ld.p
  }
  const fixedDof = new Set<number>()
  for (const s of supports) { const i = idx(s.x); fixedDof.add(2 * i); if (s.type === 'fixed') fixedDof.add(2 * i + 1) }
  const free: number[] = []
  for (let i = 0; i < nd; i++) if (!fixedDof.has(i)) free.push(i)
  const nf = free.length
  const A = new Float64Array(nf * nf), b = new Float64Array(nf)
  for (let i = 0; i < nf; i++) { b[i] = F[free[i]]; for (let j = 0; j < nf; j++) A[i * nf + j] = K[free[i] * nd + free[j]] }
  const sol = solveDense(A, b, nf)
  if (!sol) return { ...empty, error: 'Beam is unstable with these supports.' }
  const u = new Float64Array(nd)
  free.forEach((d, i) => { u[d] = sol[i] })

  const reactions: Reaction[] = []
  const seen = new Set<number>()
  for (const s of supports) {
    const i = idx(s.x)
    if (seen.has(i)) continue
    seen.add(i)
    let rf = -F[2 * i], rm = -F[2 * i + 1]
    for (let j = 0; j < nd; j++) { rf += K[2 * i * nd + j] * u[j]; rm += K[(2 * i + 1) * nd + j] * u[j] }
    reactions.push({ x: nodes[i], force: rf, moment: s.type === 'fixed' ? rm : 0 })
  }

  // equilibrium diagrams
  const Vat = (x: number) => {
    let v = 0
    for (const r of reactions) if (r.x <= x) v += r.force
    for (const l of loads) {
      if (l.kind === 'point') { if (l.a <= x) v -= l.p } else if (l.kind === 'udl' || l.kind === 'lin') {
        const t = clamp(x, l.a, l.b) - l.a, k = (w2of(l) - w1of(l)) / (l.b - l.a)
        v -= w1of(l) * t + (k * t * t) / 2
      }
    }
    return v
  }
  const Mat = (x: number) => {
    let m = 0
    for (const r of reactions) if (r.x <= x) m += r.force * (x - r.x) - r.moment
    for (const l of loads) {
      if (l.kind === 'point') { if (l.a <= x) m -= l.p * (x - l.a) } else if (l.kind === 'moment') { if (l.a <= x) m += l.p } else {
        const t = clamp(x, l.a, l.b) - l.a, k = (w2of(l) - w1of(l)) / (l.b - l.a)
        m -= (x - l.a) * (w1of(l) * t + (k * t * t) / 2) - (w1of(l) * t * t) / 2 - (k * t ** 3) / 3
      }
    }
    return m
  }
  const Yat = (x: number) => {
    let e = 0, lo = 0, hi = nn - 2
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (nodes[mid] <= x) lo = mid; else hi = mid - 1 }
    e = lo
    const l = nodes[e + 1] - nodes[e], t = (x - nodes[e]) / l, d = 2 * e
    return (1 - 3 * t * t + 2 * t ** 3) * u[d] + (t - 2 * t * t + t ** 3) * l * u[d + 1] + (3 * t * t - 2 * t ** 3) * u[d + 2] + (-t * t + t ** 3) * l * u[d + 3]
  }

  const eps = 1e-9 * L
  const xs: number[] = [], V: number[] = [], M: number[] = [], y: number[] = []
  const grid = new Set<number>(pts)
  for (let i = 0; i <= plotPoints; i++) grid.add((L * i) / plotPoints)
  const g = [...grid].sort((a, b) => a - b)
  for (const x of g) {
    const sides = pts.includes(x) ? [-1, 1] : [0]
    for (const sd of sides) {
      const xe = clamp(x + sd * eps, 0, L)
      xs.push(x); V.push(Vat(xe)); M.push(Mat(xe)); y.push(Yat(clamp(x, 0, L - 1e-12)))
    }
  }
  const ext = (a: number[], f: (v: number, b: number) => boolean) => { let bi = 0; for (let i = 1; i < a.length; i++) if (f(a[i], a[bi])) bi = i; return { v: a[bi], x: xs[bi] } }
  const absMax = (a: number[]) => { let bi = 0; for (let i = 1; i < a.length; i++) if (Math.abs(a[i]) > Math.abs(a[bi])) bi = i; return { v: a[bi], x: xs[bi] } }
  const maxV = absMax(V), maxY = absMax(y)
  const sumForce = reactions.reduce((s, r) => s + r.force, 0) - loads.reduce((s, l) => {
    if (l.kind === 'point') return s + l.p
    if (l.kind === 'udl' || l.kind === 'lin') return s + ((w1of(l) + w2of(l)) / 2) * (l.b - l.a)
    return s
  }, 0)
  return {
    ok: true, reactions, x: xs, V, M, y,
    maxV, maxM: ext(M, (v, bst) => v > bst), minM: ext(M, (v, bst) => v < bst), maxY, sumForce,
  }
}

function clamp(v: number, lo: number, hi: number) { return Math.min(hi, Math.max(lo, v)) }

export function beamCsv(r: BeamResult, forceUnit: string, lenUnit: string): string {
  const rows = [`x (${lenUnit}),V (${forceUnit}),M (${forceUnit}.${lenUnit}),y (${lenUnit})`]
  for (let i = 0; i < r.x.length; i++) rows.push(`${r.x[i]},${r.V[i]},${r.M[i]},${r.y[i]}`)
  return rows.join('\n')
}

/** Steel/aluminium/timber E in GPa. */
export const MATERIALS = [
  { id: 'steel', name: 'Steel', E: 200 },
  { id: 'alu', name: 'Aluminium', E: 69 },
  { id: 'timber', name: 'Timber', E: 11 },
  { id: 'concrete', name: 'Concrete', E: 30 },
]
/** E in GPa, I in cm^4 -> EI in kN.m^2 */
export const eiKnm2 = (EGPa: number, Icm4: number) => EGPa * Icm4 * 1e-2
