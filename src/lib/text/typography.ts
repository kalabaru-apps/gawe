export type QuoteProfile = 'en' | 'id' | 'de' | 'fr' | 'plain'
export type Normalize = 'none' | 'NFC' | 'NFKC'
export interface TypoOptions {
  quotes: boolean
  profile: QuoteProfile
  dashes: boolean
  ranges: boolean
  ellipsis: boolean
  nbspUnits: boolean
  nbspShort: boolean
  doubleSpaces: boolean
  trailingSpaces: boolean
  zeroWidth: boolean
  normalize: Normalize
  lineEndings: 'keep' | 'lf' | 'crlf'
  tabs: 0 | 2 | 4
}
export const DEFAULTS: TypoOptions = {
  quotes: true, profile: 'en', dashes: true, ranges: false, ellipsis: true, nbspUnits: false, nbspShort: false,
  doubleSpaces: true, trailingSpaces: true, zeroWidth: true, normalize: 'NFC', lineEndings: 'lf', tabs: 0,
}
export type Counts = Record<string, number>

const NBSP = '\u00A0'
const NNBSP = '\u202F'
const OPEN_CTX = /[\s([{\u2013\u2014\u00A0\u202F\u201C\u2018\u201E\u201A\u00AB\u2039/-]/

const PAIRS: Record<Exclude<QuoteProfile, 'plain'>, { dOpen: string; dClose: string; sOpen: string; sClose: string; pad: string }> = {
  en: { dOpen: '\u201C', dClose: '\u201D', sOpen: '\u2018', sClose: '\u2019', pad: '' },
  id: { dOpen: '\u201C', dClose: '\u201D', sOpen: '\u2018', sClose: '\u2019', pad: '' },
  de: { dOpen: '\u201E', dClose: '\u201C', sOpen: '\u201A', sClose: '\u2018', pad: '' },
  fr: { dOpen: '\u00AB', dClose: '\u00BB', sOpen: '\u2039', sClose: '\u203A', pad: NNBSP },
}

/** Straight quotes to typographic quotes by context. Apostrophes (it's, '90s) always become the right single quote. */
export function smartQuotes(s: string, profile: QuoteProfile): { text: string; count: number } {
  if (profile === 'plain') return { text: s, count: 0 }
  const p = PAIRS[profile]
  let out = ''
  let count = 0
  const chars = Array.from(s)
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]
    if (c !== '"' && c !== "'") { out += c; continue }
    const prev = i === 0 ? '' : chars[i - 1]
    const next = chars[i + 1] ?? ''
    const opens = prev === '' || OPEN_CTX.test(prev)
    count++
    if (c === '"') {
      out += opens ? p.dOpen + p.pad : p.pad + p.dClose
    } else if (!opens) {
      out += p.sClose // it's, dogs'
    } else if (/\d/.test(next) && /^\d\d(?!\d)/.test(chars.slice(i + 1, i + 4).join(''))) {
      out += '\u2019' // '90s
    } else {
      out += p.sOpen + p.pad
    }
  }
  return { text: out, count }
}

export function stripZeroWidth(s: string): { text: string; count: number } {
  let count = 0
  const chars = Array.from(s)
  let out = ''
  chars.forEach((c, i) => {
    if (c === '\u00AD' || c === '\u200B' || c === '\u200C' || c === '\uFEFF' || c === '\u2060') { count++; return }
    if (c === '\u200D') {
      // keep joiners inside emoji sequences
      const pict = /\p{Extended_Pictographic}/u
      if ((chars[i - 1] && pict.test(chars[i - 1])) || (chars[i + 1] && pict.test(chars[i + 1]))) { out += c; return }
      count++
      return
    }
    out += c
  })
  return { text: out, count }
}

const UNITS = 'kg|g|mg|km|m|cm|mm|l|ml|kB|KB|MB|GB|TB|Hz|kHz|MHz|GHz|ms|s|min|h|W|kW|V|A|rpm|ha'

export function typography(input: string, o: TypoOptions): { text: string; counts: Counts; total: number } {
  const counts: Counts = {}
  let s = input
  const bump = (k: string, n: number) => { if (n > 0) counts[k] = (counts[k] ?? 0) + n }
  const rep = (k: string, re: RegExp, to: string | ((...a: string[]) => string)) => {
    let n = 0
    s = s.replace(re, (...a) => { n++; return typeof to === 'string' ? to : to(...(a as string[])) })
    bump(k, n)
  }
  if (o.normalize !== 'none') {
    const n = s.normalize(o.normalize)
    if (n !== s) bump('normalize', 1)
    s = n
  }
  if (o.lineEndings !== 'keep') {
    const eol = o.lineEndings === 'crlf' ? '\r\n' : '\n'
    let n = 0
    s = s.replace(/\r\n|\r|\n/g, (m) => { if (m !== eol) n++; return eol })
    bump('lineEndings', n)
  }
  if (o.tabs) rep('tabs', /\t/g, ' '.repeat(o.tabs))
  if (o.zeroWidth) { const r = stripZeroWidth(s); s = r.text; bump('zeroWidth', r.count) }
  if (o.dashes) {
    rep('dashes', /---/g, '\u2014')
    rep('dashes', / -- /g, ' \u2013 ')
    rep('dashes', /(\S)--(\S)/g, (_m, a, b) => `${a}\u2014${b}`)
  }
  if (o.ranges) rep('ranges', /(?<![\d.\w-])(\d+(?:[.,]\d+)?)-(\d+(?:[.,]\d+)?)(?![\d\w-])/g, (_m, a, b) => `${a}\u2013${b}`)
  if (o.ellipsis) rep('ellipsis', /\.{3}(?!\.)/g, '\u2026')
  if (o.quotes) { const r = smartQuotes(s, o.profile); s = r.text; bump('quotes', r.count) }
  if (o.doubleSpaces) rep('doubleSpaces', /(?<=\S) {2,}/g, ' ')
  if (o.trailingSpaces) rep('trailingSpaces', /[ \t]+(?=\r?\n|$)/g, '')
  if (o.nbspUnits) {
    rep('nbsp', /(\d) (%|\u2030)/g, (_m, a, b) => a + NBSP + b)
    rep('nbsp', new RegExp(`(\\d) (${UNITS})(?![\\p{L}\\d])`, 'gu'), (_m, a, b) => a + NBSP + b)
    rep('nbsp', /\b(Rp|USD|IDR|EUR) (?=\d)/g, (_m, a) => a + NBSP)
  }
  if (o.nbspShort) rep('nbsp', /(?<=^|[ \t\n(])(\p{L}{1,2}) (?=\S)/gu, (_m, a) => a + NBSP)
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  return { text: s, counts, total }
}
