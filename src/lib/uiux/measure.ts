// Pixel ruler math: two-point scale calibration, distances, redline spec tables. Pure, no DOM.
import { toCsv } from '../documents/csv.ts'

export interface Pt { x: number; y: number }
export type Unit = 'mm' | 'cm' | 'in'
export const MM_PER_UNIT: Record<Unit, number> = { mm: 1, cm: 10, in: 25.4 }
export type Kind = 'measure' | 'arrow' | 'box' | 'text'
export interface Annotation { kind: Kind; a: Pt; b?: Pt; text?: string; colour: string }
export interface Calibration { mmPerPx: number }

export const dist = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y)

/** Two points on the screenshot that are `real` long in `unit`. Returns an error message instead of throwing. */
export function calibrate(a: Pt, b: Pt, real: number, unit: Unit): Calibration | { error: string } {
  const px = dist(a, b)
  if (!(px > 0)) return { error: 'The two calibration points are the same. Pick two different points.' }
  if (!Number.isFinite(real) || real <= 0) return { error: 'Enter the real length of the segment, above 0.' }
  return { mmPerPx: (real * MM_PER_UNIT[unit]) / px }
}

/** Pixels to the chosen unit, or raw pixels when the image is not calibrated. */
export function toValue(px: number, cal: Calibration | null, unit: Unit): { value: number; unit: Unit | 'px' } {
  if (!cal) return { value: px, unit: 'px' }
  return { value: (px * cal.mmPerPx) / MM_PER_UNIT[unit], unit }
}

export function format(n: number): string {
  return String(Number(n.toFixed(2)))
}

export function label(px: number, cal: Calibration | null, unit: Unit): string {
  const v = toValue(px, cal, unit)
  return `${format(v.value)} ${v.unit}`
}

export function boxSize(a: Pt, b: Pt): { w: number; h: number } {
  return { w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) }
}

/** Text for each annotation: distance for measure and arrow, width x height for box, the note for text. */
export function annotationLabel(an: Annotation, cal: Calibration | null, unit: Unit): string {
  if (an.kind === 'text') return an.text ?? ''
  if (an.kind === 'box') {
    const s = boxSize(an.a, an.b ?? an.a)
    const w = toValue(s.w, cal, unit)
    const h = toValue(s.h, cal, unit)
    return `${format(w.value)} x ${format(h.value)} ${w.unit}`
  }
  return label(dist(an.a, an.b ?? an.a), cal, unit)
}

/** Drawing primitives shared by the SVG overlay and the PNG export. size = label and arrowhead size in image px. */
export type Prim =
  | { t: 'line'; a: Pt; b: Pt; colour: string; dash: boolean }
  | { t: 'poly'; pts: Pt[]; colour: string }
  | { t: 'rect'; a: Pt; b: Pt; colour: string }
  | { t: 'text'; at: Pt; s: string; colour: string; size: number }

/** Filled arrowhead with its tip at `tip`, pointing away from `from`. Empty when the two points coincide. */
export function headPolys(tip: Pt, from: Pt, size: number): Pt[] {
  const len = dist(from, tip)
  if (!(len > 0)) return []
  const ux = (tip.x - from.x) / len
  const uy = (tip.y - from.y) / len
  const L = size * 0.9
  const half = size * 0.35
  const base = { x: tip.x - ux * L, y: tip.y - uy * L }
  return [tip, { x: base.x - uy * half, y: base.y + ux * half }, { x: base.x + uy * half, y: base.y - ux * half }]
}

export function prims(items: Annotation[], cal: Calibration | null, unit: Unit, size: number): Prim[] {
  const out: Prim[] = []
  for (const an of items) {
    const s = annotationLabel(an, cal, unit)
    const b = an.b ?? an.a
    if (an.kind === 'text') {
      out.push({ t: 'text', at: an.a, s, colour: an.colour, size })
    } else if (an.kind === 'box') {
      const lo = { x: Math.min(an.a.x, b.x), y: Math.min(an.a.y, b.y) }
      const hi = { x: Math.max(an.a.x, b.x), y: Math.max(an.a.y, b.y) }
      out.push({ t: 'rect', a: lo, b: hi, colour: an.colour }, { t: 'text', at: { x: lo.x, y: lo.y - size / 3 }, s, colour: an.colour, size })
    } else {
      out.push({ t: 'line', a: an.a, b, colour: an.colour, dash: an.kind === 'measure' })
      if (an.kind === 'arrow') out.push({ t: 'poly', pts: headPolys(b, an.a, size), colour: an.colour }, { t: 'poly', pts: headPolys(an.a, b, size), colour: an.colour })
      out.push({ t: 'text', at: { x: (an.a.x + b.x) / 2, y: (an.a.y + b.y) / 2 - size / 2 }, s, colour: an.colour, size })
    }
  }
  return out
}

const fmtPt = (p: Pt) => `${format(p.x)}, ${format(p.y)}`

export function specRows(items: Annotation[], cal: Calibration | null, unit: Unit): string[][] {
  return [
    ['No.', 'Type', 'Value', 'From (px)', 'To (px)', 'Colour'],
    ...items.map((an, i) => [String(i + 1), an.kind, annotationLabel(an, cal, unit), fmtPt(an.a), an.b ? fmtPt(an.b) : '', an.colour]),
  ]
}

export const specCsv = (rows: string[][]) => toCsv(rows)

export function specMarkdown(rows: string[][]): string {
  const esc = (s: string) => s.replace(/\|/g, '\\|')
  const [head, ...body] = rows
  return [
    `| ${head.map(esc).join(' | ')} |`,
    `| ${head.map(() => '---').join(' | ')} |`,
    ...body.map((r) => `| ${r.map(esc).join(' | ')} |`),
  ].join('\n') + '\n'
}
