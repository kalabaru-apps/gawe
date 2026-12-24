/** Wave dividers, peaks/zigzag/steps and blobs. Seeded, pure. */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const f = (n: number) => String(+n.toFixed(1))
export const W = 1200

export interface WaveOpts { height: number; amplitude: number; frequency: number; smoothness: number; seed: number; flip: boolean; layer?: number; layers?: number }

/** Crest points for one layer, clamped to [0, height]. */
export function wavePoints(o: WaveOpts): { x: number; y: number }[] {
  const rnd = mulberry32(o.seed + (o.layer ?? 0) * 7919)
  const n = Math.max(1, Math.round(o.frequency))
  const layers = o.layers ?? 1
  const amp = Math.min(o.amplitude, o.height / 2)
  const step = layers > 1 ? (o.height * 0.35) / (layers - 1) : 0
  const base = o.height * 0.5 - (o.height * 0.175 - 0) * (layers > 1 ? 1 : 0) + (o.layer ?? 0) * step
  const pts: { x: number; y: number }[] = []
  for (let i = 0; i <= n * 2; i++) {
    const y = base + (rnd() * 2 - 1) * amp
    pts.push({ x: (W * i) / (n * 2), y: Math.min(o.height, Math.max(0, y)) })
  }
  return pts
}

export function wavePath(o: WaveOpts): string {
  const pts = wavePoints(o)
  const s = Math.min(1, Math.max(0, o.smoothness)) * 0.5
  let d = `M${f(pts[0].x)} ${f(pts[0].y)}`
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dx = (b.x - a.x) * s
    d += ` C${f(a.x + dx)} ${f(a.y)} ${f(b.x - dx)} ${f(b.y)} ${f(b.x)} ${f(b.y)}`
  }
  d += ` L${W} ${f(o.height)} L0 ${f(o.height)} Z`
  return d
}

export type Shape = 'peaks' | 'zigzag' | 'steps'
export function shapePath(kind: Shape, height: number, count: number, amplitude: number, seed: number): string {
  const n = Math.max(1, Math.round(count)), step = W / n, top = Math.max(0, height - amplitude - 10)
  const rnd = mulberry32(seed)
  let d = `M0 ${f(height)}`
  if (kind === 'peaks') {
    for (let i = 0; i < n; i++) d += ` L${f(step * (i + 0.5))} ${f(top + (1 - (0.6 + rnd() * 0.4)) * amplitude)} L${f(step * (i + 1))} ${f(height)}`
    d += ` L${W} ${f(height)} L0 ${f(height)}`
  } else if (kind === 'zigzag') {
    d = `M0 ${f(top)}`
    for (let i = 0; i < n; i++) d += ` L${f(step * (i + 0.5))} ${f(top + amplitude)} L${f(step * (i + 1))} ${f(top)}`
    d += ` L${W} ${f(height)} L0 ${f(height)}`
  } else {
    d = `M0 ${f(height)}`
    for (let i = 0; i < n; i++) {
      const y = top + amplitude * (1 - (i + 1) / n)
      d += ` L${f(step * i)} ${f(y)} L${f(step * (i + 1))} ${f(y)}`
    }
    d += ` L${W} ${f(height)} L0 ${f(height)}`
  }
  return d + ' Z'
}

/** Closed Catmull-Rom blob through jittered points on a circle, centred in a size x size box. */
export function blobPath(points: number, randomness: number, seed: number, size: number): string {
  const n = Math.min(12, Math.max(3, Math.round(points)))
  const rnd = mulberry32(seed)
  const c = size / 2, base = size * 0.38
  const p = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2
    const rad = base * (1 - Math.min(1, Math.max(0, randomness)) * 0.45 * rnd())
    return { x: c + Math.cos(a) * rad, y: c + Math.sin(a) * rad }
  })
  let d = `M${f(p[0].x)} ${f(p[0].y)}`
  for (let i = 0; i < n; i++) {
    const p0 = p[(i - 1 + n) % n], p1 = p[i], p2 = p[(i + 1) % n], p3 = p[(i + 2) % n]
    d += ` C${f(p1.x + (p2.x - p0.x) / 6)} ${f(p1.y + (p2.y - p0.y) / 6)} ${f(p2.x - (p3.x - p1.x) / 6)} ${f(p2.y - (p3.y - p1.y) / 6)} ${f(p2.x)} ${f(p2.y)}`
  }
  return d + ' Z'
}

export interface Fill { a: string; b: string; gradient: boolean; angle?: number }

function defs(id: string, fill: Fill): string {
  if (!fill.gradient) return ''
  const a = ((fill.angle ?? 90) * Math.PI) / 180, dx = Math.cos(a) / 2, dy = Math.sin(a) / 2
  return `<defs><linearGradient id="${id}" x1="${f(0.5 - dx)}" y1="${f(0.5 - dy)}" x2="${f(0.5 + dx)}" y2="${f(0.5 + dy)}"><stop offset="0" stop-color="${fill.a}"/><stop offset="1" stop-color="${fill.b}"/></linearGradient></defs>`
}

export function waveSvg(paths: { d: string; opacity: number }[], height: number, fill: Fill, flip: boolean): string {
  const g = defs('wg', fill), color = fill.gradient ? 'url(#wg)' : fill.a
  const body = paths.map((p) => `<path d="${p.d}" fill="${color}" fill-opacity="${f(p.opacity)}"/>`).join('')
  const inner = flip ? `<g transform="translate(0 ${f(height)}) scale(1 -1)">${body}</g>` : body
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${f(height)}" preserveAspectRatio="none">${g}${inner}</svg>`
}

export function blobSvg(d: string, size: number, fill: Fill): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">${defs('bg', fill)}<path d="${d}" fill="${fill.gradient ? 'url(#bg)' : fill.a}"/></svg>`
}

export function layerOpacities(n: number): number[] {
  return Array.from({ length: n }, (_, i) => (n === 1 ? 1 : 0.35 + (0.65 * (i + 1)) / n))
}

export function svgToCssBackground(svg: string): string {
  const enc = svg.replace(/"/g, "'").replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E').replace(/\s+/g, ' ')
  return `background-image: url("data:image/svg+xml,${enc}");\nbackground-size: 100% 100%;\nbackground-repeat: no-repeat;`
}
