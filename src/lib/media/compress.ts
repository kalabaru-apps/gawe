/** Pure maths for the target-size video compressor. 1 MB = 1024 * 1024 bytes (matches formatBytes). */
export const AUDIO_BPS = 128_000
export const HEADROOM = 0.95
export const MIN_VIDEO_BPS = 100_000
const MB = 1024 * 1024

export type SizeState = 'ok' | 'warn' | 'refuse'

/** Warn above 500 MB, refuse above 2 GB (everything is processed in memory). */
export function sizeState(bytes: number): SizeState {
  if (bytes > 2 * 1024 * MB) return 'refuse'
  if (bytes > 500 * MB) return 'warn'
  return 'ok'
}

/** Video bitrate (bits/s) so the whole file lands under targetMB, after 5% headroom for container overhead. */
export function videoBitrate(targetMB: number, durationSec: number, audioBps = AUDIO_BPS): number {
  if (!(targetMB > 0) || !(durationSec > 0)) return 0
  return Math.max(0, Math.floor((targetMB * MB * 8 * HEADROOM) / durationSec - audioBps))
}

export function compressArgs(input: string, output: string, videoBps: number): string[] {
  const k = Math.max(1, Math.floor(videoBps / 1000))
  return ['-i', input, '-c:v', 'libx264', '-b:v', `${k}k`, '-maxrate', `${k}k`, '-bufsize', `${k * 2}k`, '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', output]
}

export function suffixName(inputName: string, suffix: string, ext: string): string {
  const base = inputName.replace(/\.[^./\\]+$/, '') || 'video'
  return `${base}-${suffix}.${ext}`
}
