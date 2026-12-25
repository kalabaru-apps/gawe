/** Pure helpers for the video trimmer: time parsing and ffmpeg arguments. */
export interface Crop { x: number; y: number; w: number; h: number }

/** '1:05.5' -> 65.5, '1:02:05.25' -> 3725.25, '12' -> 12. Returns null when invalid. */
export function parseTime(s: string): number | null {
  const t = s.trim()
  if (!/^\d+(:\d{1,2}){0,2}(\.\d+)?$/.test(t)) return null
  const parts = t.split(':').map(Number)
  let sec = 0
  for (const p of parts) sec = sec * 60 + p
  return Number.isFinite(sec) ? sec : null
}

/** 3725.25 -> '1:02:05.25'; 65.5 -> '1:05.5'. Drops zero fraction. */
export function formatTime(sec: number): string {
  const total = Math.max(0, Math.round(sec * 1000))
  const ms = total % 1000
  const s = Math.floor(total / 1000) % 60
  const m = Math.floor(total / 60000) % 60
  const h = Math.floor(total / 3600000)
  const frac = ms ? '.' + String(ms).padStart(3, '0').replace(/0+$/, '') : ''
  const ss = String(s).padStart(2, '0') + frac
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

export function outExt(inputName: string, precise: boolean): string {
  if (precise) return 'mp4'
  return (inputName.match(/\.([a-z0-9]+)$/i)?.[1] ?? 'mp4').toLowerCase()
}

export function trimArgs(input: string, output: string, start: number, end: number, mode: 'fast' | 'precise', crop?: Crop | null): string[] {
  const dur = Math.max(0.001, end - start)
  const ss = ['-ss', start.toFixed(3)]
  // -t (duration) is used instead of -to: with input seeking, -to is ambiguous across ffmpeg versions.
  const t = ['-t', dur.toFixed(3)]
  if (mode === 'fast' && !crop) return [...ss, ...t, '-i', input, '-c', 'copy', '-avoid_negative_ts', 'make_zero', output]
  const even = (n: number) => Math.max(2, Math.floor(n / 2) * 2)
  const vf = crop ? ['-vf', `crop=${even(crop.w)}:${even(crop.h)}:${Math.max(0, Math.round(crop.x))}:${Math.max(0, Math.round(crop.y))}`] : []
  return [...ss, '-i', input, ...t, ...vf, '-c:v', 'libx264', '-crf', '23', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', output]
}
