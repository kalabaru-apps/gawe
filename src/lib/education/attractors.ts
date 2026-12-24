export type V3 = [number, number, number]
export interface Param { key: string; label: string; min: number; max: number; step: number; def: number }
export interface Sys {
  id: string; name: string
  /** fixed integration step */
  dt: number
  params: Param[]
  start: V3
  /** centre and radius for auto-fit */
  center: V3; radius: number
  equations: string[]
  f: (s: V3, p: Record<string, number>) => V3
}

export const SYSTEMS: Sys[] = [
  {
    id: 'lorenz', dt: 0.005, name: 'Lorenz', start: [1, 1, 1], center: [0, 0, 25], radius: 32,
    params: [
      { key: 'sigma', label: 'sigma', min: 0, max: 20, step: 0.1, def: 10 },
      { key: 'rho', label: 'rho', min: 0, max: 60, step: 0.1, def: 28 },
      { key: 'beta', label: 'beta', min: 0, max: 8, step: 0.01, def: 8 / 3 },
    ],
    equations: ['dx/dt = sigma (y - x)', 'dy/dt = x (rho - z) - y', 'dz/dt = x y - beta z'],
    f: ([x, y, z], p) => [p.sigma * (y - x), x * (p.rho - z) - y, x * y - p.beta * z],
  },
  {
    id: 'rossler', dt: 0.02, name: 'Rossler', start: [0.1, 0, 0], center: [0, 0, 10], radius: 16,
    params: [
      { key: 'a', label: 'a', min: 0, max: 0.5, step: 0.005, def: 0.2 },
      { key: 'b', label: 'b', min: 0, max: 2, step: 0.005, def: 0.2 },
      { key: 'c', label: 'c', min: 1, max: 14, step: 0.05, def: 5.7 },
    ],
    equations: ['dx/dt = -y - z', 'dy/dt = x + a y', 'dz/dt = b + z (x - c)'],
    f: ([x, y, z], p) => [-y - z, x + p.a * y, p.b + z * (x - p.c)],
  },
  {
    id: 'aizawa', dt: 0.01, name: 'Aizawa', start: [0.1, 0, 0], center: [0, 0, 0], radius: 1.8,
    params: [
      { key: 'a', label: 'a', min: 0, max: 2, step: 0.01, def: 0.95 },
      { key: 'b', label: 'b', min: 0, max: 2, step: 0.01, def: 0.7 },
      { key: 'c', label: 'c', min: 0, max: 2, step: 0.01, def: 0.6 },
      { key: 'd', label: 'd', min: 0, max: 6, step: 0.05, def: 3.5 },
      { key: 'e', label: 'e', min: 0, max: 1, step: 0.01, def: 0.25 },
      { key: 'f', label: 'f', min: 0, max: 1, step: 0.01, def: 0.1 },
    ],
    equations: ['dx/dt = (z - b) x - d y', 'dy/dt = d x + (z - b) y', 'dz/dt = c + a z - z^3/3 - (x^2 + y^2)(1 + e z) + f z x^3'],
    f: ([x, y, z], p) => [(z - p.b) * x - p.d * y, p.d * x + (z - p.b) * y, p.c + p.a * z - (z * z * z) / 3 - (x * x + y * y) * (1 + p.e * z) + p.f * z * x * x * x],
  },
  {
    id: 'thomas', dt: 0.05, name: 'Thomas', start: [1.1, 1.1, -0.01], center: [0, 0, 0], radius: 4.5,
    params: [{ key: 'b', label: 'b (damping)', min: 0.1, max: 0.4, step: 0.001, def: 0.208186 }],
    equations: ['dx/dt = sin(y) - b x', 'dy/dt = sin(z) - b y', 'dz/dt = sin(x) - b z'],
    f: ([x, y, z], p) => [Math.sin(y) - p.b * x, Math.sin(z) - p.b * y, Math.sin(x) - p.b * z],
  },
  {
    id: 'halvorsen', dt: 0.005, name: 'Halvorsen', start: [-1.48, -1.51, 2.04], center: [0, 0, 0], radius: 9,
    params: [{ key: 'a', label: 'a', min: 1, max: 2.5, step: 0.01, def: 1.89 }],
    equations: ['dx/dt = -a x - 4 y - 4 z - y^2', 'dy/dt = -a y - 4 z - 4 x - z^2', 'dz/dt = -a z - 4 x - 4 y - x^2'],
    f: ([x, y, z], p) => [-p.a * x - 4 * y - 4 * z - y * y, -p.a * y - 4 * z - 4 * x - z * z, -p.a * z - 4 * x - 4 * y - x * x],
  },
  {
    id: 'chen', dt: 0.002, name: 'Chen', start: [-3, 2, 20], center: [0, 0, 25], radius: 40,
    params: [
      { key: 'a', label: 'a', min: 10, max: 50, step: 0.5, def: 35 },
      { key: 'b', label: 'b', min: 1, max: 8, step: 0.05, def: 3 },
      { key: 'c', label: 'c', min: 10, max: 40, step: 0.5, def: 28 },
    ],
    equations: ['dx/dt = a (y - x)', 'dy/dt = (c - a) x - x z + c y', 'dz/dt = x y - b z'],
    f: ([x, y, z], p) => [p.a * (y - x), (p.c - p.a) * x - x * z + p.c * y, x * y - p.b * z],
  },
]

export const defaults = (s: Sys) => Object.fromEntries(s.params.map((q) => [q.key, q.def])) as Record<string, number>

export function rk4(s: Sys, p: Record<string, number>, v: V3, dt: number): V3 {
  const add = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
  const k1 = s.f(v, p)
  const k2 = s.f(add(v, k1, dt / 2), p)
  const k3 = s.f(add(v, k2, dt / 2), p)
  const k4 = s.f(add(v, k3, dt), p)
  return [0, 1, 2].map((i) => v[i] + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])) as V3
}

export function integrate(s: Sys, p: Record<string, number>, start: V3, t: number, dt: number): V3 {
  let v = start
  const n = Math.round(t / dt)
  for (let i = 0; i < n; i++) v = rk4(s, p, v, dt)
  return v
}

export const dist3 = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** Fixed view presets as [yaw, pitch] in radians. Each shows two axes: horizontal then vertical. */
export const VIEW_PRESETS: { id: string; label: string; yaw: number; pitch: number }[] = [
  { id: 'xy', label: 'XY plane', yaw: 0, pitch: 0 },
  { id: 'xz', label: 'XZ plane', yaw: 0, pitch: -Math.PI / 2 },
  { id: 'zy', label: 'ZY plane', yaw: Math.PI / 2, pitch: 0 },
]
