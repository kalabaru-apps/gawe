/**
 * Reference lookup helpers. Pure: no network, no DOM. Detect what a pasted line is (DOI, ISBN, arXiv ID, web address)
 * and turn metadata from Crossref / DOI content negotiation, Open Library, Google Books, arXiv and web-page <meta> tags
 * into a citation Ref. All remote text is reduced to plain text before it reaches the library.
 */
import type { Ref, RefType } from './citations'

export type IdKind = 'doi' | 'isbn' | 'arxiv' | 'url'
export interface Detected { kind: IdKind; value: string; raw: string }
export interface Unrecognised { raw: string; reason: string }
export type RefData = Partial<Omit<Ref, 'id'>> & { type: RefType }
type Json = Record<string, unknown>

/* ---------- detection ---------- */

const DOI_RE = /10\.\d{4,9}\/[^\s"'<>]+/i

export function cleanDoi(s: string): string {
  let d = s.replace(/[.,;:\]}>'"]+$/, '')
  while (d.endsWith(')') && !d.includes('(')) d = d.slice(0, -1).replace(/[.,;:]+$/, '')
  return d
}

/** Returns 'isbn10' | 'isbn13' when the check digit is valid, else null. Hyphens and spaces are ignored. */
export function isbnKind(raw: string): 'isbn10' | 'isbn13' | null {
  const d = raw.replace(/[\s-]/g, '').toUpperCase()
  if (/^\d{9}[\dX]$/.test(d)) {
    let sum = 0
    for (let i = 0; i < 10; i++) sum += (10 - i) * (d[i] === 'X' ? 10 : Number(d[i]))
    return sum % 11 === 0 ? 'isbn10' : null
  }
  if (/^97[89]\d{10}$/.test(d)) {
    let sum = 0
    for (let i = 0; i < 13; i++) sum += Number(d[i]) * (i % 2 ? 3 : 1)
    return sum % 10 === 0 ? 'isbn13' : null
  }
  return null
}
export const isbnDigits = (raw: string) => raw.replace(/[\s-]/g, '').toUpperCase()

const ARXIV_NEW = /^\d{4}\.\d{4,5}(v\d+)?$/
const ARXIV_OLD = /^[a-z-]+(\.[A-Z]{2})?\/\d{7}(v\d+)?$/

function arxivFrom(line: string): string | null {
  const url = /arxiv\.org\/(?:abs|pdf)\/([^\s?#]+)/i.exec(line)
  const id = (url ? url[1] : line.replace(/^arxiv:\s*/i, '')).replace(/\.pdf$/i, '')
  return ARXIV_NEW.test(id) || ARXIV_OLD.test(id) ? id : null
}

export function detectIdentifiers(text: string): { items: Detected[]; unknown: Unrecognised[] } {
  const items: Detected[] = []
  const unknown: Unrecognised[] = []
  for (const raw0 of text.split(/\r?\n/)) {
    const raw = raw0.trim().replace(/^[-*•]\s+/, '')
    if (!raw) continue
    const doi = DOI_RE.exec(raw)
    if (doi) { items.push({ kind: 'doi', value: cleanDoi(doi[0]), raw }); continue }
    const ax = arxivFrom(raw)
    if (ax) { items.push({ kind: 'arxiv', value: ax, raw }); continue }
    if (/^(https?:\/\/|www\.)\S+$/i.test(raw)) { items.push({ kind: 'url', value: /^www\./i.test(raw) ? `https://${raw}` : raw, raw }); continue }
    const isbnTxt = raw.replace(/^isbn(?:-1[03])?[:\s]*/i, '')
    if (/^[\d\s-]{9,17}[\dXx]$/.test(isbnTxt)) {
      if (isbnKind(isbnTxt)) items.push({ kind: 'isbn', value: isbnDigits(isbnTxt), raw })
      else unknown.push({ raw, reason: 'This looks like an ISBN but the check digit is wrong. Check for a typo.' })
      continue
    }
    unknown.push({ raw, reason: 'Not a DOI, ISBN, arXiv ID or web address.' })
  }
  return { items, unknown }
}

/* ---------- text cleaning ---------- */

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…' }

/** Remove tags, decode common entities, collapse whitespace. Remote text is never trusted as HTML. */
export function plain(s: unknown): string {
  if (typeof s !== 'string') return ''
  return s
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
        return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m
      }
      return ENT[e.toLowerCase()] ?? m
    })
    .replace(/\s+/g, ' ')
    .trim()
}

const asStr = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '')
const first = (v: unknown): string => (Array.isArray(v) ? asStr(v[0]) : asStr(v))
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/* ---------- names ---------- */

const PARTICLES = new Set(['van', 'von', 'de', 'der', 'den', 'del', 'della', 'di', 'da', 'dos', 'du', 'la', 'le', 'bin', 'ibn', 'al', 'el', 'ter', 'ten', 'st.'])
const SUFFIXES = new Set(['jr', 'jr.', 'sr', 'sr.', 'ii', 'iii', 'iv'])

const ORG_WORDS = /\b(contributors?|collaboration|consortium|team|staff|editors?|editorial|foundation|inc|ltd|llc|gmbh|corp|corporation|company|press|university|institute|association|committee|council|department|ministry|organi[sz]ation|agency|society|group|publishing|media|news|times|journal|magazine|bureau|office|board|commission|authority|project|projects)\b/i

/** Names that are organisations, not people: written as {Name} so citation styles do not invert them. */
export const looksLikeOrg = (s: string) => ORG_WORDS.test(s) || /\d/.test(s) || s.trim().split(/\s+/).length > 5

/** "First Middle Last" to "Last, First Middle" (particles like "van" stay with the surname). Already "Last, First" is kept. */
export function displayToLine(name: string): string {
  const s = plain(name)
  if (!s) return ''
  if (s.includes(',')) return s
  if (/^\{.*\}$/.test(s)) return s
  if (looksLikeOrg(s)) return `{${s}}`
  const w = s.split(' ')
  if (w.length === 1) return s
  let suffix = ''
  if (w.length > 2 && SUFFIXES.has(w[w.length - 1].toLowerCase())) suffix = ` ${w.pop()}`
  const last = [w.pop() as string]
  while (w.length > 1 && PARTICLES.has(w[w.length - 1].toLowerCase())) last.unshift(w.pop() as string)
  return `${last.join(' ')}${suffix}, ${w.join(' ')}`
}

function cslName(a: unknown): string {
  if (!a || typeof a !== 'object') return ''
  const n = a as Json
  const family = plain(asStr(n.family))
  if (family) {
    const given = plain(asStr(n.given))
    return given ? `${family}, ${given}` : family
  }
  const org = plain(asStr(n.name) || asStr(n.literal))
  return org ? `{${org}}` : ''
}

const lines = (xs: string[]) => [...new Set(xs.filter(Boolean))].join('\n')

/* ---------- Crossref / CSL JSON ---------- */

const TYPE_MAP: Record<string, RefType> = {
  'journal-article': 'article', 'article-journal': 'article', 'posted-content': 'article', preprint: 'article', article: 'article', 'article-magazine': 'article', 'article-newspaper': 'article',
  book: 'book', monograph: 'book', 'edited-book': 'book', 'reference-book': 'book', 'book-set': 'book', report: 'book', dataset: 'book', thesis: 'book',
  chapter: 'chapter', 'book-chapter': 'chapter', 'book-section': 'chapter', 'reference-entry': 'chapter', 'entry-encyclopedia': 'chapter',
  'paper-conference': 'conference', 'proceedings-article': 'conference',
  webpage: 'website', 'post-weblog': 'website', website: 'website',
}

function dateOf(m: Json): { year: string; month: string; day: string } {
  for (const k of ['issued', 'published-print', 'published', 'published-online', 'created']) {
    const d = m[k] as Json | undefined
    const parts = (d?.['date-parts'] as unknown[] | undefined)?.[0]
    if (Array.isArray(parts) && parts[0]) {
      const [y, mo, da] = parts as number[]
      return { year: String(y), month: mo ? MONTH_NAMES[mo - 1] ?? '' : '', day: da ? String(da) : '' }
    }
  }
  return { year: '', month: '', day: '' }
}

/** Crossref `message` objects and doi.org CSL JSON share enough structure for one mapper. */
export function cslToRef(m: Json): RefData {
  const rawType = asStr(m.type).toLowerCase()
  const container = plain(first(m['container-title'])) || plain(first(m['event-title'])) || plain(first(m.event)) || plain(first(m['collection-title']))
  const type: RefType = TYPE_MAP[rawType] ?? (container ? 'article' : 'book')
  const people = (Array.isArray(m.author) && m.author.length ? m.author : Array.isArray(m.editor) ? m.editor : []) as unknown[]
  let title = plain(first(m.title))
  const sub = plain(first(m.subtitle))
  if (sub && !title.toLowerCase().includes(sub.toLowerCase())) title = `${title}: ${sub}`
  const d = dateOf(m)
  const publisher = plain(asStr(m.publisher))
  const preprint = rawType === 'posted-content' || rawType === 'preprint'
  return {
    type,
    authors: lines(people.map(cslName)),
    title,
    container: type === 'book' ? '' : container || (preprint ? publisher : '') || (type === 'website' ? plain(asStr(m['container-title-short'])) : ''),
    year: d.year, month: d.month, day: d.day,
    volume: plain(asStr(m.volume)),
    issue: plain(asStr(m.issue)),
    pages: plain(asStr(m.page) || asStr(m['article-number'])).replace(/\s*[-–—]+\s*/g, '-'),
    publisher: type === 'article' && preprint ? '' : publisher,
    place: plain(asStr(m['publisher-location']) || asStr(m['publisher-place'])),
    edition: plain(asStr(m['edition-number']) || asStr(m.edition)),
    doi: plain(asStr(m.DOI) || asStr(m.doi)),
    isbn: plain(first(m.ISBN) || first(m.isbn)).replace(/[^0-9Xx-]/g, ''),
    url: type === 'website' ? plain(asStr(m.URL)) : '',
  }
}

/* ---------- Open Library and Google Books ---------- */

export function openLibraryToRef(d: Json, isbn: string): RefData {
  const names = (Array.isArray(d.authors) ? d.authors : []) as Json[]
  const pubs = (Array.isArray(d.publishers) ? d.publishers : []) as Json[]
  const places = (Array.isArray(d.publish_places) ? d.publish_places : []) as Json[]
  let title = plain(asStr(d.title))
  const sub = plain(asStr(d.subtitle))
  if (sub) title = `${title}: ${sub}`
  return {
    type: 'book',
    authors: lines(names.map((a) => displayToLine(asStr(a.name)))),
    title,
    year: (/\b(1[5-9]\d\d|20\d\d)\b/.exec(asStr(d.publish_date)) ?? [''])[0],
    publisher: plain(asStr(pubs[0]?.name)),
    place: plain(asStr(places[0]?.name)),
    isbn,
  }
}

/** Open Library accepts user edits and holds some spam records (for example a coupon page filed under a real ISBN). */
const SPAM = /\b(discount|coupon|promo(?:tion(?:al)?)?\s*codes?|bonus codes?|\d+\s?% off|casino|betting|free download|buy now|click here|torrent|cracked?)\b/i
export const looksSpammy = (r: Partial<Ref>) => SPAM.test(`${r.title ?? ''} ${r.publisher ?? ''} ${r.authors ?? ''}`)

/** One document from Open Library's work-level search. Its year is the FIRST publication year, not this edition's. */
export function openLibrarySearchToRef(d: Json, isbn: string): RefData | null {
  const title = plain(asStr(d.title))
  if (!title) return null
  const names = (Array.isArray(d.author_name) ? d.author_name : []) as string[]
  const pubs = (Array.isArray(d.publisher) ? d.publisher : []) as string[]
  return { type: 'book', authors: lines(names.map(displayToLine)), title, year: d.first_publish_year ? String(d.first_publish_year) : '', publisher: plain(pubs[0] ?? ''), isbn }
}

export function googleBooksToRef(j: Json, isbn: string): RefData | null {
  const item = (Array.isArray(j.items) ? j.items[0] : null) as Json | null
  const v = item?.volumeInfo as Json | undefined
  if (!v || !asStr(v.title)) return null
  let title = plain(asStr(v.title))
  const sub = plain(asStr(v.subtitle))
  if (sub) title = `${title}: ${sub}`
  const authors = (Array.isArray(v.authors) ? v.authors : []) as string[]
  return {
    type: 'book',
    authors: lines(authors.map(displayToLine)),
    title,
    year: (/^\d{4}/.exec(asStr(v.publishedDate)) ?? [''])[0],
    publisher: plain(asStr(v.publisher)),
    isbn,
  }
}

/* ---------- arXiv (Atom) ---------- */

export function arxivToRef(xml: string, id: string): RefData | null {
  const entry = /<entry>([\s\S]*?)<\/entry>/.exec(xml)?.[1]
  if (!entry) return null
  const title = plain(/<title>([\s\S]*?)<\/title>/.exec(entry)?.[1] ?? '')
  if (!title || /^error$/i.test(title)) return null
  const authors = [...entry.matchAll(/<author>\s*<name>([^<]*)<\/name>/g)].map((m) => displayToLine(m[1]))
  const pub = /<published>(\d{4})-(\d{2})-(\d{2})/.exec(entry)
  const doi = plain(/<arxiv:doi[^>]*>([^<]+)</.exec(entry)?.[1] ?? '')
  const bare = id.replace(/v\d+$/, '')
  return {
    type: 'article',
    authors: lines(authors),
    title,
    container: 'arXiv',
    year: pub?.[1] ?? '',
    month: pub ? MONTH_NAMES[Number(pub[2]) - 1] ?? '' : '',
    day: pub ? String(Number(pub[3])) : '',
    doi: doi || `10.48550/arXiv.${bare}`,
    url: `https://arxiv.org/abs/${id}`,
  }
}

/* ---------- web page metadata ---------- */

function metaTags(head: string): { key: string; content: string }[] {
  const out: { key: string; content: string }[] = []
  for (const m of head.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs: Record<string, string> = {}
    for (const a of m[0].matchAll(/([a-zA-Z_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) attrs[a[1].toLowerCase()] = a[2] ?? a[3] ?? a[4] ?? ''
    const key = (attrs.name || attrs.property || attrs.itemprop || '').toLowerCase()
    if (key && attrs.content !== undefined) out.push({ key, content: plain(attrs.content) })
  }
  return out
}

function ldObjects(html: string): Json[] {
  const out: Json[] = []
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = (n: unknown) => {
        if (Array.isArray(n)) n.forEach(walk)
        else if (n && typeof n === 'object') {
          out.push(n as Json)
          const g = (n as Json)['@graph']
          if (g) walk(g)
        }
      }
      walk(JSON.parse(m[1]))
    } catch { /* ignore malformed JSON-LD */ }
  }
  return out
}

function dateParts(s: string): { year: string; month: string; day: string } {
  const m = /^(\d{4})(?:[-/](\d{1,2}))?(?:[-/](\d{1,2}))?/.exec(s.trim())
  if (!m) return { year: '', month: '', day: '' }
  const mo = m[2] ? Number(m[2]) : 0
  return { year: m[1], month: mo >= 1 && mo <= 12 ? MONTH_NAMES[mo - 1] : '', day: m[3] ? String(Number(m[3])) : '' }
}

const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return '' } }

export function pageMetaToRef(html: string, url: string): { ref: RefData; doi: string } {
  const head = html.slice(0, 400000)
  const metas = metaTags(head)
  const get = (...keys: string[]) => { for (const k of keys) { const f = metas.find((x) => x.key === k && x.content); if (f) return f.content } return '' }
  const all = (k: string) => metas.filter((x) => x.key === k && x.content).map((x) => x.content)
  const ld = ldObjects(head)
  const ldArticle = ld.find((o) => /(Article|Posting|WebPage|Report)/.test(([] as unknown[]).concat(o['@type'] ?? '').join(' '))) ?? {}
  const ldAuthors = (([] as unknown[]).concat((ldArticle.author as unknown) ?? []) as unknown[]).map((a) => (typeof a === 'string' ? a : asStr((a as Json)?.name)))
  const ldPublisher = asStr((ldArticle.publisher as Json | undefined)?.name)

  const journal = get('citation_journal_title', 'prism.publicationname')
  const conf = get('citation_conference_title')
  const type: RefType = journal ? 'article' : conf ? 'conference' : 'website'
  const site = get('og:site_name') || ldPublisher
  let title = get('citation_title', 'dc.title', 'og:title', 'twitter:title') || plain(asStr(ldArticle.headline) || asStr(ldArticle.name)) || plain(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1] ?? '')
  const host = hostOf(url)
  const brand = host.split('.').slice(-2, -1)[0] ?? ''
  for (const name of [site, ldPublisher, brand].filter(Boolean)) {
    const hit = [' | ', ' - ', ' – ', ' — ', ' · '].find((sep) => title.toLowerCase().endsWith(`${sep}${name}`.toLowerCase()))
    if (hit) { title = title.slice(0, -(hit.length + name.length)).trim(); break }
  }

  const metaAuthors = all('citation_author')
  const otherAuthors = [...all('author'), ...all('article:author'), ...all('dc.creator'), ...all('twitter:creator')].filter((a) => !/^https?:/i.test(a) && !a.startsWith('@'))
  const people = metaAuthors.length ? metaAuthors : otherAuthors.length ? otherAuthors : ldAuthors

  const d = dateParts(get('citation_publication_date', 'citation_date', 'citation_online_date', 'article:published_time', 'dc.date', 'dcterms.created', 'datepublished') || asStr(ldArticle.datePublished))
  const first1 = get('citation_firstpage')
  const last1 = get('citation_lastpage')
  const doi = cleanDoi(get('citation_doi', 'dc.identifier', 'prism.doi').replace(/^doi:\s*/i, '').replace(/^https?:\/\/(dx\.)?doi\.org\//i, ''))
  return {
    doi: DOI_RE.test(doi) ? doi : '',
    ref: {
      type,
      authors: lines(people.map(displayToLine)),
      title,
      container: type === 'article' ? journal : type === 'conference' ? conf : get('og:site_name', 'application-name') || ldPublisher || host,
      year: d.year, month: d.month, day: d.day,
      volume: get('citation_volume'),
      issue: get('citation_issue'),
      pages: first1 ? (last1 ? `${first1}-${last1}` : first1) : '',
      publisher: get('citation_publisher'),
      doi: DOI_RE.test(doi) ? doi : '',
      url,
    },
  }
}

/* ---------- merging ---------- */

/** Fill only the empty text fields of `base` from `extra`. Never overwrites what the user typed. */
export function fillEmpty(base: Ref, extra: Partial<Ref>): Ref {
  const out = { ...base }
  for (const [k, v] of Object.entries(extra)) {
    if (k === 'id' || k === 'type' || typeof v !== 'string' || !v) continue
    const cur = (out as unknown as Record<string, string>)[k]
    if (!cur || !cur.trim()) (out as unknown as Record<string, string>)[k] = v
  }
  return out
}

/** Which of the important fields did a lookup leave empty? Used to tell people what to check. */
export function missingFields(r: RefData): string[] {
  const out: string[] = []
  if (!r.authors) out.push('authors')
  if (!r.title) out.push('title')
  if (!r.year) out.push('year')
  if ((r.type === 'article' || r.type === 'chapter' || r.type === 'conference') && !r.container) out.push('container title')
  if (r.type === 'book' && !r.publisher) out.push('publisher')
  return out
}
