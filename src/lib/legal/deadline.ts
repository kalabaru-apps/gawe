import { addDaysIso, diffDays, parseIso, toIso, weekday } from './dates.ts'

export type DeadlineErr = 'bad-date' | 'bad-amount' | 'too-large'

export interface DeadlineInput {
  start: string
  amount: number
  unit: 'day' | 'month'
  /** calendar: count every day, then move a landing day on a non-working day forward. working: count working days only. */
  mode: 'calendar' | 'working'
  /** ISO dates of holidays to skip (from src/data/holidays-id.ts) */
  holidays: string[]
}

export type DeadlineResult =
  | { ok: false; error: DeadlineErr }
  | { ok: true; end: string; rawEnd: string; shifted: boolean; skipped: number; calendarDays: number }

export function isWorkingDay(iso: string, holidays: Set<string>): boolean {
  const w = weekday(iso)
  return w >= 1 && w <= 5 && !holidays.has(iso)
}

/** Add months keeping the day of month; clamps to the last day when the target month is shorter. */
export function addMonthsIso(iso: string, n: number): string {
  const d = parseIso(iso)
  if (!d) return iso
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + n
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  return toIso(new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), last))))
}

export function computeDeadline(input: DeadlineInput): DeadlineResult {
  if (!parseIso(input.start)) return { ok: false, error: 'bad-date' }
  const max = input.unit === 'day' ? 3650 : 120
  if (!Number.isInteger(input.amount) || input.amount < 1) return { ok: false, error: 'bad-amount' }
  if (input.amount > max) return { ok: false, error: 'too-large' }
  const holidays = new Set(input.holidays)

  if (input.unit === 'month') {
    const rawEnd = addMonthsIso(input.start, input.amount)
    let end = rawEnd
    while (!isWorkingDay(end, holidays)) end = addDaysIso(end, 1)
    return { ok: true, end, rawEnd, shifted: end !== rawEnd, skipped: 0, calendarDays: diffDays(input.start, end) }
  }

  if (input.mode === 'calendar') {
    const rawEnd = addDaysIso(input.start, input.amount)
    let end = rawEnd
    while (!isWorkingDay(end, holidays)) end = addDaysIso(end, 1)
    return { ok: true, end, rawEnd, shifted: end !== rawEnd, skipped: 0, calendarDays: diffDays(input.start, end) }
  }

  // working days: count only working days after start
  let cursor = input.start, counted = 0
  while (counted < input.amount) {
    cursor = addDaysIso(cursor, 1)
    if (isWorkingDay(cursor, holidays)) counted++
  }
  const calendarDays = diffDays(input.start, cursor)
  return { ok: true, end: cursor, rawEnd: cursor, shifted: false, skipped: calendarDays - input.amount, calendarDays }
}
