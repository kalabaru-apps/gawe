/** Raster-to-SVG tracing: quantise, trace pixel boundaries, simplify, smooth, assemble SVG. DOM-free. */

export type Pt = [number, number]
export type Rgb = [number, number, number]
export const NONE = 255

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

export const toHex = (c: Rgb) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

/** Opaque RGB samples (alpha < 128 skipped when `skipClear`; otherwise composited on white). At most ~`max` samples. */
function sample(data: Uint8ClampedArray | Uint8Array, skipClear: boolean, rnd: () => number, max = 40000): number[] {
  const n = data.length / 4
  const stride = Math.max(1, Math.floor(n / max))
  const off = Math.floor(rnd() * stride)
  const out: number[] = []
  for (let i = off; i < n; i += stride) {
    const a = data[i * 4 + 3]
    if (skipClear && a < 128) continue
    const k = skipClear ? 1 : a / 255
    out.push(data[i * 4] * k + 255 * (1 - k), data[i * 4 + 1] * k + 255 * (1 - k), data[i * 4 + 2] * k + 255 * (1 - k))
  }
  return out
}

/** Median-cut then a few k-means passes. Returns at most `n` palette colours. Same seed, same result. */
export function buildPalette(data: Uint8ClampedArray | Uint8Array, n: number, seed: number, skipClear: boolean): Rgb[] {
  const px = sample(data, skipClear, mulberry32(seed))
  const m = px.length / 3
  if (m === 0) return []
  type Box = number[] // indices into px/3
  const range = (b: Box) => {
    const lo = [255, 255, 255], hi = [0, 0, 0]
    for (const i of b) for (let c = 0; c < 3; c++) { const v = px[i * 3 + c]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v }
    let best = 0
    for (let c = 1; c < 3; c++) if (hi[c] - lo[c] > hi[best] - lo[best]) best = c
    return { ch: best, r: hi[best] - lo[best] }
  }
  let boxes: Box[] = [Array.from({ length: m }, (_, i) => i)]
  while (boxes.length < n) {
    let bi = -1, bs = 0
    boxes.forEach((b, i) => { if (b.length < 2) return; const s = range(b).r * Math.sqrt(b.length); if (s > bs) { bs = s; bi = i } })
    if (bi < 0) break
    const b = boxes[bi]
    const { ch } = range(b)
    b.sort((x, y) => px[x * 3 + ch] - px[y * 3 + ch])
    const mid = b.length >> 1
    boxes.splice(bi, 1, b.slice(0, mid), b.slice(mid))
  }
  boxes = boxes.filter((b) => b.length)
  let pal: Rgb[] = boxes.map((b) => {
    const s = [0, 0, 0]
    for (const i of b) for (let c = 0; c < 3; c++) s[c] += px[i * 3 + c]
    return [s[0] / b.length, s[1] / b.length, s[2] / b.length] as Rgb
  })
  for (let it = 0; it < 4; it++) {
    const sum = pal.map(() => [0, 0, 0, 0])
    for (let i = 0; i < m; i++) {
      const k = nearest(pal, px[i * 3], px[i * 3 + 1], px[i * 3 + 2])
      sum[k][0] += px[i * 3]; sum[k][1] += px[i * 3 + 1]; sum[k][2] += px[i * 3 + 2]; sum[k][3]++
    }
    pal = pal.map((p, k) => (sum[k][3] ? ([sum[k][0] / sum[k][3], sum[k][1] / sum[k][3], sum[k][2] / sum[k][3]] as Rgb) : p))
  }
  // merge identical colours so the count stays honest
  const seen = new Set<string>()
  return pal.filter((p) => { const h = toHex(p); if (seen.has(h)) return false; seen.add(h); return true })
}

function nearest(pal: Rgb[], r: number, g: number, b: number): number {
  let best = 0, bd = Infinity
  for (let k = 0; k < pal.length; k++) {
    const dr = pal[k][0] - r, dg = pal[k][1] - g, db = pal[k][2] - b
    const d = dr * dr + dg * dg + db * db
    if (d < bd) { bd = d; best = k }
  }
  return best
}

/** Label rows [y0,y1) into `labels` (NONE for cleared pixels when skipClear). Call in chunks to keep the UI alive. */
export function assignLabels(data: Uint8ClampedArray | Uint8Array, w: number, y0: number, y1: number, pal: Rgb[], skipClear: boolean, labels: Uint8Array) {
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const a = data[i * 4 + 3]
      if (skipClear && a < 128) { labels[i] = NONE; continue }
      const k = skipClear ? 1 : a / 255
      labels[i] = nearest(pal, data[i * 4] * k + 255 * (1 - k), data[i * 4 + 1] * k + 255 * (1 - k), data[i * 4 + 2] * k + 255 * (1 - k))
    }
  }
}

/** Whole-image convenience for tests and small inputs. */
export function quantize(data: Uint8ClampedArray | Uint8Array, w: number, h: number, n: number, seed: number, skipClear: boolean) {
  const palette = buildPalette(data, Math.max(1, Math.min(16, n)), seed, skipClear)
  const labels = new Uint8Array(w * h)
  if (palette.length) assignLabels(data, w, 0, h, palette, skipClear, labels)
  else labels.fill(NONE)
  return { palette, labels }
}

const DX = [1, 0, -1, 0]
const DY = [0, 1, 0, -1]

/**
 * Exact pixel-boundary loops of one label. Outer loops have positive signed area, holes negative,
 * so even-odd fill reproduces the mask. Only corner points are kept.
 */
export function traceLabel(labels: Uint8Array, w: number, h: number, k: number): Pt[][] {
  const W = w + 1
  const out = new Uint8Array(W * (h + 1))
  const fg = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && labels[y * w + x] === k
  let any = false
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (labels[y * w + x] !== k) continue
      any = true
      if (!fg(x, y - 1)) out[y * W + x] |= 1
      if (!fg(x + 1, y)) out[y * W + x + 1] |= 2
      if (!fg(x, y + 1)) out[(y + 1) * W + x + 1] |= 4
      if (!fg(x - 1, y)) out[(y + 1) * W + x] |= 8
    }
  }
  const loops: Pt[][] = []
  if (!any) return loops
  for (let v = 0; v < out.length; v++) {
    while (out[v]) {
      const d0 = out[v] & 1 ? 0 : out[v] & 2 ? 1 : out[v] & 4 ? 2 : 3
      const pts: Pt[] = []
      let cur = v, dir = d0, prev = -1
      for (;;) {
        if (dir !== prev) pts.push([cur % W, Math.floor(cur / W)])
        prev = dir
        const nx = cur + DX[dir] + DY[dir] * W
        let nd = -1
        for (const t of [1, 0, 3]) { const c = (dir + t) & 3; if (out[nx] & (1 << c)) { nd = c; break } }
        if (!(cur === v && dir === d0)) out[cur] &= ~(1 << dir)
        if (nd < 0) { out[v] &= ~(1 << d0); break }
        if (nx === v && nd === d0) { out[v] &= ~(1 << d0); break }
        cur = nx; dir = nd
      }
      if (prev === d0 && pts.length > 3) pts.shift()
      loops.push(pts)
    }
  }
  return loops
}

export function polygonArea(p: Pt[]): number {
  let s = 0
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1] }
  return s / 2
}

function dpOpen(p: Pt[], tol: number): Pt[] {
  const n = p.length
  if (n < 3) return p
  const keep = new Uint8Array(n)
  keep[0] = keep[n - 1] = 1
  const stack: [number, number][] = [[0, n - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()!
    const [ax, ay] = p[a], [bx, by] = p[b]
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy)
    let md = -1, mi = -1
    for (let i = a + 1; i < b; i++) {
      const d = len === 0 ? Math.hypot(p[i][0] - ax, p[i][1] - ay) : Math.abs(dy * (p[i][0] - ax) - dx * (p[i][1] - ay)) / len
      if (d > md) { md = d; mi = i }
    }
    if (md > tol) { keep[mi] = 1; stack.push([a, mi], [mi, b]) }
  }
  return p.filter((_, i) => keep[i])
}

/** Douglas-Peucker on a closed loop (split at the point farthest from the first). */
export function simplifyLoop(p: Pt[], tol: number): Pt[] {
  if (p.length <= 4 || tol <= 0) return p
  let fi = 0, fd = -1
  for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i][0] - p[0][0], p[i][1] - p[0][1]); if (d > fd) { fd = d; fi = i } }
  const a = dpOpen(p.slice(0, fi + 1), tol)
  const b = dpOpen([...p.slice(fi), p[0]], tol)
  return [...a.slice(0, -1), ...b.slice(0, -1)]
}

export interface BuildOptions { tolerance: number; minArea: number; smooth: number; seams: boolean; bgRect: boolean }

/** Drop specks, simplify. Returns loops ready for path output. */
export function processLoops(loops: Pt[][], o: Pick<BuildOptions, 'tolerance' | 'minArea'>): Pt[][] {
  const res: Pt[][] = []
  for (const l of loops) {
    if (Math.abs(polygonArea(l)) < o.minArea) continue
    const s = simplifyLoop(l, o.tolerance)
    if (s.length >= 3) res.push(s)
  }
  return res
}

const fmt = (v: number) => String(Math.round(v * 100) / 100)

/** Closed path data. smooth 0 = straight segments, 1 = full Catmull-Rom. Sharp corners (>60 degree turn) stay sharp. */
export function loopPath(p: Pt[], smooth: number, scale = 1): string {
  const n = p.length
  const P = (i: number) => p[(i + n) % n]
  const sx = (v: number) => fmt(v / scale)
  if (smooth <= 0.001 || n < 4) return 'M' + p.map((q) => `${sx(q[0])} ${sx(q[1])}`).join('L') + 'Z'
  const tan: Pt[] = p.map((q, i) => {
    const a = P(i - 1), b = P(i + 1)
    const v1 = [q[0] - a[0], q[1] - a[1]], v2 = [b[0] - q[0], b[1] - q[1]]
    const l1 = Math.hypot(v1[0], v1[1]), l2 = Math.hypot(v2[0], v2[1])
    if (!l1 || !l2) return [0, 0]
    const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2)
    if (cos < 0.5) return [0, 0] // corner
    let tx = ((b[0] - a[0]) / 2) * smooth, ty = ((b[1] - a[1]) / 2) * smooth
    const lim = 1.2 * Math.min(l1, l2), tl = Math.hypot(tx, ty)
    if (tl > lim) { tx *= lim / tl; ty *= lim / tl }
    return [tx, ty]
  })
  let d = `M${sx(p[0][0])} ${sx(p[0][1])}`
  for (let i = 0; i < n; i++) {
    const a = p[i], b = P(i + 1), ta = tan[i], tb = tan[(i + 1) % n]
    d += `C${sx(a[0] + ta[0] / 3)} ${sx(a[1] + ta[1] / 3)} ${sx(b[0] - tb[0] / 3)} ${sx(b[1] - tb[1] / 3)} ${sx(b[0])} ${sx(b[1])}`
  }
  return d + 'Z'
}

export interface Layer { color: string; loops: Pt[][]; pixels: number }

/**
 * Layered SVG. Layers are sorted by pixel area, largest first (painter order).
 * `scale` divides coordinates so a 2x upscaled trace maps back to the work size.
 */
export function buildSvg(layers: Layer[], w: number, h: number, o: BuildOptions, scale = 1, outW = w, outH = h) {
  const sorted = [...layers].sort((a, b) => b.pixels - a.pixels)
  let body = ''
  let nodes = 0, paths = 0
  const bg = o.bgRect && sorted.length ? sorted[0] : null
  if (bg) body += `<rect width="${fmt(w)}" height="${fmt(h)}" fill="${bg.color}"/>`
  for (const l of sorted) {
    if (l === bg || !l.loops.length) continue
    const d = l.loops.map((p) => loopPath(p, o.smooth, scale)).join('')
    nodes += l.loops.reduce((s, p) => s + p.length, 0)
    paths++
    body += `<path fill="${l.color}" fill-rule="evenodd"${o.seams ? ` stroke="${l.color}" stroke-width="0.5" stroke-linejoin="round"` : ''} d="${d}"/>`
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${fmt(w)} ${fmt(h)}">${body}</svg>`
  return { svg, nodes, paths, bytes: svg.length }
}
