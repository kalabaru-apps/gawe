/** Monophonic pitch detection (YIN) and note maths. */
export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export interface Detected { freq: number; confidence: number }

/** YIN (de Cheveigne and Kawahara 2002) with parabolic interpolation. Returns null when no clear pitch. */
export function detectPitch(buf: Float32Array, sampleRate: number, minHz = 50, maxHz = 1500, threshold = 0.15): Detected | null {
  const half = Math.floor(buf.length / 2)
  const tauMax = Math.min(half - 1, Math.floor(sampleRate / minHz))
  const tauMin = Math.max(2, Math.floor(sampleRate / maxHz))
  if (tauMax <= tauMin + 2) return null
  let rms = 0
  for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i]
  if (Math.sqrt(rms / buf.length) < 0.005) return null
  const d = new Float32Array(tauMax + 1)
  for (let tau = 1; tau <= tauMax; tau++) {
    let s = 0
    for (let i = 0; i < half; i++) { const x = buf[i] - buf[i + tau]; s += x * x }
    d[tau] = s
  }
  const cm = new Float32Array(tauMax + 1)
  cm[0] = 1
  let run = 0
  for (let tau = 1; tau <= tauMax; tau++) { run += d[tau]; cm[tau] = run > 0 ? (d[tau] * tau) / run : 1 }
  let tau = -1
  for (let t = tauMin; t <= tauMax; t++) {
    if (cm[t] < threshold) { while (t + 1 <= tauMax && cm[t + 1] < cm[t]) t++; tau = t; break }
  }
  if (tau < 0) return null
  let better = tau
  if (tau > 1 && tau < tauMax) {
    const a = cm[tau - 1], b = cm[tau], c = cm[tau + 1]
    const den = a + c - 2 * b
    if (Math.abs(den) > 1e-12) better = tau + (a - c) / (2 * den)
  }
  return { freq: sampleRate / better, confidence: 1 - cm[tau] }
}

export const freqToMidi = (f: number, a4 = 440) => 69 + 12 * Math.log2(f / a4)
export const midiToFreq = (m: number, a4 = 440) => a4 * Math.pow(2, (m - 69) / 12)

export interface NoteInfo { name: string; octave: number; midi: number; cents: number; target: number }

/** Nearest equal-tempered note, cents offset (-50..50) and its exact frequency. */
export function describeFreq(f: number, a4 = 440): NoteInfo | null {
  if (!(f > 0) || !Number.isFinite(f)) return null
  const exact = freqToMidi(f, a4)
  const midi = Math.round(exact)
  return { name: NOTE_NAMES[((midi % 12) + 12) % 12], octave: Math.floor(midi / 12) - 1, midi, cents: (exact - midi) * 100, target: midiToFreq(midi, a4) }
}

export const noteLabel = (midi: number) => `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`

/** Standard tunings as MIDI numbers (ukulele is re-entrant G4 C4 E4 A4). */
export const TUNINGS: { id: string; en: string; id_: string; notes: number[] }[] = [
  { id: 'guitar', en: 'Guitar (EADGBE)', id_: 'Gitar (EADGBE)', notes: [40, 45, 50, 55, 59, 64] },
  { id: 'bass', en: 'Bass (EADG)', id_: 'Bass (EADG)', notes: [28, 33, 38, 43] },
  { id: 'ukulele', en: 'Ukulele (GCEA)', id_: 'Ukulele (GCEA)', notes: [67, 60, 64, 69] },
  { id: 'violin', en: 'Violin (GDAE)', id_: 'Biola (GDAE)', notes: [55, 62, 69, 76] },
]

/** Closest string of a tuning to a frequency. */
export function nearestString(f: number, notes: number[], a4 = 440): { midi: number; cents: number } | null {
  if (!(f > 0) || !notes.length) return null
  const m = freqToMidi(f, a4)
  let best = notes[0]
  for (const n of notes) if (Math.abs(n - m) < Math.abs(best - m)) best = n
  return { midi: best, cents: (m - best) * 100 }
}
