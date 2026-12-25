/** Silence detection by RMS in 10 ms windows. Sample-exact ranges, no DOM. */
export interface Range { start: number; end: number } // sample indices, end exclusive

export const WINDOW_SEC = 0.01

/** Window RMS in dBFS over all channels (power averaged across channels). -Infinity for digital silence. */
export function windowDb(channels: Float32Array[], sampleRate: number): Float32Array {
  const len = channels[0]?.length ?? 0
  const w = Math.max(1, Math.round(sampleRate * WINDOW_SEC))
  const n = Math.ceil(len / w)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const a = i * w, b = Math.min(len, a + w)
    let s = 0
    for (const ch of channels) for (let k = a; k < b; k++) s += ch[k] * ch[k]
    const ms = s / ((b - a) * channels.length)
    out[i] = ms > 0 ? 10 * Math.log10(ms) : -Infinity
  }
  return out
}

/** Runs of windows quieter than thresholdDb that last at least minSec. */
export function detectSilences(channels: Float32Array[], sampleRate: number, thresholdDb: number, minSec: number): Range[] {
  const len = channels[0]?.length ?? 0
  const w = Math.max(1, Math.round(sampleRate * WINDOW_SEC))
  const db = windowDb(channels, sampleRate)
  const out: Range[] = []
  let run = -1
  const close = (endWin: number) => {
    if (run < 0) return
    const r = { start: run * w, end: Math.min(len, endWin * w) }
    if ((r.end - r.start) / sampleRate >= minSec - 1e-9) out.push(r)
    run = -1
  }
  for (let i = 0; i < db.length; i++) {
    if (db[i] < thresholdDb) { if (run < 0) run = i } else close(i)
  }
  close(db.length)
  return out
}

/** Parts of each silence that get cut. remove: keep `padSec` at both edges. shorten: leave a gap of max(gapSec, 2*padSec). */
export function cutRanges(silences: Range[], sampleRate: number, mode: 'remove' | 'shorten', padSec: number, gapSec: number): Range[] {
  const pad = Math.round(Math.max(0, padSec) * sampleRate)
  const keep = mode === 'remove' ? pad * 2 : Math.max(Math.round(Math.max(0, gapSec) * sampleRate), pad * 2)
  const out: Range[] = []
  for (const s of silences) {
    const len = s.end - s.start
    if (len <= keep) continue
    const edge = Math.floor(keep / 2)
    out.push({ start: s.start + edge, end: s.end - (keep - edge) })
  }
  return out
}

/** Complement of the cut ranges within [0,len). */
export function keepRanges(cuts: Range[], len: number): Range[] {
  const out: Range[] = []
  let pos = 0
  for (const c of cuts) { if (c.start > pos) out.push({ start: pos, end: c.start }); pos = c.end }
  if (pos < len) out.push({ start: pos, end: len })
  return out
}

/** Concatenate kept ranges. ponytail: hard cuts, add a few ms crossfade at joins if clicks are audible. */
export function applyKeep(channels: Float32Array[], keep: Range[]): Float32Array[] {
  const total = keep.reduce((s, r) => s + r.end - r.start, 0)
  return channels.map((ch) => {
    const o = new Float32Array(total)
    let p = 0
    for (const r of keep) { o.set(ch.subarray(r.start, r.end), p); p += r.end - r.start }
    return o
  })
}

export function silencesCsv(silences: Range[], sampleRate: number): string {
  const f = (n: number) => (n / sampleRate).toFixed(3)
  return ['start_s,end_s,duration_s', ...silences.map((r) => `${f(r.start)},${f(r.end)},${f(r.end - r.start)}`)].join('\n')
}
