/**
 * UTM helpers: build, parse and lint campaign URLs. Pure logic, no DOM, no React.
 */

export const UTM_KEYS = ['source', 'medium', 'campaign', 'term', 'content'] as const
export type UtmKey = (typeof UTM_KEYS)[number]
export type UtmValues = Record<UtmKey, string>

export const REQUIRED_UTM: UtmKey[] = ['source', 'medium', 'campaign']
export const EMPTY_UTM: UtmValues = { source: '', medium: '', campaign: '', term: '', content: '' }
export const MEDIUM_SUGGESTIONS = ['cpc', 'email', 'social', 'referral', 'display', 'affiliate', 'sms', 'organic']
export const SOURCE_SUGGESTIONS = ['newsletter', 'instagram', 'facebook', 'linkedin', 'tiktok', 'google', 'whatsapp', 'youtube']

/** Lowercase, trim, and join inner whitespace with underscores. */
export function normalizeUtm(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, '_')
}

/** Split a link into base (no query, no hash), raw query segments and hash. */
function splitUrl(raw: string) {
  const hashAt = raw.indexOf('#')
  const hash = hashAt >= 0 ? raw.slice(hashAt) : ''
  const noHash = hashAt >= 0 ? raw.slice(0, hashAt) : raw
  const qAt = noHash.indexOf('?')
  const base = qAt >= 0 ? noHash.slice(0, qAt) : noHash
  const query = qAt >= 0 ? noHash.slice(qAt + 1) : ''
  const segments = query.split('&').filter((s) => s !== '')
  return { base, segments, hash }
}

/** Error message for a base link that cannot take UTM tags, or null when it can. */
function checkBase(raw: string): string | null {
  if (!raw) return 'Enter a landing page URL.'
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return 'Not a valid URL. Start it with https://'
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return 'Only http and https links can carry UTM tags.'
  return null
}

const isUtmKey = (key: string) => /^utm_/i.test(key)
const keyOf = (seg: string) => {
  const i = seg.indexOf('=')
  return i >= 0 ? seg.slice(0, i) : seg
}

export type BuildResult = { ok: true; url: string } | { ok: false; error: string }

/**
 * Add utm_* tags to a link. Existing non-UTM query params and the #fragment are kept
 * byte for byte; old utm_* tags are replaced. Values are percent-encoded (space becomes %20).
 */
export function buildUtmUrl(base: string, values: UtmValues): BuildResult {
  const raw = base.trim()
  const baseError = checkBase(raw)
  if (baseError) return { ok: false, error: baseError }
  const missing = REQUIRED_UTM.filter((k) => !values[k].trim())
  if (missing.length) return { ok: false, error: `Missing ${missing.map((k) => `utm_${k}`).join(', ')}.` }

  const { base: path, segments, hash } = splitUrl(raw)
  const kept = segments.filter((s) => !isUtmKey(keyOf(s)))
  const tags = UTM_KEYS.filter((k) => values[k].trim()).map((k) => `utm_${k}=${encodeURIComponent(values[k].trim())}`)
  return { ok: true, url: `${path}?${[...kept, ...tags].join('&')}${hash}` }
}

export interface ParsedUtm {
  base: string
  hash: string
  values: UtmValues
  /** utm_* keys outside the standard five, e.g. utm_id */
  unknown: string[]
  /** Non-UTM query params, decoded */
  other: [string, string][]
  issues: string[]
}

/** Form-decode: '+' is a space, then percent-decode. Throws on broken %-encoding. */
function decodeText(s: string): string {
  return decodeURIComponent(s.replace(/\+/g, ' '))
}

/** Read utm_* tags from a link and lint them. */
export function parseUtmUrl(input: string): { ok: true; parsed: ParsedUtm } | { ok: false; error: string } {
  const raw = input.trim()
  const baseError = checkBase(raw)
  if (baseError) return { ok: false, error: baseError }

  const { base, segments, hash } = splitUrl(raw)
  const values: UtmValues = { ...EMPTY_UTM }
  const unknown: string[] = []
  const other: [string, string][] = []
  const issues: string[] = []
  const seen = new Set<string>()
  try {
    for (const seg of segments) {
      const i = seg.indexOf('=')
      const key = decodeText(i >= 0 ? seg.slice(0, i) : seg)
      const value = i >= 0 ? decodeText(seg.slice(i + 1)) : ''
      if (!isUtmKey(key)) {
        other.push([key, value])
        continue
      }
      const name = key.slice(4).toLowerCase()
      if (!(UTM_KEYS as readonly string[]).includes(name)) {
        unknown.push(key)
        continue
      }
      if (seen.has(name)) issues.push(`utm_${name} appears more than once; the last value is shown`)
      seen.add(name)
      values[name as UtmKey] = value
    }
  } catch {
    return { ok: false, error: 'The link has broken %-encoding, so it cannot be decoded.' }
  }
  issues.push(...lintUtm(values))
  return { ok: true, parsed: { base, hash, values, unknown, other, issues } }
}

/** Guidance messages for a set of UTM values. Empty array means clean. */
export function lintUtm(values: UtmValues): string[] {
  const issues: string[] = []
  for (const k of REQUIRED_UTM) if (!values[k].trim()) issues.push(`utm_${k} is required`)
  for (const k of UTM_KEYS) {
    const v = values[k]
    if (!v) continue
    if (v !== v.toLowerCase()) issues.push(`utm_${k} has uppercase letters; "Email" and "email" count as two sources. Use lowercase`)
    if (/\s/.test(v)) issues.push(`utm_${k} has spaces; use underscores instead`)
    if (/[^a-z0-9_.\-\s]/.test(v.toLowerCase())) issues.push(`utm_${k} has symbols; keep to letters, digits, _ - .`)
  }
  return issues
}
