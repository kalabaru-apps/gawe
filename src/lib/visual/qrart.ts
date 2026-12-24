/** Styled QR rendering from a module matrix. Pure string/array maths, DOM-free. */
import QRCode from 'qrcode'

export type Ecl = 'L' | 'M' | 'Q' | 'H'
export type Shape = 'square' | 'dots' | 'rounded' | 'diamond' | 'bars'
export type EyeStyle = 'square' | 'rounded' | 'circle'

export interface Matrix { size: number; get: (x: number, y: number) => boolean }

export function makeMatrix(text: string, ecl: Ecl): Matrix {
  const q = QRCode.create(text, { errorCorrectionLevel: ecl })
  const size = q.modules.size
  return { size, get: (x, y) => x >= 0 && y >= 0 && x < size && y < size && !!q.modules.get(y, x) }
}

export const MAX_BADGE_PCT = 22
/** Centre badge forces H so up to ~30% of codewords can be lost. */
export const effectiveEcl = (ecl: Ecl, hasBadge: boolean): Ecl => (hasBadge ? 'H' : ecl)

export interface Badge {
  kind: 'text' | 'image'
  text: string // up to 3 letters
  href: string // data URL for kind image
  pct: number // % of code width
  color: string
  bg: string
}

export interface QrStyle {
  shape: Shape
  eye: EyeStyle
  fg: string
  fg2: string
  gradient: boolean
  angle: number
  eyeColor: string // '' = same as modules
  bg: string // '' = transparent
  margin: number // modules
  badge: Badge | null
}

export const DEFAULT_STYLE: QrStyle = {
  shape: 'square', eye: 'square', fg: '#111827', fg2: '#4f46e5', gradient: false, angle: 45,
  eyeColor: '', bg: '#ffffff', margin: 4, badge: null,
}

export const PRESETS: { name: string; style: Partial<QrStyle> }[] = [
  { name: 'Classic', style: { shape: 'square', eye: 'square', fg: '#111827', gradient: false, eyeColor: '', bg: '#ffffff' } },
  { name: 'Dots', style: { shape: 'dots', eye: 'circle', fg: '#0f172a', gradient: false, eyeColor: '#4f46e5', bg: '#ffffff' } },
  { name: 'Soft', style: { shape: 'rounded', eye: 'rounded', fg: '#1e3a8a', gradient: false, eyeColor: '', bg: '#f8fafc' } },
  { name: 'Ocean', style: { shape: 'rounded', eye: 'rounded', fg: '#0f172a', fg2: '#0e7490', gradient: true, angle: 135, eyeColor: '', bg: '#ffffff' } },
  { name: 'Poster', style: { shape: 'bars', eye: 'square', fg: '#7c2d12', fg2: '#be123c', gradient: true, angle: 90, eyeColor: '#7c2d12', bg: '#fff7ed' } },
  { name: 'Diamond', style: { shape: 'diamond', eye: 'square', fg: '#064e3b', gradient: false, eyeColor: '', bg: '#ffffff' } },
]

// ---- colour maths
export function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  let h = m[1]
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const n = parseInt(h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
export function luminance(rgb: [number, number, number]): number {
  const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2])
}
export function contrastRatio(a: string, b: string): number | null {
  const x = hexToRgb(a), y = hexToRgb(b)
  if (!x || !y) return null
  const l1 = luminance(x), l2 = luminance(y)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}
/** Worst-case contrast of the code colours against the background (transparent is judged as white). */
export function styleContrast(s: QrStyle): { ratio: number; inverted: boolean } {
  const bg = s.bg || '#ffffff'
  const cols = s.gradient ? [s.fg, s.fg2] : [s.fg]
  if (s.eyeColor) cols.push(s.eyeColor)
  let worst = Infinity
  let inverted = false
  const lb = luminance(hexToRgb(bg) ?? [255, 255, 255])
  for (const c of cols) {
    const r = contrastRatio(c, bg)
    if (r != null) worst = Math.min(worst, r)
    const rgb = hexToRgb(c)
    if (rgb && luminance(rgb) > lb) inverted = true
  }
  return { ratio: Number.isFinite(worst) ? worst : 21, inverted }
}

// ---- geometry
const f = (n: number) => Math.round(n * 1000) / 1000
const isEye = (x: number, y: number, n: number) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7)

function modulePath(shape: Shape, x: number, y: number): string {
  switch (shape) {
    case 'dots': { const r = 0.46; return `M${f(x + 0.5 - r)} ${f(y + 0.5)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z` }
    case 'rounded': { const g = 0.04, s = 1 - 2 * g, r = 0.3; return roundRect(x + g, y + g, s, s, r) }
    case 'diamond': return `M${f(x + 0.5)} ${f(y)}L${f(x + 1)} ${f(y + 0.5)}L${f(x + 0.5)} ${f(y + 1)}L${f(x)} ${f(y + 0.5)}z`
    case 'bars': return `M${f(x + 0.15)} ${f(y)}h0.7v1h-0.7z`
    default: return `M${x} ${y}h1v1h-1z`
  }
}
function roundRect(x: number, y: number, w: number, h: number, r: number): string {
  return `M${f(x + r)} ${f(y)}h${f(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${f(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${f(-(w - 2 * r))}a${r} ${r} 0 0 1 ${-r} ${-r}v${f(-(h - 2 * r))}a${r} ${r} 0 0 1 ${r} ${-r}z`
}
function circle(cx: number, cy: number, r: number): string {
  return `M${f(cx - r)} ${f(cy)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`
}
/** One finder: outer ring, hole, pupil. Combined with fill-rule evenodd. */
export function eyePath(style: EyeStyle, x: number, y: number): string {
  if (style === 'circle') return circle(x + 3.5, y + 3.5, 3.5) + circle(x + 3.5, y + 3.5, 2.5) + circle(x + 3.5, y + 3.5, 1.5)
  if (style === 'rounded') return roundRect(x, y, 7, 7, 2) + roundRect(x + 1, y + 1, 5, 5, 1.2) + roundRect(x + 2, y + 2, 3, 3, 0.8)
  return `M${x} ${y}h7v7h-7z` + `M${x + 1} ${y + 1}h5v5h-5z` + `M${x + 2} ${y + 2}h3v3h-3z`
}

/** Modules hidden behind the centre badge (square of pct% of code width). */
export function badgeBox(n: number, pct: number): { x0: number; y0: number; x1: number; y1: number } {
  const side = (Math.min(pct, MAX_BADGE_PCT) / 100) * n
  return { x0: (n - side) / 2, y0: (n - side) / 2, x1: (n + side) / 2, y1: (n + side) / 2 }
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string))

/** Build the SVG: modules in a single path, eyes in a second path. size = output pixels. */
export function qrSvg(m: Matrix, s: QrStyle, size = 512): string {
  const n = m.size
  const vb = n + 2 * s.margin
  const box = s.badge ? badgeBox(n, s.badge.pct) : null
  let d = ''
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!m.get(x, y) || isEye(x, y, n)) continue
    if (box && x + 0.5 > box.x0 - 0.5 && x + 0.5 < box.x1 + 0.5 && y + 0.5 > box.y0 - 0.5 && y + 0.5 < box.y1 + 0.5) continue
    d += modulePath(s.shape, x, y)
  }
  let e = ''
  for (const [ex, ey] of [[0, 0], [n - 7, 0], [0, n - 7]]) e += eyePath(s.eye, ex, ey)
  const a = (s.angle * Math.PI) / 180
  const dx = Math.cos(a) / 2, dy = Math.sin(a) / 2
  const grad = s.gradient
    ? `<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="${f(vb / 2 - dx * vb)}" y1="${f(vb / 2 - dy * vb)}" x2="${f(vb / 2 + dx * vb)}" y2="${f(vb / 2 + dy * vb)}"><stop offset="0" stop-color="${s.fg}"/><stop offset="1" stop-color="${s.fg2}"/></linearGradient></defs>`
    : ''
  const modFill = s.gradient ? 'url(#g)' : s.fg
  const eyeFill = s.eyeColor || modFill
  let badge = ''
  if (s.badge && box) {
    const bw = box.x1 - box.x0
    const cx = n / 2 + s.margin, cy = n / 2 + s.margin
    badge += `<rect x="${f(box.x0 + s.margin)}" y="${f(box.y0 + s.margin)}" width="${f(bw)}" height="${f(bw)}" rx="${f(bw * 0.18)}" fill="${s.badge.bg}"/>`
    if (s.badge.kind === 'image' && s.badge.href) {
      const p = bw * 0.12
      badge += `<image href="${esc(s.badge.href)}" x="${f(box.x0 + s.margin + p)}" y="${f(box.y0 + s.margin + p)}" width="${f(bw - 2 * p)}" height="${f(bw - 2 * p)}" preserveAspectRatio="xMidYMid meet"/>`
    } else if (s.badge.text) {
      const t = s.badge.text.slice(0, 3)
      const fs = bw * (t.length > 2 ? 0.34 : t.length > 1 ? 0.45 : 0.6)
      badge += `<text x="${f(cx)}" y="${f(cy)}" fill="${s.badge.color}" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="${f(fs)}" text-anchor="middle" dominant-baseline="central">${esc(t)}</text>`
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${vb} ${vb}" shape-rendering="geometricPrecision">${grad}`
    + (s.bg ? `<rect width="${vb}" height="${vb}" fill="${s.bg}"/>` : '')
    + `<g transform="translate(${s.margin} ${s.margin})"><path id="modules" fill="${modFill}" d="${d}"/><path id="eyes" fill="${eyeFill}" fill-rule="evenodd" d="${e}"/></g>`
    + badge + '</svg>'
}

/** Plain black/white RGBA bitmap of the matrix, for decoder tests. */
export function matrixBitmap(m: Matrix, scale: number, margin: number): { data: Uint8ClampedArray; width: number; height: number } {
  const w = (m.size + 2 * margin) * scale
  const data = new Uint8ClampedArray(w * w * 4).fill(255)
  for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) {
    if (!m.get(x, y)) continue
    for (let py = 0; py < scale; py++) for (let px = 0; px < scale; px++) {
      const i = (((y + margin) * scale + py) * w + (x + margin) * scale + px) * 4
      data[i] = data[i + 1] = data[i + 2] = 0
    }
  }
  return { data, width: w, height: w }
}
