export interface Piece { text: string; start: number; end: number }

const ABBR = new Set(['dr', 'mr', 'mrs', 'ms', 'prof', 'sr', 'jr', 'st', 'vs', 'etc', 'no', 'dll', 'dsb', 'dst', 'yth', 'hlm', 'ir', 'drs', 'bpk', 'ibu', 'tn', 'ny'])

/** Splits text into speakable pieces of at most maxLen characters, each with its offsets in the source (for highlighting). */
export function splitForSpeech(text: string, maxLen = 200): Piece[] {
  const out: Piece[] = []
  const push = (a: number, b: number) => {
    let s = a
    let e = b
    while (s < e && /\s/.test(text[s])) s++
    while (e > s && /\s/.test(text[e - 1])) e--
    if (e > s) out.push({ text: text.slice(s, e), start: s, end: e })
  }
  const cap = Math.max(20, maxLen)
  const emit = (a: number, b: number) => {
    let s = a
    while (b - s > cap) {
      const window = text.slice(s, s + cap)
      let cut = Math.max(window.lastIndexOf(', '), window.lastIndexOf('; '), window.lastIndexOf(': '))
      if (cut < cap / 3) cut = window.lastIndexOf(' ')
      cut = cut < cap / 3 ? cap : cut + 1
      push(s, s + cut)
      s += cut
    }
    push(s, b)
  }
  const re = /[.!?\u2026\u3002]+["'\u201D\u2019)\]]*(?=\s|$)|\n+/g
  let last = 0
  for (const m of text.matchAll(re)) {
    const end = m.index! + m[0].length
    if (m[0][0] === '.' && m[0].length === 1) {
      const w = /([\p{L}]+)$/u.exec(text.slice(Math.max(0, m.index! - 12), m.index!))?.[1]?.toLowerCase()
      if (w && (ABBR.has(w) || w.length === 1)) continue
    }
    emit(last, end)
    last = end
  }
  if (last < text.length) emit(last, text.length)
  return out
}
