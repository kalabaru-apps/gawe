// Julian Day Number helpers shared by holidays, hijri and weton. Pure, no DOM.

export const WEEKDAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const WEEKDAY_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
export const MONTH_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const MONTH_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']

export interface Ymd { y: number; m: number; d: number }

/** Gregorian calendar date to Julian Day Number (integer, noon based). */
export function gregToJdn(y: number, m: number, d: number): number {
  const a = Math.floor((14 - m) / 12)
  const yy = y + 4800 - a
  const mm = m + 12 * a - 3
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045
}

/** Julian Day Number to Gregorian date. */
export function jdnToGreg(jdn: number): Ymd {
  const a = jdn + 32044
  const b = Math.floor((4 * a + 3) / 146097)
  const c = a - Math.floor((146097 * b) / 4)
  const d4 = Math.floor((4 * c + 3) / 1461)
  const e = c - Math.floor((1461 * d4) / 4)
  const m5 = Math.floor((5 * e + 2) / 153)
  const d = e - Math.floor((153 * m5 + 2) / 5) + 1
  const m = m5 + 3 - 12 * Math.floor(m5 / 10)
  const y = 100 * b + d4 - 4800 + Math.floor(m5 / 10)
  return { y, m, d }
}

/** 0 = Sunday ... 6 = Saturday. */
export function weekday(jdn: number): number {
  return (((jdn + 1) % 7) + 7) % 7
}

/** Parses yyyy-mm-dd into a JDN. Returns null for malformed or impossible dates (e.g. 2026-02-30). */
export function parseIso(iso: string): number | null {
  const mt = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!mt) return null
  const y = Number(mt[1]), m = Number(mt[2]), d = Number(mt[3])
  if (m < 1 || m > 12 || d < 1 || d > 31) return null
  const j = gregToJdn(y, m, d)
  const back = jdnToGreg(j)
  return back.y === y && back.m === m && back.d === d ? j : null
}

export function jdnToIso(jdn: number): string {
  const { y, m, d } = jdnToGreg(jdn)
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}
