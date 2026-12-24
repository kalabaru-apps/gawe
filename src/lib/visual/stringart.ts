/** String-art maths: nail layout, line sampling, greedy thread picker. DOM-free. */

export type Shape = 'circle' | 'square'
export interface Pt { x: number; y: number }

/** Nails spaced evenly around a circle or square perimeter in a size x size box. */
export function nailPositions(n: number, shape: Shape, size: number): Pt[] {
  const out: Pt[] = []
  const c = size / 2
  const r = size / 2 - 1
  for (let i = 0; i < n; i++) {
    if (shape === 'circle') {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2
      out.push({ x: c + Math.cos(a) * r, y: c + Math.sin(a) * r })
    } else {
      const per = (i / n) * 4
      const side = Math.floor(per)
      const t = per - side
      const m = size - 2
      const p = [
        { x: 1 + t * m, y: 1 },
        { x: 1 + m, y: 1 + t * m },
        { x: 1 + m - t * m, y: 1 + m },
        { x: 1, y: 1 + m - t * m },
      ][side % 4]
      out.push(p)
    }
  }
  return out
}

/** Bresenham pixel indices (y*w+x), both endpoints included, clipped to the grid. */
export function linePixels(x0: number, y0: number, x1: number, y1: number, w: number, h: number): number[] {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1)
  const out: number[] = []
  const dx = Math.abs(x1 - x0)
  const dy = -Math.abs(y1 - y0)
  const sx = x0 < x1 ? 1 : -1
  const sy = y0 < y1 ? 1 : -1
  let err = dx + dy
  for (;;) {
    if (x0 >= 0 && y0 >= 0 && x0 < w && y0 < h) out.push(y0 * w + x0)
    if (x0 === x1 && y0 === y1) break
    const e2 = 2 * err
    if (e2 >= dy) { err += dy; x0 += sx }
    if (e2 <= dx) { err += dx; y0 += sy }
  }
  return out
}

/** RGBA -> "how much thread this pixel wants" in [0,1]. Pixels outside the board shape get 0. */
export function toDarkness(rgba: Uint8ClampedArray | Uint8Array, size: number, opt: { invert: boolean; contrast: number; shape: Shape }): Float32Array {
  const out = new Float32Array(size * size)
  const c = size / 2
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x
      if (opt.shape === 'circle' && Math.hypot(x + 0.5 - c, y + 0.5 - c) > c) continue
      const g = (0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]) / 255
      let d = opt.invert ? g : 1 - g
      d = Math.min(1, Math.max(0, (d - 0.5) * opt.contrast + 0.5))
      out[i] = d
    }
  }
  return out
}

export class Solver {
  readonly pos: Pt[]
  readonly residual: Float32Array
  readonly sequence: number[]
  private used: Uint8Array
  private n: number
  private size: number
  private weight: number

  constructor(target: Float32Array, size: number, nails: number, shape: Shape, weight: number) {
    this.size = size
    this.n = nails
    this.weight = weight
    this.residual = Float32Array.from(target)
    this.pos = nailPositions(nails, shape, size)
    this.used = new Uint8Array(nails * nails)
    this.sequence = [0]
  }

  get current() { return this.sequence[this.sequence.length - 1] }

  /** Pick the unused chord from the current nail with the highest mean remaining darkness; apply it. Returns false when nothing is left to gain. */
  step(): boolean {
    const from = this.current
    const a = this.pos[from]
    let best = -1
    let bestScore = 0
    let bestPix: number[] = []
    for (let j = 0; j < this.n; j++) {
      if (j === from || this.used[from * this.n + j]) continue
      const b = this.pos[j]
      const pix = linePixels(a.x, a.y, b.x, b.y, this.size, this.size)
      if (pix.length < 2) continue
      let s = 0
      for (let k = 0; k < pix.length; k++) s += this.residual[pix[k]]
      s /= pix.length
      if (s > bestScore) { bestScore = s; best = j; bestPix = pix }
    }
    if (best < 0) return false
    for (let k = 0; k < bestPix.length; k++) this.residual[bestPix[k]] -= this.weight
    this.used[from * this.n + best] = 1
    this.used[best * this.n + from] = 1
    this.sequence.push(best)
    return true
  }
}

export function sequenceText(seq: number[], format: 'csv' | 'txt'): string {
  if (format === 'csv') return 'step,nail\n' + seq.map((v, i) => `${i},${v + 1}`).join('\n')
  const rows: string[] = []
  for (let i = 0; i < seq.length; i += 20) rows.push(seq.slice(i, i + 20).map((v) => v + 1).join(' '))
  return rows.join('\n')
}

export function toSvg(seq: number[], pos: Pt[], size: number, o: { thread: 'black' | 'white'; opacity: number; width: number }): string {
  const fg = o.thread === 'black' ? '#000' : '#fff'
  const bg = o.thread === 'black' ? '#fff' : '#000'
  const f = (v: number) => Math.round(v * 100) / 100
  let d = ''
  for (let i = 1; i < seq.length; i++) {
    const a = pos[seq[i - 1]]
    const b = pos[seq[i]]
    d += `M${f(a.x)} ${f(a.y)}L${f(b.x)} ${f(b.y)}`
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><rect width="${size}" height="${size}" fill="${bg}"/><path d="${d}" fill="none" stroke="${fg}" stroke-opacity="${o.opacity}" stroke-width="${o.width}"/></svg>`
}
