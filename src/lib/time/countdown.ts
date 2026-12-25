// Countdown maths. Pure, no DOM. Local-time dates as 'yyyy-mm-ddTHH:MM'.
import { parseIso, jdnToIso } from './jdn.ts'
import { countWorkingDays } from './holidays.ts'

export interface Breakdown { negative: boolean; days: number; hours: number; minutes: number; seconds: number }

export function breakdown(ms: number): Breakdown {
  const negative = ms < 0
  let s = Math.floor(Math.abs(ms) / 1000)
  const days = Math.floor(s / 86400); s -= days * 86400
  const hours = Math.floor(s / 3600); s -= hours * 3600
  const minutes = Math.floor(s / 60); s -= minutes * 60
  return { negative, days, hours, minutes, seconds: s }
}

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0

export function parseLocal(s: string): { y: number; mo: number; d: number; h: number; mi: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(s)
  if (!m) return null
  const [y, mo, d, h, mi] = m.slice(1).map(Number)
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null
  if (parseIso(`${m[1]}-${m[2]}-${m[3]}`) === null) return null
  return { y, mo, d, h, mi }
}

/** Moment of the event. Yearly events roll to the next year once passed. A 29 Feb event falls on 28 Feb in non-leap years. */
export function nextOccurrence(at: string, yearly: boolean, now: Date): Date | null {
  const p = parseLocal(at)
  if (!p) return null
  const make = (y: number) => new Date(y, p.mo - 1, p.mo === 2 && p.d === 29 && !isLeap(y) ? 28 : p.d, p.h, p.mi)
  if (!yearly) return make(p.y)
  for (let y = Math.max(p.y, now.getFullYear()); y < now.getFullYear() + 10; y++) {
    const c = make(y)
    if (c.getTime() >= now.getTime()) return c
  }
  return null
}

/** Working days after today up to and including the target date. Zero when the target is today or earlier. */
export function businessDaysUntil(todayIso: string, targetIso: string, holidayDates: string[]): number {
  const a = parseIso(todayIso)
  const b = parseIso(targetIso)
  if (a === null || b === null || b <= a) return 0
  return countWorkingDays(jdnToIso(a + 1), targetIso, holidayDates).workingDays
}

export const isoOf = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
