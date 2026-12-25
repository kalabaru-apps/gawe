/** Scroll speed so that `wpm` words per minute pass the reading line. */
export function scrollSpeedPxPerSec(wpm: number, wordsPerLineEstimate: number, lineHeightPx: number): number {
  if (!(wpm > 0) || !(wordsPerLineEstimate > 0) || !(lineHeightPx > 0)) return 0
  return (wpm / 60 / wordsPerLineEstimate) * lineHeightPx
}

/** Minutes to read `words` at `wpm`. */
export const estimatedReadTime = (words: number, wpm: number): number => (wpm > 0 ? Math.max(0, words) / wpm : 0)

export const countWords = (text: string): number => text.trim().split(/\s+/).filter(Boolean).length

// ponytail: average word = 5 letters + space at 0.5em per glyph, add real text measuring when scripts differ a lot
export function wordsPerLine(containerWidthPx: number, fontSizePx: number): number {
  if (!(containerWidthPx > 0) || !(fontSizePx > 0)) return 1
  return Math.max(1, containerWidthPx / (fontSizePx * 0.5 * 6))
}

export function formatDuration(minutes: number): string {
  const s = Math.round(minutes * 60)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
