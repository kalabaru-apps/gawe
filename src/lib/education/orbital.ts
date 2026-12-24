// Two-body orbital mechanics. Units: km, s, km^3/s^2, radians unless stated.

export interface Body { id: string; name: string; mu: number; radius: number; rotation?: number }
export const BODIES: Body[] = [
  { id: 'earth', name: 'Earth', mu: 398600.4418, radius: 6378.137, rotation: 86164.0905 },
  { id: 'moon', name: 'Moon', mu: 4902.8, radius: 1737.4, rotation: 2360591.5 },
  { id: 'sun', name: 'Sun', mu: 132712440018, radius: 695700, rotation: 2192832 },
  { id: 'mars', name: 'Mars', mu: 42828.37, radius: 3389.5, rotation: 88642.66 },
  { id: 'jupiter', name: 'Jupiter', mu: 126686534, radius: 71492, rotation: 35729.7 },
]
export const G_KM = 6.6743e-20 // km^3 kg^-1 s^-2

export const circularSpeed = (mu: number, r: number) => Math.sqrt(mu / r)
export const escapeSpeed = (mu: number, r: number) => Math.sqrt((2 * mu) / r)
export const period = (mu: number, a: number) => 2 * Math.PI * Math.sqrt(a ** 3 / mu)
export const visViva = (mu: number, r: number, a: number) => Math.sqrt(mu * (2 / r - 1 / a))
export const specificEnergy = (mu: number, a: number) => -mu / (2 * a)
export const semiMajorFromPeriod = (mu: number, T: number) => Math.cbrt((mu * (T / (2 * Math.PI)) ** 2))
export const muFromAT = (a: number, T: number) => (4 * Math.PI ** 2 * a ** 3) / (T * T)
export const geoRadius = (b: Body) => semiMajorFromPeriod(b.mu, b.rotation ?? 86164.0905)

/** Solve Kepler's equation M = E - e sin E by Newton's method. */
export function keplerE(M: number, e: number): number {
  const m = ((M % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
  let E = e < 0.8 ? m : Math.PI
  for (let i = 0; i < 60; i++) {
    const d = (E - e * Math.sin(E) - m) / (1 - e * Math.cos(E))
    E -= d
    if (Math.abs(d) < 1e-14) break
  }
  return E
}
export const trueAnomaly = (E: number, e: number) => 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2))

export interface OrbitInfo {
  a: number; e: number; rp: number; ra: number; T: number; vp: number; va: number
  energy: number; vEsc: number; vCirc: number; ok: boolean
}
export function orbitInfo(mu: number, a: number, e: number): OrbitInfo {
  const ok = mu > 0 && a > 0 && e >= 0 && e < 1 && isFinite(a + e)
  if (!ok) return { a, e, rp: NaN, ra: NaN, T: NaN, vp: NaN, va: NaN, energy: NaN, vEsc: NaN, vCirc: NaN, ok }
  const rp = a * (1 - e), ra = a * (1 + e)
  return {
    a, e, rp, ra, T: period(mu, a), vp: visViva(mu, rp, a), va: visViva(mu, ra, a),
    energy: specificEnergy(mu, a), vEsc: escapeSpeed(mu, rp), vCirc: circularSpeed(mu, a), ok,
  }
}
/** Position (km, perifocal frame) at mean anomaly M. */
export function positionAtM(a: number, e: number, M: number) {
  const E = keplerE(M, e)
  return { x: a * (Math.cos(E) - e), y: a * Math.sqrt(1 - e * e) * Math.sin(E), r: a * (1 - e * Math.cos(E)), nu: trueAnomaly(E, e), E }
}

export interface Hohmann { dv1: number; dv2: number; total: number; time: number; aT: number; v1: number; v2: number; vTp: number; vTa: number }
export function hohmann(mu: number, r1: number, r2: number): Hohmann {
  const aT = (r1 + r2) / 2
  const v1 = circularSpeed(mu, r1), v2 = circularSpeed(mu, r2)
  const vTp = visViva(mu, r1, aT), vTa = visViva(mu, r2, aT)
  const dv1 = vTp - v1, dv2 = v2 - vTa
  return { dv1, dv2, total: Math.abs(dv1) + Math.abs(dv2), time: Math.PI * Math.sqrt(aT ** 3 / mu), aT, v1, v2, vTp, vTa }
}
export function biElliptic(mu: number, r1: number, r2: number, rb: number) {
  const v1 = circularSpeed(mu, r1), v2 = circularSpeed(mu, r2)
  const a1 = (r1 + rb) / 2, a2 = (r2 + rb) / 2
  const dv1 = visViva(mu, r1, a1) - v1
  const dv2 = visViva(mu, rb, a2) - visViva(mu, rb, a1)
  const dv3 = visViva(mu, r2, a2) - v2
  const total = Math.abs(dv1) + Math.abs(dv2) + Math.abs(dv3)
  return { dv1, dv2, dv3, total, time: Math.PI * (Math.sqrt(a1 ** 3 / mu) + Math.sqrt(a2 ** 3 / mu)) }
}
/** Pure plane change at speed v by angle (rad). */
export const planeChange = (v: number, di: number) => 2 * v * Math.sin(Math.abs(di) / 2)
/** Combined burn: speed change v1 -> v2 plus plane change di. */
export const combinedBurn = (v1: number, v2: number, di: number) => Math.sqrt(v1 * v1 + v2 * v2 - 2 * v1 * v2 * Math.cos(di))

export function fmtDuration(s: number): string {
  if (!isFinite(s)) return '-'
  if (s < 120) return `${s.toFixed(1)} s`
  if (s < 7200) return `${(s / 60).toFixed(2)} min`
  if (s < 172800) return `${(s / 3600).toFixed(3)} h`
  if (s < 3.15576e7 * 2) return `${(s / 86400).toFixed(2)} days`
  return `${(s / 3.15576e7).toFixed(3)} years`
}
