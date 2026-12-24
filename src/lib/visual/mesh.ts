/** Mesh gradient: stacked radial gradients as CSS, SVG and canvas. Pure (the canvas fn takes any 2D context). */

export const BLENDS = ['normal', 'screen', 'multiply', 'overlay', 'soft-light', 'lighten', 'difference'] as const
export type Blend = (typeof BLENDS)[number]
export interface MeshPoint { x: number; y: number; color: string; radius: number }
export interface MeshState { base: string; points: MeshPoint[]; blend: Blend; grain: number; seed: number }

export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const hexToRgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '')
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const n = parseInt(f.slice(0, 6), 16)
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [0, 0, 0]
}
const rgbHex = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
const hslHex = (h: number, s: number, l: number) => {
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)) }
  return rgbHex(f(0) * 255, f(8) * 255, f(4) * 255)
}
const pct = (n: number) => `${Math.round(n * 1000) / 10}%`
const solid = (c: string) => { const [r, g, b] = hexToRgb(c); return `rgb(${r} ${g} ${b})` }
const clear = (c: string) => { const [r, g, b] = hexToRgb(c); return `rgb(${r} ${g} ${b} / 0)` }

export function randomMesh(seed: number, n = 5, blend: Blend = 'normal'): MeshState {
  const r = mulberry32(seed)
  const hue = r() * 360
  const points: MeshPoint[] = Array.from({ length: n }, (_, i) => ({
    x: Math.round(r() * 100) / 100, y: Math.round(r() * 100) / 100,
    color: hslHex((hue + i * (40 + r() * 50)) % 360, 0.6 + r() * 0.3, 0.5 + r() * 0.15),
    radius: Math.round((0.4 + r() * 0.4) * 100) / 100,
  }))
  return { base: hslHex(hue, 0.5, 0.12), points, blend, grain: 0.12, seed }
}

const NOISE_MATRIX = '1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 0 1'
export const noiseSvg = (opacity: number) => `<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='${NOISE_MATRIX}'/></filter><rect width='100%' height='100%' filter='url(%23n)' opacity='${opacity}'/></svg>`

/** `background:` CSS. First layer is the top layer. Radii are % of the box so it scales to any size. */
export function meshCss(m: MeshState): string {
  const layers = m.points.map((p) => `radial-gradient(ellipse ${pct(p.radius)} ${pct(p.radius)} at ${pct(p.x)} ${pct(p.y)}, ${solid(p.color)} 0%, ${clear(p.color)} 100%)`)
  const lines = m.grain > 0 ? [`url("data:image/svg+xml,${noiseSvg(m.grain)}")`, ...layers] : [...layers]
  let css = `background-color: ${m.base};\nbackground-image:\n  ${lines.join(',\n  ')};`
  if (m.blend !== 'normal') css += `\nbackground-blend-mode: ${[...(m.grain > 0 ? ['soft-light'] : []), ...layers.map(() => m.blend)].join(', ')};`
  return css
}

export function meshSvg(m: MeshState, w = 1200, h = 800, blur = 0): string {
  const defs = m.points.map((p, i) => `<radialGradient id="p${i}" cx="${p.x}" cy="${p.y}" r="${p.radius}"><stop offset="0" stop-color="${p.color}"/><stop offset="1" stop-color="${p.color}" stop-opacity="0"/></radialGradient>`)
  const bl = m.blend === 'normal' ? '' : ` style="mix-blend-mode:${m.blend}"`
  const rects = [...m.points].reverse().map((p) => `<rect width="${w}" height="${h}" fill="url(#p${m.points.indexOf(p)})"${bl}/>`)
  const blurDef = blur > 0 ? `<filter id="b" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${blur}"/></filter>` : ''
  const grainDef = m.grain > 0 ? `<filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="${NOISE_MATRIX}"/></filter>` : ''
  const grain = m.grain > 0 ? `<rect width="${w}" height="${h}" filter="url(#g)" opacity="${m.grain}" style="mix-blend-mode:soft-light"/>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs.join('')}${blurDef}${grainDef}</defs><g style="isolation:isolate"><rect width="${w}" height="${h}" fill="${m.base}"/><g${blur > 0 ? ' filter="url(#b)"' : ''}>${rects.join('')}</g>${grain}</g></svg>`
}

type Ctx = {
  save(): void; restore(): void; translate(x: number, y: number): void; scale(x: number, y: number): void
  createRadialGradient(a: number, b: number, c: number, d: number, e: number, f: number): { addColorStop(o: number, c: string): void }
  fillRect(x: number, y: number, w: number, h: number): void
  getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray }
  putImageData(d: unknown, x: number, y: number): void
  fillStyle: unknown; globalCompositeOperation: string
}

/** Draw the mesh. Layer order matches the CSS/SVG output. */
export function drawMesh(ctx: Ctx, m: MeshState, w: number, h: number) {
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = m.base
  ctx.fillRect(0, 0, w, h)
  ctx.globalCompositeOperation = m.blend === 'normal' ? 'source-over' : m.blend
  for (const p of [...m.points].reverse()) {
    const [r, g, b] = hexToRgb(p.color)
    ctx.save()
    ctx.translate(p.x * w, p.y * h)
    ctx.scale(p.radius * w, p.radius * h)
    const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    gr.addColorStop(0, `rgb(${r} ${g} ${b})`)
    gr.addColorStop(1, `rgb(${r} ${g} ${b} / 0)`)
    ctx.fillStyle = gr
    ctx.fillRect(-p.x / p.radius, -p.y / p.radius, 1 / p.radius, 1 / p.radius)
    ctx.restore()
  }
  ctx.globalCompositeOperation = 'source-over'
  if (m.grain > 0) {
    const img = ctx.getImageData(0, 0, w, h)
    const rnd = mulberry32(m.seed ^ 0x9e3779b9)
    const d = img.data
    const amp = m.grain * 90
    for (let i = 0; i < d.length; i += 4) {
      const n = (rnd() - 0.5) * amp
      d[i] += n; d[i + 1] += n; d[i + 2] += n
    }
    ctx.putImageData(img, 0, 0)
  }
}
