// Seamless tile generation and SVG export. Pure, no DOM.
// Every tile is size x size. Shapes that cross an edge are copied to the opposite edge, so the repeat has no seams.

export type PatternKind = 'dots' | 'stripes' | 'checker' | 'triangles' | 'hexagons' | 'waves'

export const PATTERN_KINDS: { value: PatternKind; label: string }[] = [
  { value: 'dots', label: 'Dots' },
  { value: 'stripes', label: 'Stripes' },
  { value: 'checker', label: 'Checker' },
  { value: 'triangles', label: 'Triangles' },
  { value: 'hexagons', label: 'Hexagons' },
  { value: 'waves', label: 'Waves' },
]

export type Shape =
  | { kind: 'rect'; x: number; y: number; w: number; h: number }
  | { kind: 'circle'; cx: number; cy: number; r: number }
  | { kind: 'poly'; pts: [number, number][] }
  | { kind: 'line'; pts: [number, number][]; width: number }

/** Shapes for one tile. stripeWidth is only used by 'stripes' and defaults to half the tile. */
export function tileShapes(kind: PatternKind, size: number, stripeWidth?: number): Shape[] {
  const S = size
  const h = S / 2
  switch (kind) {
    case 'dots': {
      const out: Shape[] = []
      for (const j of [0, 1]) for (const i of [0, 1]) out.push({ kind: 'circle', cx: S / 4 + i * h, cy: S / 4 + j * h, r: S / 8 })
      return out
    }
    case 'stripes':
      return [{ kind: 'rect', x: 0, y: 0, w: stripeWidth ?? h, h: S }]
    case 'checker':
      return [
        { kind: 'rect', x: 0, y: 0, w: h, h },
        { kind: 'rect', x: h, y: h, w: h, h },
      ]
    case 'triangles': {
      const out: Shape[] = []
      for (const j of [0, 1]) for (const i of [0, 1]) {
        const x = i * h
        const y = j * h
        out.push((i + j) % 2 === 0
          ? { kind: 'poly', pts: [[x, y + h], [x + h / 2, y], [x + h, y + h]] }
          : { kind: 'poly', pts: [[x, y], [x + h, y], [x + h / 2, y + h]] })
      }
      return out
    }
    case 'hexagons': {
      // Two columns, two rows, odd row offset by half a cell: periodic over the tile.
      const r = (S / 4) * 0.85
      const out: Shape[] = []
      for (const j of [0, 1]) for (const i of [0, 1]) {
        const cx = wrap(S / 4 + i * h + (j % 2) * (S / 4), S)
        const cy = wrap(S / 4 + j * h, S)
        const pts: [number, number][] = []
        for (let k = 0; k < 6; k++) {
          const a = ((60 * k - 90) * Math.PI) / 180
          pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)])
        }
        out.push({ kind: 'poly', pts })
      }
      return out
    }
    case 'waves': {
      const out: Shape[] = []
      for (const k of [0, 1]) {
        const y0 = (k + 0.5) * h
        const pts: [number, number][] = []
        for (let s = 0; s <= 24; s++) {
          const x = (s / 24) * S
          pts.push([x, y0 + (S / 10) * Math.sin((2 * Math.PI * x) / S)])
        }
        out.push({ kind: 'line', pts, width: S / 12 })
      }
      return out
    }
  }
}

function wrap(v: number, S: number): number {
  return ((v % S) + S) % S
}

/** Rotate the tile content about its centre in 90 degree steps. A square tile stays seamless under these. */
export function rotateQuarter(shapes: Shape[], size: number, turns: number): Shape[] {
  const k = ((turns % 4) + 4) % 4
  const rot = (x: number, y: number): [number, number] => {
    let p: [number, number] = [x, y]
    for (let t = 0; t < k; t++) p = [size - p[1], p[0]]
    return p
  }
  return shapes.map((s): Shape => {
    switch (s.kind) {
      case 'circle': {
        const [cx, cy] = rot(s.cx, s.cy)
        return { ...s, cx, cy }
      }
      case 'poly':
        return { kind: 'poly', pts: s.pts.map(([x, y]) => rot(x, y)) }
      case 'line':
        return { ...s, pts: s.pts.map(([x, y]) => rot(x, y)) }
      case 'rect': {
        const corners = [rot(s.x, s.y), rot(s.x + s.w, s.y), rot(s.x + s.w, s.y + s.h), rot(s.x, s.y + s.h)]
        return { kind: 'poly', pts: corners }
      }
    }
  })
}

function bbox(s: Shape): [number, number, number, number] {
  if (s.kind === 'rect') return [s.x, s.y, s.x + s.w, s.y + s.h]
  if (s.kind === 'circle') return [s.cx - s.r, s.cy - s.r, s.cx + s.r, s.cy + s.r]
  const pts = s.pts
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const pad = s.kind === 'line' ? s.width / 2 : 0
  return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad]
}

function shift(s: Shape, dx: number, dy: number): Shape {
  switch (s.kind) {
    case 'rect': return { ...s, x: s.x + dx, y: s.y + dy }
    case 'circle': return { ...s, cx: s.cx + dx, cy: s.cy + dy }
    case 'poly': return { kind: 'poly', pts: s.pts.map(([x, y]) => [x + dx, y + dy]) }
    case 'line': return { ...s, pts: s.pts.map(([x, y]) => [x + dx, y + dy]) }
  }
}

/** Add copies of shapes that cross an edge, shifted by one tile, so the tile repeats without seams. */
export function withWrapCopies(shapes: Shape[], size: number): Shape[] {
  const out: Shape[] = []
  for (const s of shapes) {
    const [x0, y0, x1, y1] = bbox(s)
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      // Keep only copies whose box overlaps the tile (edge-touching does not count).
      if (x1 + dx <= 0 || x0 + dx >= size || y1 + dy <= 0 || y0 + dy >= size) continue
      out.push(dx === 0 && dy === 0 ? s : shift(s, dx, dy))
    }
  }
  return out
}

/** Sum of rectangle areas (used for coverage checks). */
export function rectArea(shapes: Shape[]): number {
  return shapes.reduce((sum, s) => (s.kind === 'rect' ? sum + s.w * s.h : sum), 0)
}

const f = (n: number) => String(Math.round(n * 100) / 100)
const pts = (p: [number, number][]) => p.map(([x, y]) => `${f(x)},${f(y)}`).join(' ')

function shapeSvg(s: Shape, fg: string): string {
  switch (s.kind) {
    case 'rect': return `<rect x="${f(s.x)}" y="${f(s.y)}" width="${f(s.w)}" height="${f(s.h)}" fill="${fg}"/>`
    case 'circle': return `<circle cx="${f(s.cx)}" cy="${f(s.cy)}" r="${f(s.r)}" fill="${fg}"/>`
    case 'poly': return `<polygon points="${pts(s.pts)}" fill="${fg}"/>`
    case 'line': return `<polyline points="${pts(s.pts)}" fill="none" stroke="${fg}" stroke-width="${f(s.width)}" stroke-linecap="round" stroke-linejoin="round"/>`
  }
}

const HEX = /^#[0-9a-f]{6}$/i

/** Standalone SVG for one seamless tile. Colours must be #rrggbb. */
export function tileSvg(kind: PatternKind, size: number, fg: string, bg: string, turns = 0, stripeWidth?: number): string {
  const S = Math.max(4, Math.round(size))
  const colour = (c: string, fallback: string) => (HEX.test(c) ? c : fallback)
  const shapes = withWrapCopies(rotateQuarter(tileShapes(kind, S, stripeWidth), S, turns), S)
  const inner = shapes.map((s) => shapeSvg(s, colour(fg, '#000000'))).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}"><rect width="${S}" height="${S}" fill="${colour(bg, '#ffffff')}"/>${inner}</svg>`
}
