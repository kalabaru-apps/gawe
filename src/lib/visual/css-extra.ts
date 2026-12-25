// Pure CSS string builders for the extra CssGenerators tabs. No DOM.
export type ExtraKind =
  | 'glass' | 'neumorph' | 'smooth' | 'gtext' | 'gborder'
  | 'clip' | 'snap' | 'aspect' | 'clamp' | 'grid'

export type P = Record<string, string | number>
export type Pt = { x: number; y: number }
export interface Built { decls: string[]; itemDecls?: string[]; error?: string }

export interface ParamDef {
  key: string; en: string; id: string
  type: 'range' | 'color' | 'select'
  min?: number; max?: number; step?: number; unit?: string
  options?: { v: string; en: string; id: string }[]
}

export function fmt(n: number, d = 4): string {
  if (!Number.isFinite(n)) return '0'
  const s = n.toFixed(d)
  return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s
}

export function hexRgb(hex: string): [number, number, number] {
  const h = /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#000000'
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
}
export const rgba = (hex: string, a: number) => {
  const [r, g, b] = hexRgb(hex)
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`
}
export function mixHex(hex: string, target: string, pct: number): string {
  const a = hexRgb(hex), b = hexRgb(target)
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * pct / 100).toString(16).padStart(2, '0')).join('')
}
const num = (p: P, k: string) => Number(p[k])
const str = (p: P, k: string) => String(p[k])

export function clampValue(minPx: number, maxPx: number, minVp: number, maxVp: number): string | null {
  if (![minPx, maxPx, minVp, maxVp].every(Number.isFinite) || maxVp <= minVp || minVp < 0) return null
  const slope = (maxPx - minPx) / (maxVp - minVp)
  const inter = (minPx - slope * minVp) / 16
  const lo = Math.min(minPx, maxPx), hi = Math.max(minPx, maxPx)
  const term = (n: number, u: string, first: boolean) => `${n < 0 ? '-' : first ? '' : '+'}${first ? '' : ' '}${fmt(Math.abs(n))}${u}`
  const mid = slope === 0 ? `${fmt(inter)}rem` : `${term(inter, 'rem', true)} ${term(slope * 100, 'vw', false)}`
  return `clamp(${fmt(lo / 16)}rem, ${mid}, ${fmt(hi / 16)}rem)`
}

export function polygon(points: Pt[]): string {
  return `polygon(${points.map((p) => `${fmt(p.x, 1)}% ${fmt(p.y, 1)}%`).join(', ')})`
}

export function smoothShadow(layers: number, y: number, alpha: number, color: string): string {
  const out: string[] = []
  for (let i = 0; i < layers; i++) {
    const yy = y * 2 ** i
    out.push(`0px ${yy}px ${yy * 2}px ${rgba(color, alpha)}`)
  }
  return out.join(', ')
}

export function build(kind: ExtraKind, p: P, points: Pt[] = []): Built {
  switch (kind) {
    case 'glass': {
      const f = `blur(${num(p, 'blur')}px) saturate(${num(p, 'saturate')}%)`
      return { decls: [
        `background: ${rgba(str(p, 'color'), num(p, 'alpha') / 100)}`,
        `backdrop-filter: ${f}`, `-webkit-backdrop-filter: ${f}`,
        `border: 1px solid ${rgba(str(p, 'color'), num(p, 'border') / 100)}`,
        `border-radius: ${num(p, 'radius')}px`,
      ] }
    }
    case 'neumorph': {
      const base = str(p, 'base'), d = num(p, 'distance'), b = num(p, 'blur'), k = num(p, 'intensity')
      const dark = mixHex(base, '#000000', k), light = mixHex(base, '#ffffff', k)
      const inset = str(p, 'shape') === 'pressed' ? 'inset ' : ''
      return { decls: [
        `background: ${base}`, `border-radius: ${num(p, 'radius')}px`,
        `box-shadow: ${inset}${d}px ${d}px ${b}px ${dark}, ${inset}-${d}px -${d}px ${b}px ${light}`,
      ] }
    }
    case 'smooth':
      return { decls: [`box-shadow: ${smoothShadow(num(p, 'layers'), num(p, 'y'), num(p, 'alpha') / 100, str(p, 'color'))}`] }
    case 'gtext':
      return { decls: [
        `background: linear-gradient(${num(p, 'angle')}deg, ${str(p, 'c1')}, ${str(p, 'c2')})`,
        '-webkit-background-clip: text', 'background-clip: text',
        '-webkit-text-fill-color: transparent', 'color: transparent',
      ] }
    case 'gborder': {
      const g = `linear-gradient(${num(p, 'angle')}deg, ${str(p, 'c1')}, ${str(p, 'c2')})`
      const w = num(p, 'width'), r = num(p, 'radius')
      if (str(p, 'mode') === 'image') {
        return { decls: [`border: ${w}px solid transparent`, `border-image: ${g} 1`] }
      }
      const inner = str(p, 'inner')
      return { decls: [
        `border: ${w}px solid transparent`, `border-radius: ${r}px`,
        `background: linear-gradient(${inner}, ${inner}) padding-box, ${g} border-box`,
      ] }
    }
    case 'clip':
      return points.length < 3 ? { decls: [], error: 'need 3 points' } : { decls: [`clip-path: ${polygon(points)}`] }
    case 'snap': {
      const x = str(p, 'axis') === 'x'
      return {
        decls: [
          'display: flex', `flex-direction: ${x ? 'row' : 'column'}`, `overflow-${x ? 'x' : 'y'}: auto`,
          `scroll-snap-type: ${x ? 'x' : 'y'} ${str(p, 'type')}`, `gap: ${num(p, 'gap')}px`,
          ...(x ? [] : ['height: 240px']),
        ],
        itemDecls: [`flex: 0 0 ${x ? '80%' : '70%'}`, `scroll-snap-align: ${str(p, 'align')}`],
      }
    }
    case 'aspect': {
      const w = num(p, 'w'), h = num(p, 'h')
      return w > 0 && h > 0 ? { decls: [`aspect-ratio: ${fmt(w)} / ${fmt(h)}`, 'width: 100%'] } : { decls: [], error: 'ratio must be > 0' }
    }
    case 'clamp': {
      const v = clampValue(num(p, 'minPx'), num(p, 'maxPx'), num(p, 'minVp'), num(p, 'maxVp'))
      return v ? { decls: [`${str(p, 'prop')}: ${v}`] } : { decls: [], error: 'max viewport must be larger than min viewport' }
    }
    case 'grid': {
      const cols = str(p, 'mode') === 'fit'
        ? `repeat(auto-fit, minmax(${num(p, 'minw')}px, 1fr))` : `repeat(${num(p, 'cols')}, 1fr)`
      const rows = num(p, 'rows')
      return { decls: ['display: grid', `grid-template-columns: ${cols}`,
        ...(rows > 0 ? [`grid-template-rows: repeat(${rows}, auto)`] : []), `gap: ${num(p, 'gap')}px`] }
    }
  }
}

export function toText(b: Built): string {
  if (b.error) return ''
  const blk = (sel: string, d: string[]) => `${sel} {\n${d.map((x) => `  ${x};`).join('\n')}\n}`
  return b.itemDecls ? `${blk('.box', b.decls)}\n\n${blk('.box > *', b.itemDecls)}` : blk('.box', b.decls)
}

/** Parse "a-b: v" declarations into a React style object. */
export function declsToStyle(d: string[]): Record<string, string> {
  const o: Record<string, string> = {}
  for (const line of d) {
    const i = line.indexOf(':')
    if (i < 0) continue
    let k = line.slice(0, i).trim()
    k = k.startsWith('-webkit-') ? 'Webkit' + k.slice(7).replace(/-./g, (m) => m[1].toUpperCase())
      : k.replace(/-./g, (m) => m[1].toUpperCase())
    o[k] = line.slice(i + 1).trim()
  }
  return o
}

const range = (key: string, en: string, id: string, min: number, max: number, unit = '', step = 1): ParamDef =>
  ({ key, en, id, type: 'range', min, max, step, unit })
const color = (key: string, en: string, id: string): ParamDef => ({ key, en, id, type: 'color' })
const sel = (key: string, en: string, id: string, options: [string, string, string][]): ParamDef =>
  ({ key, en, id, type: 'select', options: options.map(([v, e, i]) => ({ v, en: e, id: i })) })

export const KIND_LABEL: Record<ExtraKind, [string, string]> = {
  glass: ['Glassmorphism', 'Glassmorphism'], neumorph: ['Neumorphism', 'Neumorphism'],
  smooth: ['Smooth shadow', 'Bayangan halus'], gtext: ['Gradient text', 'Teks gradien'],
  gborder: ['Gradient border', 'Border gradien'], clip: ['Clip-path', 'Clip-path'],
  snap: ['Scroll snap', 'Scroll snap'], aspect: ['Aspect ratio', 'Rasio aspek'],
  clamp: ['Fluid clamp()', 'clamp() fluid'], grid: ['Grid template', 'Template grid'],
}

export const PARAMS: Record<Exclude<ExtraKind, 'clip'>, ParamDef[]> = {
  glass: [range('blur', 'Blur', 'Blur', 0, 40, 'px'), range('alpha', 'Tint opacity', 'Opasitas warna', 0, 100, '%'),
    color('color', 'Tint color', 'Warna tint'), range('border', 'Border opacity', 'Opasitas border', 0, 100, '%'),
    range('saturate', 'Saturation', 'Saturasi', 100, 250, '%'), range('radius', 'Radius', 'Radius', 0, 48, 'px')],
  neumorph: [color('base', 'Base color', 'Warna dasar'), range('distance', 'Distance', 'Jarak', 1, 40, 'px'),
    range('blur', 'Blur', 'Blur', 2, 80, 'px'), range('intensity', 'Intensity', 'Intensitas', 5, 60, '%'),
    range('radius', 'Radius', 'Radius', 0, 80, 'px'),
    sel('shape', 'Shape', 'Bentuk', [['flat', 'Raised', 'Timbul'], ['pressed', 'Pressed', 'Tertekan']])],
  smooth: [range('layers', 'Layers', 'Lapisan', 1, 8), range('y', 'Base offset', 'Offset dasar', 1, 16, 'px'),
    range('alpha', 'Opacity per layer', 'Opasitas per lapisan', 1, 50, '%'), color('color', 'Color', 'Warna')],
  gtext: [range('angle', 'Angle', 'Sudut', 0, 360, 'deg'), color('c1', 'Color 1', 'Warna 1'), color('c2', 'Color 2', 'Warna 2')],
  gborder: [sel('mode', 'Method', 'Metode', [['radius', 'Rounded (background clip)', 'Bulat (background clip)'], ['image', 'border-image', 'border-image']]),
    range('width', 'Width', 'Tebal', 1, 20, 'px'), range('angle', 'Angle', 'Sudut', 0, 360, 'deg'),
    color('c1', 'Color 1', 'Warna 1'), color('c2', 'Color 2', 'Warna 2'), color('inner', 'Inner fill', 'Isi dalam'),
    range('radius', 'Radius', 'Radius', 0, 48, 'px')],
  snap: [sel('axis', 'Axis', 'Sumbu', [['x', 'Horizontal', 'Horizontal'], ['y', 'Vertical', 'Vertikal']]),
    sel('type', 'Strictness', 'Ketat', [['mandatory', 'mandatory', 'mandatory'], ['proximity', 'proximity', 'proximity']]),
    sel('align', 'Align', 'Rata', [['start', 'start', 'start'], ['center', 'center', 'center'], ['end', 'end', 'end']]),
    range('gap', 'Gap', 'Jarak', 0, 40, 'px')],
  aspect: [range('w', 'Width part', 'Bagian lebar', 1, 32), range('h', 'Height part', 'Bagian tinggi', 1, 32)],
  clamp: [sel('prop', 'Property', 'Properti', [['font-size', 'font-size', 'font-size'], ['padding', 'padding', 'padding'], ['gap', 'gap', 'gap'], ['margin', 'margin', 'margin']]),
    range('minPx', 'Min size', 'Ukuran min', 1, 200, 'px'), range('maxPx', 'Max size', 'Ukuran maks', 1, 400, 'px'),
    range('minVp', 'Min viewport', 'Viewport min', 0, 1600, 'px'), range('maxVp', 'Max viewport', 'Viewport maks', 1, 3000, 'px')],
  grid: [sel('mode', 'Columns', 'Kolom', [['fixed', 'Fixed count', 'Jumlah tetap'], ['fit', 'Auto-fit (responsive)', 'Auto-fit (responsif)']]),
    range('cols', 'Columns', 'Kolom', 1, 12), range('minw', 'Min column width', 'Lebar kolom min', 80, 480, 'px'),
    range('rows', 'Rows (0 = auto)', 'Baris (0 = otomatis)', 0, 8), range('gap', 'Gap', 'Jarak', 0, 48, 'px')],
}

export const DEFAULTS: Record<Exclude<ExtraKind, 'clip'>, P> = {
  glass: { blur: 12, alpha: 15, color: '#ffffff', border: 25, saturate: 150, radius: 16 },
  neumorph: { base: '#e0e5ec', distance: 10, blur: 20, intensity: 15, radius: 24, shape: 'flat' },
  smooth: { layers: 4, y: 1, alpha: 8, color: '#000000' },
  gtext: { angle: 90, c1: '#6366f1', c2: '#ec4899' },
  gborder: { mode: 'radius', width: 4, angle: 45, c1: '#f59e0b', c2: '#ef4444', inner: '#ffffff', radius: 16 },
  snap: { axis: 'x', type: 'mandatory', align: 'start', gap: 12 },
  aspect: { w: 16, h: 9 },
  clamp: { prop: 'font-size', minPx: 16, maxPx: 32, minVp: 320, maxVp: 1280 },
  grid: { mode: 'fixed', cols: 3, minw: 200, rows: 0, gap: 16 },
}

export const PRESETS: Record<Exclude<ExtraKind, 'clip'>, { en: string; id: string; p: P }[]> = {
  glass: [{ en: 'Frosted white', id: 'Putih beku', p: {} }, { en: 'Dark glass', id: 'Kaca gelap', p: { color: '#000000', alpha: 30, border: 20, blur: 16 } },
    { en: 'Heavy blur', id: 'Blur tebal', p: { blur: 30, alpha: 10, saturate: 200 } }],
  neumorph: [{ en: 'Light raised', id: 'Terang timbul', p: {} },
    { en: 'Light pressed', id: 'Terang tertekan', p: { shape: 'pressed' } },
    { en: 'Dark raised', id: 'Gelap timbul', p: { base: '#2b2f36', intensity: 20 } },
    { en: 'Dark pressed', id: 'Gelap tertekan', p: { base: '#2b2f36', intensity: 20, shape: 'pressed' } }],
  smooth: [{ en: 'Subtle', id: 'Halus', p: {} }, { en: 'Lifted', id: 'Terangkat', p: { layers: 6, y: 2, alpha: 6 } },
    { en: 'Tight', id: 'Rapat', p: { layers: 3, y: 1, alpha: 12 } }],
  gtext: [{ en: 'Indigo to pink', id: 'Indigo ke pink', p: {} }, { en: 'Sunset', id: 'Senja', p: { c1: '#f59e0b', c2: '#ef4444', angle: 45 } },
    { en: 'Ocean', id: 'Laut', p: { c1: '#06b6d4', c2: '#3b82f6', angle: 135 } }],
  gborder: [{ en: 'Rounded amber', id: 'Bulat amber', p: {} }, { en: 'border-image', id: 'border-image', p: { mode: 'image', width: 6 } },
    { en: 'Neon', id: 'Neon', p: { c1: '#22d3ee', c2: '#a855f7', inner: '#0f172a', width: 3 } }],
  snap: [{ en: 'Carousel', id: 'Karusel', p: {} }, { en: 'Centered', id: 'Tengah', p: { align: 'center' } },
    { en: 'Vertical feed', id: 'Feed vertikal', p: { axis: 'y', align: 'start' } }],
  aspect: [{ en: '16:9', id: '16:9', p: {} }, { en: '4:3', id: '4:3', p: { w: 4, h: 3 } }, { en: '1:1', id: '1:1', p: { w: 1, h: 1 } },
    { en: '9:16', id: '9:16', p: { w: 9, h: 16 } }, { en: '21:9', id: '21:9', p: { w: 21, h: 9 } }],
  clamp: [{ en: 'Body text', id: 'Teks isi', p: {} }, { en: 'Heading', id: 'Judul', p: { minPx: 28, maxPx: 56 } },
    { en: 'Section padding', id: 'Padding seksi', p: { prop: 'padding', minPx: 16, maxPx: 64 } }],
  grid: [{ en: '3 columns', id: '3 kolom', p: {} }, { en: 'Responsive cards', id: 'Kartu responsif', p: { mode: 'fit', minw: 200 } },
    { en: '4 x 2', id: '4 x 2', p: { cols: 4, rows: 2 } }],
}

const T = (s: [number, number][]): Pt[] => s.map(([x, y]) => ({ x, y }))
export const CLIP_PRESETS: { en: string; id: string; pts: Pt[] }[] = [
  { en: 'Triangle', id: 'Segitiga', pts: T([[50, 0], [100, 100], [0, 100]]) },
  { en: 'Trapezoid', id: 'Trapesium', pts: T([[20, 0], [80, 0], [100, 100], [0, 100]]) },
  { en: 'Rhombus', id: 'Belah ketupat', pts: T([[50, 0], [100, 50], [50, 100], [0, 50]]) },
  { en: 'Hexagon', id: 'Segi enam', pts: T([[25, 0], [75, 0], [100, 50], [75, 100], [25, 100], [0, 50]]) },
  { en: 'Arrow', id: 'Panah', pts: T([[0, 20], [60, 20], [60, 0], [100, 50], [60, 100], [60, 80], [0, 80]]) },
  { en: 'Star', id: 'Bintang', pts: T([[50, 0], [61, 35], [98, 35], [68, 57], [79, 91], [50, 70], [21, 91], [32, 57], [2, 35], [39, 35]]) },
]
