/** Find the least-lossy encode under a byte target. DOM-free: the caller supplies `encode`. */

export interface SearchOpts { targetBytes: number; minQuality: number; minScale: number; maxQuality?: number; steps?: number }
export interface SearchResult { ok: boolean; quality: number; scale: number; size: number; reason?: string }
export type Encode = (quality: number, scale: number) => Promise<number>

/**
 * 1) full size at high quality; 2) lower quality down to the floor (binary search for the highest quality that fits);
 * 3) at the floor quality, shrink dimensions down to minScale. Assumes size grows with quality and with scale.
 * When nothing fits, returns the smallest attempt (floor quality, minScale) with ok=false and a reason.
 */
export async function searchTarget(encode: Encode, o: SearchOpts): Promise<SearchResult> {
  const hi = o.maxQuality ?? 0.95, lo = Math.min(o.minQuality, hi), steps = o.steps ?? 7
  const t = o.targetBytes
  let s = await encode(hi, 1)
  if (s <= t) return { ok: true, quality: hi, scale: 1, size: s }
  s = await encode(lo, 1)
  if (s <= t) {
    let a = lo, b = hi, best = { q: lo, size: s }
    for (let i = 0; i < steps; i++) {
      const m = (a + b) / 2, sz = await encode(m, 1)
      if (sz <= t) { a = m; best = { q: m, size: sz } } else b = m
    }
    return { ok: true, quality: best.q, scale: 1, size: best.size }
  }
  if (o.minScale >= 1) {
    return { ok: false, quality: lo, scale: 1, size: s, reason: 'Even at the lowest allowed quality the file is too big. Lower the quality floor or allow shrinking the dimensions.' }
  }
  const floor = await encode(lo, o.minScale)
  if (floor > t) {
    return { ok: false, quality: lo, scale: o.minScale, size: floor, reason: 'Still too big at the lowest quality and the smallest allowed dimensions. Allow a smaller size or raise the target.' }
  }
  let a = o.minScale, b = 1, best = { sc: o.minScale, size: floor }
  for (let i = 0; i < steps; i++) {
    const m = (a + b) / 2, sz = await encode(lo, m)
    if (sz <= t) { a = m; best = { sc: m, size: sz } } else b = m
  }
  return { ok: true, quality: lo, scale: best.sc, size: best.size }
}
