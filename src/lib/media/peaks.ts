/** Min and max sample per column. Empty columns give 0,0. */
export function computePeaks(samples: Float32Array, columns: number): { min: Float32Array; max: Float32Array } {
  const n = Math.max(1, Math.floor(columns))
  const min = new Float32Array(n), max = new Float32Array(n)
  const len = samples.length
  for (let c = 0; c < n; c++) {
    const a = Math.floor((c * len) / n), b = Math.max(a + 1, Math.floor(((c + 1) * len) / n))
    let lo = Infinity, hi = -Infinity
    for (let i = a; i < b && i < len; i++) { const v = samples[i]; if (v < lo) lo = v; if (v > hi) hi = v }
    if (lo === Infinity) { lo = 0; hi = 0 }
    min[c] = lo; max[c] = hi
  }
  return { min, max }
}

/** Linear gain 0..1 at time t inside a clip of `duration`, with fade in/out seconds. */
export function fadeGain(t: number, duration: number, fadeIn: number, fadeOut: number): number {
  let g = 1
  if (fadeIn > 0 && t < fadeIn) g = Math.min(g, t / fadeIn)
  if (fadeOut > 0 && t > duration - fadeOut) g = Math.min(g, (duration - t) / fadeOut)
  return Math.max(0, Math.min(1, g))
}

/** Copy [startSec,endSec) of each channel with fades applied. */
export function cutWithFade(channels: Float32Array[], sampleRate: number, startSec: number, endSec: number, fadeIn: number, fadeOut: number): Float32Array[] {
  const total = channels[0]?.length ?? 0
  const a = Math.max(0, Math.min(total, Math.round(startSec * sampleRate)))
  const b = Math.max(a, Math.min(total, Math.round(endSec * sampleRate)))
  const dur = (b - a) / sampleRate
  return channels.map((ch) => {
    const out = ch.slice(a, b)
    if (fadeIn > 0 || fadeOut > 0) for (let i = 0; i < out.length; i++) out[i] *= fadeGain(i / sampleRate, dur, fadeIn, fadeOut)
    return out
  })
}
