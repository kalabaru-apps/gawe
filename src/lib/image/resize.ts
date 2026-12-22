export type ResizeMode = 'exact' | 'scale' | 'fit'

/** Target size for one image. Fit never enlarges. */
export function targetSize(mode: ResizeMode, w: number, h: number, o: { w: number; h: number; pct: number }): { w: number; h: number } {
  if (w <= 0 || h <= 0) return { w: 0, h: 0 }
  const r = (n: number) => Math.max(1, Math.round(n))
  if (mode === 'exact') return { w: r(o.w), h: r(o.h) }
  if (mode === 'scale') return { w: r((w * o.pct) / 100), h: r((h * o.pct) / 100) }
  const k = Math.min(1, o.w > 0 ? o.w / w : 1, o.h > 0 ? o.h / h : 1)
  return { w: r(w * k), h: r(h * k) }
}

/** Binary-search the highest quality (0.05..0.95) whose output fits `limit` bytes. Returns null if even the lowest does not. */
export async function fitQuality(encode: (q: number) => Promise<number>, limit: number): Promise<number | null> {
  let lo = 0.05, hi = 0.95, best: number | null = null
  if ((await encode(hi)) <= limit) return hi
  for (let i = 0; i < 7; i++) {
    const mid = (lo + hi) / 2
    if ((await encode(mid)) <= limit) { best = mid; lo = mid } else hi = mid
  }
  return best
}
