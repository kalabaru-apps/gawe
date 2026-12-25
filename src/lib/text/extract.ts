export type Category = 'emails' | 'urls' | 'phones' | 'dates' | 'money' | 'hashtags' | 'mentions' | 'ips' | 'niks'
export const CATEGORIES: Category[] = ['emails', 'urls', 'phones', 'dates', 'money', 'hashtags', 'mentions', 'ips', 'niks']
export type SortMode = 'order' | 'az' | 'za'
export interface ExtractOptions { dedupe: boolean; sort: SortMode }

const MONTHS_ID = 'januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember|jan|feb|mar|apr|jun|jul|agu|agt|ags|sep|okt|nov|des'
const MONTHS_EN = 'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec'
const MONTH = `(?:${MONTHS_ID}|${MONTHS_EN})`
const DAY = '(?:0?[1-9]|[12]\\d|3[01])'
const NUM = '(?:\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?)'
const NUM_US = '(?:\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)'
const UNIT = '(?:ribu|rb|juta|jt|miliar|milyar|triliun|thousand|million|billion|k|m|bn)'

const RE: Record<Category, RegExp> = {
  emails: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g,
  urls: /\b(?:https?:\/\/|www\.)[^\s<>"'`]+/gi,
  phones: /(?<![\w@./-])(?:\+\d|\(?\d)[\d\s().-]{6,18}\d(?![\w-])/g,
  dates: new RegExp(
    [
      '\\b\\d{4}-\\d{2}-\\d{2}\\b',
      '\\b\\d{1,2}[/-]\\d{1,2}[/-](?:\\d{4}|\\d{2})\\b',
      '\\b\\d{1,2}\\.\\d{1,2}\\.\\d{4}\\b',
      `\\b${DAY}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\.?,?\\s+\\d{4}\\b`,
      `\\b${MONTH}\\.?\\s+${DAY}(?:st|nd|rd|th)?,?\\s+\\d{4}\\b`,
    ].join('|'),
    'gi',
  ),
  money: new RegExp(
    [
      `\\b(?:Rp\\.?|IDR)\\s?${NUM}(?:\\s?${UNIT}\\b)?`,
      `(?:US\\$|\\$|\\u20AC|\\u00A3|\\u00A5)\\s?${NUM_US}(?:\\s?${UNIT}\\b)?`,
      `\\b(?:USD|EUR|SGD|GBP|JPY|AUD|MYR)\\s?${NUM_US}(?:\\s?${UNIT}\\b)?`,
      '\\b\\d+(?:[.,]\\d+)?\\s?(?:ribu|juta|miliar|milyar|triliun)\\b',
    ].join('|'),
    'gi',
  ),
  hashtags: /(?<![\p{L}\p{N}_&#])#\p{L}[\p{L}\p{N}_]*/gu,
  mentions: /(?<![\p{L}\p{N}_.@/])@[A-Za-z0-9_]{2,30}\b/gu,
  ips: /(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?![\d]|\.\d)|(?<![\w:])(?:[A-Fa-f0-9]{1,4}:){7}[A-Fa-f0-9]{1,4}(?![\w:])|(?<![\w:])(?:[A-Fa-f0-9]{1,4}:){1,6}:(?:[A-Fa-f0-9]{1,4}(?::[A-Fa-f0-9]{1,4}){0,5})?(?![\w:])/g,
  niks: /(?<![\d.,-])\d{16}(?!\d)/g,
}

function cleanUrl(u: string): string {
  let s = u
  for (;;) {
    const last = s[s.length - 1]
    if (/[.,;:!?'"\]}]/.test(last)) s = s.slice(0, -1)
    else if (last === ')' && (s.match(/\(/g)?.length ?? 0) < (s.match(/\)/g)?.length ?? 0)) s = s.slice(0, -1)
    else return s
  }
}

const MONTH_NO: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, ags: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 }
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
function realDate(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1) return false
  return d <= [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]
}

function validDate(s: string): boolean {
  const m = s.match(/^(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4})$/)
  if (m) {
    const [a, b, c] = [+m[1], +m[2], +m[3]]
    if (m[1].length === 4) return realDate(a, b, c)
    const y = m[3].length === 2 ? 2000 + c : c
    return realDate(y, b, a) || realDate(y, a, b)
  }
  const w = s.toLowerCase().match(/(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([a-z]+)\.?,?\s+(\d{4})$/) ?? s.toLowerCase().match(/^([a-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/)
  if (!w) return true
  const named = /^\d/.test(w[1]) ? [w[2], w[1]] : [w[1], w[2]]
  const mo = MONTH_NO[named[0].slice(0, 3)]
  return !!mo && realDate(+w[3], mo, +named[1])
}

function validPhone(s: string): boolean {
  const digits = s.replace(/\D/g, '')
  if (/^\d{1,2}[-. ]\d{1,2}[-. ]\d{2,4}$/.test(s)) return false
  if (/^\d{1,3}(?:[.,]\d{3})+$/.test(s)) return false // amount like 12.500.000.000
  // ponytail: a bare run of digits with no separator and no 0/+/62 prefix is treated as an ID or amount, not a phone
  if (!/^(?:\+|0|62)/.test(s) && !/[\s().-]/.test(s)) return false
  const min = s.startsWith('+') ? 8 : 9
  return digits.length >= min && digits.length <= 15
}

/** Raw matches in order of appearance, no dedupe. */
export function matchesFor(text: string, cat: Category): string[] {
  const raw = [...text.matchAll(RE[cat])].map((m) => m[0])
  switch (cat) {
    case 'urls': return raw.map(cleanUrl).filter((u) => u.length > 4)
    case 'phones': {
      const spans = [...text.matchAll(RE.dates)].map((m) => [m.index ?? 0, (m.index ?? 0) + m[0].length])
      return [...text.matchAll(RE.phones)]
        .filter((m) => { const a = m.index ?? 0, b = a + m[0].length; return !spans.some(([x, y]) => a < y && x < b) })
        .map((m) => m[0].trim()).filter(validPhone)
    }
    case 'dates': return raw.filter(validDate)
    case 'money': return raw.map((s) => s.trim())
    default: return raw
  }
}

export function extract(text: string, cat: Category, opt: ExtractOptions): string[] {
  let r = matchesFor(text, cat)
  if (opt.dedupe) {
    const seen = new Set<string>()
    r = r.filter((v) => {
      const k = cat === 'phones' ? (v.startsWith('+') ? '+' : '') + v.replace(/\D/g, '') : cat === 'emails' || cat === 'urls' ? v.toLowerCase() : v
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
  }
  if (opt.sort === 'az') r = [...r].sort((a, b) => a.localeCompare(b))
  else if (opt.sort === 'za') r = [...r].sort((a, b) => b.localeCompare(a))
  return r
}

export function extractAll(text: string, opt: ExtractOptions): Record<Category, string[]> {
  const out = {} as Record<Category, string[]>
  for (const c of CATEGORIES) out[c] = extract(text, c, opt)
  return out
}
