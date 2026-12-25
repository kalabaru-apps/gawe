/** Pure fit math for placing an image on a social preset canvas. No DOM. */

export type FitMode = 'cover' | 'contain' | 'blur'

export interface FitRect {
  /** Source-to-destination scale factor */
  scale: number
  /** Drawn size on the destination */
  dw: number
  dh: number
  /** Top-left offset. Negative when cover crops the source. */
  dx: number
  dy: number
  /** True when the source is enlarged (scale > 1) */
  upscale: boolean
}

/**
 * cover: fill the canvas and crop the overflow. contain: fit inside, leaving bands.
 * blur uses the contain rect for the foreground (the caller paints the blurred background).
 * Returns null for zero or negative sizes.
 */
export function fitRect(srcW: number, srcH: number, dstW: number, dstH: number, mode: FitMode): FitRect | null {
  if (!(srcW > 0 && srcH > 0 && dstW > 0 && dstH > 0)) return null
  const sx = dstW / srcW
  const sy = dstH / srcH
  const scale = mode === 'cover' ? Math.max(sx, sy) : Math.min(sx, sy)
  const dw = srcW * scale
  const dh = srcH * scale
  return { scale, dw, dh, dx: (dstW - dw) / 2, dy: (dstH - dh) / 2, upscale: scale > 1 }
}
