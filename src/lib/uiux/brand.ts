// Brand guideline math: clear space box, minimum size, colour formats. Pure, no DOM.

export interface Box { w: number; h: number }

/** Clear space is a multiple of the logo height (common rule: 1x, sometimes 0.5x or 2x). */
export function clearSpace(logo: Box, multiple = 1): number {
  return logo.h * multiple
}

/** Outer rectangle that must stay empty around the logo. */
export function clearSpaceBox(logo: Box, multiple = 1): Box {
  const c = clearSpace(logo, multiple)
  return { w: logo.w + 2 * c, h: logo.h + 2 * c }
}

/** mm to CSS px at a given DPI (CSS px are 96 per inch). Pass 96 for screen, 300 for print. */
export function mmToPx(mm: number, dpi = 96): number {
  return (mm / 25.4) * dpi
}

export function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  let h = m[1]
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const n = parseInt(h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function rgbToHex([r, g, b]: [number, number, number]): string {
  return '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
}

/**
 * Naive RGB to CMYK. An approximation only: no ICC profile, no ink limits.
 * Returns percentages 0 to 100, rounded to whole numbers.
 */
// ponytail: naive RGB to CMYK, no ICC profile; use the printer's profile before sending to press.
export function rgbToCmyk([r, g, b]: [number, number, number]): [number, number, number, number] {
  const rf = r / 255
  const gf = g / 255
  const bf = b / 255
  const k = 1 - Math.max(rf, gf, bf)
  if (k >= 1) return [0, 0, 0, 100]
  const c = (1 - rf - k) / (1 - k)
  const m = (1 - gf - k) / (1 - k)
  const y = (1 - bf - k) / (1 - k)
  return [c, m, y, k].map((v) => Math.round(v * 100)) as [number, number, number, number]
}

/** Greedy word wrap for PDF text lines. A single word longer than maxChars keeps its own line. */
export function wrapText(text: string, maxChars: number): string[] {
  const lines: string[] = []
  let cur = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word
    if (next.length <= maxChars || !cur) cur = next
    else {
      lines.push(cur)
      cur = word
    }
  }
  if (cur) lines.push(cur)
  return lines
}
