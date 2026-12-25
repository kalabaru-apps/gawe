/** Pure helpers for Video to GIF. */
export const GIF_MAX_SEC = 20
export const GIF_WARN_BYTES = 15 * 1024 * 1024

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

export function gifFilter(fps: number, width: number): string {
  return `fps=${fps},scale=${width}:-1:flags=lanczos`
}

/** Two-step palette (palettegen then paletteuse) in one pass via split: same result, one ffmpeg run. */
export function gifGraph(fps: number, width: number): string {
  return `${gifFilter(fps, width)},split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5`
}

export function gifArgs(input: string, output: string, start: number, duration: number, fps: number, width: number): string[] {
  return ['-ss', start.toFixed(3), '-t', clamp(duration, 0.1, GIF_MAX_SEC).toFixed(3), '-i', input, '-filter_complex', gifGraph(clamp(fps, 5, 20), clamp(width, 160, 640)), '-loop', '0', output]
}
