import { audioConvArgs, type AudioFormat } from './audioconv.ts'

export type PitchMode = 'speed' | 'pitch' | 'vari'

/** Frequency ratio for a shift in semitones: 2^(n/12). */
export const semitoneRatio = (n: number) => Math.pow(2, n / 12)

const num = (n: number) => String(Number(n.toFixed(6)))

/** atempo only accepts 0.5 to 2 per stage, so chain stages. Returns [] for factor 1. */
export function atempoChain(factor: number): string[] {
  if (!Number.isFinite(factor) || factor <= 0) return []
  const out: string[] = []
  let f = factor
  while (f > 2 + 1e-9) { out.push('atempo=2'); f /= 2 }
  while (f < 0.5 - 1e-9) { out.push('atempo=0.5'); f /= 0.5 }
  if (Math.abs(f - 1) > 1e-9) out.push(`atempo=${num(f)}`)
  return out
}

export const WORK_RATE = 44100

/**
 * Filter string. Input is first resampled to 44100 Hz so asetrate maths needs no probe.
 * speed: tempo only. pitch: shift by semitones, same length. vari: speed and pitch together (factor).
 */
export function buildFilter(mode: PitchMode, value: number): string {
  if (mode === 'speed') {
    const chain = atempoChain(value)
    return chain.length ? chain.join(',') : 'anull'
  }
  const ratio = mode === 'pitch' ? semitoneRatio(value) : value
  if (!Number.isFinite(ratio) || ratio <= 0) return 'anull'
  const parts = [`aresample=${WORK_RATE}`, `asetrate=${Math.round(WORK_RATE * ratio)}`, `aresample=${WORK_RATE}`]
  if (mode === 'pitch') parts.push(...atempoChain(1 / ratio))
  return parts.join(',')
}

/** Full ffmpeg args: converts with audioConvArgs and inserts the filter after the input. */
export function pitchArgs(input: string, output: string, format: AudioFormat, kbps: number, filter: string): string[] {
  const base = audioConvArgs(input, output, format, kbps, 'original', 'original')
  base.splice(3, 0, '-af', filter)
  return base
}

export const speedRange = { min: 0.25, max: 4 }
export const semitoneRange = { min: -24, max: 24 }

/** Output name: song-pitch+2.wav, song-speed1.25x.wav, song-tape1.25x.wav. */
export function pitchOutputName(inputName: string, mode: PitchMode, value: number, ext: string): string {
  const base = inputName.replace(/\.[^./\\]+$/, '').trim() || 'audio'
  const v = String(Number(value.toFixed(2)))
  const tag = mode === 'pitch' ? `pitch${value > 0 ? '+' : ''}${v}` : `${mode === 'speed' ? 'speed' : 'tape'}${v}x`
  return `${base}-${tag}.${ext}`
}
