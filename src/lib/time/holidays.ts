// Working-day counting and ICS export for Indonesian holiday lists. Pure, no DOM.
import { parseIso, weekday, jdnToIso } from './jdn.ts'

export interface HolidayEntry { date: string; name: string; nameId: string }

export interface WorkingDayCount {
  totalDays: number
  weekends: number
  holidays: number
  workingDays: number
}

/** Counts days from start to end, both inclusive. Weekends first, then listed holidays on weekdays. */
export function countWorkingDays(startIso: string, endIso: string, holidayDates: string[]): WorkingDayCount {
  const s = parseIso(startIso)
  const e = parseIso(endIso)
  if (s === null || e === null) throw new RangeError('dates must be yyyy-mm-dd')
  if (e < s) throw new RangeError('end date is before start date')
  const hol = new Set(holidayDates)
  let weekends = 0
  let holidays = 0
  for (let j = s; j <= e; j++) {
    const w = weekday(j)
    if (w === 0 || w === 6) weekends++
    else if (hol.has(jdnToIso(j))) holidays++
  }
  const totalDays = e - s + 1
  return { totalDays, weekends, holidays, workingDays: totalDays - weekends - holidays }
}

export function holidaysInYear(list: HolidayEntry[], year: string): HolidayEntry[] {
  return list.filter((h) => h.date.startsWith(`${year}-`))
}

const icsText = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n')
const compact = (iso: string) => iso.replace(/-/g, '')

/** All-day ICS events for each holiday. stamp is the DTSTAMP value, e.g. 20260101T000000Z. */
export function holidaysToIcs(list: HolidayEntry[], stamp: string): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gawe//Indonesian Holidays//EN', 'CALSCALE:GREGORIAN']
  list.forEach((h, i) => {
    const j = parseIso(h.date)
    if (j === null) return
    lines.push(
      'BEGIN:VEVENT',
      `UID:${compact(h.date)}-${i}@gawe`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(h.date)}`,
      `DTEND;VALUE=DATE:${compact(jdnToIso(j + 1))}`,
      `SUMMARY:${icsText(`${h.nameId} (${h.name})`)}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    )
  })
  lines.push('END:VCALENDAR')
  return lines.join('\r\n') + '\r\n'
}
