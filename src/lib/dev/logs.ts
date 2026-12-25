/** Log parsing: nginx combined access log, syslog RFC 3164, JSON lines. Pure. Lines that match no format are counted as errors. */
import { csvText, type Cell } from './csv.ts'

export type LogFormat = 'nginx' | 'syslog' | 'json'
export interface LogLine {
  line: number
  format: LogFormat
  /** Epoch ms in UTC, or null when the line has no usable time. */
  ts: number | null
  time: string
  level: string
  status: number | null
  method: string
  path: string
  ip: string
  bytes: number | null
  message: string
}
export interface LogReport {
  lines: LogLine[]
  errors: number
  /** Count per UTC minute ('YYYY-MM-DDTHH:MM'), only minutes that have lines, ascending. */
  timeline: { minute: string; count: number }[]
  topPaths: [string, number][]
  topIps: [string, number][]
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const NGINX = /^(\S+) \S+ \S+ \[([^\]]+)\] "(\S+) (\S+)[^"]*" (\d{3}) (\d+|-)/
const NGINX_DATE = /^(\d{2})\/([A-Za-z]{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})$/
const SYSLOG = /^(?:<(\d{1,3})>)?([A-Z][a-z]{2}) +(\d{1,2}) (\d{2}):(\d{2}):(\d{2}) (\S+) ([^:\[\s]+)(?:\[\d+\])?: (.*)$/
const SYSLOG_LEVELS = ['emerg', 'alert', 'crit', 'error', 'warning', 'notice', 'info', 'debug']

/** Parse one non-empty line. Returns null when no format matches. `year` is needed for syslog, which has no year. */
export function parseLogLine(raw: string, lineNo: number, year: number): LogLine | null {
  const base = { line: lineNo, time: '', ts: null as number | null, status: null as number | null, method: '', path: '', ip: '', bytes: null as number | null }

  const n = NGINX.exec(raw)
  if (n) {
    const d = NGINX_DATE.exec(n[2])
    const status = Number(n[5])
    let ts: number | null = null
    if (d && MONTHS.includes(d[2])) {
      const off = (Number(d[8]) * 60 + Number(d[9])) * 60000 * (d[7] === '+' ? 1 : -1)
      ts = Date.UTC(Number(d[3]), MONTHS.indexOf(d[2]), Number(d[1]), Number(d[4]), Number(d[5]), Number(d[6])) - off
    }
    const path = n[4].split('?')[0]
    return {
      ...base, format: 'nginx', ts, time: ts === null ? n[2] : new Date(ts).toISOString(),
      level: status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info', status,
      method: n[3], path, ip: n[1], bytes: n[6] === '-' ? null : Number(n[6]),
      message: `${n[3]} ${path} ${status}`,
    }
  }

  const s = SYSLOG.exec(raw)
  if (s && MONTHS.includes(s[2])) {
    const ts = Date.UTC(year, MONTHS.indexOf(s[2]), Number(s[3]), Number(s[4]), Number(s[5]), Number(s[6]))
    return {
      ...base, format: 'syslog', ts, time: new Date(ts).toISOString(),
      level: s[1] === undefined ? 'info' : SYSLOG_LEVELS[Number(s[1]) % 8],
      message: `${s[8]}: ${s[9]}`,
    }
  }

  if (raw.startsWith('{')) {
    let o: Record<string, unknown>
    try { o = JSON.parse(raw) } catch { return null }
    if (!o || typeof o !== 'object') return null
    const t = o.time ?? o.timestamp ?? o.ts ?? o['@timestamp']
    const ts = typeof t === 'number' ? (t > 1e12 ? t : t * 1000) : typeof t === 'string' ? Date.parse(t) : NaN
    const status = Number(o.status)
    return {
      ...base, format: 'json', ts: Number.isFinite(ts) ? ts : null,
      time: typeof t === 'string' || typeof t === 'number' ? String(t) : '',
      level: String(o.level ?? o.severity ?? 'info').toLowerCase(),
      status: Number.isFinite(status) && o.status !== undefined ? status : null,
      method: String(o.method ?? ''), path: String(o.path ?? o.url ?? ''), ip: String(o.ip ?? o.remote_addr ?? ''),
      message: String(o.msg ?? o.message ?? ''),
    }
  }
  return null
}

const topN = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 10)

export function parseLogs(text: string, year = new Date().getUTCFullYear()): LogReport {
  const lines: LogLine[] = []
  let errors = 0
  text.split(/\r?\n/).forEach((raw, i) => {
    if (!raw.trim()) return
    const p = parseLogLine(raw, i + 1, year)
    if (p) lines.push(p)
    else errors++
  })

  const perMinute = new Map<number, number>()
  const paths = new Map<string, number>()
  const ips = new Map<string, number>()
  for (const l of lines) {
    if (l.ts !== null) perMinute.set(Math.floor(l.ts / 60000), (perMinute.get(Math.floor(l.ts / 60000)) ?? 0) + 1)
    if (l.path) paths.set(l.path, (paths.get(l.path) ?? 0) + 1)
    if (l.ip) ips.set(l.ip, (ips.get(l.ip) ?? 0) + 1)
  }

  return {
    lines,
    errors,
    timeline: [...perMinute.entries()].sort((a, b) => a[0] - b[0]).map(([m, count]) => ({ minute: new Date(m * 60000).toISOString().slice(0, 16), count })),
    topPaths: topN(paths),
    topIps: topN(ips),
  }
}

/** status: '' (any), an exact code like '404', or a class like '5xx'. level: '' (any) or a level name. */
export function filterLogs(lines: LogLine[], f: { status: string; level: string }): LogLine[] {
  return lines.filter((l) => {
    if (f.level && l.level !== f.level) return false
    if (!f.status) return true
    if (/^\dxx$/i.test(f.status)) return l.status !== null && Math.floor(l.status / 100) === Number(f.status[0])
    return l.status === Number(f.status)
  })
}

export function logsToCsv(lines: LogLine[]): string {
  const rows: Cell[][] = lines.map((l) => [l.line, l.format, l.time, l.level, l.status ?? '', l.method, l.path, l.ip, l.bytes ?? '', l.message])
  return csvText(['line', 'format', 'time', 'level', 'status', 'method', 'path', 'ip', 'bytes', 'message'], rows)
}
