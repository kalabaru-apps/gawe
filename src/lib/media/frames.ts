/** Pure maths for the frame grabber and contact sheet. */
export const DEFAULT_FPS = 30

/** n frames at the midpoint of n equal slices, e.g. 8 in 60 s: 3.75, 11.25, ... */
export function evenTimes(duration: number, n: number): number[] {
  if (!(duration > 0) || n < 1) return []
  return Array.from({ length: n }, (_, i) => ((i + 0.5) * duration) / n)
}

export function gridPositions(count: number, cols: number, cellW: number, cellH: number, gap: number): { x: number; y: number }[] {
  return Array.from({ length: count }, (_, i) => ({ x: gap + (i % cols) * (cellW + gap), y: gap + Math.floor(i / cols) * (cellH + gap) }))
}

export function gridSize(count: number, cols: number, cellW: number, cellH: number, gap: number): { width: number; height: number } {
  const rows = Math.ceil(count / cols)
  return { width: gap + cols * (cellW + gap), height: gap + rows * (cellH + gap) }
}

export function stamp(sec: number): string {
  const s = Math.max(0, sec)
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s - h * 3600 - m * 60
  const rs = r.toFixed(1).padStart(4, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${rs}` : `${m}:${rs}`
}
