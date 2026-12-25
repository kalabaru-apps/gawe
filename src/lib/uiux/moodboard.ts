// Mood board and style tile layout: image grid, palette strip and type specimen rectangles. Pure, no DOM.

export interface Rect { x: number; y: number; w: number; h: number }
export interface MoodLayout { tiles: Rect[]; palette: Rect; type: Rect; cols: number; rows: number }

/**
 * Canvas is split into a top grid area and a bottom band (bandRatio of the height).
 * The band holds the palette on the left 60 percent and the type specimen on the right.
 * Grid: cols = ceil(sqrt(n)) unless given, rows = ceil(n / cols), uniform tiles.
 */
export function layoutMoodboard(opts: { count: number; width: number; height: number; gap?: number; pad?: number; cols?: number; bandRatio?: number }): MoodLayout {
  const gap = opts.gap ?? 10
  const pad = opts.pad ?? 0
  const bandRatio = opts.bandRatio ?? 0.22
  const n = Math.max(1, Math.floor(opts.count))
  const cols = Math.max(1, Math.min(n, opts.cols ?? Math.ceil(Math.sqrt(n))))
  const rows = Math.ceil(n / cols)
  const bandH = Math.round(opts.height * bandRatio)
  const areaTop = pad
  const areaH = opts.height - bandH - pad * 2
  const areaW = opts.width - pad * 2
  const tw = (areaW - gap * (cols - 1)) / cols
  const th = (areaH - gap * (rows - 1)) / rows
  const tiles: Rect[] = []
  for (let i = 0; i < n; i++) {
    const c = i % cols
    const r = Math.floor(i / cols)
    tiles.push({ x: pad + c * (tw + gap), y: areaTop + r * (th + gap), w: tw, h: th })
  }
  const bandY = opts.height - bandH
  const paletteW = Math.round((opts.width - pad * 2) * 0.6)
  return {
    tiles,
    palette: { x: pad, y: bandY + pad, w: paletteW, h: bandH - pad * 2 },
    type: { x: pad + paletteW + gap, y: bandY + pad, w: opts.width - pad * 2 - paletteW - gap, h: bandH - pad * 2 },
    cols,
    rows,
  }
}
