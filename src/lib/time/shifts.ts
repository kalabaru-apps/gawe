// Shift schedule maths. Pure, no DOM. Times are minutes after midnight.
import { buildIcs, icsLocal } from './ics.ts'
import { parseIso, jdnToIso } from './jdn.ts'
import { csvCell } from './local.ts'

export interface ShiftType { code: string; name: string; start: number; end: number; off: boolean }
export type Grid = string[][]

export const DEFAULT_SHIFTS: ShiftType[] = [
  { code: 'M', name: 'Morning', start: 420, end: 900, off: false },
  { code: 'A', name: 'Afternoon', start: 900, end: 1380, off: false },
  { code: 'N', name: 'Night', start: 1380, end: 420, off: false },
  { code: 'OFF', name: 'Off', start: 0, end: 0, off: true },
  { code: 'LV', name: 'Leave', start: 0, end: 0, off: true },
]

const find = (shifts: ShiftType[], code: string) => shifts.find((s) => s.code === code)
/** Length in minutes; an end at or before the start means the shift ends the next day. */
export function shiftMinutes(s: ShiftType): number {
  if (s.off) return 0
  return s.end > s.start ? s.end - s.start : s.end + 1440 - s.start
}
export const shiftHours = (s: ShiftType): number => shiftMinutes(s) / 60
const works = (shifts: ShiftType[], code: string) => { const s = find(shifts, code); return !!s && !s.off }

export interface Violation { staff: number; day: number; kind: 'rest' | 'consecutive'; detail: number }

/** Rest between the end of day d and the start of day d+1. Fewer than minRestHours is a violation (reported on day d+1). */
export function restViolations(grid: Grid, shifts: ShiftType[], minRestHours: number): Violation[] {
  const out: Violation[] = []
  grid.forEach((row, staff) => {
    for (let d = 0; d + 1 < row.length; d++) {
      const a = find(shifts, row[d]); const b = find(shifts, row[d + 1])
      if (!a || !b || a.off || b.off) continue
      const restMin = 1440 + b.start - (a.start + shiftMinutes(a))
      if (restMin < minRestHours * 60) out.push({ staff, day: d + 1, kind: 'rest', detail: restMin / 60 })
    }
  })
  return out
}

/** Runs of working days longer than max; reported once per run at the day the limit is exceeded. */
export function consecutiveViolations(grid: Grid, shifts: ShiftType[], max: number): Violation[] {
  const out: Violation[] = []
  grid.forEach((row, staff) => {
    let run = 0
    row.forEach((code, day) => {
      run = works(shifts, code) ? run + 1 : 0
      if (run === max + 1) out.push({ staff, day, kind: 'consecutive', detail: max })
    })
  })
  return out
}

/** Per day, how many people work each code; returns days and codes that fall under the minimum. */
export function coverageGaps(grid: Grid, required: Record<string, number>): { day: number; code: string; have: number; need: number }[] {
  const days = grid[0]?.length ?? 0
  const out: { day: number; code: string; have: number; need: number }[] = []
  for (let d = 0; d < days; d++) for (const [code, need] of Object.entries(required)) {
    const have = grid.filter((r) => r[d] === code).length
    if (need > 0 && have < need) out.push({ day: d, code, have, need })
  }
  return out
}

/** Hours per 7-day block counted from day 0 (a shift counts on its start day). */
export function weeklyHours(row: string[], shifts: ShiftType[]): number[] {
  const weeks: number[] = []
  row.forEach((code, d) => {
    const w = Math.floor(d / 7)
    weeks[w] = (weeks[w] ?? 0) + shiftHours(find(shifts, code) ?? { code, name: '', start: 0, end: 0, off: true })
  })
  return weeks
}

export const PATTERNS: Record<string, { name: string; nameId: string; work: boolean[] }> = {
  '4on2off': { name: '4 on, 2 off', nameId: '4 kerja, 2 libur', work: [true, true, true, true, false, false] },
  '5-2': { name: '5 days, weekend off', nameId: '5 hari kerja, akhir pekan libur', work: [true, true, true, true, true, false, false] },
  // 2-2-3 rotation: 14-day cycle, 7 working days
  '2-2-3': { name: '2-2-3 rotation', nameId: 'Rotasi 2-2-3', work: [true, true, false, false, true, true, true, false, false, true, true, false, false, false] },
}

/** One person's row from a pattern; offset shifts the cycle start so staff can be staggered. */
export function fillRow(patternId: string, days: number, offset: number, workCode: string, offCode = 'OFF'): string[] {
  const p = PATTERNS[patternId]?.work
  if (!p) return Array(days).fill(offCode)
  return Array.from({ length: days }, (_, d) => (p[(((d + offset) % p.length) + p.length) % p.length] ? workCode : offCode))
}

export function toIcs(name: string, row: string[], shifts: ShiftType[], startIso: string, stamp: string): string {
  const base = parseIso(startIso)
  if (base === null) throw new RangeError('start must be yyyy-mm-dd')
  const events = row.flatMap((code, d) => {
    const s = find(shifts, code)
    if (!s || s.off) return []
    const day = jdnToIso(base + d)
    return [{ uid: `${name}-${day}`.replace(/\s/g, '_'), start: icsLocal(day, s.start), end: icsLocal(day, s.start + shiftMinutes(s)), summary: `${s.name} shift` }]
  })
  return buildIcs(`Shifts ${name}`, events, stamp)
}

export function toCsv(names: string[], grid: Grid, startIso: string): string {
  const base = parseIso(startIso) ?? 0
  const head = ['name', ...(grid[0] ?? []).map((_, d) => (base ? jdnToIso(base + d) : `day ${d + 1}`))]
  return [head, ...grid.map((r, i) => [names[i] ?? '', ...r])].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
}
