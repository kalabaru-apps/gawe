/** Business card sheet layout + vCard builder. Pure, no DOM. */

export const CARD_SIZES = {
  us: { label: 'US card 3.5 x 2 in', w: 88.9, h: 50.8 },
  eu: { label: 'EU card 85 x 55 mm', w: 85, h: 55 },
  badge: { label: 'Badge 4 x 3 in', w: 101.6, h: 76.2 },
} as const
export type CardSizeId = keyof typeof CARD_SIZES

export const PAPERS = { A4: { w: 210, h: 297 }, Letter: { w: 215.9, h: 279.4 } } as const
export type PaperId = keyof typeof PAPERS

export interface Mark { x1: number; y1: number; x2: number; y2: number }
export interface Cell { row: number; col: number; x: number; y: number; /** column used on the back page (mirrored) */ backCol: number; backX: number }
export interface SheetLayout { rows: number; cols: number; cells: Cell[]; marks: Mark[]; cardW: number; cardH: number }

const r2 = (n: number) => Math.round(n * 100) / 100

/** How many cards fit inside `margin` on all sides with `gap` between them; grid centred on the paper. */
export function sheetLayout(paper: PaperId, size: CardSizeId, margin = 10, gap = 0, markLen = 3): SheetLayout {
  const p = PAPERS[paper]
  const { w, h } = CARD_SIZES[size]
  const cols = Math.max(0, Math.floor((p.w - 2 * margin + gap + 1e-9) / (w + gap)))
  const rows = Math.max(0, Math.floor((p.h - 2 * margin + gap + 1e-9) / (h + gap)))
  const x0 = (p.w - (cols * w + (cols - 1) * gap)) / 2
  const y0 = (p.h - (rows * h + (rows - 1) * gap)) / 2
  const cells: Cell[] = []
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) {
      const backCol = cols - 1 - col
      cells.push({ row, col, x: r2(x0 + col * (w + gap)), y: r2(y0 + row * (h + gap)), backCol, backX: r2(x0 + backCol * (w + gap)) })
    }
  // crop marks: ticks beyond the grid edge (1 mm clear of the card), aligned with every cut line, so nothing prints inside a card
  const marks: Mark[] = []
  const xs = new Set<number>()
  const ys = new Set<number>()
  for (const c of cells) { xs.add(r2(c.x)); xs.add(r2(c.x + w)); ys.add(r2(c.y)); ys.add(r2(c.y + h)) }
  if (cells.length) {
    const xEnd = x0 + cols * w + (cols - 1) * gap
    const yEnd = y0 + rows * h + (rows - 1) * gap
    const o = 1
    for (const x of xs) {
      marks.push({ x1: x, y1: r2(y0 - o - markLen), x2: x, y2: r2(y0 - o) })
      marks.push({ x1: x, y1: r2(yEnd + o), x2: x, y2: r2(yEnd + o + markLen) })
    }
    for (const y of ys) {
      marks.push({ x1: r2(x0 - o - markLen), y1: y, x2: r2(x0 - o), y2: y })
      marks.push({ x1: r2(xEnd + o), y1: y, x2: r2(xEnd + o + markLen), y2: y })
    }
  }
  return { rows, cols, cells, marks, cardW: w, cardH: h }
}

/** Escape a vCard TEXT value (RFC 6350 3.4 / RFC 2426): backslash, comma, semicolon, newline. */
export function vEsc(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;')
}

/** Fold to 75 octets-ish (by chars; ponytail: counts characters not UTF-8 bytes, add byte-aware folding when non-ASCII text needs strict readers). */
function fold(line: string): string {
  if (line.length <= 75) return line
  const out = [line.slice(0, 75)]
  for (let i = 75; i < line.length; i += 74) out.push(' ' + line.slice(i, i + 74))
  return out.join('\r\n')
}

export interface VCardInput { name: string; title?: string; company?: string; phone?: string; email?: string; website?: string; address?: string }

/** vCard 3.0, CRLF line endings, stable order: BEGIN VERSION N FN ORG TITLE TEL EMAIL URL ADR END. */
export function buildVCard(c: VCardInput): string {
  const name = c.name.trim()
  const parts = name.split(/\s+/)
  const family = parts.length > 1 ? parts[parts.length - 1] : ''
  const given = parts.length > 1 ? parts.slice(0, -1).join(' ') : name
  const L = ['BEGIN:VCARD', 'VERSION:3.0', `N:${vEsc(family)};${vEsc(given)};;;`, `FN:${vEsc(name)}`]
  if (c.company?.trim()) L.push(`ORG:${vEsc(c.company.trim())}`)
  if (c.title?.trim()) L.push(`TITLE:${vEsc(c.title.trim())}`)
  if (c.phone?.trim()) L.push(`TEL;TYPE=WORK,VOICE:${vEsc(c.phone.trim())}`)
  if (c.email?.trim()) L.push(`EMAIL;TYPE=INTERNET:${vEsc(c.email.trim())}`)
  if (c.website?.trim()) L.push(`URL:${vEsc(c.website.trim())}`)
  // ponytail: whole address in the street slot, add structured street/city/zip fields when needed
  if (c.address?.trim()) L.push(`ADR;TYPE=WORK:;;${vEsc(c.address.trim())};;;;`)
  L.push('END:VCARD')
  return L.map(fold).join('\r\n') + '\r\n'
}
