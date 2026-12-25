/** Join audio clips end to end with a gap or an equal-power crossfade. Pure maths. */
export interface Clip { channels: Float32Array[]; sampleRate: number }
export interface Join { mode: 'gap' | 'crossfade'; seconds: number }

/** Linear-interpolation resample of one channel. ponytail: fine for previews and joins, add a sinc resampler when fidelity matters. */
export function resampleLinear(x: Float32Array, from: number, to: number): Float32Array {
  if (from === to || x.length === 0) return x
  const n = Math.max(1, Math.round((x.length * to) / from))
  const out = new Float32Array(n)
  const r = from / to
  for (let i = 0; i < n; i++) {
    const p = i * r, i0 = Math.floor(p), f = p - i0
    const a = x[Math.min(i0, x.length - 1)], b = x[Math.min(i0 + 1, x.length - 1)]
    out[i] = a + (b - a) * f
  }
  return out
}

/** Exactly two channels (mono duplicated, extra channels dropped). */
export function toStereo(channels: Float32Array[]): [Float32Array, Float32Array] {
  const l = channels[0] ?? new Float32Array(0)
  return [l, channels[1] ?? l]
}

/** Sample count of the mixed result for clip lengths (samples) and joins (samples; gap adds, crossfade overlaps and is capped at the shorter clip). */
export function mixedLength(lens: number[], joinSamples: { mode: 'gap' | 'crossfade'; n: number }[]): number {
  let total = 0
  lens.forEach((len, i) => {
    if (i === 0) { total = len; return }
    const j = joinSamples[i - 1] ?? { mode: 'gap', n: 0 }
    total += j.mode === 'gap' ? j.n + len : len - Math.min(j.n, len, lens[i - 1])
  })
  return total
}

export function mixClips(clips: Clip[], joins: Join[], sampleRate: number): Float32Array[] {
  const prep = clips.map((c) => toStereo(c.channels).map((ch) => resampleLinear(ch, c.sampleRate, sampleRate)))
  const lens = prep.map((p) => p[0].length)
  const js = lens.slice(1).map((_, i) => {
    const j = joins[i] ?? { mode: 'gap' as const, seconds: 0 }
    return { mode: j.mode, n: Math.max(0, Math.round((Number.isFinite(j.seconds) ? j.seconds : 0) * sampleRate)) }
  })
  const out = [new Float32Array(mixedLength(lens, js)), new Float32Array(mixedLength(lens, js))]
  let pos = 0
  prep.forEach((p, i) => {
    if (i === 0) { out.forEach((o, c) => o.set(p[c], 0)); pos = lens[0]; return }
    const j = js[i - 1]
    if (j.mode === 'gap') {
      pos += j.n
      out.forEach((o, c) => o.set(p[c], pos))
      pos += lens[i]
    } else {
      const x = Math.min(j.n, lens[i], lens[i - 1])
      const start = pos - x
      for (let c = 0; c < 2; c++) {
        const o = out[c]
        for (let k = 0; k < x; k++) {
          const t = (k + 0.5) / x
          o[start + k] = o[start + k] * Math.cos((t * Math.PI) / 2) + p[c][k] * Math.sin((t * Math.PI) / 2)
        }
        o.set(p[c].subarray(x), start + x)
      }
      pos = start + lens[i]
    }
  })
  return out
}
