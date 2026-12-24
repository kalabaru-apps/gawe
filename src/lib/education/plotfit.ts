/** View box with equal pixel scale on both axes, centred on the given data box. */
export function fitEqual(xmin: number, xmax: number, ymin: number, ymax: number, w: number, h: number, pad = 0.08) {
  let sx = (xmax - xmin) || 1, sy = (ymax - ymin) || 1
  sx *= 1 + 2 * pad; sy *= 1 + 2 * pad
  const s = Math.max(sx / Math.max(w, 1), sy / Math.max(h, 1))
  const cx = (xmin + xmax) / 2, cy = (ymin + ymax) / 2
  return { x0: cx - (w * s) / 2, x1: cx + (w * s) / 2, y0: cy - (h * s) / 2, y1: cy + (h * s) / 2 }
}

/** Format with n significant figures, trimming trailing zeros; switches to exponent for extremes. */
export function sig(v: number, n = 5): string {
  if (!Number.isFinite(v)) return '-'
  if (v === 0) return '0'
  const a = Math.abs(v)
  if (a >= 1e6 || a < 1e-3) return v.toExponential(n - 1).replace(/\.?0+e/, 'e')
  return String(+v.toPrecision(n))
}
