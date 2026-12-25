// Hashtag set helpers. Pure.

export type CaseStyle = 'lower' | 'camel' | 'keep'

const CLEAN = /[^\p{L}\p{N}_]/gu

/** Turn free text into a bare tag (no #). camel: words split on space, hyphen, underscore get a capital first letter. */
export function normalizeTag(raw: string, style: CaseStyle = 'keep'): string {
  const s = raw.trim().replace(/^#+/, '')
  if (style === 'lower') return s.replace(CLEAN, '').toLowerCase()
  if (style === 'camel') {
    return s
      .split(/[\s_-]+/)
      .map((w) => w.replace(CLEAN, ''))
      .filter(Boolean)
      .map((w) => w[0].toUpperCase() + w.slice(1))
      .join('')
  }
  return s.replace(CLEAN, '')
}

/** Split pasted text on whitespace, commas and '#'. */
export function parseTags(text: string, style: CaseStyle = 'keep'): string[] {
  return text
    .split(/[\s,#]+/)
    .map((t) => normalizeTag(t, style))
    .filter(Boolean)
}

export function dedupe(tags: string[]): string[] {
  const seen = new Set<string>()
  return tags.filter((t) => {
    const k = t.toLowerCase()
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

export type Problem = 'empty' | 'space' | 'punct' | 'digits' | 'long' | 'dup'
/** Checks the raw text a user typed. 'digits' and 'long' are warnings, the rest are errors. */
export function checkTag(raw: string, others: string[] = [], maxLen = 30): Problem[] {
  const s = raw.trim().replace(/^#/, '')
  const out: Problem[] = []
  if (!s) return ['empty']
  if (/\s/.test(s)) out.push('space')
  if (/[^\p{L}\p{N}_\s]/u.test(s)) out.push('punct')
  if (/^\d+$/.test(s)) out.push('digits')
  if ([...s].length > maxLen) out.push('long')
  if (others.some((o) => o.toLowerCase() === s.toLowerCase())) out.push('dup')
  return out
}
export const isError = (p: Problem) => p === 'empty' || p === 'space' || p === 'punct' || p === 'dup'

export const union = (a: string[], b: string[]) => dedupe([...a, ...b])
export const subtract = (a: string[], b: string[]) => {
  const s = new Set(b.map((x) => x.toLowerCase()))
  return a.filter((x) => !s.has(x.toLowerCase()))
}
export const intersect = (a: string[], b: string[]) => {
  const s = new Set(b.map((x) => x.toLowerCase()))
  return dedupe(a.filter((x) => s.has(x.toLowerCase())))
}

export type Sep = 'space' | 'newline' | 'comma'
export function format(tags: string[], sep: Sep = 'space'): string {
  return tags.map((t) => '#' + t).join(sep === 'space' ? ' ' : sep === 'newline' ? '\n' : ', ')
}
/** Length of the space-separated form, counting '#'. */
export const charCount = (tags: string[]) => format(tags, 'space').length

export function sample(tags: string[], n: number, rnd: () => number = Math.random): string[] {
  const a = [...tags]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a.slice(0, Math.max(0, n))
}

export function move<T>(a: T[], i: number, d: -1 | 1): T[] {
  const j = i + d
  if (j < 0 || j >= a.length) return a
  const b = [...a]
  ;[b[i], b[j]] = [b[j], b[i]]
  return b
}

export interface TagSet { id: string; name: string; tags: string[] }
export function parseSets(json: string): TagSet[] | null {
  try {
    const v = JSON.parse(json)
    if (!Array.isArray(v)) return null
    return v
      .filter((s) => s && typeof s.name === 'string' && Array.isArray(s.tags))
      .map((s, i) => ({ id: typeof s.id === 'string' ? s.id : `s${i}`, name: s.name.slice(0, 80), tags: dedupe(s.tags.filter((t: unknown) => typeof t === 'string').map((t: string) => normalizeTag(t)).filter(Boolean)) }))
  } catch {
    return null
  }
}
