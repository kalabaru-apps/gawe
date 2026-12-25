/** Caption wrapping and shrink-to-fit maths. Pure: the caller injects a text measure function. */

export type Measure = (text: string, fontPx: number) => number

/** Greedy word wrap. A single word wider than maxW stays on its own line (never split mid-word). */
export function wrapText(text: string, maxW: number, fontPx: number, measure: Measure): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    const words = para.split(/\s+/).filter(Boolean)
    if (!words.length) { out.push(''); continue }
    let line = ''
    for (const w of words) {
      const next = line ? `${line} ${w}` : w
      if (line && measure(next, fontPx) > maxW) { out.push(line); line = w } else line = next
    }
    out.push(line)
  }
  return out
}

export interface FitResult { fontPx: number; lines: string[]; lineHeight: number; overflow: boolean }

/** Largest font size (integer px, between minPx and maxPx) whose wrapped text fits maxW x maxH. */
export function fitText(text: string, maxW: number, maxH: number, measure: Measure, maxPx: number, minPx = 10, lineGap = 1.1): FitResult {
  const hi0 = Math.max(minPx, Math.floor(maxPx))
  const tryAt = (px: number): FitResult => {
    const lines = wrapText(text, maxW, px, measure)
    const lineHeight = px * lineGap
    const widest = Math.max(0, ...lines.map((l) => measure(l, px)))
    return { fontPx: px, lines, lineHeight, overflow: lines.length * lineHeight > maxH || widest > maxW }
  }
  let lo = minPx, hi = hi0, best = tryAt(minPx)
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    const r = tryAt(mid)
    if (!r.overflow) { best = r; lo = mid + 1 } else hi = mid - 1
  }
  return best
}

/** Height of the white caption bar for the "modern meme" style. */
export function captionBarHeight(text: string, width: number, fontPx: number, measure: Measure, pad: number): number {
  if (!text.trim()) return 0
  return Math.ceil(wrapText(text, width - pad * 2, fontPx, measure).length * fontPx * 1.25 + pad * 2)
}
