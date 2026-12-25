// Highlight and ink annotations: coordinate maths (pure) and the pdf-lib writer. Coordinates are PDF user space: origin bottom-left, y up.
// The writer loads pdf-lib with a dynamic import so the pure functions run in Node without it.
// ponytail: stroke width is constant per stroke. Stylus pressure sets the width once from the average pressure, not per segment. Add per-segment strokes (many small paths) when a varying line is needed.

export type Rgb = [number, number, number] // 0..1 each

export interface Point { x: number; y: number }
export interface Rect { x: number; y: number; w: number; h: number }

export type UserAnnot =
  | { page: number; kind: 'hl'; color: Rgb; rect: Rect; opacity: number }
  | { page: number; kind: 'ink'; color: Rgb; width: number; points: Point[] }

/** Viewport pixels (top-left origin, scaled by `scale`) to user space for an unrotated page with origin 0. */
export function viewToUser(x: number, y: number, scale: number, pageHeight: number): Point {
  return { x: x / scale, y: pageHeight - y / scale }
}

/** Two opposite corners to a rect with positive width and height. */
export function normRect(a: Point, b: Point): Rect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }
}

/** Map a rect's two corners through a point mapper, then normalise. The mapper is pdfjs convertToPdfPoint in the UI. */
export function mapRect(a: Point, b: Point, map: (x: number, y: number) => [number, number]): Rect {
  const [ax, ay] = map(a.x, a.y)
  const [bx, by] = map(b.x, b.y)
  return normRect({ x: ax, y: ay }, { x: bx, y: by })
}

/** Stroke width in points. Pen pressure (0..1) scales the base width between 50% and 150%. Mouse and touch keep the base width. */
export function inkWidth(base: number, pressure: number, pen: boolean): number {
  if (!pen || !(pressure > 0)) return base
  return base * (0.5 + Math.min(1, pressure))
}

/** "#ffe44d" to [r, g, b] with 0..1 values. */
export function hexToRgb(hex: string): Rgb {
  const h = hex.replace('#', '')
  if (!/^[0-9a-f]{6}$/i.test(h)) throw new Error(`bad colour ${hex}`)
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb
}

/** Highlights are drawn at this opacity so the text under them stays readable. */
export const HIGHLIGHT_OPACITY = 0.4

/** Load the PDF, draw every annotation on its page, return the new bytes. Coordinates must already be user space. */
export async function applyAnnotations(bytes: Uint8Array, annots: UserAnnot[]): Promise<Uint8Array> {
  const pl = await import('pdf-lib')
  const doc = await pl.PDFDocument.load(bytes, { updateMetadata: false })
  const pages = doc.getPages()
  for (const a of annots) {
    const page = pages[a.page - 1]
    if (!page) throw new Error(`annotation on missing page ${a.page}`)
    if (a.kind === 'hl') {
      page.drawRectangle({
        x: a.rect.x, y: a.rect.y, width: a.rect.w, height: a.rect.h,
        color: pl.rgb(...a.color), opacity: a.opacity, borderWidth: 0,
      })
      continue
    }
    const pts = a.points.length === 1 ? [a.points[0], a.points[0]] : a.points
    const ops = [
      pl.pushGraphicsState(),
      pl.setStrokingRgbColor(...a.color),
      pl.setLineWidth(a.width),
      pl.setLineCap(pl.LineCapStyle.Round),
      pl.setLineJoin(pl.LineJoinStyle.Round),
      pl.moveTo(pts[0].x, pts[0].y),
      ...pts.slice(1).map((p) => pl.lineTo(p.x, p.y)),
      pl.stroke(),
      pl.popGraphicsState(),
    ]
    page.pushOperators(...ops)
  }
  return doc.save({ useObjectStreams: false })
}
