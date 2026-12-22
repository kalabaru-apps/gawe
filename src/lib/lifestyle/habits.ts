// Pure logic for habit streaks and the 12-week window. Dates are local "YYYY-MM-DD" strings.
// Never use toISOString here: it returns UTC and shifts the day for users ahead of or behind UTC.

export type HabitLog = Record<string, string[]>

export function localDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Add days to a YYYY-MM-DD string using UTC math on the calendar parts (no DST drift). */
export function addDays(ymd: string, n: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`
}

/**
 * Current streak: consecutive done days ending today. If today is not done yet,
 * the streak ends yesterday, so it does not read 0 mid-day.
 */
export function currentStreak(dates: string[], today: string): number {
  const set = new Set(dates)
  let day = set.has(today) ? today : addDays(today, -1)
  let n = 0
  while (set.has(day)) {
    n++
    day = addDays(day, -1)
  }
  return n
}

export function longestStreak(dates: string[]): number {
  const sorted = [...new Set(dates)].sort()
  let best = 0
  let run = 0
  let prev = ''
  for (const d of sorted) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return best
}

// ponytail: heatmap starts on today's offset, not a Monday-aligned calendar, add weekday alignment when users ask for it.
/** `weeks` x 7 days ending today, oldest first. Index i: column = floor(i/7) (week), row = i%7. */
export function heatmapDays(today: string, weeks = 12): string[] {
  const n = weeks * 7
  return Array.from({ length: n }, (_, i) => addDays(today, i - (n - 1)))
}

export function toggleDay(dates: string[], day: string): string[] {
  return dates.includes(day) ? dates.filter((d) => d !== day) : [...dates, day]
}
