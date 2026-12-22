// Stamp layout shared by the live preview and the exporter. computeStamps and placeOp are pure; applyStamps uses pdf-lib.
import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib'

export type Align = 'left' | 'center' | 'right'
export type Corner = 'tl' | 'tr' | 'bl' | 'br'

/** One piece of text in PDF points, origin bottom-left. (x, y) is the anchor; rotation turns around it. */
export interface DrawOp {
  text: string
  x: number
  y: number
  size: number
  rotateDeg: number
  opacity: number
  color: string // #rrggbb
  align: Align
  vcenter?: boolean // anchor is the vertical middle of the text, not the baseline
}

export interface StampOptions {
  pages: number[] | null // zero-based; null = every page
  skipFirst: boolean
  watermark: { on: boolean; text: string; size: number; color: string; opacity: number; angle: number; tile: boolean }
  headerFooter: {
    on: boolean
    size: number
    margin: number
    top: [string, string, string]
    bottom: [string, string, string]
  }
  bates: { on: boolean; prefix: string; start: number; digits: number; pos: Corner; size: number }
}

export const defaultStampOptions = (): StampOptions => ({
  pages: null,
  skipFirst: false,
  watermark: { on: true, text: 'CONFIDENTIAL', size: 72, color: '#d32f2f', opacity: 0.25, angle: 45, tile: false },
  headerFooter: { on: false, size: 10, margin: 28, top: ['', '', ''], bottom: ['', '{page} / {pages}', ''] },
  bates: { on: false, prefix: 'DOC-', start: 1, digits: 6, pos: 'br', size: 10 },
})

export const appliesTo = (pageIndex: number, o: Pick<StampOptions, 'pages' | 'skipFirst'>): boolean =>
  !(o.skipFirst && pageIndex === 0) && (o.pages === null || o.pages.includes(pageIndex))

const pad2 = (n: number) => String(n).padStart(2, '0')
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`

export function fillTokens(text: string, page: number, pages: number, fileName: string, now: Date): string {
  return text
    .replace(/\{page\}/g, String(page))
    .replace(/\{pages\}/g, String(pages))
    .replace(/\{date\}/g, isoDate(now))
    .replace(/\{file\}/g, fileName.replace(/\.[^.]+$/, ''))
}

export function batesLabel(b: StampOptions['bates'], rank: number): string {
  const n = Math.max(0, Math.floor(b.start)) + rank
  return b.prefix + String(n).padStart(Math.max(1, Math.floor(b.digits)), '0')
}

const MAX_TILES = 200

export function computeStamps(pageWidth: number, pageHeight: number, pageIndex: number, pageCount: number, o: StampOptions, fileName: string, now: Date): DrawOp[] {
  if (!appliesTo(pageIndex, o)) return []
  const ops: DrawOp[] = []

  const w = o.watermark
  if (w.on && w.text.trim()) {
    const text = fillTokens(w.text, pageIndex + 1, pageCount, fileName, now)
    const base = { text, size: w.size, rotateDeg: w.angle, opacity: w.opacity, color: w.color, align: 'center' as const, vcenter: true }
    if (!w.tile) {
      ops.push({ ...base, x: pageWidth / 2, y: pageHeight / 2 })
    } else {
      // ponytail: tile spacing uses an average glyph width, add real font metrics when tiles must pack tightly
      const tw = w.size * 0.55 * text.length
      const sx = tw * 1.5
      const sy = w.size * 3.5
      const a = (w.angle * Math.PI) / 180
      const cos = Math.cos(a)
      const sin = Math.sin(a)
      const reach = Math.hypot(pageWidth, pageHeight) / 2
      const nx = Math.ceil(reach / sx)
      const ny = Math.ceil(reach / sy)
      for (let j = -ny; j <= ny && ops.length < MAX_TILES; j++) {
        for (let i = -nx; i <= nx && ops.length < MAX_TILES; i++) {
          const lx = i * sx
          const ly = j * sy
          const x = pageWidth / 2 + lx * cos - ly * sin
          const y = pageHeight / 2 + lx * sin + ly * cos
          if (x > -tw / 2 && x < pageWidth + tw / 2 && y > -w.size && y < pageHeight + w.size) ops.push({ ...base, x, y })
        }
      }
    }
  }

  const h = o.headerFooter
  if (h.on) {
    const xs: Record<number, [number, Align]> = { 0: [h.margin, 'left'], 1: [pageWidth / 2, 'center'], 2: [pageWidth - h.margin, 'right'] }
    const rows: [string[], number][] = [[h.top, pageHeight - h.margin - h.size], [h.bottom, h.margin]]
    for (const [cells, y] of rows) {
      cells.forEach((raw, k) => {
        const text = fillTokens(raw, pageIndex + 1, pageCount, fileName, now)
        if (text.trim()) ops.push({ text, x: xs[k][0], y, size: h.size, rotateDeg: 0, opacity: 1, color: '#000000', align: xs[k][1] })
      })
    }
  }

  const b = o.bates
  if (b.on) {
    let rank = 0
    for (let i = 0; i < pageIndex; i++) if (appliesTo(i, o)) rank++
    const m = 28
    const left = b.pos === 'tl' || b.pos === 'bl'
    const top = b.pos === 'tl' || b.pos === 'tr'
    ops.push({
      text: batesLabel(b, rank),
      x: left ? m : pageWidth - m,
      y: top ? pageHeight - m - b.size : m,
      size: b.size, rotateDeg: 0, opacity: 1, color: '#000000', align: left ? 'left' : 'right',
    })
  }
  return ops
}

/** Where pdf-lib must start the text (baseline-left) so that the aligned, rotated text lands on the anchor. */
export function placeOp(op: DrawOp, textWidth: number): { x: number; y: number } {
  const dx = op.align === 'center' ? textWidth / 2 : op.align === 'right' ? textWidth : 0
  const dy = op.vcenter ? op.size * 0.35 : 0
  const a = (op.rotateDeg * Math.PI) / 180
  const lx = -dx
  const ly = -dy
  return { x: op.x + lx * Math.cos(a) - ly * Math.sin(a), y: op.y + lx * Math.sin(a) + ly * Math.cos(a) }
}

/** Move an op drawn in the page as displayed (after /Rotate) into the page's own unrotated space. W, H = unrotated size. */
export function toUserSpace(op: DrawOp, rotation: number, W: number, H: number): DrawOp {
  const r = ((Math.round(rotation / 90) * 90) % 360 + 360) % 360
  if (r === 90) return { ...op, x: W - op.y, y: op.x, rotateDeg: op.rotateDeg + 90 }
  if (r === 180) return { ...op, x: W - op.x, y: H - op.y, rotateDeg: op.rotateDeg + 180 }
  if (r === 270) return { ...op, x: op.y, y: H - op.x, rotateDeg: op.rotateDeg - 90 }
  return op
}

export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  const v = m ? parseInt(m[1], 16) : 0
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]
}

/** Characters of `text` that are not in `charset` (code points). Unique, in order. */
export function unsupportedChars(text: string, charset: Set<number>): string[] {
  const bad: string[] = []
  for (const ch of text) {
    const cp = ch.codePointAt(0)!
    if (cp >= 0x20 && !charset.has(cp) && !bad.includes(ch)) bad.push(ch)
  }
  return bad
}

export const replaceUnsupported = (text: string, charset: Set<number>): string =>
  Array.from(text, (ch) => (ch.codePointAt(0)! < 0x20 || charset.has(ch.codePointAt(0)!) ? ch : '?')).join('')

export interface StampResult { bytes: Uint8Array; pages: number; stamped: number; unsupported: string[] }

/**
 * Stamp a PDF. If any text has characters Helvetica cannot encode and `replaceBad` is false, nothing is written
 * and `bytes` is empty: the caller shows `unsupported` and offers the replace switch.
 * Throws if the PDF cannot be opened (encrypted or corrupt).
 */
export async function applyStamps(bytes: Uint8Array, o: StampOptions, fileName: string, now: Date, replaceBad: boolean): Promise<StampResult> {
  // ponytail: Helvetica (WinAnsi) only, add embedded TTF via @pdf-lib/fontkit when non-Latin text is needed
  const doc = await PDFDocument.load(bytes)
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const charset = new Set(font.getCharacterSet())
  const pages = doc.getPages()
  const plan = pages.map((p, i) => {
    const { width, height } = p.getSize()
    const rot = ((p.getRotation().angle % 360) + 360) % 360
    const swap = rot === 90 || rot === 270
    return computeStamps(swap ? height : width, swap ? width : height, i, pages.length, o, fileName, now).map((op) => toUserSpace(op, rot, width, height))
  })
  const bad = new Set<string>()
  for (const ops of plan) for (const op of ops) for (const ch of unsupportedChars(op.text, charset)) bad.add(ch)
  if (bad.size && !replaceBad) return { bytes: new Uint8Array(), pages: pages.length, stamped: 0, unsupported: [...bad] }
  let stamped = 0
  plan.forEach((ops, i) => {
    if (ops.length) stamped++
    for (const op of ops) {
      const text = replaceBad ? replaceUnsupported(op.text, charset) : op.text
      const { x, y } = placeOp(op, font.widthOfTextAtSize(text, op.size))
      const [r, g, b] = hexToRgb(op.color)
      pages[i].drawText(text, { x, y, size: op.size, font, color: rgb(r, g, b), opacity: op.opacity, rotate: degrees(op.rotateDeg) })
    }
  })
  return { bytes: await doc.save(), pages: pages.length, stamped, unsupported: [...bad] }
}
