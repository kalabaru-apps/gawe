// Rate-limit header parsing and backoff schedule. Pure logic: no fetch, no DOM, no Date.now() unless passed in.

export interface RateInfo {
  limit?: number
  remaining?: number
  /** Seconds from `now` until the quota resets */
  resetSeconds?: number
  retryAfterSeconds?: number
  /** IETF RateLimit-Policy entries (draft): quota and window in seconds */
  policies: { quota: number; windowSeconds?: number }[]
  notes: string[]
}

/** Epoch values this large are read as Unix time, smaller ones as seconds from now. */
const EPOCH_THRESHOLD = 1_000_000_000

function headerMap(text: string): Map<string, string> {
  const map = new Map<string, string>()
  for (const raw of text.split(/\r?\n/)) {
    const idx = raw.indexOf(':')
    if (idx < 1) continue
    const name = raw.slice(0, idx).trim().toLowerCase()
    const value = raw.slice(idx + 1).trim()
    if (!map.has(name)) map.set(name, value)
  }
  return map
}

function secondsFromReset(value: string, now: number): number | undefined {
  const n = Number(value)
  if (!Number.isFinite(n)) return undefined
  if (n >= EPOCH_THRESHOLD) return Math.max(0, n - now / 1000)
  return Math.max(0, n)
}

/** RateLimit / RateLimit-Policy (IETF draft). Accepts `limit=`/`remaining=`/`reset=` or draft-08 `r=`/`t=`. */
function parseDraftParams(value: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const part of value.split(/[;,]/)) {
    const eq = part.indexOf('=')
    if (eq < 1) continue
    out[part.slice(0, eq).trim().toLowerCase()] = part.slice(eq + 1).trim().replace(/^"|"$/g, '')
  }
  return out
}

/** `now` is epoch milliseconds, passed in so results are reproducible. */
export function parseRateHeaders(text: string, now: number): RateInfo {
  const h = headerMap(text)
  const info: RateInfo = { policies: [], notes: [] }

  const num = (v?: string) => (v !== undefined && /^\d+$/.test(v) ? Number(v) : undefined)

  const xLimit = num(h.get('x-ratelimit-limit'))
  const xRemaining = num(h.get('x-ratelimit-remaining'))
  const xReset = h.get('x-ratelimit-reset')
  const draft = h.get('ratelimit')
  const dp = draft ? parseDraftParams(draft) : {}

  info.limit = xLimit ?? num(dp.limit)
  info.remaining = xRemaining ?? num(dp.remaining ?? dp.r)
  const resetRaw = xReset ?? dp.reset ?? dp.t
  if (resetRaw !== undefined) {
    info.resetSeconds = secondsFromReset(resetRaw, now)
    if (info.resetSeconds === undefined) info.notes.push(`Reset value "${resetRaw}" is not a number.`)
    else if (Number(resetRaw) >= EPOCH_THRESHOLD) info.notes.push('Reset read as Unix epoch.')
  }
  if (draft && info.limit === undefined && info.remaining === undefined && info.resetSeconds === undefined) {
    info.notes.push('RateLimit header present but no limit, remaining or reset found (draft syntax).')
  }

  const policy = h.get('ratelimit-policy')
  if (policy) {
    for (const item of policy.split(',')) {
      const parts = item.split(';').map((p) => p.trim())
      const quota = Number(parts[0].replace(/^"|"$/g, ''))
      if (!Number.isFinite(quota)) continue
      const w = parts.find((p) => /^w=/i.test(p))
      info.policies.push({ quota, windowSeconds: w ? Number(w.slice(2)) : undefined })
    }
  }

  const retry = h.get('retry-after')
  if (retry !== undefined) {
    if (/^\d+$/.test(retry)) {
      info.retryAfterSeconds = Number(retry)
    } else {
      const t = Date.parse(retry)
      if (Number.isNaN(t)) info.notes.push(`Retry-After "${retry}" is neither seconds nor an HTTP date.`)
      else info.retryAfterSeconds = Math.max(0, (t - now) / 1000)
    }
  }
  return info
}

export interface NextAllowed {
  /** Seconds to wait, or null when the headers do not say */
  waitSeconds: number | null
  source: string
}

export function nextAllowed(info: RateInfo): NextAllowed {
  if (info.retryAfterSeconds !== undefined) return { waitSeconds: info.retryAfterSeconds, source: 'Retry-After' }
  if (info.remaining === 0 && info.resetSeconds !== undefined) return { waitSeconds: info.resetSeconds, source: 'Reset (quota exhausted)' }
  if (info.remaining !== undefined && info.remaining > 0) return { waitSeconds: 0, source: 'Quota left' }
  return { waitSeconds: null, source: 'Not enough headers' }
}

/** Deterministic PRNG (mulberry32) so a jittered schedule can be reproduced from its seed. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function backoffError(base: number, cap: number, attempts: number): string | null {
  if (!(base > 0)) return 'Base must be greater than 0.'
  if (!(cap >= base)) return 'Cap must be at least the base.'
  if (!(attempts >= 1 && attempts <= 50 && Number.isInteger(attempts))) return 'Attempts must be a whole number from 1 to 50.'
  return null
}

/** Exponential backoff: min(cap, base * 2^n) seconds. With jitter, full jitter: uniform in [0, that value]. */
export function backoffSchedule(opts: { base: number; cap: number; attempts: number; jitter: boolean; seed: number }): number[] {
  const rand = mulberry32(opts.seed)
  const out: number[] = []
  for (let n = 0; n < opts.attempts; n++) {
    const ceiling = Math.min(opts.cap, opts.base * 2 ** n)
    out.push(opts.jitter ? rand() * ceiling : ceiling)
  }
  return out
}
