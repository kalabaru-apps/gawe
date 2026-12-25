// Tabular (arithmetical) Islamic calendar. Pure, no DOM.
// ponytail: tabular calendar only. Official Indonesian dates follow rukyatul hilal (moon sighting)
// via Kemenag and can differ by one day. Add a sighting table when official dates matter.
import { gregToJdn, jdnToGreg, type Ymd } from './jdn.ts'

/** JDN of 1 Muharram 1 AH in the tabular calendar (civil epoch, Friday 16 July 622 Julian). */
const EPOCH = 1948440

export const HIJRI_MONTH_EN = ['Muharram', 'Safar', 'Rabi al-Awwal', 'Rabi al-Thani', 'Jumada al-Ula', 'Jumada al-Akhira', 'Rajab', "Sha'ban", 'Ramadan', 'Shawwal', 'Dhu al-Qidah', 'Dhu al-Hijjah']
export const HIJRI_MONTH_ID = ['Muharram', 'Safar', 'Rabiulawal', 'Rabiulakhir', 'Jumadilawal', 'Jumadilakhir', 'Rajab', 'Syakban', 'Ramadan', 'Syawal', 'Zulkaidah', 'Zulhijah']

export interface Hijri { y: number; m: number; d: number }

export function hijriToJdn(y: number, m: number, d: number): number {
  return d + Math.ceil(29.5 * (m - 1)) + (y - 1) * 354 + Math.floor((3 + 11 * y) / 30) + EPOCH - 1
}

export function jdnToHijri(jdn: number): Hijri {
  let y = Math.floor(((jdn - EPOCH) * 30 + 10646) / 10631)
  while (hijriToJdn(y + 1, 1, 1) <= jdn) y++
  while (hijriToJdn(y, 1, 1) > jdn) y--
  let m = 1
  while (m < 12 && hijriToJdn(y, m + 1, 1) <= jdn) m++
  return { y, m, d: jdn - hijriToJdn(y, m, 1) + 1 }
}

export function gregToHijri(g: Ymd): Hijri {
  return jdnToHijri(gregToJdn(g.y, g.m, g.d))
}

export function hijriToGreg(h: Hijri): Ymd {
  return jdnToGreg(hijriToJdn(h.y, h.m, h.d))
}

/** Days in a tabular Hijri month: odd months 30, even 29, month 12 gets 30 in leap years. */
export function hijriMonthLength(y: number, m: number): number {
  if (m === 12) return (14 + 11 * y) % 30 < 11 ? 30 : 29
  return m % 2 === 1 ? 30 : 29
}
