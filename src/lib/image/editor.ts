/** Pure math for the photo editor: crop rectangles, rotated bounds, pixel adjustments. */

export interface Rect { x: number; y: number; w: number; h: number }
export type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

export const ASPECTS: { id: string; label: string }[] = [
  { id: 'free', label: 'Free' }, { id: 'orig', label: 'Original' }, { id: '1:1', label: '1:1' }, { id: '4:3', label: '4:3' },
  { id: '3:2', label: '3:2' }, { id: '16:9', label: '16:9' }, { id: '4:5', label: '4:5' }, { id: '9:16', label: '9:16' },
]

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** width / height for a preset id, or null for Free. `ow`/`oh` is the original shape. */
export function aspectRatio(id: string, ow: number, oh: number): number | null {
  if (id === 'free') return null
  if (id === 'orig') return ow / oh
  const [a, b] = id.split(':').map(Number)
  return a > 0 && b > 0 ? a / b : null
}

/** Size of the smallest box holding a w x h image turned by `deg` degrees. */
export function rotatedBounds(w: number, h: number, deg: number): { w: number; h: number } {
  const r = (deg * Math.PI) / 180
  const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r))
  return { w: w * c + h * s, h: w * s + h * c }
}

/** Biggest centred rectangle of the given ratio (null = whole area). */
export function initialCrop(W: number, H: number, ratio: number | null): Rect {
  if (!ratio) return { x: 0, y: 0, w: W, h: H }
  let w = W, h = W / ratio
  if (h > H) { h = H; w = H * ratio }
  return { x: (W - w) / 2, y: (H - h) / 2, w, h }
}

/** Re-shape `r` to `ratio`, keeping its centre, staying inside W x H. */
export function fitAspect(r: Rect, ratio: number, W: number, H: number): Rect {
  let w = Math.min(r.w, r.h * ratio), h = w / ratio
  w = Math.min(w, W); h = Math.min(h, H); w = Math.min(w, h * ratio); h = w / ratio
  return { x: clamp(r.x + r.w / 2 - w / 2, 0, W - w), y: clamp(r.y + r.h / 2 - h / 2, 0, H - h), w, h }
}

export function moveRect(r: Rect, dx: number, dy: number, W: number, H: number): Rect {
  return { ...r, x: clamp(r.x + dx, 0, W - r.w), y: clamp(r.y + dy, 0, H - r.h) }
}

/** Drag `hd` of `s` by (dx, dy). With `ratio` the shape stays locked and the opposite side/corner stays put. */
export function resizeRect(s: Rect, hd: Handle, dx: number, dy: number, ratio: number | null, W: number, H: number, min = 8): Rect {
  const west = hd.includes('w'), east = hd.includes('e'), north = hd.includes('n'), south = hd.includes('s')
  if (!ratio) {
    let l = s.x, t = s.y, r = s.x + s.w, b = s.y + s.h
    if (west) l = clamp(l + dx, 0, r - min)
    if (east) r = clamp(r + dx, l + min, W)
    if (north) t = clamp(t + dy, 0, b - min)
    if (south) b = clamp(b + dy, t + min, H)
    return { x: l, y: t, w: r - l, h: b - t }
  }
  const minW = Math.max(min, min * ratio)
  if ((west || east) && (north || south)) {
    const ax = east ? s.x : s.x + s.w, ay = south ? s.y : s.y + s.h
    const mx = (east ? s.x + s.w : s.x) + dx, my = (south ? s.y + s.h : s.y) + dy
    const maxW = Math.min(east ? W - ax : ax, (south ? H - ay : ay) * ratio)
    const w = Math.min(Math.max(Math.abs(mx - ax), Math.abs(my - ay) * ratio, minW), maxW)
    const h = w / ratio
    return { x: east ? ax : ax - w, y: south ? ay : ay - h, w, h }
  }
  if (west || east) {
    const ax = east ? s.x : s.x + s.w, ex = (east ? s.x + s.w : s.x) + dx, cy = s.y + s.h / 2
    const maxW = Math.min(east ? W - ax : ax, 2 * Math.min(cy, H - cy) * ratio)
    const w = Math.min(Math.max(Math.abs(ex - ax), minW), maxW), h = w / ratio
    return { x: east ? ax : ax - w, y: cy - h / 2, w, h }
  }
  const ay = south ? s.y : s.y + s.h, ey = (south ? s.y + s.h : s.y) + dy, cx = s.x + s.w / 2
  const maxH = Math.min(south ? H - ay : ay, (2 * Math.min(cx, W - cx)) / ratio)
  const h = Math.min(Math.max(Math.abs(ey - ay), minW / ratio), maxH), w = h * ratio
  return { x: cx - w / 2, y: south ? ay : ay - h, w, h }
}

export interface Adjust { brightness: number; contrast: number; saturation: number; warmth: number }
export const NO_ADJUST: Adjust = { brightness: 0, contrast: 0, saturation: 0, warmth: 0 }
export const isNeutral = (a: Adjust) => !a.brightness && !a.contrast && !a.saturation && !a.warmth

/** In-place RGBA adjustment. Every value runs -100..100, 0 = unchanged. */
export function applyAdjust(d: Uint8ClampedArray, a: Adjust): void {
  if (isNeutral(a)) return
  const bright = a.brightness * 2.55, warm = a.warmth * 0.5, sat = 1 + a.saturation / 100
  const c = a.contrast * 2.55, cf = (259 * (c + 255)) / (255 * (259 - c))
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i] + warm + bright, g = d[i + 1] + bright, b = d[i + 2] - warm + bright
    r = cf * (r - 128) + 128; g = cf * (g - 128) + 128; b = cf * (b - 128) + 128
    const gray = 0.299 * r + 0.587 * g + 0.114 * b
    d[i] = gray + (r - gray) * sat; d[i + 1] = gray + (g - gray) * sat; d[i + 2] = gray + (b - gray) * sat
  }
}

export type ResizeKind = 'none' | 'percent' | 'max'
export function exportSize(cw: number, ch: number, kind: ResizeKind, val: number): { w: number; h: number } {
  let k = 1
  if (kind === 'percent') k = val / 100
  else if (kind === 'max') k = val / Math.max(cw, ch)
  k = clamp(k, 0.001, 10000 / Math.max(cw, ch))
  return { w: Math.max(1, Math.round(cw * k)), h: Math.max(1, Math.round(ch * k)) }
}
