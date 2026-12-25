// Signature and stamp helpers. Pure: no DOM, so the check script can run them in Node.

/**
 * Stroke width for a pointer sample. Mouse has no real pressure, so it keeps the base width.
 * Pen and touch scale from 50% to 150% of base with pressure (0..1).
 */
export function penWidth(base: number, pressure: number, pointerType: string): number {
  if (pointerType === 'mouse' || !Number.isFinite(pressure) || pressure <= 0) return base
  const p = Math.min(1, Math.max(0, pressure))
  return base * (0.5 + p)
}

export interface Box { x: number; y: number; w: number; h: number }

/**
 * Bounding box of pixels with alpha > 0, grown by pad and clamped to the canvas.
 * data is RGBA bytes (ImageData.data). Returns null when the canvas is blank.
 */
export function trimBounds(data: ArrayLike<number>, w: number, h: number, pad = 0): Box | null {
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 0) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  if (x1 < 0) return null
  const px0 = Math.max(0, x0 - pad)
  const py0 = Math.max(0, y0 - pad)
  const px1 = Math.min(w - 1, x1 + pad)
  const py1 = Math.min(h - 1, y1 + pad)
  return { x: px0, y: py0, w: px1 - px0 + 1, h: py1 - py0 + 1 }
}

export function escapeXml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

export const STAMP_W = 360
export const STAMP_H = 140
const DEFAULT_INK = '#1d3b8b'

/** Double-ruled stamp with company name and date. Colour must be #rrggbb, otherwise the default ink is used.
 *  ponytail: name size is a length heuristic, not measured text. Long names may clip; add text measurement when needed. */
export function stampSvg(o: { company: string; date: string; color: string }): string {
  const ink = /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : DEFAULT_INK
  const len = Math.max(8, o.company.length)
  const fs = Math.max(14, Math.min(30, Math.floor(300 / (len * 0.62))))
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${STAMP_W}" height="${STAMP_H}" viewBox="0 0 ${STAMP_W} ${STAMP_H}">`,
    `<rect x="4" y="4" width="${STAMP_W - 8}" height="${STAMP_H - 8}" rx="12" fill="none" stroke="${ink}" stroke-width="4"/>`,
    `<rect x="12" y="12" width="${STAMP_W - 24}" height="${STAMP_H - 24}" rx="8" fill="none" stroke="${ink}" stroke-width="1.5"/>`,
    `<text x="${STAMP_W / 2}" y="66" text-anchor="middle" font-family="Arial, sans-serif" font-size="${fs}" font-weight="700" fill="${ink}">${escapeXml(o.company)}</text>`,
    `<text x="${STAMP_W / 2}" y="104" text-anchor="middle" font-family="Arial, sans-serif" font-size="22" fill="${ink}">${escapeXml(o.date)}</text>`,
    '</svg>',
  ].join('')
}
