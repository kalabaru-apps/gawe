/** Spirograph and guilloche curves. Pure math + SVG text, no DOM. */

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

export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a))

export type Kind = 'hypo' | 'epi'
export interface Layer {
  kind: Kind
  R: number
  r: number
  d: number
  /** 0..1 share of the drawing radius */
  scale: number
  /** degrees */
  rot: number
  color: string
  /** stroke width in px at a 1000px drawing */
  width: number
  opacity: number
}
export interface SpiroConfig {
  mode: 'spiro' | 'guilloche'
  /** guilloche: phase of the second rosette, degrees */
  phase: number
  tile: boolean
  /** tile mode: curve radius relative to half a tile */
  tileFill: number
  bg: string
  layers: Layer[]
}
export const MAX_LAYERS = 6

/** Turns the parameter makes before the curve closes (integer R, r). */
export const turns = (R: number, r: number): number => {
  const a = Math.max(1, Math.round(Math.abs(R))), b = Math.max(1, Math.round(Math.abs(r)))
  return b / gcd(a, b)
}

export function stepsPerTurn(l: Pick<Layer, 'R' | 'r'>, budget = 40000): number {
  const r = Math.max(1, Math.round(l.r)), R = Math.max(1, Math.round(l.R))
  const per = Math.min(720, Math.max(90, Math.ceil((10 * (R + r)) / r)))
  return Math.max(8, Math.min(per, Math.floor(budget / turns(R, r))))
}

export const pointCount = (l: Pick<Layer, 'R' | 'r'>, budget = 40000): number => turns(l.R, l.r) * stepsPerTurn(l, budget) + 1

/** Flat [x,y,...] in unit coords, radius <= layer.scale. First point equals last (closed). */
export function curvePoints(l: Layer, phiDeg = 0, budget = 40000): number[] {
  const R = Math.max(1, Math.round(l.R)), r = Math.max(1, Math.round(l.r))
  const per = stepsPerTurn(l, budget), n = turns(R, r) * per
  const maxR = (l.kind === 'epi' ? R + r + Math.abs(l.d) : Math.abs(R - r) + Math.abs(l.d)) || 1
  const k = l.scale / maxR
  const phi = (phiDeg * Math.PI) / 180, ca = Math.cos((l.rot * Math.PI) / 180), sa = Math.sin((l.rot * Math.PI) / 180)
  const out = new Array<number>((n + 1) * 2)
  for (let i = 0; i <= n; i++) {
    const t = (2 * Math.PI * turns(R, r) * i) / n
    let x: number, y: number
    if (l.kind === 'epi') {
      const m = (R + r) / r
      x = (R + r) * Math.cos(t) - l.d * Math.cos(m * t + phi)
      y = (R + r) * Math.sin(t) - l.d * Math.sin(m * t + phi)
    } else {
      const m = (R - r) / r
      x = (R - r) * Math.cos(t) + l.d * Math.cos(m * t + phi)
      y = (R - r) * Math.sin(t) - l.d * Math.sin(m * t + phi)
    }
    out[i * 2] = (x * ca - y * sa) * k
    out[i * 2 + 1] = (x * sa + y * ca) * k
  }
  return out
}

export interface Poly { pts: number[]; layer: number }

/** Pixel-space polylines for a square drawing of `size` px (centered). */
export function layoutPolylines(cfg: SpiroConfig, size: number): Poly[] {
  const per = cfg.mode === 'guilloche' ? 2 : 1
  const budget = Math.max(2000, Math.min(40000, Math.floor(60000 / (cfg.layers.length * per))))
  const rad = cfg.tile ? (size / 2) * cfg.tileFill : (size / 2) * 0.92
  const c = size / 2
  const out: Poly[] = []
  cfg.layers.forEach((l, layer) => {
    for (let j = 0; j < per; j++) {
      const u = curvePoints(l, j ? cfg.phase : 0, budget)
      const pts = new Array<number>(u.length)
      for (let i = 0; i < u.length; i += 2) { pts[i] = c + u[i] * rad; pts[i + 1] = c + u[i + 1] * rad }
      out.push({ pts, layer })
    }
  })
  return out
}

/** Offsets of the 3x3 neighbourhood; clipping to the tile makes the pattern repeat cleanly. */
export const tileOffsets = (s: number): [number, number][] => {
  const o: [number, number][] = []
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) o.push([a * s, b * s])
  return o
}

const num = (v: number) => String(Math.round(v * 100) / 100)

export function pathD(pts: number[], close = true): string {
  let d = `M${num(pts[0])} ${num(pts[1])}L`
  const parts: string[] = []
  for (let i = 2; i < pts.length; i += 2) parts.push(`${num(pts[i])} ${num(pts[i + 1])}`)
  d += parts.join(' ')
  return close ? d + 'Z' : d
}

export function spiroSvg(cfg: SpiroConfig, size = 1000): string {
  const polys = layoutPolylines(cfg, size)
  const k = size / 1000
  const paths = polys.map((p) => {
    const l = cfg.layers[p.layer]
    return `<path d="${pathD(p.pts)}" fill="none" stroke="${l.color}" stroke-width="${num(l.width * k)}" stroke-opacity="${l.opacity}" stroke-linecap="round" stroke-linejoin="round"/>`
  }).join('\n')
  const head = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`
  const bg = `<rect width="${size}" height="${size}" fill="${cfg.bg}"/>`
  if (!cfg.tile) return `${head}\n${bg}\n${paths}\n</svg>`
  const uses = tileOffsets(size).map(([x, y]) => `<use href="#c" x="${x}" y="${y}"/>`).join('\n')
  return `${head}\n<defs><g id="c">\n${paths}\n</g></defs>\n${bg}\n${uses}\n</svg>`
}

const PALETTES = [
  ['#f4a261', '#e76f51', '#2a9d8f', '#e9c46a', '#264653'],
  ['#ff6b6b', '#feca57', '#48dbfb', '#ff9ff3', '#1dd1a1'],
  ['#8338ec', '#3a86ff', '#ff006e', '#fb5607', '#ffbe0b'],
  ['#d4a373', '#ccd5ae', '#e9edc9', '#faedcd', '#fefae0'],
]

const mk = (kind: Kind, R: number, r: number, d: number, scale: number, color: string, width = 1.4, opacity = 0.9, rot = 0): Layer =>
  ({ kind, R, r, d, scale, rot, color, width, opacity })

export const DEFAULT_CONFIG: SpiroConfig = {
  mode: 'spiro', phase: 12, tile: false, tileFill: 0.8, bg: '#0f1020',
  layers: [mk('hypo', 96, 35, 70, 1, '#f4a261'), mk('hypo', 64, 23, 50, 0.7, '#2a9d8f', 1.2, 0.85), mk('epi', 30, 11, 22, 0.4, '#e9c46a', 1.2, 0.9)],
}

export const PRESETS: { name: string; cfg: SpiroConfig }[] = [
  { name: 'Classic', cfg: DEFAULT_CONFIG },
  { name: 'Star', cfg: { ...DEFAULT_CONFIG, bg: '#101820', layers: [mk('hypo', 100, 20, 90, 1, '#feca57', 1.4), mk('hypo', 100, 25, 60, 0.75, '#ff6b6b', 1.2, 0.85)] } },
  { name: 'Bloom', cfg: { ...DEFAULT_CONFIG, bg: '#1b1330', layers: [mk('epi', 60, 15, 40, 1, '#ff9ff3', 1.2), mk('epi', 60, 15, 40, 0.65, '#48dbfb', 1.2, 0.85, 12), mk('epi', 60, 15, 40, 0.3, '#feca57', 1.2, 0.9, 24)] } },
  { name: 'Guilloche', cfg: { ...DEFAULT_CONFIG, mode: 'guilloche', phase: 18, bg: '#f5f1e8', layers: [mk('hypo', 120, 47, 80, 1, '#264653', 0.8, 0.75), mk('hypo', 90, 35, 55, 0.55, '#e76f51', 0.8, 0.75)] } },
  { name: 'Banknote', cfg: { ...DEFAULT_CONFIG, mode: 'guilloche', phase: 7, bg: '#eef3e6', layers: [mk('epi', 72, 17, 60, 1, '#2d6a4f', 0.7, 0.7), mk('hypo', 88, 31, 70, 0.8, '#1b4332', 0.7, 0.7)] } },
  { name: 'Seamless', cfg: { ...DEFAULT_CONFIG, tile: true, tileFill: 0.9, bg: '#14213d', layers: [mk('hypo', 40, 11, 28, 1, '#fca311', 1.6), mk('epi', 24, 7, 16, 0.5, '#e5e5e5', 1.4, 0.8)] } },
]

export function randomConfig(seed: number): SpiroConfig {
  const rng = mulberry32(seed), pick = <T,>(a: T[]) => a[Math.floor(rng() * a.length)]
  const pal = pick(PALETTES), dark = rng() < 0.7
  const n = 2 + Math.floor(rng() * 3)
  const layers: Layer[] = []
  for (let i = 0; i < n; i++) {
    let R = 40 + Math.floor(rng() * 110), r = 4 + Math.floor(rng() * 48)
    for (let t = 0; t < 20 && turns(R, r) > 40; t++) { R = 40 + Math.floor(rng() * 110); r = 4 + Math.floor(rng() * 48) }
    layers.push(mk(rng() < 0.75 ? 'hypo' : 'epi', R, r, Math.round(r * (0.4 + rng() * 1.1)), Math.max(0.25, 1 - i * 0.22), pick(pal), 1.2, 0.85, Math.round(rng() * 30)))
  }
  return { mode: rng() < 0.3 ? 'guilloche' : 'spiro', phase: 5 + Math.floor(rng() * 30), tile: false, tileFill: 0.8, bg: dark ? '#0f1020' : '#f5f1e8', layers }
}
