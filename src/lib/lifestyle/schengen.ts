// Schengen 90/180 rule: at most 90 days in any 180-day window ending on any day.
// Days are UTC-midnight day numbers so DST never shifts a count.
// Rough guide, verify with official sources.

const MS_DAY = 86_400_000
export const LIMIT_DAYS = 90
export const WINDOW_DAYS = 180

/** "YYYY-MM-DD" to UTC day number, or null when invalid. */
export function toDayNum(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return null
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3])
  const d = new Date(t)
  if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null
  return t / MS_DAY
}

/** UTC day number to "YYYY-MM-DD". */
export function fromDayNum(n: number): string {
  return new Date(n * MS_DAY).toISOString().slice(0, 10)
}

/** Add calendar months to a day number, clamping to the last day of the target month. */
export function addMonthsDay(n: number, months: number): number {
  const d = new Date(n * MS_DAY)
  const y = d.getUTCFullYear()
  const mo = d.getUTCMonth() + months
  const day = d.getUTCDate()
  const lastDay = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate()
  return Date.UTC(y, mo, Math.min(day, lastDay)) / MS_DAY
}

export interface Trip { entry: string; exit: string }

/** Set of day numbers spent in Schengen. Entry and exit both count. Invalid or reversed trips are skipped. */
export function stayDays(trips: Trip[]): Set<number> {
  const days = new Set<number>()
  for (const t of trips) {
    const a = toDayNum(t.entry)
    const b = toDayNum(t.exit)
    if (a === null || b === null || b < a) continue
    for (let d = a; d <= b; d++) days.add(d)
  }
  return days
}

/** Days inside the 180-day window ending on (and including) ref. */
export function windowCount(days: Set<number>, ref: number, extra?: Set<number>): number {
  let c = 0
  for (let d = ref - WINDOW_DAYS + 1; d <= ref; d++) {
    if (days.has(d) || extra?.has(d)) c++
  }
  return c
}

/** First day (ISO) whose trailing window exceeds 90 days, or null. Scans only up to the last trip day. */
export function firstViolation(days: Set<number>): string | null {
  if (days.size === 0) return null
  const sorted = [...days].sort((a, b) => a - b)
  for (const ref of sorted) {
    // Counts only change on stay days, and a violation must end on a stay day.
    if (windowCount(days, ref) > LIMIT_DAYS) return fromDayNum(ref)
  }
  return null
}

/**
 * Earliest start (day number) for a new 90-day stay that keeps every window at or under 90,
 * searching forward from `from`. Returns null if none in `horizon` days.
 */
export function earliestNewStart(days: Set<number>, from: number, horizon = 400): number | null {
  for (let s = from; s <= from + horizon; s++) {
    const extra = new Set<number>()
    for (let d = s; d < s + LIMIT_DAYS; d++) extra.add(d)
    let ok = true
    // Windows ending from the start of the new stay through its end plus one full window.
    for (let ref = s; ref <= s + LIMIT_DAYS - 1 + WINDOW_DAYS && ok; ref++) {
      if (windowCount(days, ref, extra) > LIMIT_DAYS) ok = false
    }
    if (ok) return s
  }
  return null
}

/** Passport: valid until expiry must be at least 3 months past planned departure. Rule of thumb, verify. */
export function passportOk(expiry: string, departure: string): { ok: boolean; requiredBy: string | null } {
  const e = toDayNum(expiry)
  const d = toDayNum(departure)
  if (e === null || d === null) return { ok: false, requiredBy: null }
  const need = addMonthsDay(d, 3)
  return { ok: e >= need, requiredBy: fromDayNum(need) }
}
