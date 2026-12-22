// Page layout for "images to PDF" and pixel sizes for "PDF to images". Pure. Units are PDF points (1/72 inch).

export type PageSize = 'fit' | 'a4' | 'letter'
export type Orientation = 'auto' | 'portrait' | 'landscape'

const SIZES = { a4: [595.28, 841.89], letter: [612, 792] } as const

export interface ImagePlacement { pageW: number; pageH: number; x: number; y: number; w: number; h: number }

/** Where to draw an image of imgW x imgH pixels. "fit" makes the page the image size plus margin; otherwise the image is centred and scaled to fit. */
export function layoutImagePage(imgW: number, imgH: number, size: PageSize, orientation: Orientation, margin: number): ImagePlacement {
  const m = Math.max(0, margin)
  if (size === 'fit') return { pageW: imgW + 2 * m, pageH: imgH + 2 * m, x: m, y: m, w: imgW, h: imgH }
  let pw: number = SIZES[size][0]
  let ph: number = SIZES[size][1]
  const landscape = orientation === 'landscape' || (orientation === 'auto' && imgW > imgH)
  if (landscape) [pw, ph] = [ph, pw]
  const boxW = Math.max(1, pw - 2 * m)
  const boxH = Math.max(1, ph - 2 * m)
  const k = Math.min(boxW / imgW, boxH / imgH)
  const w = imgW * k
  const h = imgH * k
  return { pageW: pw, pageH: ph, x: (pw - w) / 2, y: (ph - h) / 2, w, h }
}

/** Pixel size of a page of ptW x ptH points rendered at dpi. */
export function pixelSize(ptW: number, ptH: number, dpi: number): { w: number; h: number } {
  const k = dpi / 72
  return { w: Math.max(1, Math.round(ptW * k)), h: Math.max(1, Math.round(ptH * k)) }
}

/** "-ish" size warning: canvas limits in browsers are about 16k px per side / 268M px area. */
export function exceedsCanvas(w: number, h: number): boolean {
  return w > 16000 || h > 16000 || w * h > 268_000_000
}
