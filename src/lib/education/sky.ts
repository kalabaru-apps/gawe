// Sun and Moon positions: NOAA / Meeus low-precision algorithms. Angles in degrees unless noted.
// ponytail: sun to about 1 arcmin, moon to about 0.1-0.3 degree (16 main terms), add the full Meeus ch.47 series when sub-arcminute moon is needed.

const R = Math.PI / 180
const D = 180 / Math.PI
const mod = (a: number, n: number) => ((a % n) + n) % n
const wrap180 = (a: number) => mod(a + 180, 360) - 180

export function julianDay(y: number, mo: number, d: number, h = 0, mi = 0, s = 0): number {
  let Y = y, M = mo
  if (M <= 2) { Y -= 1; M += 12 }
  const A = Math.floor(Y / 100), B = 2 - A + Math.floor(A / 4)
  return Math.floor(365.25 * (Y + 4716)) + Math.floor(30.6001 * (M + 1)) + d + B - 1524.5 + (h + mi / 60 + s / 3600) / 24
}
export function dateFromJD(jd: number): { y: number; mo: number; d: number; h: number; mi: number } {
  const z0 = jd + 0.5, Z = Math.floor(z0), F = z0 - Z
  let A = Z
  if (Z >= 2299161) { const al = Math.floor((Z - 1867216.25) / 36524.25); A = Z + 1 + al - Math.floor(al / 4) }
  const B = A + 1524, C = Math.floor((B - 122.1) / 365.25), Dd = Math.floor(365.25 * C), E = Math.floor((B - Dd) / 30.6001)
  const d = B - Dd - Math.floor(30.6001 * E)
  const mo = E < 14 ? E - 1 : E - 13, y = mo > 2 ? C - 4716 : C - 4715
  const mins = Math.round(F * 1440)
  return { y, mo, d, h: Math.floor(mins / 60) % 24, mi: mins % 60 }
}
export const gmstHours = (jd: number) => mod(18.697374558 + 24.06570982441908 * (jd - 2451545), 24)

export interface SunPos { decl: number; eqTime: number; ra: number; appLong: number }
export function sunPosition(jd: number): SunPos {
  const T = (jd - 2451545) / 36525
  const L0 = mod(280.46646 + T * (36000.76983 + T * 0.0003032), 360)
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T)
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T)
  const C = Math.sin(M * R) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * M * R) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * R) * 0.000289
  const trueLong = L0 + C
  const om = 125.04 - 1934.136 * T
  const app = trueLong - 0.00569 - 0.00478 * Math.sin(om * R)
  const obl0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60
  const obl = obl0 + 0.00256 * Math.cos(om * R)
  const decl = Math.asin(Math.sin(obl * R) * Math.sin(app * R)) * D
  const ra = mod(Math.atan2(Math.cos(obl * R) * Math.sin(app * R), Math.cos(app * R)) * D, 360)
  const y = Math.tan((obl * R) / 2) ** 2
  const eq = 4 * D * (y * Math.sin(2 * L0 * R) - 2 * e * Math.sin(M * R) + 4 * e * y * Math.sin(M * R) * Math.cos(2 * L0 * R) - 0.5 * y * y * Math.sin(4 * L0 * R) - 1.25 * e * e * Math.sin(2 * M * R))
  return { decl, eqTime: eq, ra, appLong: mod(app, 360) }
}

/** Sun altitude and azimuth (azimuth clockwise from north), geometric (no refraction). */
export function sunAltAz(jd: number, lat: number, lon: number) {
  const { decl, eqTime } = sunPosition(jd)
  const minUtc = mod((jd + 0.5) % 1, 1) * 1440
  const tst = mod(minUtc + eqTime + 4 * lon, 1440)
  const H = tst / 4 - 180
  const cz = Math.sin(lat * R) * Math.sin(decl * R) + Math.cos(lat * R) * Math.cos(decl * R) * Math.cos(H * R)
  const zen = Math.acos(Math.max(-1, Math.min(1, cz))) * D
  const sinZ = Math.sin(zen * R)
  let az = 180
  if (sinZ > 1e-9) {
    const c = (Math.sin(lat * R) * cz - Math.sin(decl * R)) / (Math.cos(lat * R) * sinZ)
    const a = Math.acos(Math.max(-1, Math.min(1, c))) * D
    az = H > 0 ? mod(a + 180, 360) : mod(540 - a, 360)
  }
  return { alt: 90 - zen, az }
}

export interface SolarEvents { noon: number; rise: number | null; set: number | null; polar: 'day' | 'night' | null; eqTime: number; decl: number }
/** Event times in minutes after 00:00 UTC of date y-m-d (may be negative or above 1440). zenith in degrees. */
export function solarEvents(y: number, mo: number, d: number, lat: number, lon: number, zenith = 90.833): SolarEvents {
  const jd0 = julianDay(y, mo, d, 0)
  const at = (minutes: number) => sunPosition(jd0 + minutes / 1440)
  let p = at(720 - 4 * lon)
  let noon = 720 - 4 * lon - p.eqTime
  p = at(noon); noon = 720 - 4 * lon - p.eqTime
  const cosH = (decl: number) => (Math.cos(zenith * R) - Math.sin(lat * R) * Math.sin(decl * R)) / (Math.cos(lat * R) * Math.cos(decl * R))
  const c0 = cosH(p.decl)
  if (c0 > 1 || c0 < -1 || !isFinite(c0)) return { noon, rise: null, set: null, polar: c0 < 0 ? 'day' : 'night', eqTime: p.eqTime, decl: p.decl }
  let rise = noon - 4 * Math.acos(c0) * D, set = noon + 4 * Math.acos(c0) * D
  for (let i = 0; i < 2; i++) {
    const cr = cosH(at(rise).decl), cs = cosH(at(set).decl)
    if (cr > 1 || cr < -1 || cs > 1 || cs < -1) break
    rise = 720 - 4 * lon - at(rise).eqTime - 4 * Math.acos(cr) * D
    set = 720 - 4 * lon - at(set).eqTime + 4 * Math.acos(cs) * D
  }
  return { noon, rise, set, polar: null, eqTime: p.eqTime, decl: p.decl }
}

// ---- Moon
export interface MoonPos { lon: number; lat: number; dist: number; ra: number; dec: number }
export function moonPosition(jd: number): MoonPos {
  const T = (jd - 2451545) / 36525
  const Lp = mod(218.3164477 + 481267.88123421 * T, 360)
  const Dd = mod(297.8501921 + 445267.1114034 * T, 360) * R
  const M = mod(357.5291092 + 35999.0502909 * T, 360) * R
  const Mp = mod(134.9633964 + 477198.8675055 * T, 360) * R
  const F = mod(93.272095 + 483202.0175233 * T, 360) * R
  const E = 1 - 0.002516 * T
  const sl = 6288774 * Math.sin(Mp) + 1274027 * Math.sin(2 * Dd - Mp) + 658314 * Math.sin(2 * Dd) + 213618 * Math.sin(2 * Mp)
    - 185116 * E * Math.sin(M) - 114332 * Math.sin(2 * F) + 58793 * Math.sin(2 * Dd - 2 * Mp) + 57066 * E * Math.sin(2 * Dd - M - Mp)
    + 53322 * Math.sin(2 * Dd + Mp) + 45758 * E * Math.sin(2 * Dd - M) - 40923 * E * Math.sin(M - Mp) - 34720 * Math.sin(Dd)
    - 30383 * E * Math.sin(M + Mp) + 15327 * Math.sin(2 * Dd - 2 * F) - 12528 * Math.sin(Mp + 2 * F) + 10980 * Math.sin(Mp - 2 * F)
  const sb = 5128122 * Math.sin(F) + 280602 * Math.sin(Mp + F) + 277693 * Math.sin(Mp - F) + 173237 * Math.sin(2 * Dd - F)
    + 55413 * Math.sin(2 * Dd - Mp + F) + 46271 * Math.sin(2 * Dd - Mp - F) + 32573 * Math.sin(2 * Dd + F)
    + 17198 * Math.sin(2 * Mp + F) + 9266 * Math.sin(2 * Dd + Mp - F) + 8822 * Math.sin(2 * Mp - F)
  const sr = -20905355 * Math.cos(Mp) - 3699111 * Math.cos(2 * Dd - Mp) - 2955968 * Math.cos(2 * Dd) - 569925 * Math.cos(2 * Mp)
  const lon = mod(Lp + sl / 1e6, 360), lat = sb / 1e6, dist = 385000.56 + sr / 1000
  const obl = (23.439291 - 0.0130042 * T) * R
  const l = lon * R, b = lat * R
  const ra = mod(Math.atan2(Math.sin(l) * Math.cos(obl) - Math.tan(b) * Math.sin(obl), Math.cos(l)) * D, 360)
  const dec = Math.asin(Math.sin(b) * Math.cos(obl) + Math.cos(b) * Math.sin(obl) * Math.sin(l)) * D
  return { lon, lat, dist, ra, dec }
}
export function moonAlt(jd: number, lat: number, lon: number): number {
  const m = moonPosition(jd)
  const H = (gmstHours(jd) * 15 + lon - m.ra) * R
  return Math.asin(Math.sin(lat * R) * Math.sin(m.dec * R) + Math.cos(lat * R) * Math.cos(m.dec * R) * Math.cos(H)) * D
}
/** Moon-sun elongation in degrees 0..360 (0 new, 180 full). */
export function elongation(jd: number): number {
  return mod(moonPosition(jd).lon - sunPosition(jd).appLong, 360)
}
export const PHASE_NAMES = ['New Moon', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous', 'Full Moon', 'Waning Gibbous', 'Last Quarter', 'Waning Crescent']
export function moonPhase(jd: number) {
  const el = elongation(jd)
  const m = moonPosition(jd), s = sunPosition(jd)
  const psi = Math.acos(Math.cos(m.lat * R) * Math.cos((m.lon - s.appLong) * R)) * D
  const illum = (1 - Math.cos(psi * R)) / 2
  const name = PHASE_NAMES[Math.floor(mod(el + 22.5, 360) / 45)]
  return { elong: el, illum, waxing: el < 180, name, age: (el / 360) * 29.530588 }
}
/** Next JD at or after `jd` when elongation equals target (0 new, 90 first quarter, 180 full, 270 last quarter). */
export function nextPhase(jd: number, target: number): number {
  let t = jd + mod(target - elongation(jd), 360) / 12.190749
  for (let i = 0; i < 8; i++) t -= wrap180(elongation(t) - target) / 12.190749
  if (t < jd - 0.5) t += 29.530588
  return t
}
/** Moonrise/moonset (JD) within [jd0, jd0+1) by altitude scan with bisection. */
export function moonEvents(jd0: number, lat: number, lon: number) {
  const f = (jd: number) => {
    const m = moonPosition(jd)
    const par = Math.asin(6378.14 / m.dist) * D
    return moonAlt(jd, lat, lon) - (0.7275 * par - 0.5667)
  }
  const out: { rise: number | null; set: number | null } = { rise: null, set: null }
  const step = 1 / 144
  let prev = f(jd0)
  for (let t = jd0 + step; t <= jd0 + 1 + 1e-9; t += step) {
    const cur = f(t)
    if ((prev < 0) !== (cur < 0)) {
      let a = t - step, b = t, fa = prev
      for (let i = 0; i < 30; i++) { const mid = (a + b) / 2, fm = f(mid); if ((fm < 0) === (fa < 0)) { a = mid; fa = fm } else b = mid }
      const r = (a + b) / 2
      if (prev < 0 && out.rise === null) out.rise = r
      else if (prev >= 0 && out.set === null) out.set = r
    }
    prev = cur
  }
  return out
}

export interface City { name: string; lat: number; lon: number; tz: number }
export const CITIES: City[] = [
  { name: 'Jakarta', lat: -6.2088, lon: 106.8456, tz: 7 }, { name: 'Singapore', lat: 1.3521, lon: 103.8198, tz: 8 },
  { name: 'London', lat: 51.5074, lon: -0.1278, tz: 0 }, { name: 'New York', lat: 40.7128, lon: -74.006, tz: -5 },
  { name: 'Tokyo', lat: 35.6762, lon: 139.6503, tz: 9 }, { name: 'Sydney', lat: -33.8688, lon: 151.2093, tz: 10 },
  { name: 'Los Angeles', lat: 34.0522, lon: -118.2437, tz: -8 }, { name: 'Mexico City', lat: 19.4326, lon: -99.1332, tz: -6 },
  { name: 'Sao Paulo', lat: -23.5505, lon: -46.6333, tz: -3 }, { name: 'Buenos Aires', lat: -34.6037, lon: -58.3816, tz: -3 },
  { name: 'Reykjavik', lat: 64.1466, lon: -21.9426, tz: 0 }, { name: 'Paris', lat: 48.8566, lon: 2.3522, tz: 1 },
  { name: 'Cairo', lat: 30.0444, lon: 31.2357, tz: 2 }, { name: 'Lagos', lat: 6.5244, lon: 3.3792, tz: 1 },
  { name: 'Nairobi', lat: -1.2921, lon: 36.8219, tz: 3 }, { name: 'Cape Town', lat: -33.9249, lon: 18.4241, tz: 2 },
  { name: 'Moscow', lat: 55.7558, lon: 37.6173, tz: 3 }, { name: 'Dubai', lat: 25.2048, lon: 55.2708, tz: 4 },
  { name: 'Mumbai', lat: 19.076, lon: 72.8777, tz: 5.5 }, { name: 'Bangkok', lat: 13.7563, lon: 100.5018, tz: 7 },
  { name: 'Beijing', lat: 39.9042, lon: 116.4074, tz: 8 }, { name: 'Seoul', lat: 37.5665, lon: 126.978, tz: 9 },
  { name: 'Auckland', lat: -36.8485, lon: 174.7633, tz: 12 }, { name: 'Quito (equator)', lat: -0.1807, lon: -78.4678, tz: -5 },
  { name: 'Tromso (arctic)', lat: 69.6492, lon: 18.9553, tz: 1 },
]

export function fmtClock(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !isFinite(minutes)) return 'none'
  const m = Math.round(mod(minutes, 1440))
  const mm = m === 1440 ? 0 : m
  return `${String(Math.floor(mm / 60)).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}`
}
export function fmtDur(minutes: number | null): string {
  if (minutes === null || !isFinite(minutes)) return 'none'
  const m = Math.round(minutes)
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`
}
