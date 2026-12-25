/** Pixel buffer to text art. Pure: works on RGBA bytes. */

export const RAMPS: Record<string, string> = {
  classic: '@%#*+=-:. ', // dark to light
  blocks: '█▓▒░ ',
  simple: '#+-. ',
}

export interface AsciiOpts {
  ramp: string // characters ordered dark to light
  invert: boolean
  contrast: number // 1 = unchanged
  gamma: number // 1 = unchanged
}

const luma = (d: ArrayLike<number>, i: number) => {
  const a = (d[i + 3] ?? 255) / 255
  // transparent pixels count as white paper
  const f = (v: number) => v * a + 255 * (1 - a)
  return (0.2126 * f(d[i]) + 0.7152 * f(d[i + 1]) + 0.0722 * f(d[i + 2])) / 255
}

export function tone(l: number, o: Pick<AsciiOpts, 'contrast' | 'gamma' | 'invert'>): number {
  let v = (l - 0.5) * o.contrast + 0.5
  v = Math.min(1, Math.max(0, v))
  v = Math.pow(v, 1 / Math.max(0.05, o.gamma))
  return o.invert ? 1 - v : v
}

/** Output rows for a source width/height at given columns; monoAspect = char height / char width inverse (0.5 for typical fonts). */
export function gridSize(srcW: number, srcH: number, cols: number, monoAspect = 0.5): { cols: number; rows: number } {
  const c = Math.max(1, Math.round(cols))
  return { cols: c, rows: Math.max(1, Math.round((srcH / srcW) * c * monoAspect)) }
}

/** data must already be scaled to cols x rows (RGBA). Returns rows joined by newline. */
export function toAscii(data: ArrayLike<number>, cols: number, rows: number, o: AsciiOpts): string {
  const ramp = Array.from(o.ramp.length ? o.ramp : RAMPS.classic)
  const lines: string[] = []
  for (let y = 0; y < rows; y++) {
    let s = ''
    for (let x = 0; x < cols; x++) {
      const t = tone(luma(data, (y * cols + x) * 4), o) // 0 = dark, 1 = light
      s += ramp[Math.min(ramp.length - 1, Math.floor(t * ramp.length))]
    }
    lines.push(s)
  }
  return lines.join('\n')
}

const DOT = [[0x01, 0x08], [0x02, 0x10], [0x04, 0x20], [0x40, 0x80]] // [row][col] braille bits

/** Braille output: each char covers 2x4 pixels. data is cols*2 by rows*4 RGBA. Dark pixels become dots. */
export function toBraille(data: ArrayLike<number>, cols: number, rows: number, o: Pick<AsciiOpts, 'contrast' | 'gamma' | 'invert'>, threshold = 0.5): string {
  const W = cols * 2
  const lines: string[] = []
  for (let r = 0; r < rows; r++) {
    let s = ''
    for (let c = 0; c < cols; c++) {
      let bits = 0
      for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 2; dx++) {
        const t = tone(luma(data, ((r * 4 + dy) * W + c * 2 + dx) * 4), o)
        if (t < threshold) bits |= DOT[dy][dx]
      }
      s += String.fromCharCode(0x2800 + bits)
    }
    lines.push(s)
  }
  return lines.join('\n')
}
