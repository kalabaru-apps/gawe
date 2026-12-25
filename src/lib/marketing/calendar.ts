/** Content calendar logic: ISO dates in UTC (no timezone shift), ICS and CSV export. */
import { csvCell } from './csv.ts'

export const PLATFORMS = ['instagram', 'tiktok', 'linkedin', 'x', 'facebook', 'wa_status', 'email'] as const
export type Platform = (typeof PLATFORMS)[number]
export const STATUSES = ['idea', 'draft', 'scheduled', 'posted'] as const
export type Status = (typeof STATUSES)[number]

export interface Post {
  id: string
  /** yyyy-mm-dd */
  date: string
  platform: Platform
  status: Status
  caption: string
}

const pad = (n: number) => String(n).padStart(2, '0')

export function isoDate(y: number, m: number, d: number): string {
  return `${y}-${pad(m)}-${pad(d)}`
}

export function isValidIsoDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return false
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3])
  const dt = new Date(Date.UTC(y, mo - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d
}

export function nextDay(s: string): string {
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + 1))
  return isoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate())
}

/** Monday-first weeks. null marks a padding cell outside the month. */
export function monthGrid(year: number, month: number): (string | null)[][] {
  const lead = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const cells: (string | null)[] = Array(lead).fill(null)
  for (let d = 1; d <= days; d++) cells.push(isoDate(year, month, d))
  while (cells.length % 7) cells.push(null)
  const weeks: (string | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

/** RFC 5545 text escaping. */
export function escapeIcs(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n')
}

const enc = new TextEncoder()

/** Fold to 75 octets per line (RFC 5545 3.1), never splitting a character. */
export function foldLine(line: string): string {
  const out: string[] = []
  let cur = ''
  let bytes = 0
  for (const ch of line) {
    const b = enc.encode(ch).length
    const max = out.length === 0 ? 75 : 74
    if (bytes + b > max) { out.push(cur); cur = ''; bytes = 0 }
    cur += ch
    bytes += b
  }
  out.push(cur)
  return out.join('\r\n ')
}

/** All-day events, one per post. dtstamp is injected so output is deterministic in tests. */
export function toIcs(posts: Post[], dtstamp = '20260101T000000Z'): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gawe//Marketing Calendar//EN', 'CALSCALE:GREGORIAN']
  for (const p of posts) {
    if (!isValidIsoDate(p.date)) continue
    const first = p.caption.split(/\r?\n/)[0] || '(no caption)'
    lines.push(
      'BEGIN:VEVENT',
      `UID:${p.id}@gawe-marketing-calendar`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${p.date.replace(/-/g, '')}`,
      `DTEND;VALUE=DATE:${nextDay(p.date).replace(/-/g, '')}`,
      `SUMMARY:${escapeIcs(`[${p.platform}] ${first}`)}`,
      `DESCRIPTION:${escapeIcs(`Status: ${p.status}\n${p.caption}`)}`,
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return lines.map(foldLine).join('\r\n') + '\r\n'
}

export function toCsv(posts: Post[]): string {
  const head = 'date,platform,status,caption'
  const rows = posts.map((p) => [p.date, p.platform, p.status, p.caption].map(csvCell).join(','))
  return [head, ...rows].join('\r\n') + '\r\n'
}
