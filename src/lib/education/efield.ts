// Electric field of point charges and charged particles in E/B fields. SI units (m, C, V, T, kg).

export const K = 8.9875517923e9
export const E_CHARGE = 1.602176634e-19
export const M_ELECTRON = 9.1093837015e-31
export const M_PROTON = 1.67262192369e-27

export interface Charge { x: number; y: number; q: number }
const EPS = 1e-6

export function fieldAt(cs: Charge[], x: number, y: number): { ex: number; ey: number } {
  let ex = 0, ey = 0
  for (const c of cs) {
    const dx = x - c.x, dy = y - c.y
    const r2 = Math.max(dx * dx + dy * dy, EPS * EPS)
    const f = (K * c.q) / (r2 * Math.sqrt(r2))
    ex += f * dx; ey += f * dy
  }
  return { ex, ey }
}
export function potentialAt(cs: Charge[], x: number, y: number): number {
  let v = 0
  for (const c of cs) v += (K * c.q) / Math.max(Math.hypot(x - c.x, y - c.y), EPS)
  return v
}

export interface Box { x0: number; x1: number; y0: number; y1: number }
/** Field line from (sx,sy); dir +1 follows E, -1 goes against it. RK4 in arc length. Stops on a charge, outside box, or at weak field. */
export function traceLine(cs: Charge[], sx: number, sy: number, dir: 1 | -1, box: Box, ds: number, maxSteps = 800): [number, number][] {
  const out: [number, number][] = [[sx, sy]]
  const dirAt = (x: number, y: number): [number, number] => {
    const { ex, ey } = fieldAt(cs, x, y)
    const m = Math.hypot(ex, ey)
    return m < 1e-12 ? [0, 0] : [(dir * ex) / m, (dir * ey) / m]
  }
  let x = sx, y = sy
  for (let i = 0; i < maxSteps; i++) {
    const [a1, b1] = dirAt(x, y)
    if (a1 === 0 && b1 === 0) break
    const [a2, b2] = dirAt(x + 0.5 * ds * a1, y + 0.5 * ds * b1)
    const [a3, b3] = dirAt(x + 0.5 * ds * a2, y + 0.5 * ds * b2)
    const [a4, b4] = dirAt(x + ds * a3, y + ds * b3)
    x += (ds / 6) * (a1 + 2 * a2 + 2 * a3 + a4)
    y += (ds / 6) * (b1 + 2 * b2 + 2 * b3 + b4)
    out.push([x, y])
    if (x < box.x0 || x > box.x1 || y < box.y0 || y > box.y1) break
    if (cs.some((c) => Math.hypot(x - c.x, y - c.y) < ds * 0.9)) break
  }
  return out
}

/** Marching squares: line segments [x1,y1,x2,y2] where f(x,y) = level, on an nx by ny cell grid. */
export function contour(f: (x: number, y: number) => number, b: Box, nx: number, ny: number, level: number): number[][] {
  const dx = (b.x1 - b.x0) / nx, dy = (b.y1 - b.y0) / ny
  const vals: number[] = new Array((nx + 1) * (ny + 1))
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) vals[j * (nx + 1) + i] = f(b.x0 + i * dx, b.y0 + j * dy) - level
  const segs: number[][] = []
  const lerp = (a: number, c: number) => a / (a - c)
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const v00 = vals[j * (nx + 1) + i], v10 = vals[j * (nx + 1) + i + 1], v11 = vals[(j + 1) * (nx + 1) + i + 1], v01 = vals[(j + 1) * (nx + 1) + i]
      const x = b.x0 + i * dx, y = b.y0 + j * dy
      const idx = (v00 > 0 ? 1 : 0) | (v10 > 0 ? 2 : 0) | (v11 > 0 ? 4 : 0) | (v01 > 0 ? 8 : 0)
      if (idx === 0 || idx === 15) continue
      const bottom: [number, number] = [x + dx * lerp(v00, v10), y]
      const right: [number, number] = [x + dx, y + dy * lerp(v10, v11)]
      const top: [number, number] = [x + dx * lerp(v01, v11), y + dy]
      const left: [number, number] = [x, y + dy * lerp(v00, v01)]
      const push = (p: [number, number], q: [number, number]) => segs.push([p[0], p[1], q[0], q[1]])
      switch (idx) {
        case 1: case 14: push(left, bottom); break
        case 2: case 13: push(bottom, right); break
        case 3: case 12: push(left, right); break
        case 4: case 11: push(right, top); break
        case 6: case 9: push(bottom, top); break
        case 7: case 8: push(left, top); break
        case 5: case 10: {
          const mid = (v00 + v10 + v11 + v01) / 4
          if ((mid > 0) === (idx === 5)) { push(left, top); push(bottom, right) } else { push(left, bottom); push(right, top) }
        }
      }
    }
  }
  return segs
}

export const PRESETS: Record<string, Charge[]> = {
  dipole: [{ x: -1.5, y: 0, q: 2e-9 }, { x: 1.5, y: 0, q: -2e-9 }],
  quadrupole: [{ x: -1.2, y: 1.2, q: 2e-9 }, { x: 1.2, y: -1.2, q: 2e-9 }, { x: 1.2, y: 1.2, q: -2e-9 }, { x: -1.2, y: -1.2, q: -2e-9 }],
  likes: [{ x: -1.5, y: 0, q: 2e-9 }, { x: 1.5, y: 0, q: 2e-9 }],
  plates: [
    ...Array.from({ length: 9 }, (_, i) => ({ x: -4 + i, y: 1.5, q: 0.6e-9 })),
    ...Array.from({ length: 9 }, (_, i) => ({ x: -4 + i, y: -1.5, q: -0.6e-9 })),
  ],
}

// ---- charged particle in uniform fields ----
export interface Particle { qm: number; speed: number; angleDeg: number; B: number; Ex: number; Ey: number; Ez: number }
export interface Track { t: number[]; x: number[]; y: number[]; z: number[] }

/** B along +z. angle = angle between v and B (90 = circle, <90 = helix). RK4 on a = (q/m)(E + v x B). */
export function trackParticle(p: Particle, duration: number, steps: number): Track {
  const a = (p.angleDeg * Math.PI) / 180
  let vx = p.speed * Math.sin(a), vy = 0, vz = p.speed * Math.cos(a)
  let x = 0, y = 0, z = 0
  const dt = duration / steps
  const acc = (ux: number, uy: number, uz: number): [number, number, number] => [
    p.qm * (p.Ex + uy * p.B), p.qm * (p.Ey - ux * p.B), p.qm * p.Ez + 0 * uz,
  ]
  const tr: Track = { t: [0], x: [0], y: [0], z: [0] }
  for (let i = 0; i < steps; i++) {
    const [a1x, a1y, a1z] = acc(vx, vy, vz)
    const [a2x, a2y, a2z] = acc(vx + 0.5 * dt * a1x, vy + 0.5 * dt * a1y, vz + 0.5 * dt * a1z)
    const [a3x, a3y, a3z] = acc(vx + 0.5 * dt * a2x, vy + 0.5 * dt * a2y, vz + 0.5 * dt * a2z)
    const [a4x, a4y, a4z] = acc(vx + dt * a3x, vy + dt * a3y, vz + dt * a3z)
    x += (dt / 6) * (vx + 2 * (vx + 0.5 * dt * a1x) + 2 * (vx + 0.5 * dt * a2x) + (vx + dt * a3x))
    y += (dt / 6) * (vy + 2 * (vy + 0.5 * dt * a1y) + 2 * (vy + 0.5 * dt * a2y) + (vy + dt * a3y))
    z += (dt / 6) * (vz + 2 * (vz + 0.5 * dt * a1z) + 2 * (vz + 0.5 * dt * a2z) + (vz + dt * a3z))
    vx += (dt / 6) * (a1x + 2 * a2x + 2 * a3x + a4x)
    vy += (dt / 6) * (a1y + 2 * a2y + 2 * a3y + a4y)
    vz += (dt / 6) * (a1z + 2 * a2z + 2 * a3z + a4z)
    tr.t.push((i + 1) * dt); tr.x.push(x); tr.y.push(y); tr.z.push(z)
  }
  return tr
}

/** Analytic values. qm = q/m (C/kg, signed). Radius from the perpendicular speed. Drift = |E x B| / B^2 for E perpendicular to B. */
export function cyclotron(qm: number, speed: number, angleDeg: number, B: number, Ex = 0, Ey = 0) {
  if (!(B > 0) || qm === 0 || !(speed >= 0)) return null
  const a = (angleDeg * Math.PI) / 180
  const vperp = speed * Math.sin(a), vpar = speed * Math.cos(a)
  const w = Math.abs(qm) * B
  const T = (2 * Math.PI) / w
  return { radius: vperp / w, period: T, freq: 1 / T, omega: w, pitch: vpar * T, vperp, vpar, drift: Math.hypot(Ex, Ey) / B }
}
