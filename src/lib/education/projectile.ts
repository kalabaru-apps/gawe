// Projectile, SUVAT, free fall, incline. SI units (m, s, kg, m/s).

export const GRAVITY = { earth: 9.80665, moon: 1.62, mars: 3.71 }
const rad = (d: number) => (d * Math.PI) / 180

export interface Ideal { range: number; apex: number; apexX: number; time: number; timeApex: number; speed: number; angle: number }
export function ideal(v0: number, angleDeg: number, h0: number, g: number): Ideal | null {
  if (!(g > 0) || !Number.isFinite(v0 + angleDeg + h0) || h0 < 0 || v0 < 0) return null
  const vx = v0 * Math.cos(rad(angleDeg)), vy = v0 * Math.sin(rad(angleDeg))
  const time = (vy + Math.sqrt(vy * vy + 2 * g * h0)) / g
  const timeApex = vy > 0 ? vy / g : 0
  const vyEnd = vy - g * time
  return {
    range: vx * time, apex: h0 + (vy > 0 ? (vy * vy) / (2 * g) : 0), apexX: vx * timeApex, time, timeApex,
    speed: Math.hypot(vx, vyEnd), angle: (Math.atan2(-vyEnd, Math.abs(vx)) * 180) / Math.PI,
  }
}

export interface Pt { t: number; x: number; y: number; vx: number; vy: number }
export interface DragParams { v0: number; angle: number; h0: number; g: number; cd: number; area: number; mass: number; rho: number; wind: number }
export interface Sim { points: Pt[]; range: number; apex: number; apexX: number; time: number; speed: number; angle: number; capped: boolean }

/** RK4, fixed step. Quadratic drag F = -0.5 rho Cd A |v-w| (v-w); wind w is horizontal (+x). Landing interpolated at y=0. */
export function simulate(p: DragParams, dt = 0.001, maxTime = 3600): Sim | null {
  if (!(p.g > 0) || !(p.mass > 0) || p.h0 < 0 || p.v0 < 0 || !Number.isFinite(p.v0 + p.angle + p.h0 + p.cd + p.area + p.rho + p.wind)) return null
  const k = (0.5 * p.rho * p.cd * p.area) / p.mass
  const acc = (_x: number, _y: number, vx: number, vy: number): [number, number] => {
    const rx = vx - p.wind, s = Math.hypot(rx, vy)
    return [-k * s * rx, -p.g - k * s * vy]
  }
  let x = 0, y = p.h0, vx = p.v0 * Math.cos(rad(p.angle)), vy = p.v0 * Math.sin(rad(p.angle)), t = 0
  const points: Pt[] = [{ t, x, y, vx, vy }]
  let apex = y, apexX = x, capped = false
  const every = Math.max(1, Math.round(0.01 / dt))
  let n = 0
  if (y <= 0 && vy <= 0) return { points, range: 0, apex: y, apexX: 0, time: 0, speed: Math.hypot(vx, vy), angle: 90, capped }
  for (;;) {
    const [a1x, a1y] = acc(x, y, vx, vy)
    const [a2x, a2y] = acc(x + 0.5 * dt * vx, y + 0.5 * dt * vy, vx + 0.5 * dt * a1x, vy + 0.5 * dt * a1y)
    const [a3x, a3y] = acc(x + 0.5 * dt * (vx + 0.5 * dt * a1x), y + 0.5 * dt * (vy + 0.5 * dt * a1y), vx + 0.5 * dt * a2x, vy + 0.5 * dt * a2y)
    const [a4x, a4y] = acc(x + dt * (vx + 0.5 * dt * a2x), y + dt * (vy + 0.5 * dt * a2y), vx + dt * a3x, vy + dt * a3y)
    const nvx = vx + (dt / 6) * (a1x + 2 * a2x + 2 * a3x + a4x)
    const nvy = vy + (dt / 6) * (a1y + 2 * a2y + 2 * a3y + a4y)
    // positions use the RK4 velocity average (same stages)
    const k1x = vx, k2x = vx + 0.5 * dt * a1x, k3x = vx + 0.5 * dt * a2x, k4x = vx + dt * a3x
    const k1y = vy, k2y = vy + 0.5 * dt * a1y, k3y = vy + 0.5 * dt * a2y, k4y = vy + dt * a3y
    const nx = x + (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x)
    const ny = y + (dt / 6) * (k1y + 2 * k2y + 2 * k3y + k4y)
    if (ny <= 0) {
      const f = y / (y - ny)
      const lx = x + f * (nx - x), lt = t + f * dt
      const lvx = vx + f * (nvx - vx), lvy = vy + f * (nvy - vy)
      points.push({ t: lt, x: lx, y: 0, vx: lvx, vy: lvy })
      return { points, range: lx, apex, apexX, time: lt, speed: Math.hypot(lvx, lvy), angle: (Math.atan2(-lvy, Math.abs(lvx)) * 180) / Math.PI, capped }
    }
    x = nx; y = ny; vx = nvx; vy = nvy; t += dt; n++
    if (y > apex) { apex = y; apexX = x }
    if (n % every === 0) points.push({ t, x, y, vx, vy })
    if (t > maxTime) { capped = true; points.push({ t, x, y, vx, vy }); return { points, range: x, apex, apexX, time: t, speed: Math.hypot(vx, vy), angle: 90, capped } }
  }
}

/** Points of the ideal parabola for plotting. */
export function idealPath(v0: number, angleDeg: number, h0: number, g: number, n = 120): { x: number; y: number }[] {
  const r = ideal(v0, angleDeg, h0, g)
  if (!r) return []
  const vx = v0 * Math.cos(rad(angleDeg)), vy = v0 * Math.sin(rad(angleDeg))
  return Array.from({ length: n + 1 }, (_, i) => { const t = (r.time * i) / n; return { x: vx * t, y: Math.max(0, h0 + vy * t - 0.5 * g * t * t) } })
}

export interface Suvat { s?: number; u?: number; v?: number; a?: number; t?: number }
export interface SuvatSol { s: number; u: number; v: number; a: number; t: number }
const fin = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
/** Exactly three of s,u,v,a,t given. Returns physically valid solutions (t >= 0); two for quadratic cases. */
export function suvat(g: Suvat): { sols: SuvatSol[]; error?: string } {
  const known = (['s', 'u', 'v', 'a', 't'] as const).filter((k) => fin(g[k]))
  if (known.length !== 3) return { sols: [], error: 'Enter exactly three known quantities.' }
  const { s, u, v, a, t } = g
  const out: SuvatSol[] = []
  const add = (o: Partial<SuvatSol>) => {
    const r = { s: o.s!, u: o.u!, v: o.v!, a: o.a!, t: o.t! }
    if (Object.values(r).every(Number.isFinite) && r.t >= -1e-12) out.push({ ...r, t: Math.max(0, r.t) })
  }
  const miss = (['s', 'u', 'v', 'a', 't'] as const).filter((k) => !fin(g[k])).join('')
  const zero = (name: string) => ({ sols: [] as SuvatSol[], error: `${name} cannot be zero here.` })
  switch (miss) {
    case 'sv': add({ s: u! * t! + 0.5 * a! * t! * t!, u, v: u! + a! * t!, a, t }); break
    case 'su': add({ s: v! * t! - 0.5 * a! * t! * t!, u: v! - a! * t!, v, a, t }); break
    case 'sa': if (t === 0) return zero('Time'); add({ s: ((u! + v!) / 2) * t!, u, v, a: (v! - u!) / t!, t }); break
    case 'st': if (a === 0) return zero('Acceleration'); add({ s: (v! * v! - u! * u!) / (2 * a!), u, v, a, t: (v! - u!) / a! }); break
    case 'uv': if (t === 0) return zero('Time'); { const u0 = s! / t! - 0.5 * a! * t!; add({ s, u: u0, v: u0 + a! * t!, a, t }) } break
    case 'ua': if (t === 0) return zero('Time'); { const u0 = (2 * s!) / t! - v!; add({ s, u: u0, v, a: (v! - u0) / t!, t }) } break
    case 'ut': {
      if (a === 0) { if (v === 0) return { sols: [], error: 'With a = 0 and v = 0 the time is undefined.' }; add({ s, u: v, v, a, t: s! / v! }); break }
      const disc = v! * v! - 2 * a! * s!
      if (disc < 0) return { sols: [], error: 'No real solution: v^2 - 2as is negative.' }
      const r = Math.sqrt(disc)
      for (const tt of disc === 0 ? [v! / a!] : [(v! - r) / a!, (v! + r) / a!]) add({ s, u: v! - a! * tt, v, a, t: tt })
      break
    }
    case 'va': if (t === 0) return zero('Time'); { const v1 = (2 * s!) / t! - u!; add({ s, u, v: v1, a: (v1 - u!) / t!, t }) } break
    case 'vt': {
      if (a === 0) { if (u === 0) return { sols: [], error: 'With a = 0 and u = 0 the time is undefined.' }; add({ s, u, v: u, a, t: s! / u! }); break }
      const v2 = u! * u! + 2 * a! * s!
      if (v2 < 0) return { sols: [], error: 'No real solution: u^2 + 2as is negative.' }
      const r = Math.sqrt(v2)
      for (const vv of r === 0 ? [0] : [r, -r]) add({ s, u, v: vv, a, t: (vv - u!) / a! })
      break
    }
    case 'at': if (u! + v! === 0) return zero('u + v'); { const tt = (2 * s!) / (u! + v!); add({ s, u, v, a: (v! - u!) / tt, t: tt }) } break
  }
  if (!out.length) return { sols: [], error: 'No physically valid solution (time would be negative or undefined).' }
  return { sols: out }
}

/** Fall from rest through height h with quadratic drag; k = 0.5 rho Cd A (kg/m). k = 0 is vacuum. */
export function freeFall(h: number, g: number, mass: number, k: number) {
  if (!(h >= 0) || !(g > 0) || !(mass > 0) || !(k >= 0)) return null
  if (k === 0) return { time: Math.sqrt((2 * h) / g), speed: Math.sqrt(2 * g * h), terminal: Infinity }
  const vt = Math.sqrt((mass * g) / k)
  const x = (g * h) / (vt * vt)
  const time = (vt / g) * Math.log1p(Math.expm1(x) + Math.sqrt(Math.expm1(2 * x))) // acosh(e^x), stable for small x
  return { time, speed: vt * Math.tanh((g * time) / vt), terminal: vt }
}

/** Block on an incline of angle theta (deg) with friction mu. Slides when tan(theta) > mu. */
export function incline(thetaDeg: number, mu: number, g: number, length: number) {
  if (!(g > 0) || !(mu >= 0) || thetaDeg < 0 || thetaDeg >= 90 || !(length >= 0)) return null
  const th = rad(thetaDeg)
  const a = g * (Math.sin(th) - mu * Math.cos(th))
  if (a <= 0) return { a: 0, slides: false, time: Infinity, speed: 0, criticalDeg: (Math.atan(mu) * 180) / Math.PI }
  return { a, slides: true, time: Math.sqrt((2 * length) / a), speed: Math.sqrt(2 * a * length), criticalDeg: (Math.atan(mu) * 180) / Math.PI }
}
