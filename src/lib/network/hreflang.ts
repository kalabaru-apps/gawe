// hreflang and canonical helpers. Pure. Code lists are common subsets only: unknown codes warn, they never fail.

// ponytail: subset of ISO 639-1 and ISO 3166-1 alpha-2, add the full registries when users hit false "unknown" warnings
export const LANGS = new Set(('ar bg bn ca cs da de el en es et fa fi fr he hi hr hu id is it ja ko lt lv ms nb nl no pl pt ro ru sk sl sr sv sw ta th tl tr uk ur vi zh').split(' '))
export const REGIONS = new Set(('AE AR AT AU BD BE BR CA CH CL CN CO CZ DE DK DZ EG ES FI FR GB GR HK HU ID IE IL IN IT JP KE KR MA MX MY NG NL NO NZ PE PH PK PL PT RO RU SA SE SG TH TR TW UA US VN ZA').split(' '))
const SCRIPTS = new Set(['Hans', 'Hant', 'Latn', 'Cyrl', 'Arab'])

export interface Alt { code: string; url: string }
export interface Issue { key: string; level: 'error' | 'warn'; detail?: string }

/** Check one hreflang value. `x-default` is valid. Syntax errors are errors; unlisted codes are warnings. */
export function checkCode(raw: string): Issue[] {
  const code = raw.trim()
  if (code === '') return [{ key: 'codeEmpty', level: 'error' }]
  if (code.toLowerCase() === 'x-default') return code === 'x-default' ? [] : [{ key: 'codeCase', level: 'warn' }]
  const m = /^([a-zA-Z]{2,3})(?:-([a-zA-Z]{4}))?(?:-([a-zA-Z]{2}|\d{3}))?$/.exec(code)
  if (!m) return [{ key: 'codeSyntax', level: 'error', detail: code }]
  const out: Issue[] = []
  const [, lang, script, region] = m
  if (lang.toLowerCase() === 'en' && region === 'UK') out.push({ key: 'ukCode', level: 'error' })
  if (!LANGS.has(lang.toLowerCase())) out.push({ key: 'langUnknown', level: 'warn', detail: lang })
  if (script && !SCRIPTS.has(script[0].toUpperCase() + script.slice(1).toLowerCase())) out.push({ key: 'scriptUnknown', level: 'warn', detail: script })
  if (region && /^[a-zA-Z]{2}$/.test(region) && !REGIONS.has(region.toUpperCase())) out.push({ key: 'regionUnknown', level: 'warn', detail: region })
  if (lang !== lang.toLowerCase() || (region && /^[a-zA-Z]{2}$/.test(region) && region !== region.toUpperCase())) out.push({ key: 'codeCase', level: 'warn' })
  return out
}

const isAbs = (u: string) => /^https?:\/\/[^\s/]+/i.test(u.trim())

/** Problems within one set of alternates. */
export function lintSet(alts: Alt[]): Issue[] {
  const out: Issue[] = []
  const rows = alts.filter((a) => a.code.trim() || a.url.trim())
  const seen = new Map<string, number>()
  const urls = new Map<string, number>()
  for (const a of rows) {
    const c = a.code.trim().toLowerCase()
    seen.set(c, (seen.get(c) ?? 0) + 1)
    if (c !== 'x-default') urls.set(a.url.trim(), (urls.get(a.url.trim()) ?? 0) + 1)
    if (!a.url.trim()) out.push({ key: 'urlEmpty', level: 'error', detail: a.code })
    else if (!isAbs(a.url)) out.push({ key: 'urlRelative', level: 'error', detail: a.url })
    else if (a.url.trim().startsWith('http://')) out.push({ key: 'urlHttp', level: 'warn', detail: a.url })
  }
  for (const [c, n] of seen) if (n > 1 && c) out.push({ key: 'codeDuplicate', level: 'error', detail: c })
  for (const [u, n] of urls) if (n > 1 && u) out.push({ key: 'urlDuplicate', level: 'warn', detail: u })
  const abs = rows.map((a) => a.url.trim()).filter(isAbs)
  const path = (u: string) => new URL(u).pathname
  const slashed = abs.filter((u) => path(u) !== '/' && path(u).endsWith('/')).length
  const bare = abs.filter((u) => path(u) !== '/' && !path(u).endsWith('/') && !/\.[a-z0-9]+$/i.test(path(u))).length
  if (slashed && bare) out.push({ key: 'slashMixed', level: 'warn' })
  if (!rows.some((a) => a.code.trim() === 'x-default')) out.push({ key: 'noDefault', level: 'warn' })
  if (rows.length < 2) out.push({ key: 'tooFew', level: 'warn' })
  return out
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const valid = (alts: Alt[]) => alts.filter((a) => a.code.trim() && a.url.trim())

export const htmlTags = (alts: Alt[]): string =>
  valid(alts).map((a) => `<link rel="alternate" hreflang="${esc(a.code.trim())}" href="${esc(a.url.trim())}" />`).join('\n')

export const httpHeader = (alts: Alt[]): string =>
  'Link: ' + valid(alts).map((a) => `<${a.url.trim()}>; rel="alternate"; hreflang="${a.code.trim()}"`).join(', ')

/** Sitemap: one <url> per alternate, each carrying the full set (that is what makes the links reciprocal). */
export function sitemapXml(alts: Alt[]): string {
  const v = valid(alts)
  const links = v.map((a) => `    <xhtml:link rel="alternate" hreflang="${esc(a.code.trim())}" href="${esc(a.url.trim())}" />`).join('\n')
  const seen = new Set<string>()
  const urls = v.filter((a) => { const u = a.url.trim(); if (seen.has(u)) return false; seen.add(u); return true }).map((a) => `  <url>\n    <loc>${esc(a.url.trim())}</loc>\n${links}\n  </url>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>`
}

export const canonicalTag = (url: string): string => `<link rel="canonical" href="${esc(url.trim())}" />`

/** Canonical should be absolute and, for a language version, point at its own URL. */
export function checkCanonical(pageUrl: string, canonical: string): Issue[] {
  const out: Issue[] = []
  const c = canonical.trim()
  if (!c) return [{ key: 'canonEmpty', level: 'warn' }]
  if (!isAbs(c)) return [{ key: 'canonRelative', level: 'error', detail: c }]
  if (pageUrl.trim() && isAbs(pageUrl) && c !== pageUrl.trim()) out.push({ key: 'canonNotSelf', level: 'warn', detail: c })
  return out
}

export interface Page { url: string; alts: Alt[] }
const norm = (u: string) => u.trim().replace(/\/+$/, '')

/** Reciprocity: page A lists B, so B must list A; and every page should list itself. */
export function checkReciprocity(pages: Page[]): Issue[] {
  const out: Issue[] = []
  const by = new Map(pages.map((p) => [norm(p.url), p]))
  for (const p of pages) {
    const mine = new Set(p.alts.map((a) => norm(a.url)))
    if (!mine.has(norm(p.url))) out.push({ key: 'noSelf', level: 'error', detail: p.url })
    for (const a of p.alts) {
      const other = by.get(norm(a.url))
      if (!other || norm(a.url) === norm(p.url)) continue
      if (!other.alts.some((b) => norm(b.url) === norm(p.url))) out.push({ key: 'notReturned', level: 'error', detail: `${a.url} -> ${p.url}` })
    }
  }
  return out
}

/** Read <link rel="alternate" hreflang> tags out of pasted HTML. */
export function parseTags(html: string): Alt[] {
  const out: Alt[] = []
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const attr = (n: string) => new RegExp(`\\b${n}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(tag)
    const rel = attr('rel'); const hl = attr('hreflang'); const href = attr('href')
    if (rel && /alternate/i.test(rel[2] ?? rel[3]) && hl && href) out.push({ code: hl[2] ?? hl[3], url: href[2] ?? href[3] })
  }
  return out
}

export const PRESETS: Record<string, Alt[]> = {
  idEn: [
    { code: 'id-ID', url: 'https://example.com/id/' },
    { code: 'en', url: 'https://example.com/en/' },
    { code: 'x-default', url: 'https://example.com/en/' },
  ],
  asia: [
    { code: 'id-ID', url: 'https://example.com/id/' },
    { code: 'ms-MY', url: 'https://example.com/my/' },
    { code: 'en-SG', url: 'https://example.com/sg/' },
    { code: 'x-default', url: 'https://example.com/' },
  ],
  eu: [
    { code: 'en-GB', url: 'https://example.com/uk/' },
    { code: 'de-DE', url: 'https://example.com/de/' },
    { code: 'fr-FR', url: 'https://example.com/fr/' },
    { code: 'x-default', url: 'https://example.com/' },
  ],
}
