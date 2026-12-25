import { diffDays, parseIso } from './dates.ts'
import { toCsv } from './csv.ts'

export interface ChronoEvent {
  id: string
  date: string
  title: string
  source: string
  note: string
}

export interface ChronoRow extends ChronoEvent {
  /** days since the previous event in sorted order, null for the first row */
  gap: number | null
}

/** Sort by date, then title. Events with an invalid date are dropped from the timeline and returned as invalid. */
export function buildChronology(events: ChronoEvent[]): { rows: ChronoRow[]; invalid: ChronoEvent[] } {
  const valid = events.filter((e) => parseIso(e.date)).sort((a, b) => (a.date === b.date ? a.title.localeCompare(b.title) : a.date < b.date ? -1 : 1))
  const invalid = events.filter((e) => !parseIso(e.date))
  const rows = valid.map((e, i) => ({ ...e, gap: i === 0 ? null : diffDays(valid[i - 1].date, e.date) }))
  return { rows, invalid }
}

export function chronologyCsv(rows: ChronoRow[]): string {
  return toCsv(
    ['date', 'event', 'gap_days', 'source', 'note'],
    rows.map((r) => [r.date, r.title, r.gap ?? '', r.source, r.note]),
  )
}
