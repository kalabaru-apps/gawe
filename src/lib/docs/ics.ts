/** Minimal iCalendar (.ics) parser, RRULE expander and month grid. Pure, no DOM. */

export interface IcsEvent {
  uid: string
  summary: string
  location: string
  allDay: boolean
  start: Date
  end: Date | null
  rrule: string | null
  exdates: Date[]
}
export interface Occurrence { uid: string; summary: string; location: string; allDay: boolean; start: Date; end: Date }
export interface ParseResult { events: IcsEvent[]; unsupported: string[] }

export function unfold(text: string): string[] {
  return text.replace(/\r\n|\r/g, '\n').replace(/\n[ \t]/g, '').split('\n')
}

export function unescapeText(s: string): string {
  return s.replace(/\\([nN,;\\])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c))
}

/**
 * Parse one DTSTART/DTEND/EXDATE value.
 * Z => UTC instant (shown in the user's local time); no Z => floating local time.
 * ponytail: TZID treated as local wall time, add a timezone database when cross-zone accuracy is needed
 */
export function parseIcsDate(value: string): { date: Date; allDay: boolean } | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim())
  if (!m) return null
  const [y, mo, d] = [+m[1], +m[2] - 1, +m[3]]
  if (m[4] === undefined) return { date: new Date(y, mo, d), allDay: true }
  const [h, mi, s] = [+m[4], +m[5], +(m[6] ?? 0)]
  return { date: m[7] ? new Date(Date.UTC(y, mo, d, h, mi, s)) : new Date(y, mo, d, h, mi, s), allDay: false }
}

const KNOWN_RRULE_KEYS = new Set(['FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'BYDAY', 'BYMONTHDAY', 'WKST'])

export function parseIcs(text: string): ParseResult {
  const events: IcsEvent[] = []
  const unsupported: string[] = []
  let cur: Record<string, string[]> | null = null
  let params: Record<string, string> = {}
  let depth = 0 // nested components (VALARM) inside VEVENT
  for (const line of unfold(text)) {
    if (/^BEGIN:VEVENT$/i.test(line)) { cur = {}; params = {}; depth = 0; continue }
    if (!cur) continue
    if (/^BEGIN:/i.test(line)) { depth++; continue }
    if (/^END:VEVENT$/i.test(line)) {
      const ev = buildEvent(cur)
      if (ev) {
        events.push(ev)
        if (ev.rrule && !rruleSupported(ev.rrule)) unsupported.push(ev.summary || '(no title)')
      }
      cur = null
      continue
    }
    if (/^END:/i.test(line)) { depth--; continue }
    if (depth > 0) continue
    const colon = line.indexOf(':')
    if (colon < 0) continue
    const head = line.slice(0, colon)
    const val = line.slice(colon + 1)
    const [name, ...ps] = head.split(';')
    const key = name.toUpperCase()
    void params
    // keep params inline: store "PARAMS|value" for date props so VALUE=DATE / TZID are visible
    cur[key] = [...(cur[key] ?? []), ps.join(';').toUpperCase() + '|' + val]
  }
  return { events, unsupported }
}

function buildEvent(p: Record<string, string[]>): IcsEvent | null {
  const val = (k: string) => (p[k]?.[0] ?? '').split('|').slice(1).join('|')
  const s = parseIcsDate(val('DTSTART'))
  if (!s) return null
  const eStr = val('DTEND')
  const e = eStr ? parseIcsDate(eStr) : null
  const ex: Date[] = []
  for (const raw of p.EXDATE ?? []) {
    for (const piece of raw.split('|').slice(1).join('|').split(',')) {
      const d = parseIcsDate(piece)
      if (d) ex.push(d.date)
    }
  }
  return {
    uid: val('UID') || val('SUMMARY') + val('DTSTART'),
    summary: unescapeText(val('SUMMARY')),
    location: unescapeText(val('LOCATION')),
    allDay: s.allDay,
    start: s.date,
    end: e ? e.date : null,
    rrule: val('RRULE') || null,
    exdates: ex,
  }
}

interface Rule { freq: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'; interval: number; count: number; until: Date | null; byday: number[]; bymonthday: number[] }
const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']

function parseRule(s: string): Rule | null {
  const kv: Record<string, string> = {}
  for (const part of s.split(';')) {
    const [k, v] = part.split('=')
    if (!k || v === undefined) return null
    if (!KNOWN_RRULE_KEYS.has(k.toUpperCase())) return null
    kv[k.toUpperCase()] = v
  }
  const freq = kv.FREQ as Rule['freq']
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(freq)) return null
  const interval = kv.INTERVAL ? parseInt(kv.INTERVAL, 10) : 1
  if (!(interval >= 1)) return null
  let byday: number[] = []
  if (kv.BYDAY) {
    if (freq !== 'WEEKLY') return null
    for (const t of kv.BYDAY.split(',')) {
      const i = DAYS.indexOf(t.toUpperCase())
      if (i < 0) return null // ordinal like 2MO, unsupported
      byday.push(i)
    }
  }
  let bymonthday: number[] = []
  if (kv.BYMONTHDAY) {
    if (freq !== 'MONTHLY') return null
    bymonthday = kv.BYMONTHDAY.split(',').map(Number)
    if (bymonthday.some((n) => !Number.isInteger(n) || n === 0 || Math.abs(n) > 31)) return null
  }
  let until: Date | null = null
  if (kv.UNTIL) {
    const u = parseIcsDate(kv.UNTIL)
    if (!u) return null
    until = u.allDay ? new Date(u.date.getFullYear(), u.date.getMonth(), u.date.getDate(), 23, 59, 59) : u.date
  }
  const count = kv.COUNT ? parseInt(kv.COUNT, 10) : Infinity
  if (!(count >= 1)) return null
  byday = [...new Set(byday)]
  return { freq, interval, count, until, byday, bymonthday }
}

export function rruleSupported(s: string): boolean {
  return parseRule(s) !== null
}

const MAX_CANDIDATES = 20000

function at(base: Date, y: number, m: number, d: number): Date | null {
  const x = new Date(y, m, d, base.getHours(), base.getMinutes(), base.getSeconds())
  return x.getMonth() === ((m % 12) + 12) % 12 && x.getDate() === d ? x : null
}

/** Occurrences whose start falls in [from, to). Non-repeating events are returned if they overlap the range. */
export function expandEvent(ev: IcsEvent, from: Date, to: Date): Occurrence[] {
  const dur = ev.end ? Math.max(0, ev.end.getTime() - ev.start.getTime()) : ev.allDay ? 86400000 : 0
  const mk = (s: Date): Occurrence => ({
    uid: ev.uid, summary: ev.summary, location: ev.location, allDay: ev.allDay, start: s,
    // all-day with local date arithmetic to stay DST-safe
    end: ev.allDay ? new Date(s.getFullYear(), s.getMonth(), s.getDate() + Math.max(1, Math.round(dur / 86400000))) : new Date(s.getTime() + dur),
  })
  const overlaps = (o: Occurrence) => o.start < to && (o.end > from || (o.end.getTime() === o.start.getTime() && o.start >= from))
  const excluded = (d: Date) => ev.exdates.some((x) => (ev.allDay ? x.toDateString() === d.toDateString() : x.getTime() === d.getTime()))
  if (!ev.rrule) return overlaps(mk(ev.start)) ? [mk(ev.start)] : []
  const rule = parseRule(ev.rrule)
  if (!rule) return []
  const out: Occurrence[] = []
  let n = 0
  let cand = 0
  const take = (d: Date): boolean => {
    // returns false to stop
    if (d < ev.start) return true
    if (rule.until && d > rule.until) return false
    if (++n > rule.count) return false
    if (d >= to) return false
    if (!excluded(d)) { const o = mk(d); if (overlaps(o)) out.push(o) }
    return true
  }
  const s = ev.start
  for (let k = 0; k < MAX_CANDIDATES; k++) {
    cand++
    const i = k * rule.interval
    let batch: Date[] = []
    if (rule.freq === 'DAILY') {
      batch = [new Date(s.getFullYear(), s.getMonth(), s.getDate() + i, s.getHours(), s.getMinutes(), s.getSeconds())]
    } else if (rule.freq === 'WEEKLY') {
      const monday = s.getDate() - ((s.getDay() + 6) % 7) + i * 7
      const days = rule.byday.length ? rule.byday : [s.getDay()]
      batch = days
        .map((wd) => new Date(s.getFullYear(), s.getMonth(), monday + ((wd + 6) % 7), s.getHours(), s.getMinutes(), s.getSeconds()))
        .sort((a, b) => a.getTime() - b.getTime())
    } else if (rule.freq === 'MONTHLY') {
      const y = s.getFullYear() + Math.floor((s.getMonth() + i) / 12)
      const m = (s.getMonth() + i) % 12
      const dim = new Date(y, m + 1, 0).getDate()
      const days = (rule.bymonthday.length ? rule.bymonthday : [s.getDate()]).map((d) => (d < 0 ? dim + 1 + d : d)).sort((a, b) => a - b)
      batch = days.map((d) => at(s, y, m, d)).filter((x): x is Date => !!x)
    } else {
      const d = at(s, s.getFullYear() + i, s.getMonth(), s.getDate())
      batch = d ? [d] : []
    }
    for (const d of batch) if (!take(d)) return out
    // stop early once the whole batch is beyond the range (batches are monotonic)
    if (batch.length && batch[0] >= to) break
  }
  void cand
  return out
}

export function expandAll(events: IcsEvent[], from: Date, to: Date): Occurrence[] {
  return events.flatMap((e) => expandEvent(e, from, to)).sort(compareOcc)
}

/** All-day first, then by start time, then title. */
export function compareOcc(a: Occurrence, b: Occurrence): number {
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1
  return a.start.getTime() - b.start.getTime() || a.summary.localeCompare(b.summary)
}

/** Occurrences touching a given calendar day. */
export function occurrencesOnDay(occs: Occurrence[], day: Date): Occurrence[] {
  const s = new Date(day.getFullYear(), day.getMonth(), day.getDate())
  const e = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)
  return occs
    .filter((o) => o.start < e && (o.end > s || (o.end.getTime() === o.start.getTime() && o.start >= s)))
    .sort(compareOcc)
}

export type WeekStart = 'mon' | 'sun'

export interface GridDay { date: Date; inMonth: boolean }

/** 6 weeks x 7 days covering `month` (0-based). */
export function monthGrid(year: number, month: number, weekStart: WeekStart): GridDay[][] {
  const first = new Date(year, month, 1)
  const lead = weekStart === 'mon' ? (first.getDay() + 6) % 7 : first.getDay()
  const weeks: GridDay[][] = []
  for (let w = 0; w < 6; w++) {
    const row: GridDay[] = []
    for (let d = 0; d < 7; d++) {
      const date = new Date(year, month, 1 - lead + w * 7 + d)
      row.push({ date, inMonth: date.getMonth() === month })
    }
    weeks.push(row)
  }
  return weeks
}

/** The 7 days of the week containing `d`. */
export function weekDays(d: Date, weekStart: WeekStart): Date[] {
  const lead = weekStart === 'mon' ? (d.getDay() + 6) % 7 : d.getDay()
  return Array.from({ length: 7 }, (_, i) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - lead + i))
}

/** Earliest start and latest end among events (repeating events counted by their first start and UNTIL if any). */
export function eventRange(events: IcsEvent[]): { from: Date; to: Date } | null {
  if (!events.length) return null
  let from = events[0].start
  let to = events[0].end ?? events[0].start
  for (const e of events) {
    if (e.start < from) from = e.start
    let end = e.end ?? e.start
    if (e.rrule) {
      const u = /UNTIL=([0-9TZ]+)/i.exec(e.rrule)
      const p = u && parseIcsDate(u[1])
      if (p) end = p.date
    }
    if (end > to) to = end
  }
  return { from, to }
}
