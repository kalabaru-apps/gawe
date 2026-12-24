// Population dynamics: growth laws, Lotka-Volterra predator-prey and competition (RK4), seeded Meadow grid.

export const expAt = (N0: number, r: number, t: number) => N0 * Math.exp(r * t)
export const logisticAt = (N0: number, r: number, K: number, t: number) => K / (1 + ((K - N0) / N0) * Math.exp(-r * t))
export const doublingTime = (r: number) => (r > 0 ? Math.LN2 / r : Infinity)
/** Time for logistic growth to reach target (NaN when unreachable). */
export function timeToLogistic(N0: number, r: number, K: number, target: number): number {
  if (!(N0 > 0) || !(r > 0) || !(target > 0) || target >= K || target <= 0) return NaN
  const v = (target * (K - N0)) / (N0 * (K - target))
  return v > 0 ? Math.log(v) / r : NaN
}

export function rk4(f: (t: number, y: number[]) => number[], y: number[], t: number, h: number): number[] {
  const add = (a: number[], b: number[], c: number) => a.map((x, i) => x + c * b[i])
  const k1 = f(t, y), k2 = f(t + h / 2, add(y, k1, h / 2)), k3 = f(t + h / 2, add(y, k2, h / 2)), k4 = f(t + h, add(y, k3, h))
  return y.map((x, i) => x + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]))
}

export interface LV { alpha: number; beta: number; delta: number; gamma: number }
export const lvEquilibrium = (p: LV) => ({ x: p.gamma / p.delta, y: p.alpha / p.beta })
export const lvInvariant = (p: LV, x: number, y: number) => p.delta * x - p.gamma * Math.log(x) + p.beta * y - p.alpha * Math.log(y)
export const lvPeriod = (p: LV) => (2 * Math.PI) / Math.sqrt(p.alpha * p.gamma)
export function lvSimulate(p: LV, x0: number, y0: number, T: number, h = 0.005, every = 1) {
  const f = (_t: number, v: number[]) => [p.alpha * v[0] - p.beta * v[0] * v[1], p.delta * v[0] * v[1] - p.gamma * v[1]]
  const n = Math.max(1, Math.round(T / h))
  const t: number[] = [0], x: number[] = [x0], y: number[] = [y0]
  let v = [x0, y0]
  for (let i = 1; i <= n; i++) {
    v = rk4(f, v, (i - 1) * h, h)
    if (i % every === 0 || i === n) { t.push(i * h); x.push(v[0]); y.push(v[1]) }
  }
  return { t, x, y }
}

export interface Comp { r1: number; r2: number; K1: number; K2: number; a12: number; a21: number }
export type CompOutcome = 'coexist' | 'species1' | 'species2' | 'bistable'
export function classifyCompetition(p: Comp): CompOutcome {
  const inv1 = p.K1 > p.a12 * p.K2, inv2 = p.K2 > p.a21 * p.K1
  if (inv1 && inv2) return 'coexist'
  if (inv1) return 'species1'
  if (inv2) return 'species2'
  return 'bistable'
}
export function compEquilibrium(p: Comp) {
  const d = 1 - p.a12 * p.a21
  if (Math.abs(d) < 1e-12) return null
  const n1 = (p.K1 - p.a12 * p.K2) / d, n2 = (p.K2 - p.a21 * p.K1) / d
  return n1 > 0 && n2 > 0 ? { n1, n2 } : null
}
export function compSimulate(p: Comp, n1: number, n2: number, T: number, h = 0.05) {
  const f = (_t: number, v: number[]) => [
    p.r1 * v[0] * (1 - (v[0] + p.a12 * v[1]) / p.K1),
    p.r2 * v[1] * (1 - (v[1] + p.a21 * v[0]) / p.K2),
  ]
  const n = Math.max(1, Math.round(T / h))
  const t = [0], a = [n1], b = [n2]
  let v = [n1, n2]
  for (let i = 1; i <= n; i++) { v = rk4(f, v, (i - 1) * h, h); t.push(i * h); a.push(v[0]); b.push(v[1]) }
  return { t, n1: a, n2: b }
}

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

// ---- Meadow: grass, rabbits, foxes on a grid
export interface Meadow {
  w: number; h: number; grass: Uint8Array; animal: Uint8Array; energy: Uint8Array
  rng: () => number; step: number
  regrow: number; rabbitBirth: number; foxBirth: number
}
export const NONE = 0, RABBIT = 1, FOX = 2
export function newMeadow(w: number, h: number, seed: number, rabbits = 0.08, foxes = 0.02): Meadow {
  const rng = mulberry32(seed)
  const m: Meadow = { w, h, grass: new Uint8Array(w * h), animal: new Uint8Array(w * h), energy: new Uint8Array(w * h), rng, step: 0, regrow: 0.08, rabbitBirth: 14, foxBirth: 22 }
  for (let i = 0; i < w * h; i++) {
    m.grass[i] = rng() < 0.6 ? 1 : 0
    const r = rng()
    if (r < rabbits) { m.animal[i] = RABBIT; m.energy[i] = 6 + Math.floor(rng() * 6) } else if (r < rabbits + foxes) { m.animal[i] = FOX; m.energy[i] = 14 + Math.floor(rng() * 8) }
  }
  return m
}
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]
export function stepMeadow(m: Meadow) {
  const { w, h, grass, animal, energy, rng } = m
  const moved = new Uint8Array(w * h)
  const order = new Uint32Array(w * h)
  for (let i = 0; i < order.length; i++) order[i] = i
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = order[i]; order[i] = order[j]; order[j] = t }
  for (const i of order) {
    const a = animal[i]
    if (a === NONE || moved[i]) continue
    const x = i % w, y = (i - x) / w
    const d = DIRS[Math.floor(rng() * 4)]
    const nx = x + d[0], ny = y + d[1]
    let e = energy[i] - 1
    let pos = i
    if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
      const j = ny * w + nx
      if (animal[j] === NONE) { pos = j; animal[j] = a; animal[i] = NONE; energy[i] = 0 } else if (a === FOX && animal[j] === RABBIT) {
        pos = j; e += 12; animal[i] = NONE; energy[i] = 0; animal[j] = FOX
      }
    }
    moved[pos] = 1
    if (a === RABBIT && grass[pos]) { grass[pos] = 0; e += 4 }
    if (e <= 0) { animal[pos] = NONE; energy[pos] = 0; continue }
    const birth = a === RABBIT ? m.rabbitBirth : m.foxBirth
    if (e >= birth) {
      const d2 = DIRS[Math.floor(rng() * 4)]
      const bx = (pos % w) + d2[0], by = Math.floor(pos / w) + d2[1]
      if (bx >= 0 && bx < w && by >= 0 && by < h && animal[by * w + bx] === NONE) {
        const b = by * w + bx
        animal[b] = a; energy[b] = e >> 1; moved[b] = 1; e -= e >> 1
      }
    }
    energy[pos] = Math.min(255, e)
  }
  const g2 = grass.slice()
  for (let i = 0; i < w * h; i++) {
    if (grass[i]) continue
    const x = i % w, y = (i - x) / w
    let n = 0
    for (const d of DIRS) { const nx = x + d[0], ny = y + d[1]; if (nx >= 0 && nx < w && ny >= 0 && ny < h && grass[ny * w + nx]) n++ }
    if (rng() < m.regrow * (n / 4) + 0.001) g2[i] = 1
  }
  grass.set(g2)
  m.step++
}
export const rainMeadow = (m: Meadow) => { for (let i = 0; i < m.grass.length; i++) if (!m.grass[i] && m.rng() < 0.5) m.grass[i] = 1 }
export function fireMeadow(m: Meadow) {
  const cx = Math.floor(m.rng() * m.w), cy = Math.floor(m.rng() * m.h), r = Math.max(3, Math.floor(Math.min(m.w, m.h) / 5))
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) { const i = y * m.w + x; m.grass[i] = 0; m.animal[i] = NONE; m.energy[i] = 0 }
}
export function countMeadow(m: Meadow) {
  let g = 0, r = 0, f = 0
  for (let i = 0; i < m.grass.length; i++) { g += m.grass[i]; if (m.animal[i] === RABBIT) r++; else if (m.animal[i] === FOX) f++ }
  return { grass: g, rabbits: r, foxes: f }
}

/** Advance one step with the given regrowth rate and append the counts to hist (capped). */
export function advanceMeadow(m: Meadow, regrow: number, hist: number[][], cap = 500) {
  m.regrow = regrow
  stepMeadow(m)
  const c = countMeadow(m)
  hist.push([c.grass, c.rabbits, c.foxes])
  if (hist.length > cap) hist.shift()
}
