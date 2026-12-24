/** Pure helpers for the Font Inspector & Subsetter. No DOM, no opentype.js. */

export interface UnicodeBlock { name: string; start: number; end: number }

export const UNICODE_BLOCKS: UnicodeBlock[] = [
  { name: 'Basic Latin', start: 0x0020, end: 0x007f },
  { name: 'Latin-1 Supplement', start: 0x00a0, end: 0x00ff },
  { name: 'Latin Extended-A', start: 0x0100, end: 0x017f },
  { name: 'Latin Extended-B', start: 0x0180, end: 0x024f },
  { name: 'IPA Extensions', start: 0x0250, end: 0x02af },
  { name: 'Spacing Modifier Letters', start: 0x02b0, end: 0x02ff },
  { name: 'Combining Diacritics', start: 0x0300, end: 0x036f },
  { name: 'Greek and Coptic', start: 0x0370, end: 0x03ff },
  { name: 'Cyrillic', start: 0x0400, end: 0x04ff },
  { name: 'Cyrillic Supplement', start: 0x0500, end: 0x052f },
  { name: 'Armenian', start: 0x0530, end: 0x058f },
  { name: 'Hebrew', start: 0x0590, end: 0x05ff },
  { name: 'Arabic', start: 0x0600, end: 0x06ff },
  { name: 'Devanagari', start: 0x0900, end: 0x097f },
  { name: 'Thai', start: 0x0e00, end: 0x0e7f },
  { name: 'Hangul Jamo', start: 0x1100, end: 0x11ff },
  { name: 'Latin Extended Additional', start: 0x1e00, end: 0x1eff },
  { name: 'General Punctuation', start: 0x2000, end: 0x206f },
  { name: 'Superscripts and Subscripts', start: 0x2070, end: 0x209f },
  { name: 'Currency Symbols', start: 0x20a0, end: 0x20cf },
  { name: 'Letterlike Symbols', start: 0x2100, end: 0x214f },
  { name: 'Number Forms', start: 0x2150, end: 0x218f },
  { name: 'Arrows', start: 0x2190, end: 0x21ff },
  { name: 'Mathematical Operators', start: 0x2200, end: 0x22ff },
  { name: 'Box Drawing', start: 0x2500, end: 0x257f },
  { name: 'Block Elements', start: 0x2580, end: 0x259f },
  { name: 'Geometric Shapes', start: 0x25a0, end: 0x25ff },
  { name: 'Miscellaneous Symbols', start: 0x2600, end: 0x26ff },
  { name: 'Dingbats', start: 0x2700, end: 0x27bf },
  { name: 'CJK Symbols and Punctuation', start: 0x3000, end: 0x303f },
  { name: 'Hiragana', start: 0x3040, end: 0x309f },
  { name: 'Katakana', start: 0x30a0, end: 0x30ff },
  { name: 'CJK Unified Ideographs', start: 0x4e00, end: 0x9fff },
  { name: 'Hangul Syllables', start: 0xac00, end: 0xd7af },
  { name: 'Private Use Area', start: 0xe000, end: 0xf8ff },
  { name: 'Alphabetic Presentation Forms', start: 0xfb00, end: 0xfb4f },
  { name: 'Specials', start: 0xfff0, end: 0xffff },
  { name: 'Emoticons', start: 0x1f600, end: 0x1f64f },
]

/** Block a codepoint belongs to, or "Other". */
export function blockOf(cp: number): string {
  if (cp >= 0 && cp < 0x20) return 'Control'
  for (const b of UNICODE_BLOCKS) if (cp >= b.start && cp <= b.end) return b.name
  return 'Other'
}

export const hex4 = (cp: number) => cp.toString(16).toUpperCase().padStart(4, '0')
export const uPlus = (cp: number) => `U+${hex4(cp)}`

export type Range = [number, number]

export interface SubsetPreset { id: string; label: string; ranges: Range[] }
export const SUBSET_PRESETS: SubsetPreset[] = [
  { id: 'latin', label: 'Basic Latin', ranges: [[0x20, 0x7e]] },
  { id: 'latin1', label: 'Latin-1', ranges: [[0xa0, 0xff]] },
  { id: 'latinext', label: 'Latin Ext.', ranges: [[0x100, 0x24f], [0x1e00, 0x1eff]] },
  { id: 'cyrillic', label: 'Cyrillic', ranges: [[0x400, 0x52f]] },
  { id: 'greek', label: 'Greek', ranges: [[0x370, 0x3ff]] },
  { id: 'digits', label: 'Digits + punctuation', ranges: [[0x30, 0x39], [0x20, 0x2f], [0x3a, 0x40], [0x2010, 0x2027], [0x2030, 0x205e]] },
]

/** Parse "U+0041-005A, 0x61, 7A-7F". Bare numbers are hex. Returns ranges plus any tokens that did not parse. */
export function parseRanges(src: string): { ranges: Range[]; bad: string[] } {
  const ranges: Range[] = []
  const bad: string[] = []
  const one = (s: string): number => {
    const m = /^(?:u\+|0x|\\u)?([0-9a-f]{1,6})$/i.exec(s.trim())
    if (!m) return NaN
    const n = parseInt(m[1], 16)
    return n <= 0x10ffff ? n : NaN
  }
  for (const tok of src.split(/[\s,;]+/).filter(Boolean)) {
    const parts = tok.split('-')
    if (parts.length > 2) { bad.push(tok); continue }
    const a = one(parts[0])
    const b = parts.length === 2 ? one(parts[1]) : a
    if (Number.isNaN(a) || Number.isNaN(b)) bad.push(tok)
    else ranges.push(a <= b ? [a, b] : [b, a])
  }
  return { ranges, bad }
}

/** Unique codepoints used by a string (surrogate pairs handled). */
export function codepointsOf(text: string): Set<number> {
  const s = new Set<number>()
  for (const ch of text) s.add(ch.codePointAt(0)!)
  return s
}

/** Union of text, presets and custom ranges. Capped so a huge range cannot freeze the page. */
export function buildCodepointSet(text: string, presetIds: string[], custom: Range[], cap = 70000): Set<number> {
  const out = codepointsOf(text)
  const add = (r: Range) => { for (let c = r[0]; c <= r[1] && out.size < cap; c++) out.add(c) }
  for (const id of presetIds) SUBSET_PRESETS.find((p) => p.id === id)?.ranges.forEach(add)
  custom.forEach(add)
  return out
}

export function toBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return typeof btoa === 'function' ? btoa(s) : Buffer.from(bytes).toString('base64')
}

export type FontKind = 'ttf' | 'otf' | 'woff' | 'woff2' | 'ttc' | 'unknown'

export function sniffFont(buf: ArrayBuffer): FontKind {
  if (buf.byteLength < 12) return 'unknown'
  const d = new DataView(buf)
  const tag = String.fromCharCode(d.getUint8(0), d.getUint8(1), d.getUint8(2), d.getUint8(3))
  if (tag === 'wOF2') return 'woff2'
  if (tag === 'wOFF') return 'woff'
  if (tag === 'OTTO') return 'otf'
  if (tag === 'ttcf') return 'ttc'
  if (d.getUint32(0) === 0x00010000 || tag === 'true') return 'ttf'
  return 'unknown'
}

export interface SfntTable { tag: string; length: number }

/** Table directory of a plain SFNT (TTF/OTF). WOFF stores compressed lengths in its own directory; read that too. */
export function sfntTables(buf: ArrayBuffer): SfntTable[] {
  const kind = sniffFont(buf)
  if (kind === 'unknown' || kind === 'woff2' || kind === 'ttc') return []
  const d = new DataView(buf)
  const woff = kind === 'woff'
  const n = d.getUint16(woff ? 12 : 4)
  const start = woff ? 44 : 12
  const size = woff ? 20 : 16
  const out: SfntTable[] = []
  for (let i = 0; i < n; i++) {
    const o = start + i * size
    if (o + size > buf.byteLength) break
    const tag = String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3))
    out.push({ tag, length: d.getUint32(o + 12) }) // SFNT length and WOFF origLength share offset +12
  }
  return out
}

export interface FontFaceOpts { family: string; src: string; format: 'truetype' | 'opentype'; weight?: number | string; style?: string; display?: string }

/** @font-face rule. `src` is a url (relative file name or data URI). */
export function fontFaceCss(o: FontFaceOpts): string {
  const fam = o.family.replace(/["\\]/g, '') || 'Custom Font'
  const url = o.src.startsWith('data:') ? o.src : o.src.replace(/["\\()]/g, '')
  return [
    '@font-face {',
    `  font-family: "${fam}";`,
    `  src: url("${url}") format("${o.format}");`,
    `  font-weight: ${o.weight ?? 400};`,
    `  font-style: ${o.style ?? 'normal'};`,
    `  font-display: ${o.display ?? 'swap'};`,
    '}',
  ].join('\n')
}

/** Compact "U+0020-007E, U+00A0" description of a codepoint set. */
export function describeSet(cps: Iterable<number>, max = 12): string {
  const a = [...new Set(cps)].sort((x, y) => x - y)
  const parts: string[] = []
  for (let i = 0; i < a.length;) {
    let j = i
    while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++
    parts.push(j > i ? `${uPlus(a[i])}-${hex4(a[j])}` : uPlus(a[i]))
    i = j + 1
  }
  return parts.length > max ? `${parts.slice(0, max).join(', ')} +${parts.length - max} more` : parts.join(', ')
}
