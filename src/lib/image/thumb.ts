/** Fit an encoded image under a byte limit. The encoder is injected so this runs in Node. */

export interface FitOut { bytes: number; quality: number; scale: number; ok: boolean }

/**
 * Binary-search JPEG quality (0.3..0.95) for the largest quality under limit. If even 0.3 is too big, shrink
 * the scale by 10% steps (down to 40%) and retry. encode(quality, scale) returns the byte size.
 */
export async function fitUnderSize(encode: (q: number, scale: number) => Promise<number>, limit: number): Promise<FitOut> {
  let last: FitOut = { bytes: Infinity, quality: 0.3, scale: 1, ok: false }
  for (let scale = 1; scale >= 0.4 - 1e-9; scale = Math.round((scale - 0.1) * 10) / 10) {
    let lo = 0.3, hi = 0.95, best: FitOut | null = null
    const top = await encode(hi, scale)
    if (top <= limit) return { bytes: top, quality: hi, scale, ok: true }
    for (let i = 0; i < 7; i++) {
      const mid = (lo + hi) / 2
      const n = await encode(mid, scale)
      if (n <= limit) { best = { bytes: n, quality: mid, scale, ok: true }; lo = mid } else hi = mid
    }
    if (best) return best
    const floor = await encode(0.3, scale)
    last = { bytes: floor, quality: 0.3, scale, ok: floor <= limit }
    if (last.ok) return last
  }
  return last
}

export const YT = { w: 1280, h: 720, maxBytes: 2 * 1024 * 1024 }

/** Regions of a 1280x720 thumbnail covered by YouTube UI (approximate, from common creator guidance). */
export function safeZones(w = YT.w, h = YT.h) {
  return {
    duration: { x: Math.round(w * 0.85), y: Math.round(h * 0.88), w: Math.round(w * 0.15), h: Math.round(h * 0.12) },
    // ponytail: the mobile crop margin is a rule of thumb, update if YouTube changes its layout
    safe: { x: Math.round(w * 0.04), y: Math.round(h * 0.06), w: Math.round(w * 0.92), h: Math.round(h * 0.88) },
  }
}
