/** HAR analysis: rows, waterfall offsets, audit flags, CSV. Pure: no network, no DOM. */
import { csvText, type Cell } from './csv.ts'

export interface HarRow {
  index: number
  method: string
  url: string
  host: string
  status: number
  mime: string
  bytes: number
  time: number
  startMs: number
  /** Waterfall bar offset and width, percent of the whole span. */
  left: number
  width: number
  compressed: boolean
  cacheControl: string
  third: boolean
}
export type HarFlagKind = 'uncompressed' | 'client-error' | 'server-error' | 'no-cache'
export interface HarFlag { index: number; kind: HarFlagKind }
export interface HarReport {
  rows: HarRow[]
  spanMs: number
  totalBytes: number
  slowest: HarRow[]
  flags: HarFlag[]
  firstParty: string
  thirdPartyHosts: string[]
}

interface RawHeader { name?: string; value?: string }
interface RawEntry {
  startedDateTime?: string
  time?: number
  timings?: Record<string, number>
  request?: { method?: string; url?: string }
  response?: { status?: number; headers?: RawHeader[]; bodySize?: number; content?: { size?: number; mimeType?: string } }
}

// ponytail: text threshold is 1 KB and the list of text MIME types is short. Add more types when needed.
const TEXT_MIME = /^(text\/|application\/(json|javascript|xml|x-javascript|ld\+json)|image\/svg)/i
const COMPRESSED = /^(gzip|br|deflate|zstd)/i

const headerOf = (hs: RawHeader[] | undefined, name: string) =>
  (hs ?? []).find((h) => h.name?.toLowerCase() === name)?.value ?? ''

const hostOf = (url: string) => {
  try { return new URL(url).host } catch { return '' }
}

export function analyzeHar(text: string): HarReport {
  let doc: { log?: { entries?: unknown } }
  try { doc = JSON.parse(text) } catch { throw new Error('Not valid JSON. Export a .har file from the browser Network tab.') }
  if (!Array.isArray(doc?.log?.entries)) throw new Error('Not a HAR file: log.entries is missing.')
  const entries = doc.log.entries as RawEntry[]

  const base = entries.map((e, i) => {
    const url = e.request?.url ?? ''
    const headers = e.response?.headers
    const time = typeof e.time === 'number' ? e.time : Object.values(e.timings ?? {}).reduce((s, v) => s + (v > 0 ? v : 0), 0)
    const content = e.response?.content
    const bodySize = e.response?.bodySize ?? -1
    return {
      index: i,
      method: e.request?.method ?? '',
      url,
      host: hostOf(url),
      status: e.response?.status ?? 0,
      mime: content?.mimeType ?? '',
      bytes: Math.max(0, bodySize >= 0 ? bodySize : content?.size ?? 0),
      time: Math.max(0, time),
      startMs: Date.parse(e.startedDateTime ?? '') || 0,
      compressed: COMPRESSED.test(headerOf(headers, 'content-encoding')),
      cacheControl: headerOf(headers, 'cache-control'),
      hasExpires: headerOf(headers, 'expires') !== '',
    }
  })

  const firstParty = base[0]?.host ?? ''
  const minStart = base.reduce((m, r) => Math.min(m, r.startMs), Infinity)
  const maxEnd = base.reduce((m, r) => Math.max(m, r.startMs + r.time), -Infinity)
  const spanMs = base.length ? Math.max(maxEnd - minStart, 1) : 0

  const rows: HarRow[] = base.map((r) => ({
    index: r.index, method: r.method, url: r.url, host: r.host, status: r.status, mime: r.mime,
    bytes: r.bytes, time: r.time, startMs: r.startMs,
    left: base.length ? ((r.startMs - minStart) / spanMs) * 100 : 0,
    width: base.length ? (r.time / spanMs) * 100 : 0,
    compressed: r.compressed, cacheControl: r.cacheControl,
    third: r.host !== '' && r.host !== firstParty,
  }))

  const flags: HarFlag[] = []
  base.forEach((r) => {
    if (r.status >= 500) flags.push({ index: r.index, kind: 'server-error' })
    else if (r.status >= 400) flags.push({ index: r.index, kind: 'client-error' })
    if (TEXT_MIME.test(r.mime) && !r.compressed && r.bytes >= 1024) flags.push({ index: r.index, kind: 'uncompressed' })
    if (r.status === 200 && !r.cacheControl && !r.hasExpires) flags.push({ index: r.index, kind: 'no-cache' })
  })

  const thirdPartyHosts = [...new Set(rows.filter((r) => r.third).map((r) => r.host))].sort()
  return {
    rows,
    spanMs,
    totalBytes: rows.reduce((s, r) => s + r.bytes, 0),
    slowest: [...rows].sort((a, b) => b.time - a.time).slice(0, 5),
    flags,
    firstParty,
    thirdPartyHosts,
  }
}

export function harToCsv(rows: HarRow[]): string {
  const data: Cell[][] = rows.map((r) => [r.index + 1, r.method, r.status, r.mime, r.bytes, Math.round(r.time), Math.round(r.startMs), r.host, r.url, r.compressed, r.cacheControl, r.third])
  return csvText(['index', 'method', 'status', 'mime', 'bytes', 'time_ms', 'start_ms', 'host', 'url', 'compressed', 'cache_control', 'third_party'], data)
}

/** Small sample: page, a compressed third-party script, and a 404. */
export const HAR_SAMPLE = JSON.stringify({
  log: {
    version: '1.2',
    entries: [
      { startedDateTime: '2026-01-01T10:00:00.000Z', time: 120, request: { method: 'GET', url: 'https://example.com/' },
        response: { status: 200, headers: [{ name: 'Content-Type', value: 'text/html' }], bodySize: 5120, content: { size: 5120, mimeType: 'text/html' } } },
      { startedDateTime: '2026-01-01T10:00:00.150Z', time: 300, request: { method: 'GET', url: 'https://cdn.example.net/app.js' },
        response: { status: 200, headers: [{ name: 'Content-Type', value: 'application/javascript' }, { name: 'Content-Encoding', value: 'gzip' }, { name: 'Cache-Control', value: 'public, max-age=3600' }], bodySize: 40000, content: { size: 90000, mimeType: 'application/javascript' } } },
      { startedDateTime: '2026-01-01T10:00:00.400Z', time: 80, request: { method: 'GET', url: 'https://example.com/missing' },
        response: { status: 404, headers: [], bodySize: 200, content: { size: 200, mimeType: 'text/html' } } },
    ],
  },
}, null, 2)
