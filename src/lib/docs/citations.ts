/** Citation formatting (APA 7, MLA 9, Chicago author-date, IEEE) and BibTeX import/export. Pure logic. */

export type RefType = 'book' | 'article' | 'website' | 'chapter' | 'conference'
export type Style = 'apa' | 'mla' | 'chicago' | 'ieee' | 'bibtex'

export interface Ref {
  id: string
  type: RefType
  /** One author per line: "Last, First". Organisations: "{Name}". */
  authors: string
  title: string
  container: string
  year: string
  month: string
  day: string
  volume: string
  issue: string
  pages: string
  publisher: string
  place: string
  edition: string
  doi: string
  isbn: string
  url: string
  /** ISO date YYYY-MM-DD */
  accessed: string
}

export const TYPES: { value: RefType; label: string }[] = [
  { value: 'book', label: 'Book' },
  { value: 'article', label: 'Journal article' },
  { value: 'website', label: 'Website' },
  { value: 'chapter', label: 'Book chapter' },
  { value: 'conference', label: 'Conference paper' },
]

export const containerLabel: Record<RefType, string> = {
  book: '',
  article: 'Journal name',
  website: 'Website name',
  chapter: 'Book title',
  conference: 'Proceedings title',
}

/** Optional fields shown per type (beyond authors, title, year). */
export const FIELDS: Record<RefType, (keyof Ref)[]> = {
  book: ['edition', 'publisher', 'place', 'isbn', 'doi', 'url'],
  article: ['container', 'month', 'volume', 'issue', 'pages', 'doi', 'url'],
  website: ['container', 'month', 'day', 'url', 'accessed'],
  chapter: ['container', 'edition', 'pages', 'publisher', 'place', 'doi', 'url'],
  conference: ['container', 'month', 'pages', 'publisher', 'place', 'doi', 'url'],
}

const STR_KEYS: (keyof Ref)[] = ['authors', 'title', 'container', 'year', 'month', 'day', 'volume', 'issue', 'pages', 'publisher', 'place', 'edition', 'doi', 'isbn', 'url', 'accessed']

let seq = 0
export const newId = () => `r${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`

export function blankRef(type: RefType = 'book'): Ref {
  return { id: newId(), type, authors: '', title: '', container: '', year: '', month: '', day: '', volume: '', issue: '', pages: '', publisher: '', place: '', edition: '', doi: '', isbn: '', url: '', accessed: '' }
}

/** Defensive restore from localStorage. */
export function normalizeRefs(v: unknown): Ref[] {
  if (!Array.isArray(v)) return []
  const types = TYPES.map((t) => t.value)
  return v.flatMap((x) => {
    if (!x || typeof x !== 'object') return []
    const o = x as Record<string, unknown>
    const r = blankRef(types.includes(o.type as RefType) ? (o.type as RefType) : 'book')
    if (typeof o.id === 'string' && o.id) r.id = o.id
    for (const k of STR_KEYS) if (typeof o[k] === 'string') (r as unknown as Record<string, string>)[k] = o[k] as string
    return [r]
  })
}

/* ---------- small text helpers ---------- */

// Italic markers: formatters emit \u0001 text \u0002; toHtml/toText resolve them.
const I = '\u0001'
const J = '\u0002'
const it = (s: string) => (s ? I + s + J : '')
const vis = (s: string) => s.replace(/[\u0001\u0002]/g, '')
export const toText = vis
const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
export const toHtml = (s: string) => escHtml(s).replace(/\u0001/g, '<i>').replace(/\u0002/g, '</i>')

/** Add a full stop unless the visible text already ends in . ? or ! */
const dot = (s: string) => {
  const v = vis(s).trimEnd()
  return !v ? '' : /[.?!]$/.test(v) ? s : s + '.'
}
const quoted = (t: string, p: string) => (t ? (/[.?!,]$/.test(t) ? `“${t}”` : `“${t}${p}”`) : '')
const join = (parts: string[]) => parts.filter(Boolean).join(' ')
const joinComma = (parts: string[]) => parts.filter(Boolean).join(', ')
const t1 = (s: string) => s.trim()

const MINOR = new Set('a an the and but or nor for so yet as at by in of off on per to up via with from into onto over than'.split(' '))

function firstLetter(w: string) {
  return w.search(/[A-Za-z]/)
}
const cap = (w: string) => {
  const i = firstLetter(w)
  return i < 0 ? w : w.slice(0, i) + w[i].toUpperCase() + w.slice(i + 1)
}

/** Headline case. apa: words of 4+ letters always capitalised. ponytail: no proper-noun or hyphen rules, add a dictionary when needed. */
export function titleCase(s: string, apa = false): string {
  const parts = t1(s).split(/(\s+)/)
  const idx = parts.map((p, i) => (/\S/.test(p) ? i : -1)).filter((i) => i >= 0)
  let afterColon = true
  return parts
    .map((p, i) => {
      if (!/\S/.test(p)) return p
      const first = idx[0] === i
      const last = idx[idx.length - 1] === i
      const bare = p.replace(/[^A-Za-z]/g, '').toLowerCase()
      const keep = /[A-Z]/.test(p.slice(firstLetter(p) + 1)) || /\d/.test(p) // iPhone, DNA, 5G
      const colon = afterColon
      afterColon = /[:?!]$/.test(p)
      if (keep) return p
      const minor = MINOR.has(bare) && !(apa && bare.length >= 4)
      return minor && !first && !last && !colon ? p.toLowerCase() : cap(p)
    })
    .join('')
}

/** Sentence case, only when the title looks like Title Case already (proper nouns cannot be detected). */
export function sentenceCase(s: string): string {
  const parts = t1(s).split(/(\s+)/)
  const words = parts.filter((p) => /\S/.test(p))
  const cand = words.slice(1).filter((w) => /^[A-Za-z]{3,}$/.test(w.replace(/[^A-Za-z]/g, '')) && !MINOR.has(w.toLowerCase()))
  const caps = cand.filter((w) => /^[A-Z]/.test(w.replace(/^[^A-Za-z]+/, '')))
  if (cand.length < 2 || caps.length / cand.length < 0.6) return t1(s)
  let afterColon = true
  let seen = false
  return parts
    .map((p) => {
      if (!/\S/.test(p)) return p
      const keepCap = !seen || afterColon
      seen = true
      afterColon = /[:?!]$/.test(p)
      return !keepCap && /^[A-Z][a-z]+$/.test(p.replace(/[^A-Za-z]/g, '')) && !/-/.test(p) ? p.toLowerCase() : p
    })
    .join('')
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const MON_IEEE = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'Jun.', 'Jul.', 'Aug.', 'Sep.', 'Oct.', 'Nov.', 'Dec.']
const MON_MLA = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.']

/** 1-12 from "3", "03", "March", "mar"; 0 when unknown. */
export function monthIndex(m: string): number {
  const s = t1(m).toLowerCase()
  if (!s) return 0
  if (/^\d{1,2}$/.test(s)) {
    const n = Number(s)
    return n >= 1 && n <= 12 ? n : 0
  }
  const i = MONTHS.findIndex((x) => x.toLowerCase().startsWith(s.slice(0, 3)))
  return s.length >= 3 && i >= 0 ? i + 1 : 0
}
const monthName = (m: string) => MONTHS[monthIndex(m) - 1] ?? ''

function isoParts(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t1(iso))
  return m ? { y: m[1], m: Number(m[2]), d: Number(m[3]) } : null
}
function longDate(iso: string) {
  const p = isoParts(iso)
  return p ? `${MONTHS[p.m - 1]} ${p.d}, ${p.y}` : t1(iso)
}

const ord = (n: number) => `${n}${[11, 12, 13].includes(n % 100) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10 > 3 ? 0 : n % 10]}`
/** "2" -> "2nd ed." */
function edText(e: string) {
  const s = t1(e)
  if (!s) return ''
  if (/^\d+$/.test(s)) return `${ord(Number(s))} ed.`
  return /ed\.?$|edition$/i.test(s) ? dot(s.replace(/edition$/i, 'ed.')) : `${s} ed.`
}

const pagesFmt = (p: string, dash: string) => t1(p).replace(/\s*[-–—]+\s*/g, dash)
const isRange = (p: string) => /[-–—]/.test(p)

export function doiUrl(doi: string) {
  const d = t1(doi).replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, '')
  return d ? `https://doi.org/${d}` : ''
}
const bareDoi = (doi: string) => doiUrl(doi).replace('https://doi.org/', '')
const link = (r: Ref) => doiUrl(r.doi) || t1(r.url)

/* ---------- authors ---------- */

export interface Name {
  last: string
  first: string
  org: boolean
}

export function parseName(line: string): Name {
  const s = t1(line)
  if (/^\{.*\}$/.test(s)) return { last: s.slice(1, -1).trim(), first: '', org: true }
  if (s.includes(',')) {
    const [last, ...rest] = s.split(',')
    return { last: t1(last), first: rest.map(t1).filter(Boolean).join(' '), org: false }
  }
  const w = s.split(/\s+/)
  return { last: w.pop() ?? '', first: w.join(' '), org: false }
}
export const parseAuthors = (a: string): Name[] => a.split(/\r?\n/).map(t1).filter(Boolean).map(parseName)

/** "John Michael" -> "J. M.", "Jean-Paul" -> "J.-P." */
const initials = (first: string) =>
  first
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.split('-').map((p) => (p[0] ?? '').toUpperCase() + '.').join('-'))
    .join(' ')

const direct = (n: Name) => (n.org || !n.first ? n.last : `${n.first} ${n.last}`)
const inverted = (n: Name) => (n.org || !n.first ? n.last : `${n.last}, ${n.first}`)
const list = (xs: string[], conj: string, oxford = true) =>
  xs.length === 1 ? xs[0] : xs.length === 2 ? `${xs[0]} ${conj} ${xs[1]}` : `${xs.slice(0, -1).join(', ')}${oxford ? ',' : ''} ${conj} ${xs[xs.length - 1]}`

function apaAuthors(ns: Name[]) {
  if (!ns.length) return ''
  const f = (n: Name) => (n.org || !n.first ? n.last : `${n.last}, ${initials(n.first)}`)
  const x = ns.map(f)
  if (x.length === 1) return x[0]
  if (x.length === 2) return `${x[0]}, & ${x[1]}`
  if (x.length <= 20) return `${x.slice(0, -1).join(', ')}, & ${x[x.length - 1]}`
  return `${x.slice(0, 19).join(', ')}, . . . ${x[x.length - 1]}`
}
function mlaAuthors(ns: Name[]) {
  if (!ns.length) return ''
  if (ns.length === 1) return inverted(ns[0])
  if (ns.length === 2) return `${inverted(ns[0])}, and ${direct(ns[1])}`
  return `${inverted(ns[0])}, et al.`
}
function chicagoAuthors(ns: Name[]) {
  if (!ns.length) return ''
  if (ns.length > 10) return `${[inverted(ns[0]), ...ns.slice(1, 7).map(direct)].join(', ')}, et al.`
  const x = [inverted(ns[0]), ...ns.slice(1).map(direct)]
  if (x.length === 1) return x[0]
  return `${x.slice(0, -1).join(', ')}, and ${x[x.length - 1]}`
}
function ieeeAuthors(ns: Name[]) {
  if (!ns.length) return ''
  const f = (n: Name) => (n.org || !n.first ? n.last : `${initials(n.first)} ${n.last}`)
  if (ns.length > 6) return `${f(ns[0])} et al.`
  return list(ns.map(f), 'and')
}

/* ---------- styles ---------- */

function apa(r: Ref): string {
  const A = apaAuthors(parseAuthors(r.authors))
  const hasYear = !!t1(r.year)
  let d = t1(r.year) || 'n.d.'
  if (r.type === 'website' && hasYear) {
    const mn = monthName(r.month)
    if (mn) d += `, ${mn}${t1(r.day) ? ' ' + t1(r.day) : ''}`
  }
  const date = `(${d}).`
  const lnk = link(r)
  const pg = pagesFmt(r.pages, '–')
  const ed = r.edition ? `(${edText(r.edition)})` : ''
  let title = ''
  let rest: string[] = []
  switch (r.type) {
    case 'book':
      title = it(sentenceCase(r.title)) + (ed ? ' ' + ed : '')
      rest = [dot(t1(r.publisher)), lnk]
      break
    case 'article':
      title = sentenceCase(r.title)
      rest = [dot(it(titleCase(r.container, true)) + (t1(r.volume) ? (r.container ? ', ' : '') + it(t1(r.volume)) : '') + (t1(r.issue) ? `(${t1(r.issue)})` : '') + (pg ? ', ' + pg : '')), lnk]
      break
    case 'website':
      title = it(sentenceCase(r.title))
      rest = [dot(t1(r.container)), !hasYear && r.accessed ? `Retrieved ${longDate(r.accessed)}, from ${t1(r.url)}` : lnk]
      break
    case 'chapter':
      title = sentenceCase(r.title)
      rest = [r.container ? dot('In ' + it(sentenceCase(r.container)) + (pg ? ` (${isRange(r.pages) ? 'pp.' : 'p.'} ${pg})` : '')) : '', dot(t1(r.publisher)), lnk]
      break
    case 'conference':
      title = sentenceCase(r.title)
      rest = [dot(it(titleCase(r.container, true)) + (pg ? ` (${isRange(r.pages) ? 'pp.' : 'p.'} ${pg})` : '')), dot(t1(r.publisher)), lnk]
      break
  }
  const T = dot(title)
  return A ? join([dot(A), date, T, ...rest]) : join([T, date, ...rest])
}

function mla(r: Ref): string {
  const A = mlaAuthors(parseAuthors(r.authors))
  const pg = pagesFmt(r.pages, '-')
  const pp = `${isRange(r.pages) ? 'pp.' : 'p.'} ${pg}`
  const year = t1(r.year)
  const mi = monthIndex(r.month)
  const dm = [t1(r.day), mi ? MON_MLA[mi - 1] : '', year].filter(Boolean).join(' ')
  const pubDate = r.type === 'website' ? dm : [mi ? MON_MLA[mi - 1] : '', year].filter(Boolean).join(' ')
  const lnk = doiUrl(r.doi) || t1(r.url).replace(/^https?:\/\//i, '')
  const q = quoted(titleCase(r.title), '.')
  const Tbook = dot(it(titleCase(r.title)))
  const ct = it(titleCase(r.container))
  const a = A ? dot(A) : ''
  switch (r.type) {
    case 'book':
      return join([a, Tbook, dot(joinComma([edText(r.edition), t1(r.publisher), year]))])
    case 'article':
      return join([a, q, dot(joinComma([ct, t1(r.volume) && `vol. ${t1(r.volume)}`, t1(r.issue) && `no. ${t1(r.issue)}`, pubDate, pg && pp, lnk]))])
    case 'website': {
      const acc = isoParts(r.accessed)
      return join([a, q, dot(joinComma([ct, pubDate, lnk])), acc ? `Accessed ${acc.d} ${MON_MLA[acc.m - 1]} ${acc.y}.` : ''])
    }
    case 'chapter':
      return join([a, q, dot(joinComma([ct, t1(r.publisher), year, pg && pp, lnk]))])
    case 'conference':
      return join([a, q, dot(joinComma([ct, t1(r.publisher), pubDate, pg && pp, lnk]))])
  }
}

function chicago(r: Ref): string {
  const A = chicagoAuthors(parseAuthors(r.authors))
  const hasYear = !!t1(r.year)
  const Y = `${t1(r.year) || 'n.d.'}.`
  const pg = pagesFmt(r.pages, '–')
  const lnk = link(r)
  const lead = (T: string, rest: string[]) => (A ? join([dot(A), Y, T, ...rest]) : join([T, Y, ...rest]))
  const q = quoted(titleCase(r.title), '.')
  const ct = titleCase(r.container)
  const pub = t1(r.publisher)
  const pubBlock = t1(r.place) && pub ? `${t1(r.place)}: ${pub}.` : dot(pub || t1(r.place))
  const url = lnk ? lnk + '.' : ''
  switch (r.type) {
    case 'book':
      return lead(dot(it(titleCase(r.title))), [edText(r.edition), pubBlock, url])
    case 'article':
      return lead(q, [dot(it(ct) + (t1(r.volume) ? ' ' + t1(r.volume) : '') + (t1(r.issue) ? ` (${t1(r.issue)})` : '') + (pg ? ': ' + pg : '')), url])
    case 'website': {
      const mn = monthName(r.month)
      const when = mn && hasYear ? `${mn}${t1(r.day) ? ' ' + t1(r.day) + ',' : ''} ${t1(r.year)}.` : ''
      return lead(q, [dot(ct), when, !hasYear && r.accessed ? `Accessed ${longDate(r.accessed)}.` : '', url])
    }
    case 'chapter':
      return lead(q, [ct ? dot('In ' + it(ct) + (pg ? ', ' + pg : '')) : '', edText(r.edition), pubBlock, url])
    case 'conference': {
      const mn = monthName(r.month)
      return lead(q, [dot((ct ? 'Paper presented at ' + ct : '') + (t1(r.place) ? `, ${t1(r.place)}` : '') + (mn ? `, ${mn}` : '')), pubBlock, url])
    }
  }
}

function ieee(r: Ref): string {
  const A = ieeeAuthors(parseAuthors(r.authors))
  const pg = pagesFmt(r.pages, '–')
  const pp = `${isRange(r.pages) ? 'pp.' : 'p.'} ${pg}`
  const year = t1(r.year)
  const mi = monthIndex(r.month)
  const date = [mi ? MON_IEEE[mi - 1] : '', year].filter(Boolean).join(' ')
  const place = t1(r.place)
  const pub = t1(r.publisher)
  const placePub = place && pub ? `${place}: ${pub}` : pub || place
  const doi = bareDoi(r.doi) && `doi: ${bareDoi(r.doi)}`
  const head = (t: string) => (A ? `${A}, ${t}` : t)
  const q = quoted(titleCase(r.title), ',')
  switch (r.type) {
    case 'book': {
      const ed = edText(r.edition)
      const hh = joinComma([A, it(titleCase(r.title))]) + (ed ? `, ${ed}` : '')
      return join([dot(hh), dot(joinComma([placePub, year, doi]))])
    }
    case 'article':
      return dot(join([head(q), joinComma([it(titleCase(r.container)), t1(r.volume) && `vol. ${t1(r.volume)}`, t1(r.issue) && `no. ${t1(r.issue)}`, pg && pp, date, doi])]))
    case 'website': {
      const acc = isoParts(r.accessed)
      return join([A ? dot(A) : '', quoted(titleCase(r.title), '.'), dot(titleCase(r.container)), t1(r.url) + (acc ? ` (accessed ${MON_IEEE[acc.m - 1]} ${acc.d}, ${acc.y}).` : '')])
    }
    case 'chapter':
      return dot(join([head(q), joinComma(['in ' + it(titleCase(r.container)), placePub, year, pg && pp, doi])]))
    case 'conference':
      return dot(join([head(q), joinComma(['in ' + it(titleCase(r.container)), place, date, pg && pp, doi])]))
  }
}

/** One formatted reference with italic markers (use toHtml / toText). Not for bibtex. */
export function formatRef(r: Ref, style: Exclude<Style, 'bibtex'>): string {
  return { apa, mla, chicago, ieee }[style](r)
}

function sortKey(r: Ref) {
  const a = parseAuthors(r.authors)[0]
  const base = a ? a.last : r.title.replace(/^(a|an|the)\s+/i, '')
  return `${base.toLowerCase()}|${t1(r.year)}|${r.title.toLowerCase()}`
}

/** Bibliography lines in order. Alphabetical except IEEE (list order, numbered). BibTeX returns entries. */
export function bibliography(refs: Ref[], style: Style): string[] {
  if (style === 'bibtex') {
    const keys = makeKeys(refs)
    return refs.map((r, i) => bibtexEntry(r, keys[i]))
  }
  if (style === 'ieee') return refs.map((r, i) => `[${i + 1}] ${ieee(r)}`)
  return [...refs].sort((a, b) => sortKey(a).localeCompare(sortKey(b))).map((r) => formatRef(r, style))
}

function shortTitle(r: Ref) {
  const w = t1(r.title).split(/\s+/).slice(0, 3).join(' ')
  return r.type === 'book' || r.type === 'website' ? it(titleCase(w)) : `“${titleCase(w)}”`
}

/** In-text citation, e.g. "(Smith, 2020)" or "[1]". num is the 1-based list position (IEEE). */
export function inText(r: Ref, style: Style, num: number): string {
  if (style === 'ieee' || style === 'bibtex') return style === 'ieee' ? `[${num}]` : `\\cite{${makeKeys([r])[0]}}`
  const ns = parseAuthors(r.authors)
  const y = t1(r.year) || 'n.d.'
  const who = (conj: string, etalAt: number) => {
    if (!ns.length) return shortTitle(r)
    if (ns.length >= etalAt) return `${ns[0].last} et al.`
    return list(ns.map((n) => n.last), conj, style === 'chicago')
  }
  if (style === 'apa') return `(${who('&', 3)}, ${y})`
  if (style === 'mla') return `(${who('and', 3)})`
  return `(${who('and', 4)} ${y})`
}

/* ---------- validation ---------- */

const REQUIRED: Record<RefType, { k: keyof Ref; label: string }[]> = {
  book: [{ k: 'authors', label: 'an author' }, { k: 'title', label: 'a title' }, { k: 'year', label: 'a year' }, { k: 'publisher', label: 'a publisher' }],
  article: [{ k: 'authors', label: 'an author' }, { k: 'title', label: 'a title' }, { k: 'container', label: 'the journal name' }, { k: 'year', label: 'a year' }],
  website: [{ k: 'title', label: 'a title' }, { k: 'url', label: 'a URL' }],
  chapter: [{ k: 'authors', label: 'an author' }, { k: 'title', label: 'a chapter title' }, { k: 'container', label: 'the book title' }, { k: 'year', label: 'a year' }, { k: 'publisher', label: 'a publisher' }],
  conference: [{ k: 'authors', label: 'an author' }, { k: 'title', label: 'a title' }, { k: 'container', label: 'the proceedings title' }, { k: 'year', label: 'a year' }],
}

export function validateRef(r: Ref): string[] {
  const out = REQUIRED[r.type].filter(({ k }) => !t1(String(r[k] ?? ''))).map(({ label }) => `Add ${label}.`)
  if (r.year && !/^\d{4}$/.test(t1(r.year))) out.push('Year should be four digits, like 2020.')
  if (r.accessed && !isoParts(r.accessed)) out.push('Accessed date should look like 2024-03-31.')
  if (r.month && !monthIndex(r.month)) out.push('Month not recognised; use a name or 1 to 12.')
  return out
}

/* ---------- BibTeX ---------- */

const BIB_TYPE: Record<RefType, string> = { book: 'book', article: 'article', website: 'misc', chapter: 'incollection', conference: 'inproceedings' }

const ascii = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]/g, '').toLowerCase()

/** lastnameYEARfirstword, de-duplicated with b, c, ... suffixes. */
export function makeKeys(refs: Ref[]): string[] {
  const seen = new Map<string, number>()
  return refs.map((r) => {
    const a = parseAuthors(r.authors)[0]
    const word = t1(r.title).split(/\s+/).map(ascii).find((w) => w && !['a', 'an', 'the'].includes(w)) ?? ''
    const base = `${a ? ascii(a.last) || 'anon' : 'anon'}${ascii(r.year) || 'nd'}${word}`
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    return n === 1 ? base : base + String.fromCharCode(96 + n)
  })
}

const bibEsc = (s: string) => s.replace(/([&%$#_])/g, '\\$1')

export function bibtexEntry(r: Ref, key: string): string {
  const f: [string, string][] = []
  const names = parseAuthors(r.authors)
  if (names.length) f.push(['author', names.map((n) => (n.org ? `{${bibEsc(n.last)}}` : n.first ? bibEsc(`${n.last}, ${n.first}`) : bibEsc(n.last))).join(' and ')])
  f.push(['title', bibEsc(t1(r.title))])
  const ck = r.type === 'article' ? 'journal' : r.type === 'website' ? 'howpublished' : 'booktitle'
  if (r.type !== 'book') f.push([ck, bibEsc(t1(r.container))])
  f.push(['year', t1(r.year)])
  const mi = monthIndex(r.month)
  if (mi) f.push(['month', `@${MONTHS[mi - 1].slice(0, 3).toLowerCase()}`])
  f.push(['day', t1(r.day)], ['volume', t1(r.volume)], ['number', t1(r.issue)])
  f.push(['pages', t1(r.pages).replace(/\s*[-–—]+\s*/g, '--')], ['publisher', bibEsc(t1(r.publisher))], ['address', bibEsc(t1(r.place))])
  f.push(['edition', t1(r.edition)], ['isbn', t1(r.isbn)], ['doi', bareDoi(r.doi)], ['url', t1(r.url)], ['urldate', t1(r.accessed)])
  const body = f.filter(([, v]) => v).map(([k, v]) => `  ${k} = ${v.startsWith('@') ? v.slice(1) : `{${v}}`}`)
  return `@${BIB_TYPE[r.type]}{${key},\n${body.join(',\n')}\n}`
}

export const exportBibtex = (refs: Ref[]) => bibliography(refs, 'bibtex').join('\n\n')

function readBraced(t: string, i: number): [string, number] {
  let d = 0
  for (let j = i; j < t.length; j++) {
    const c = t[j]
    if (c === '\\') j++
    else if (c === '{') d++
    else if (c === '}' && --d === 0) return [t.slice(i + 1, j), j + 1]
  }
  return [t.slice(i + 1), t.length]
}

function readQuoted(t: string, i: number): [string, number] {
  let d = 0
  for (let j = i + 1; j < t.length; j++) {
    const c = t[j]
    if (c === '\\') j++
    else if (c === '{') d++
    else if (c === '}') d--
    else if (c === '"' && d <= 0) return [t.slice(i + 1, j), j + 1]
  }
  return [t.slice(i + 1), t.length]
}

function readValue(t: string, i: number): [string, number] {
  const parts: string[] = []
  for (;;) {
    while (i < t.length && /\s/.test(t[i])) i++
    let v: string
    if (t[i] === '{') [v, i] = readBraced(t, i)
    else if (t[i] === '"') [v, i] = readQuoted(t, i)
    else {
      const m = /[^,}\s#]+/y
      m.lastIndex = i
      const x = m.exec(t)
      v = x ? x[0] : ''
      i = x ? m.lastIndex : i
    }
    parts.push(v)
    while (i < t.length && /\s/.test(t[i])) i++
    if (t[i] === '#') i++
    else break
  }
  return [parts.join(''), i]
}

// ponytail: strips case-protecting braces and common escapes only, add a LaTeX accent table when needed
const clean = (v: string) => v.replace(/\\([&%$#_])/g, '$1').replace(/\\"(?![A-Za-z{])/g, '"').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim()

function splitAnd(raw: string): string[] {
  const out: string[] = []
  let cur = ''
  let d = 0
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i]
    if (c === '{') d++
    else if (c === '}') d--
    if (d === 0 && /\s/.test(c)) {
      const m = /\s+and\s+/iy
      m.lastIndex = i
      if (m.test(raw)) {
        out.push(cur)
        cur = ''
        i = m.lastIndex - 1
        continue
      }
    }
    cur += c
  }
  out.push(cur)
  return out.map(t1).filter(Boolean)
}

function authorLine(p: string): string {
  if (p.startsWith('{') && readBraced(p, 0)[1] === p.length) return `{${clean(p)}}`
  const n = parseName(clean(p))
  return n.first ? `${n.last}, ${n.first}` : n.last
}

function mapType(t: string): RefType {
  if (t === 'article') return 'article'
  if (['incollection', 'inbook'].includes(t)) return 'chapter'
  if (['inproceedings', 'conference', 'proceedings'].includes(t)) return 'conference'
  if (['misc', 'online', 'electronic', 'webpage', 'www'].includes(t)) return 'website'
  // ponytail: reports and theses import as books, add types when needed
  return 'book'
}

/** Tolerant BibTeX reader: @comment/@string/@preamble skipped, % comment lines ignored, missing commas allowed. */
export function parseBibtex(src: string): Ref[] {
  const t = src.replace(/^\s*%.*$/gm, '')
  const out: Ref[] = []
  let i = 0
  while (i < t.length) {
    const at = t.indexOf('@', i)
    if (at < 0) break
    const head = /\s*([A-Za-z]+)\s*([{(])/y
    head.lastIndex = at + 1
    const m = head.exec(t)
    if (!m) {
      i = at + 1
      continue
    }
    const type = m[1].toLowerCase()
    const close = m[2] === '{' ? '}' : ')'
    i = head.lastIndex
    if (['comment', 'preamble', 'string'].includes(type)) {
      i = readBraced(t, i - 1)[1]
      continue
    }
    const keyEnd = /[^,}]*/y
    keyEnd.lastIndex = i
    keyEnd.exec(t)
    i = keyEnd.lastIndex
    const f: Record<string, string> = {}
    for (;;) {
      while (i < t.length && /[\s,]/.test(t[i])) i++
      if (i >= t.length) break
      if (t[i] === close || t[i] === '}') {
        i++
        break
      }
      if (t[i] === '@') break
      const nm = /[A-Za-z0-9_:.-]+/y
      nm.lastIndex = i
      const x = nm.exec(t)
      if (!x) {
        i++
        continue
      }
      i = nm.lastIndex
      while (i < t.length && /\s/.test(t[i])) i++
      if (t[i] !== '=') continue
      i++
      let v: string
      ;[v, i] = readValue(t, i)
      f[x[0].toLowerCase()] = v
    }
    out.push(toRef(type, f))
  }
  return out
}

function toRef(type: string, f: Record<string, string>): Ref {
  const r = blankRef(mapType(type))
  const g = (...ks: string[]) => clean(ks.map((k) => f[k]).find((v) => v !== undefined && v !== '') ?? '')
  r.authors = splitAnd(f.author ?? f.editor ?? '').filter((a) => a.toLowerCase() !== 'others').map(authorLine).join('\n')
  r.title = g('title')
  r.container = r.type === 'article' ? g('journal', 'journaltitle') : r.type === 'website' ? g('organization', 'site', 'howpublished') : r.type === 'book' ? '' : g('booktitle')
  const dm = /^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?/.exec(g('date'))
  r.year = g('year') || (dm ? dm[1] : '')
  const mo = g('month') || (dm?.[2] ?? '')
  r.month = monthIndex(mo) ? MONTHS[monthIndex(mo) - 1] : ''
  r.day = g('day') || (dm?.[3] ? String(Number(dm[3])) : '')
  r.volume = g('volume')
  r.issue = g('number', 'issue')
  r.pages = g('pages').replace(/\s*[-–—]+\s*/g, '-')
  r.publisher = g('publisher', 'institution', 'school', 'organization')
  r.place = g('address', 'location')
  r.edition = g('edition')
  r.doi = g('doi').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
  r.isbn = g('isbn')
  r.url = g('url') || (/^(\\url\{)?https?:/.test(f.howpublished ?? '') ? g('howpublished').replace(/^\\url/, '') : '')
  if (r.type === 'website' && /^https?:/.test(r.container)) r.container = ''
  r.accessed = g('urldate')
  return r
}
