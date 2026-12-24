/** Pure pan/zoom math shared by the diagram tools. Screen = container-local pixels. */
export interface View { x: number; y: number; k: number }
export interface Rect { x: number; y: number; w: number; h: number }
export interface P { x: number; y: number }

export const MIN_K = 0.05
export const MAX_K = 8
export const clampK = (k: number) => Math.min(MAX_K, Math.max(MIN_K, k))

export const toWorld = (v: View, sx: number, sy: number): P => ({ x: (sx - v.x) / v.k, y: (sy - v.y) / v.k })
export const toScreen = (v: View, wx: number, wy: number): P => ({ x: wx * v.k + v.x, y: wy * v.k + v.y })

/** Zoom by a factor keeping the world point under (sx, sy) fixed. */
export function zoomAt(v: View, factor: number, sx: number, sy: number): View {
  const k = clampK(v.k * factor)
  const w = toWorld(v, sx, sy)
  return { k, x: sx - w.x * k, y: sy - w.y * k }
}

/** View that centres a world rect inside a cw x ch container. */
export function fitView(r: Rect, cw: number, ch: number, pad = 32, maxK = 1.5): View {
  const aw = Math.max(1, cw - pad * 2)
  const ah = Math.max(1, ch - pad * 2)
  const k = clampK(Math.min(aw / Math.max(1, r.w), ah / Math.max(1, r.h), maxK))
  return { k, x: (cw - r.w * k) / 2 - r.x * k, y: (ch - r.h * k) / 2 - r.y * k }
}

/** Two-finger gesture: zoom by the distance ratio and pan by the midpoint shift. */
export function pinchView(v: View, prev: [P, P], next: [P, P]): View {
  const d0 = Math.hypot(prev[0].x - prev[1].x, prev[0].y - prev[1].y) || 1
  const d1 = Math.hypot(next[0].x - next[1].x, next[0].y - next[1].y) || 1
  const m0 = { x: (prev[0].x + prev[1].x) / 2, y: (prev[0].y + prev[1].y) / 2 }
  const m1 = { x: (next[0].x + next[1].x) / 2, y: (next[0].y + next[1].y) / 2 }
  const z = zoomAt(v, d1 / d0, m0.x, m0.y)
  return { ...z, x: z.x + (m1.x - m0.x), y: z.y + (m1.y - m0.y) }
}

export const rectOfPoints = (pts: P[]): Rect => {
  if (!pts.length) return { x: 0, y: 0, w: 0, h: 0 }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y) }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

export const escXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

let counter = 0
export const uid = (prefix: string) => `${prefix}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`
