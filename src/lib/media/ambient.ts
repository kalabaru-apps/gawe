/** Noise generators and timer maths for the ambient mixer. Pure functions, no DOM. */
export type Rng = () => number

/** Small seeded generator (mulberry32) so tests are repeatable. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function fillWhite(out: Float32Array, rng: Rng = Math.random): Float32Array {
  for (let i = 0; i < out.length; i++) out[i] = (rng() * 2 - 1) * 0.5
  return out
}

/** Pink noise, Paul Kellet's refined filter (about -3 dB/octave, +-0.5 dB above 9 Hz). */
export function fillPink(out: Float32Array, rng: Rng = Math.random): Float32Array {
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
  for (let i = 0; i < out.length; i++) {
    const w = rng() * 2 - 1
    b0 = 0.99886 * b0 + w * 0.0555179
    b1 = 0.99332 * b1 + w * 0.0750759
    b2 = 0.969 * b2 + w * 0.153852
    b3 = 0.8665 * b3 + w * 0.3104856
    b4 = 0.55 * b4 + w * 0.5329522
    b5 = -0.7616 * b5 - w * 0.016898
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11
    b6 = w * 0.115926
  }
  return out
}

/** Brown (red) noise: leaky integrated white noise, always within -1..1. */
export function fillBrown(out: Float32Array, rng: Rng = Math.random): Float32Array {
  let last = 0
  for (let i = 0; i < out.length; i++) {
    const w = rng() * 2 - 1
    last = (last + 0.02 * w) / 1.02
    out[i] = Math.max(-1, Math.min(1, last * 3.5))
  }
  return out
}

/** Poisson-process event times (seconds) at ratePerSec over durationSec, ascending. Used for rain droplets. */
export function dropletTimes(rng: Rng, durationSec: number, ratePerSec: number): number[] {
  const out: number[] = []
  if (!(ratePerSec > 0) || !(durationSec > 0)) return out
  let t = 0
  for (;;) {
    t += -Math.log(1 - rng()) / ratePerSec
    if (t >= durationSec) break
    out.push(t)
  }
  return out
}

/** Master gain at `elapsed` seconds into a sleep timer of `total` seconds that fades out over its last `fade` seconds. */
export function sleepGain(elapsed: number, total: number, fade: number): number {
  if (elapsed >= total) return 0
  const f = Math.min(Math.max(fade, 0), total)
  if (f === 0 || elapsed <= total - f) return 1
  return (total - elapsed) / f
}

export function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.ceil(Number.isFinite(sec) ? sec : 0))
  const m = Math.floor(s / 60), r = s % 60
  return `${m}:${String(r).padStart(2, '0')}`
}
