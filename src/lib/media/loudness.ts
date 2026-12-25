/** ITU-R BS.1770 loudness (K-weighting, 400 ms blocks, absolute and relative gates). Pure maths, no DOM. */

interface Biquad { b0: number; b1: number; b2: number; a1: number; a2: number }

/** K-weighting coefficients for any sample rate (derivation used by libebur128). */
export function kWeightingCoeffs(fs: number): [Biquad, Biquad] {
  const shelfF = 1681.974450955533, shelfG = 3.999843853973347, shelfQ = 0.7071752369554196
  let K = Math.tan((Math.PI * shelfF) / fs)
  const Vh = Math.pow(10, shelfG / 20), Vb = Math.pow(Vh, 0.4996667741545416)
  let a0 = 1 + K / shelfQ + K * K
  const shelf: Biquad = {
    b0: (Vh + (Vb * K) / shelfQ + K * K) / a0,
    b1: (2 * (K * K - Vh)) / a0,
    b2: (Vh - (Vb * K) / shelfQ + K * K) / a0,
    a1: (2 * (K * K - 1)) / a0,
    a2: (1 - K / shelfQ + K * K) / a0,
  }
  const hpF = 38.13547087602444, hpQ = 0.5003270373238773
  K = Math.tan((Math.PI * hpF) / fs)
  a0 = 1 + K / hpQ + K * K
  const hp: Biquad = { b0: 1, b1: -2, b2: 1, a1: (2 * (K * K - 1)) / a0, a2: (1 - K / hpQ + K * K) / a0 }
  return [shelf, hp]
}

function biquad(x: Float32Array | Float64Array, c: Biquad): Float64Array {
  const y = new Float64Array(x.length)
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  for (let i = 0; i < x.length; i++) {
    const xi = x[i]
    const yi = c.b0 * xi + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2
    y[i] = yi; x2 = x1; x1 = xi; y2 = y1; y1 = yi
  }
  return y
}

export function kWeight(x: Float32Array, fs: number): Float64Array {
  const [shelf, hp] = kWeightingCoeffs(fs)
  return biquad(biquad(x, shelf), hp)
}

const LUFS_OFFSET = -0.691
const toLufs = (energy: number) => (energy > 0 ? LUFS_OFFSET + 10 * Math.log10(energy) : -Infinity)

/** Mean-square energy of each 400 ms block (75 % overlap), summed over channels (L, R, mono weights 1). */
export function blockEnergies(channels: Float32Array[], fs: number): number[] {
  const len = channels[0]?.length ?? 0
  const size = Math.round(0.4 * fs), step = Math.round(0.1 * fs)
  if (len < size || size <= 0) return []
  const prefix = channels.map((ch) => {
    const w = kWeight(ch, fs)
    const p = new Float64Array(len + 1)
    for (let i = 0; i < len; i++) p[i + 1] = p[i] + w[i] * w[i]
    return p
  })
  const out: number[] = []
  for (let s = 0; s + size <= len; s += step) {
    let e = 0
    for (const p of prefix) e += (p[s + size] - p[s]) / size
    out.push(e)
  }
  return out
}

/** Integrated loudness in LUFS, -Infinity when silent or shorter than 400 ms. */
export function integratedLufs(channels: Float32Array[], fs: number): number {
  const blocks = blockEnergies(channels, fs)
  const abs = blocks.filter((e) => toLufs(e) > -70)
  if (!abs.length) return -Infinity
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length
  const rel = toLufs(mean(abs)) - 10
  const kept = abs.filter((e) => toLufs(e) > rel)
  return kept.length ? toLufs(mean(kept)) : -Infinity
}

/** Sample peak in dBFS. */
export function samplePeakDb(channels: Float32Array[]): number {
  let m = 0
  for (const ch of channels) for (let i = 0; i < ch.length; i++) { const a = Math.abs(ch[i]); if (a > m) m = a }
  return m > 0 ? 20 * Math.log10(m) : -Infinity
}

// 4x oversampling with a 16-tap Hann-windowed sinc per phase. ponytail: approximation of BS.1770 Annex 2, add the 48-tap reference filter when certified true-peak is needed.
const TAPS = 16
const PHASES = [1, 2, 3].map((p) => {
  const frac = p / 4
  const h = new Float64Array(TAPS)
  for (let k = 0; k < TAPS; k++) {
    const x = k - (TAPS / 2 - 1) - frac
    const sinc = Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)
    const win = 0.5 * (1 + Math.cos((2 * Math.PI * (k - (TAPS / 2 - 1) - frac)) / TAPS))
    h[k] = sinc * win
  }
  return h
})

/** True-peak estimate in dBTP using 4x oversampling. */
export function truePeakDb(channels: Float32Array[]): number {
  let m = 0
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) {
      const a = Math.abs(ch[i]); if (a > m) m = a
      if (i < TAPS || i >= ch.length - TAPS) continue
      for (const h of PHASES) {
        let s = 0
        for (let k = 0; k < TAPS; k++) s += h[k] * ch[i - (TAPS / 2 - 1) + k]
        const v = Math.abs(s); if (v > m) m = v
      }
    }
  }
  return m > 0 ? 20 * Math.log10(m) : -Infinity
}

export const dbToGain = (db: number) => Math.pow(10, db / 20)

/** dB gain to move measured loudness to target; 0 when silent. */
export function normaliseGainDb(measured: number, target: number): number {
  return Number.isFinite(measured) ? target - measured : 0
}

export function applyGain(channels: Float32Array[], gain: number): Float32Array[] {
  return channels.map((ch) => { const o = new Float32Array(ch.length); for (let i = 0; i < ch.length; i++) o[i] = ch[i] * gain; return o })
}
