// N-body gravity (leapfrog) and N-link pendulum (RK4). Simulation units unless noted.

export interface Body { x: number; y: number; vx: number; vy: number; m: number }
export const cloneBodies = (b: Body[]): Body[] => b.map((x) => ({ ...x }))

function accel(bs: Body[], G: number, eps: number): { ax: number[]; ay: number[] } {
  const n = bs.length
  const ax = new Array<number>(n).fill(0), ay = new Array<number>(n).fill(0)
  const e2 = eps * eps
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dx = bs[j].x - bs[i].x, dy = bs[j].y - bs[i].y
      const r2 = dx * dx + dy * dy + e2
      const inv = G / (r2 * Math.sqrt(r2))
      ax[i] += inv * bs[j].m * dx; ay[i] += inv * bs[j].m * dy
      ax[j] -= inv * bs[i].m * dx; ay[j] -= inv * bs[i].m * dy
    }
  }
  return { ax, ay }
}
/** Kick-drift-kick leapfrog (symplectic, 2nd order). Mutates bodies. */
export function leapfrog(bs: Body[], dt: number, G = 1, eps = 0) {
  let a = accel(bs, G, eps)
  for (let i = 0; i < bs.length; i++) { bs[i].vx += 0.5 * dt * a.ax[i]; bs[i].vy += 0.5 * dt * a.ay[i]; bs[i].x += dt * bs[i].vx; bs[i].y += dt * bs[i].vy }
  a = accel(bs, G, eps)
  for (let i = 0; i < bs.length; i++) { bs[i].vx += 0.5 * dt * a.ax[i]; bs[i].vy += 0.5 * dt * a.ay[i] }
}
export function energy(bs: Body[], G = 1, eps = 0): number {
  let e = 0
  for (let i = 0; i < bs.length; i++) {
    e += 0.5 * bs[i].m * (bs[i].vx ** 2 + bs[i].vy ** 2)
    for (let j = i + 1; j < bs.length; j++) e -= (G * bs[i].m * bs[j].m) / Math.sqrt((bs[i].x - bs[j].x) ** 2 + (bs[i].y - bs[j].y) ** 2 + eps * eps)
  }
  return e
}
export const angularMomentum = (bs: Body[]) => bs.reduce((s, b) => s + b.m * (b.x * b.vy - b.y * b.vx), 0)
export const momentum = (bs: Body[]): [number, number] => [bs.reduce((s, b) => s + b.m * b.vx, 0), bs.reduce((s, b) => s + b.m * b.vy, 0)]
export const centreOfMass = (bs: Body[]): [number, number] => {
  const M = bs.reduce((s, b) => s + b.m, 0) || 1
  return [bs.reduce((s, b) => s + b.m * b.x, 0) / M, bs.reduce((s, b) => s + b.m * b.y, 0) / M]
}
/** Display radius (simulation units) from mass; bodies closer than the sum of radii merge. */
export const bodyRadius = (m: number) => 0.03 * Math.cbrt(Math.max(m, 1e-12))
/** Merge overlapping bodies, conserving mass and momentum. Returns new array (same array if nothing merged). */
export function mergeCollisions(bs: Body[]): Body[] {
  const out = cloneBodies(bs)
  let changed = true
  while (changed) {
    changed = false
    outer: for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        if (Math.hypot(out[i].x - out[j].x, out[i].y - out[j].y) < bodyRadius(out[i].m) + bodyRadius(out[j].m)) {
          const a = out[i], b = out[j], m = a.m + b.m
          out[i] = { m, x: (a.m * a.x + b.m * b.x) / m, y: (a.m * a.y + b.m * b.y) / m, vx: (a.m * a.vx + b.m * b.vx) / m, vy: (a.m * a.vy + b.m * b.vy) / m }
          out.splice(j, 1); changed = true; break outer
        }
      }
    }
  }
  return out.length === bs.length ? bs : out
}

export const FIGURE8_PERIOD = 6.32591398
export const PRESETS: Record<string, { name: string; bodies: Body[]; G: number; dt: number }> = {
  figure8: {
    name: 'Figure-8 three-body', G: 1, dt: 0.002,
    bodies: [
      { x: -0.97000436, y: 0.24308753, vx: 0.466203685, vy: 0.43236573, m: 1 },
      { x: 0.97000436, y: -0.24308753, vx: 0.466203685, vy: 0.43236573, m: 1 },
      { x: 0, y: 0, vx: -0.93240737, vy: -0.86473146, m: 1 },
    ],
  },
  sunearth: {
    name: 'Sun, Earth, Moon (not to scale)', G: 1, dt: 0.002,
    bodies: [
      { x: 0, y: 0, vx: 0, vy: 0, m: 1000 },
      { x: 4, y: 0, vx: 0, vy: Math.sqrt(1000 / 4), m: 1 },
      { x: 4.15, y: 0, vx: 0, vy: Math.sqrt(1000 / 4) + Math.sqrt(1 / 0.15), m: 0.01 },
    ],
  },
  binary: {
    name: 'Binary star with planet', G: 1, dt: 0.002,
    bodies: [
      { x: -0.5, y: 0, vx: 0, vy: -Math.SQRT1_2, m: 1 },
      { x: 0.5, y: 0, vx: 0, vy: Math.SQRT1_2, m: 1 },
      { x: 5, y: 0, vx: 0, vy: Math.sqrt(2 / 5), m: 0.001 },
    ],
  },
  slingshot: {
    name: 'Gravity slingshot', G: 1, dt: 0.002,
    bodies: [
      { x: 0, y: 0, vx: 0, vy: 0, m: 300 },
      { x: -6, y: -3, vx: 10, vy: 3, m: 0.2 },
    ],
  },
}

// ---- N-link pendulum ----
export interface Pend { th: number[]; w: number[]; m: number[]; l: number[]; g: number }
function solve(A: number[][], b: number[]): number[] {
  const n = b.length
  const M = A.map((r, i) => [...r, b[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    ;[M[c], M[p]] = [M[p], M[c]]
    for (let r = c + 1; r < n; r++) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k] }
  }
  const x = new Array<number>(n).fill(0)
  for (let r = n - 1; r >= 0; r--) { let s = M[r][n]; for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k]; x[r] = s / M[r][r] }
  return x
}
const tailMass = (m: number[], i: number, j: number) => { let s = 0; for (let k = Math.max(i, j); k < m.length; k++) s += m[k]; return s }
/** Angular accelerations of an N-link point-mass pendulum (angles from straight down). */
export function pendAccel(th: number[], w: number[], m: number[], l: number[], g: number): number[] {
  const n = th.length
  const A = Array.from({ length: n }, () => new Array<number>(n).fill(0))
  const b = new Array<number>(n).fill(0)
  for (let i = 0; i < n; i++) {
    let r = -g * l[i] * tailMass(m, i, i) * Math.sin(th[i])
    for (let j = 0; j < n; j++) {
      const M = tailMass(m, i, j), d = th[i] - th[j]
      A[i][j] = M * l[i] * l[j] * Math.cos(d)
      r -= M * l[i] * l[j] * Math.sin(d) * w[j] * w[j]
    }
    b[i] = r
  }
  return solve(A, b)
}
export function pendStep(s: Pend, h: number) {
  const n = s.th.length
  const f = (th: number[], w: number[]) => ({ dth: w, dw: pendAccel(th, w, s.m, s.l, s.g) })
  const add = (a: number[], k: number[], c: number) => a.map((v, i) => v + c * k[i])
  const k1 = f(s.th, s.w)
  const k2 = f(add(s.th, k1.dth, h / 2), add(s.w, k1.dw, h / 2))
  const k3 = f(add(s.th, k2.dth, h / 2), add(s.w, k2.dw, h / 2))
  const k4 = f(add(s.th, k3.dth, h), add(s.w, k3.dw, h))
  for (let i = 0; i < n; i++) {
    s.th[i] += (h / 6) * (k1.dth[i] + 2 * k2.dth[i] + 2 * k3.dth[i] + k4.dth[i])
    s.w[i] += (h / 6) * (k1.dw[i] + 2 * k2.dw[i] + 2 * k3.dw[i] + k4.dw[i])
  }
}
export function pendEnergy(s: Pend): number {
  const n = s.th.length
  let T = 0, V = 0
  for (let i = 0; i < n; i++) {
    V -= s.g * s.l[i] * tailMass(s.m, i, i) * Math.cos(s.th[i])
    for (let j = 0; j < n; j++) T += 0.5 * tailMass(s.m, i, j) * s.l[i] * s.l[j] * Math.cos(s.th[i] - s.th[j]) * s.w[i] * s.w[j]
  }
  return T + V
}
/** Bob positions (x right, y up) with pivot at the origin. */
export function pendPositions(s: Pend): [number, number][] {
  let x = 0, y = 0
  return s.th.map((t, i) => { x += s.l[i] * Math.sin(t); y -= s.l[i] * Math.cos(t); return [x, y] as [number, number] })
}
