// Redirect chain analysis from pasted response headers (devtools copies). Never fetches.
// Pure logic: no fetch, no DOM.

export type HopKind = 'http' | 'meta' | 'final' | 'error'

export interface Hop {
  index: number
  requestUrl?: string
  kind: HopKind
  status?: number
  statusClass: string
  location?: string
  target?: string
  note: string
}

export interface TraceResult {
  hops: Hop[]
  startUrl?: string
  finalUrl?: string
  finalStatus?: number
  redirectCount: number
  tooManyHops: boolean
  loop: { at: number; url: string } | null
  httpToHttps: number
  httpsToHttp: number
  errors: string[]
}

export const MAX_HOPS = 5

const STATUS_RE = /^(?:HTTP\/[\d.]+\s+|status(?: code)?\s*:\s*)(\d{3})\b/i
const LOCATION_RE = /^location\s*:\s*(.+)$/i
const REQUEST_RE = /^(?:request url|url)\s*:\s*(\S+)/i
const META_RE = /<meta[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/i
const META_URL_RE = /url\s*=\s*['"]?([^'";>\s]+)/i

function normUrl(u: string): string {
  try {
    return new URL(u).href
  } catch {
    return u
  }
}

/** Splits pasted text into hop blocks (separated by blank lines). */
export function parseBlocks(text: string): string[][] {
  const blocks: string[][] = []
  let cur: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) {
      if (cur.length) blocks.push(cur)
      cur = []
    } else {
      cur.push(line)
    }
  }
  if (cur.length) blocks.push(cur)
  return blocks
}

export function traceRedirects(text: string): TraceResult {
  const errors: string[] = []
  const hops: Hop[] = []
  let startUrl: string | undefined
  let base: string | undefined

  parseBlocks(text).forEach((block, i) => {
    const index = i + 1
    let requestUrl: string | undefined
    let status: number | undefined
    let location: string | undefined
    let meta: string | undefined

    for (const line of block) {
      const req = line.match(REQUEST_RE)
      if (req && status === undefined) requestUrl = req[1]
      const st = line.match(STATUS_RE)
      if (st) status = Number(st[1])
      const loc = line.match(LOCATION_RE)
      if (loc) location = loc[1].trim()
      const mt = line.match(META_RE)
      if (mt) {
        const u = mt[0].match(META_URL_RE)
        meta = u ? u[1] : ''
      }
    }

    if (!requestUrl && base) requestUrl = base
    if (i === 0) startUrl = requestUrl
    const statusClass = status === undefined ? (meta !== undefined ? 'meta' : '?') : `${Math.floor(status / 100)}xx`

    let target: string | undefined
    let kind: HopKind
    let note: string

    if (meta !== undefined && (status === undefined || status < 300 || status >= 400)) {
      kind = 'meta'
      note = 'Meta refresh: browser redirects after the page loads, not an HTTP redirect.'
      if (!meta) {
        kind = 'error'
        note = 'Meta refresh without a url= target.'
      } else {
        target = meta
      }
    } else if (status !== undefined && status >= 300 && status < 400) {
      if (location) {
        kind = 'http'
        note = `${status} redirect.`
        target = location
      } else {
        kind = 'error'
        note = `${status} without a Location header: chain stops here.`
      }
    } else if (status !== undefined) {
      kind = 'final'
      note = status >= 400 ? `Final response is an error (${status}).` : `Final response (${status}).`
    } else {
      kind = 'error'
      note = 'No status line found in this block.'
      errors.push(`Block ${index}: no status line found.`)
    }

    let resolved: string | undefined
    if (target !== undefined) {
      const from = requestUrl ?? base
      try {
        resolved = from ? new URL(target, from).href : new URL(target).href
      } catch {
        kind = 'error'
        note = `Location is not a valid URL: ${target}`
        errors.push(`Block ${index}: invalid Location "${target}".`)
      }
    }

    hops.push({ index, requestUrl, kind, status, statusClass, location, target: resolved, note })
    if (resolved) base = resolved
    else if (kind === 'final' && requestUrl) base = requestUrl
  })

  const redirects = hops.filter((h) => h.kind === 'http' || h.kind === 'meta')
  const last = hops[hops.length - 1]
  const finalUrl = last ? (last.target ?? last.requestUrl) : undefined
  const finalStatus = last?.kind === 'final' ? last.status : undefined

  // Loop: any URL seen twice in the request sequence.
  const seen = new Map<string, number>()
  let loop: TraceResult['loop'] = null
  const urls: string[] = []
  if (startUrl) urls.push(normUrl(startUrl))
  for (const h of hops) if (h.target) urls.push(normUrl(h.target))
  for (let i = 0; i < urls.length; i++) {
    const u = urls[i]
    if (!loop && seen.has(u)) loop = { at: i, url: u }
    if (!seen.has(u)) seen.set(u, i)
  }

  let httpToHttps = 0
  let httpsToHttp = 0
  for (const h of hops) {
    if (!h.requestUrl || !h.target) continue
    try {
      const from = new URL(h.requestUrl).protocol
      const to = new URL(h.target).protocol
      if (from === 'http:' && to === 'https:') httpToHttps++
      if (from === 'https:' && to === 'http:') httpsToHttp++
    } catch {
      /* invalid URLs already reported */
    }
  }

  return {
    hops,
    startUrl,
    finalUrl,
    finalStatus,
    redirectCount: redirects.length,
    tooManyHops: redirects.length > MAX_HOPS,
    loop,
    httpToHttps,
    httpsToHttp,
    errors,
  }
}
