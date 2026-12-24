import { compileExpr } from './grapher.ts'

export type Method = 'euler' | 'heun' | 'rk4'
export type Rhs = (t: number, y: number[]) => number[]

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

const axpy = (y: number[], k: number[], s: number) => y.map((v, i) => v + s * k[i])

export function step(F: Rhs, t: number, y: number[], h: number, m: Method): number[] {
  const k1 = F(t, y)
  if (m === 'euler') return axpy(y, k1, h)
  if (m === 'heun') {
    const k2 = F(t + h, axpy(y, k1, h))
    return y.map((v, i) => v + (h / 2) * (k1[i] + k2[i]))
  }
  const k2 = F(t + h / 2, axpy(y, k1, h / 2))
  const k3 = F(t + h / 2, axpy(y, k2, h / 2))
  const k4 = F(t + h, axpy(y, k3, h))
  return y.map((v, i) => v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]))
}

export interface Traj { ts: number[]; ys: number[][]; stopped: null | 'blowup' | 'undefined'; stopT: number }

/** Fixed-step integration from t0 to t1 (either direction). Stops when |y| passes `bound` or a value is not finite. */
export function integrate(F: Rhs, t0: number, y0: number[], t1: number, h: number, m: Method = 'rk4', bound = 1e6, maxSteps = 200000): Traj {
  const dir = t1 >= t0 ? 1 : -1
  const hh = Math.abs(h) * dir
  const n = Math.min(maxSteps, Math.max(1, Math.ceil(Math.abs(t1 - t0) / Math.abs(h) - 1e-9)))
  const ts = [t0], ys = [y0]
  let y = y0, t = t0, stopped: Traj['stopped'] = null
  for (let i = 1; i <= n; i++) {
    const hi = i === n ? t1 - t : hh
    const ny = step(F, t, y, hi, m)
    t = i === n ? t1 : t0 + i * hh
    if (ny.some((v) => !isFinite(v))) { stopped = 'undefined'; break }
    if (ny.some((v) => Math.abs(v) > bound)) { stopped = 'blowup'; ts.push(t); ys.push(ny); break }
    y = ny; ts.push(t); ys.push(y)
  }
  return { ts, ys, stopped, stopT: ts[ts.length - 1] }
}

export type Built<T> = { ok: true; v: T } | { ok: false; error: string }

/** y' = f(x, y) as a one-component system with t = x. */
export function scalarRhs(src: string): Built<Rhs> {
  const c = compileExpr(src, ['x', 'y'])
  return c.ok ? { ok: true, v: (t, y) => [c.f(t, y[0])] } : { ok: false, error: c.error }
}

/** dx/dt = fx(x, y, t), dy/dt = fy(x, y, t). */
export function systemRhs(sx: string, sy: string): Built<Rhs> {
  const a = compileExpr(sx, ['x', 'y', 't']), b = compileExpr(sy, ['x', 'y', 't'])
  if (!a.ok) return { ok: false, error: 'dx/dt: ' + a.error }
  if (!b.ok) return { ok: false, error: 'dy/dt: ' + b.error }
  return { ok: true, v: (t, y) => [a.f(y[0], y[1], t), b.f(y[0], y[1], t)] }
}

/** Zero level set of g on a grid (marching squares). Returns segments [x1,y1,x2,y2]. */
export function zeroContour(g: (x: number, y: number) => number, x0: number, x1: number, y0: number, y1: number, nx: number, ny: number): number[][] {
  const out: number[][] = []
  const dx = (x1 - x0) / nx, dy = (y1 - y0) / ny
  const vals: number[][] = []
  for (let j = 0; j <= ny; j++) { const row: number[] = []; for (let i = 0; i <= nx; i++) row.push(g(x0 + i * dx, y0 + j * dy)); vals.push(row) }
  const cross = (xa: number, ya: number, va: number, xb: number, yb: number, vb: number): [number, number] | null =>
    isFinite(va) && isFinite(vb) && va * vb < 0 ? [xa + ((xb - xa) * va) / (va - vb), ya + ((yb - ya) * va) / (va - vb)] : null
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const xa = x0 + i * dx, ya = y0 + j * dy
    const v00 = vals[j][i], v10 = vals[j][i + 1], v11 = vals[j + 1][i + 1], v01 = vals[j + 1][i]
    const pts = [cross(xa, ya, v00, xa + dx, ya, v10), cross(xa + dx, ya, v10, xa + dx, ya + dy, v11), cross(xa + dx, ya + dy, v11, xa, ya + dy, v01), cross(xa, ya + dy, v01, xa, ya, v00)].filter((p): p is [number, number] => p !== null)
    if (pts.length === 2) out.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]])
    else if (pts.length === 4) out.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]], [pts[2][0], pts[2][1], pts[3][0], pts[3][1]])
  }
  return out
}

/** Energy-like drift of a conserved quantity along a trajectory. */
export const maxDrift = (ys: number[][], E: (y: number[]) => number) => {
  const e0 = E(ys[0])
  return ys.reduce((m, y) => Math.max(m, Math.abs(E(y) - e0)), 0)
}
