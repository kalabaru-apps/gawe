// Prayer times (astronomical, low precision ~1 min) and qibla bearing. Pure, no DOM.
// ponytail: sun position uses the low-precision almanac formulas, not VSOP87. Good to about one minute,
// add a full ephemeris (or a mosque timetable import) when a user needs exact jamaah times.
import { gregToJdn } from './jdn.ts'

export const KAABA = { lat: 21.4225, lng: 39.8262 }

/** Default Kemenag-style angles. Local mosque timetables can differ by a few minutes. */
export const KEMENAG = { fajrAngle: 20, ishaAngle: 18 }

export interface City { name: string; lat: number; lng: number; tz: number }

/** tz = UTC offset in hours (WIB 7, WITA 8, WIT 9). Coordinates are city-centre values. */
export const CITIES: City[] = [
  { name: 'Jakarta', lat: -6.2088, lng: 106.8456, tz: 7 },
  { name: 'Bandung', lat: -6.9175, lng: 107.6191, tz: 7 },
  { name: 'Surabaya', lat: -7.2575, lng: 112.7521, tz: 7 },
  { name: 'Semarang', lat: -6.9667, lng: 110.4167, tz: 7 },
  { name: 'Yogyakarta', lat: -7.7956, lng: 110.3695, tz: 7 },
  { name: 'Medan', lat: 3.5952, lng: 98.6722, tz: 7 },
  { name: 'Palembang', lat: -2.9761, lng: 104.7754, tz: 7 },
  { name: 'Pontianak', lat: -0.0263, lng: 109.3425, tz: 7 },
  { name: 'Banjarmasin', lat: -3.3186, lng: 114.5944, tz: 8 },
  { name: 'Makassar', lat: -5.1477, lng: 119.4327, tz: 8 },
  { name: 'Denpasar', lat: -8.6705, lng: 115.2126, tz: 8 },
  { name: 'Manado', lat: 1.4748, lng: 124.8421, tz: 8 },
  { name: 'Jayapura', lat: -2.5337, lng: 140.7181, tz: 9 },
]

export interface PrayerParams { lat: number; lng: number; tz: number; fajrAngle: number; ishaAngle: number; asrShadow: 1 | 2 }

/** Minutes after local midnight, or null when the sun never reaches the angle that day (high latitudes). */
export interface PrayerTimes {
  fajr: number | null
  sunrise: number | null
  dhuhr: number
  asr: number | null
  maghrib: number | null
  isha: number | null
}

const J2000 = 2451545
const rad = (d: number) => (d * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI
const norm360 = (x: number) => ((x % 360) + 360) % 360

/** Sun declination (radians) and equation of time (minutes, apparent minus mean) at a Julian date. */
export function sunPosition(jd: number): { decl: number; eotMin: number } {
  const n = jd - J2000
  const L = norm360(280.46 + 0.9856474 * n)
  const g = rad(norm360(357.528 + 0.9856003 * n))
  const lambda = rad(norm360(L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)))
  const eps = rad(23.439 - 0.0000004 * n)
  const decl = Math.asin(Math.sin(eps) * Math.sin(lambda))
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda))
  let eot = norm360(L - deg(ra))
  if (eot > 180) eot -= 360
  return { decl, eotMin: eot * 4 }
}

/** Half-day arc in degrees for a given sun altitude, or null if the sun never gets there. */
function halfArc(lat: number, decl: number, altDeg: number): number | null {
  const c = (Math.sin(rad(altDeg)) - Math.sin(rad(lat)) * Math.sin(decl)) / (Math.cos(rad(lat)) * Math.cos(decl))
  if (c < -1 || c > 1) return null
  return deg(Math.acos(c))
}

/** Prayer times for a calendar date at a place. Day boundaries follow the local offset tz. */
export function prayerTimes(y: number, m: number, d: number, p: PrayerParams): PrayerTimes {
  const jd0 = gregToJdn(y, m, d) - 0.5 // Julian date at 00:00 UT of that date
  const at = (t: number) => sunPosition(jd0 + t / 24)
  // Solar noon in UT hours, refined by re-evaluating the equation of time.
  let noon = 12 - p.lng / 15
  for (let i = 0; i < 3; i++) noon = 12 - p.lng / 15 - at(noon).eotMin / 60

  // Event in UT hours. sign -1 = before noon (morning), +1 = after noon (afternoon).
  const solve = (altDeg: number, sign: -1 | 1, decl: number): number | null => {
    const H = halfArc(p.lat, decl, altDeg)
    if (H === null) return null
    let t = noon + (sign * H) / 15
    for (let i = 0; i < 2; i++) {
      const h2 = halfArc(p.lat, at(t).decl, altDeg)
      if (h2 === null) return null
      t = 12 - p.lng / 15 - at(t).eotMin / 60 + (sign * h2) / 15
    }
    return t
  }

  const decl = at(noon).decl
  // Asr: shadow length = factor * object height plus the tangent of the latitude-declination gap.
  const asrAlt = deg(Math.atan(1 / (p.asrShadow + Math.abs(Math.tan(rad(p.lat) - decl)))))
  const local = (t: number | null) => {
    if (t === null) return null
    const min = Math.round((((t + p.tz) * 60) % 1440 + 1440) % 1440)
    return min % 1440
  }
  return {
    fajr: local(solve(-p.fajrAngle, -1, decl)),
    sunrise: local(solve(-0.833, -1, decl)),
    dhuhr: local(noon) as number,
    asr: local(solve(asrAlt, 1, decl)),
    maghrib: local(solve(-0.833, 1, decl)),
    isha: local(solve(-p.ishaAngle, 1, decl)),
  }
}

/** "HH:MM" for minutes after midnight, or an em dash when the time does not exist that day. */
export function fmtMinutes(min: number | null): string {
  if (min === null) return '—'
  const h = Math.floor(min / 60), mm = min % 60
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

/** Great-circle bearing from north, clockwise, 0..360. */
export function qiblaBearing(lat: number, lng: number): number {
  const phi = rad(lat)
  const dl = rad(KAABA.lng - lng)
  const x = Math.cos(phi) * Math.tan(rad(KAABA.lat)) - Math.sin(phi) * Math.cos(dl)
  return norm360(deg(Math.atan2(Math.sin(dl), x)))
}

/** Great-circle distance to the Kaaba in km (haversine). */
export function kaabaDistanceKm(lat: number, lng: number): number {
  const dPhi = rad(KAABA.lat - lat), dLam = rad(KAABA.lng - lng)
  const a = Math.sin(dPhi / 2) ** 2 + Math.cos(rad(lat)) * Math.cos(rad(KAABA.lat)) * Math.sin(dLam / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(a))
}
