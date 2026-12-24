// Compartmental epidemic models (RK4) and a seeded stochastic grid. Time unit: days.

export type ModelKind = 'SIR' | 'SIRS' | 'SEIR' | 'SEIRD'
export interface Intervention { start: number; end: number; strength: number } // strength 0..1 cuts transmission
export interface EpiParams {
  model: ModelKind
  R0: number
  infectiousDays: number // 1/gamma
  incubationDays: number // 1/sigma (SEIR, SEIRD)
  fatality: number // fraction of infected who die (SEIRD)
  immunityDays: number // SIRS: mean immunity duration; 0 = lasting
  vaccRate: number // fraction of susceptibles vaccinated per day
  coverage: number // fraction vaccinated before day 0
  efficacy: number // 0..1
  N: number
  I0: number
  interventions: Intervention[]
  days: number
}
export interface Series { t: number[]; S: number[]; E: number[]; I: number[]; R: number[]; D: number[]; Re: number[]; C: number[] }

export const clamp01 = (v: number) => Math.min(1, Math.max(0, isFinite(v) ? v : 0))

export function simulate(p: EpiParams, dt = 0.1): Series {
  const hasE = p.model === 'SEIR' || p.model === 'SEIRD'
  const gamma = 1 / Math.max(1e-6, p.infectiousDays)
  const sigma = 1 / Math.max(1e-6, p.incubationDays)
  const mu = p.model === 'SEIRD' ? clamp01(p.fatality) : 0
  const w = p.model === 'SIRS' && p.immunityDays > 0 ? 1 / p.immunityDays : 0
  const eff = clamp01(p.efficacy)
  const vr = Math.max(0, p.vaccRate) * eff
  const beta0 = p.R0 * gamma
  const N = p.N
  const protectedFrac = clamp01(p.coverage) * eff
  const I0 = Math.min(Math.max(p.I0, 0), N)
  const Sinit = Math.max(0, (N - I0) * (1 - protectedFrac))
  let y = [Sinit, 0, 0, N - I0 - Sinit, 0, 0]
  if (hasE) y[1] = I0; else y[2] = I0
  if (hasE) { y[2] = 0 }
  const scale = (t: number) => {
    let s = 1
    for (const iv of p.interventions) if (t >= iv.start && t < iv.end) s *= 1 - clamp01(iv.strength)
    return s
  }
  const f = (t: number, v: number[]) => {
    const [S, E, I, R] = v
    const inf = beta0 * scale(t) * S * I / N
    const dS = -inf - vr * S + w * R
    const dE = hasE ? inf - sigma * E : 0
    const dI = (hasE ? sigma * E : inf) - gamma * I
    const dR = gamma * (1 - mu) * I + vr * S - w * R
    const dD = gamma * mu * I
    return [dS, dE, dI, dR, dD, inf]
  }
  const out: Series = { t: [], S: [], E: [], I: [], R: [], D: [], Re: [], C: [] }
  const push = (t: number, v: number[]) => {
    out.t.push(t); out.S.push(v[0]); out.E.push(v[1]); out.I.push(v[2]); out.R.push(v[3]); out.D.push(v[4]); out.C.push(v[5] + I0)
    out.Re.push(p.R0 * scale(t) * v[0] / N)
  }
  const steps = Math.max(1, Math.round(p.days / dt))
  push(0, y)
  for (let k = 0; k < steps; k++) {
    const t = k * dt
    const add = (a: number[], b: number[], c: number) => a.map((x, i) => x + c * b[i])
    const k1 = f(t, y), k2 = f(t + dt / 2, add(y, k1, dt / 2)), k3 = f(t + dt / 2, add(y, k2, dt / 2)), k4 = f(t + dt, add(y, k3, dt))
    y = y.map((x, i) => x + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]))
    push((k + 1) * dt, y)
  }
  return out
}

export function summary(s: Series, p: EpiParams) {
  let pi = 0
  for (let i = 1; i < s.I.length; i++) if (s.I[i] + s.E[i] * 0 > s.I[pi]) pi = i
  const last = s.I.length - 1
  const attack = s.C[last] / p.N
  return { peakI: s.I[pi], peakT: s.t[pi], finalAttack: attack, deaths: s.D[last], herd: p.R0 > 1 ? 1 - 1 / p.R0 : 0 }
}

/** Final attack rate z solving z = 1 - exp(-R0 z). */
export function finalSize(R0: number): number {
  if (!(R0 > 1)) return 0
  let z = 0.9
  for (let i = 0; i < 200; i++) { const n = 1 - Math.exp(-R0 * z); if (Math.abs(n - z) < 1e-15) break; z = n }
  return z
}
/** Peak infected for SIR with S0 = N, from the first integral. */
export const peakSIR = (R0: number, N: number) => (R0 > 1 ? N * (1 - (1 + Math.log(R0)) / R0) : 0)

export function seriesCsv(s: Series, every = 10): string {
  const rows = ['day,S,E,I,R,D,Re']
  for (let i = 0; i < s.t.length; i += every) rows.push([s.t[i].toFixed(2), s.S[i], s.E[i], s.I[i], s.R[i], s.D[i], s.Re[i]].join(','))
  return rows.join('\n')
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

// ---- spatial grid. cell states
export const CELL = { S: 0, I: 1, R: 2, V: 3, Q: 4 } as const
export interface Grid {
  w: number; h: number; cell: Uint8Array; age: Uint16Array; rng: () => number
  radius: number; pInfect: number; recover: number; quarantine: boolean; qRate: number; day: number
}
export function newGrid(w: number, h: number, seed: number, seeds = 5, vacc = 0): Grid {
  const rng = mulberry32(seed)
  const g: Grid = { w, h, cell: new Uint8Array(w * h), age: new Uint16Array(w * h), rng, radius: 1, pInfect: 0.1, recover: 10, quarantine: false, qRate: 0.1, day: 0 }
  for (let i = 0; i < g.cell.length; i++) if (rng() < vacc) g.cell[i] = CELL.V
  for (let k = 0; k < seeds; k++) g.cell[Math.floor(rng() * w * h)] = CELL.I
  return g
}
export function stepGrid(g: Grid) {
  const { w, h, cell, age, rng, radius } = g
  const newly: number[] = []
  for (let i = 0; i < cell.length; i++) {
    if (cell[i] !== CELL.I && cell[i] !== CELL.Q) continue
    age[i]++
    if (cell[i] === CELL.I) {
      const x = i % w, y = (i - x) / w
      for (let dy = -radius; dy <= radius; dy++) {
        const yy = y + dy
        if (yy < 0 || yy >= h) continue
        for (let dx = -radius; dx <= radius; dx++) {
          const xx = x + dx
          if ((dx === 0 && dy === 0) || xx < 0 || xx >= w) continue
          const j = yy * w + xx
          if (cell[j] === CELL.S && rng() < g.pInfect) newly.push(j)
        }
      }
      if (g.quarantine && rng() < g.qRate) cell[i] = CELL.Q
    }
    if (age[i] >= g.recover) { cell[i] = CELL.R; age[i] = 0 }
  }
  for (const j of newly) if (cell[j] === CELL.S) { cell[j] = CELL.I; age[j] = 0 }
  g.day++
}
export function countGrid(g: Grid) {
  const c = [0, 0, 0, 0, 0]
  for (let i = 0; i < g.cell.length; i++) c[g.cell[i]]++
  return { S: c[0], I: c[1], R: c[2], V: c[3], Q: c[4] }
}

/** Vaccinate healthy cells inside a round brush. */
export function brushVaccinate(g: Grid, cx: number, cy: number, r: number) {
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = cx + dx, y = cy + dy
    if (dx * dx + dy * dy > r * r || x < 0 || y < 0 || x >= g.w || y >= g.h) continue
    if (g.cell[y * g.w + x] === CELL.S) g.cell[y * g.w + x] = CELL.V
  }
}
export function vaccinateRandom(g: Grid, f: number) {
  for (let i = 0; i < g.cell.length; i++) if (g.cell[i] === CELL.S && g.rng() < f) g.cell[i] = CELL.V
}
