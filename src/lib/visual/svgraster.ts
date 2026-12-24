/** Browser-only: draw an SVG string to a PNG blob. Works for any standalone SVG (xmlns + size). */
import { canvasToBlob, loadImage } from '../image/util'

export const MAX_PX = 8192

export async function rasterSvg(svg: string, w: number, h: number, bg?: string): Promise<Blob> {
  w = Math.round(w); h = Math.round(h)
  if (!(w > 0 && h > 0) || w > MAX_PX || h > MAX_PX) throw new Error(`Size must be between 1 and ${MAX_PX} px`)
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const img = await loadImage(url)
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    const ctx = c.getContext('2d')
    if (!ctx) throw new Error('Canvas is not available')
    if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h) }
    ctx.drawImage(img, 0, 0, w, h)
    const b = await canvasToBlob(c, 'image/png')
    if (!b) throw new Error('Could not encode PNG')
    return b
  } finally { URL.revokeObjectURL(url) }
}

export const svgDataUri = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
