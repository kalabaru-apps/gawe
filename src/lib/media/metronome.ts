/** Metronome maths: tick plan and tap tempo. */
export type Accent = 'bar' | 'beat' | 'sub'

export const BPM_MIN = 30, BPM_MAX = 300
export const clampBpm = (b: number) => Math.max(BPM_MIN, Math.min(BPM_MAX, Number.isFinite(b) ? Math.round(b) : 120))

/** Seconds between ticks for a bpm and subdivision count per beat. */
export const tickSeconds = (bpm: number, subdivision: number) => 60 / clampBpm(bpm) / Math.max(1, subdivision)

/** Which beat and accent the nth tick (from 0) is. */
export function tickInfo(n: number, beatsPerBar: number, subdivision: number): { beat: number; sub: number; accent: Accent } {
  const sub = Math.max(1, subdivision), bars = Math.max(1, beatsPerBar)
  const beatIndex = Math.floor(n / sub)
  const s = n % sub
  const beat = beatIndex % bars
  return { beat, sub: s, accent: s !== 0 ? 'sub' : beat === 0 ? 'bar' : 'beat' }
}

/** Average BPM of the last `max` taps (ms timestamps). A gap over 2 s starts a new run. null until two taps. */
export function tapBpm(taps: number[], max = 6): number | null {
  let run = taps.slice(-max)
  for (let i = run.length - 1; i > 0; i--) if (run[i] - run[i - 1] > 2000) { run = run.slice(i); break }
  if (run.length < 2) return null
  const avg = (run[run.length - 1] - run[0]) / (run.length - 1)
  return avg > 0 ? clampBpm(60000 / avg) : null
}

/** Italian tempo word for display. */
export function tempoName(bpm: number): string {
  const b = clampBpm(bpm)
  if (b < 60) return 'Largo'
  if (b < 76) return 'Adagio'
  if (b < 108) return 'Andante'
  if (b < 120) return 'Moderato'
  if (b < 156) return 'Allegro'
  if (b < 176) return 'Vivace'
  return 'Presto'
}
