/** Perspective rectification maths and document enhancement on RGBA buffers. DOM-free so node can test it. */

export type Img = { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number }
export type Hooks = { yieldFn?: () => Promise<void>; cancelled?: () => boolean; progress?: (p: number) => void }
export type Pt = [number, number]
/** Corner order: top-left, top-right, bottom-right, bottom-left. */
export type Quad = [Pt, Pt, Pt, Pt]
export type Mat3 = number[]

const CHUNK = 1.5e6

/** Homography H (row-major 3x3, h33 = 1) with H * src[i] = dst[i]. Null when the points are degenerate. */
export function homography(src: Quad, dst: Quad): Mat3 | null {
  const A: number[][] = []
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i]
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u])
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v])
  }
  for (let c = 0; c < 8; c++) {
    let p = c
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r
    if (Math.abs(A[p][c]) < 1e-10) return null
    ;[A[c], A[p]] = [A[p], A[c]]
    for (let r = 0; r < 8; r++) {
      if (r === c) continue
      const f = A[r][c] / A[c][c]
      for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]
    }
  }
  return [...A.map((row, i) => row[8] / row[i]), 1]
}

export function applyH(H: Mat3, x: number, y: number): Pt {
  const w = H[6] * x + H[7] * y + H[8]
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]
}

export function invert3(m: Mat3): Mat3 | null {
  const [a, b, c, d, e, f, g, h, i] = m
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g
  const det = a * A + b * B + c * C
  if (Math.abs(det) < 1e-14) return null
  return [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d].map((v) => v / det)
}

const dist = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1])

/** Natural size of the rectangle: longer of each opposite edge pair. */
export function quadSize(q: Quad): { w: number; h: number } {
  return { w: Math.max(dist(q[0], q[1]), dist(q[3], q[2])), h: Math.max(dist(q[0], q[3]), dist(q[1], q[2])) }
}

export type SizeMode = 'auto' | 'a4' | 'letter' | 'square' | 'custom'

/** Output pixel size. Presets keep the longest natural side; everything is capped to maxSide on the longest side. */
export function outputSize(q: Quad, mode: SizeMode, customRatio = 1, maxSide = 3000): { w: number; h: number } {
  const nat = quadSize(q)
  let w = nat.w, h = nat.h
  if (mode !== 'auto') {
    let r = mode === 'a4' ? 210 / 297 : mode === 'letter' ? 8.5 / 11 : mode === 'square' ? 1 : customRatio
    if ((mode === 'a4' || mode === 'letter') && nat.w > nat.h) r = 1 / r
    const longest = Math.max(nat.w, nat.h)
    if (r >= 1) { w = longest; h = longest / r } else { h = longest; w = longest * r }
  }
  const k = Math.min(1, maxSide / Math.max(w, h, 1))
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }
}

/** Warp the quad (source pixel coordinates) to an ow x oh rectangle, bilinear. Null when cancelled or degenerate. */
export async function warp(src: Img, quad: Quad, ow: number, oh: number, hooks: Hooks = {}): Promise<Img | null> {
  const H = homography([[0, 0], [ow, 0], [ow, oh], [0, oh]], quad)
  if (!H) return null
  const { width: sw, height: sh, data: s } = src
  const out = new Uint8ClampedArray(ow * oh * 4)
  let work = 0
  for (let y = 0; y < oh; y++) {
    for (let x = 0; x < ow; x++) {
      const [px, py] = applyH(H, x + 0.5, y + 0.5)
      const fx = Math.min(sw - 1, Math.max(0, px - 0.5)), fy = Math.min(sh - 1, Math.max(0, py - 0.5))
      const x0 = Math.floor(fx), y0 = Math.floor(fy)
      const x1 = Math.min(sw - 1, x0 + 1), y1 = Math.min(sh - 1, y0 + 1)
      const tx = fx - x0, ty = fy - y0
      const i00 = (y0 * sw + x0) * 4, i10 = (y0 * sw + x1) * 4, i01 = (y1 * sw + x0) * 4, i11 = (y1 * sw + x1) * 4
      const o = (y * ow + x) * 4
      for (let c = 0; c < 4; c++) {
        out[o + c] = (s[i00 + c] * (1 - tx) + s[i10 + c] * tx) * (1 - ty) + (s[i01 + c] * (1 - tx) + s[i11 + c] * tx) * ty
      }
    }
    work += ow
    if (work > CHUNK) {
      work = 0
      hooks.progress?.(y / oh)
      if (hooks.cancelled?.()) return null
      await hooks.yieldFn?.()
      if (hooks.cancelled?.()) return null
    }
  }
  return { data: out, width: ow, height: oh }
}

export function grayOf(img: Img): Float32Array {
  const n = img.width * img.height, g = new Float32Array(n), d = img.data
  for (let i = 0; i < n; i++) g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]
  return g
}

/** Mean over a (2r+1) square, edge-clamped window. Running sums, O(n). */
export function boxBlurGray(src: Float32Array, w: number, h: number, r: number): Float32Array {
  r = Math.max(1, Math.round(r))
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h)
  const cum = new Float64Array(Math.max(w, h) + 1)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) cum[x + 1] = cum[x] + src[y * w + x]
    for (let x = 0; x < w; x++) {
      const a = Math.max(0, x - r), b = Math.min(w, x + r + 1)
      tmp[y * w + x] = (cum[b] - cum[a]) / (b - a)
    }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) cum[y + 1] = cum[y] + tmp[y * w + x]
    for (let y = 0; y < h; y++) {
      const a = Math.max(0, y - r), b = Math.min(h, y + r + 1)
      out[y * w + x] = (cum[b] - cum[a]) / (b - a)
    }
  }
  return out
}

/** Whiteboard: divide each pixel by a heavily blurred copy of its brightness, so uneven light becomes flat white. In place. */
export function flattenIllumination(img: Img): void {
  const { width: w, height: h, data: d } = img
  const bg = boxBlurGray(grayOf(img), w, h, Math.max(w, h) / 12)
  for (let i = 0; i < w * h; i++) {
    const k = 248 / Math.max(24, bg[i])
    d[i * 4] *= k; d[i * 4 + 1] *= k; d[i * 4 + 2] *= k
  }
}

/** B&W scan: a pixel is ink when it is clearly darker than its neighbourhood mean. In place. */
export function adaptiveThreshold(img: Img): void {
  const { width: w, height: h, data: d } = img
  const g = grayOf(img)
  const mean = boxBlurGray(g, w, h, Math.max(8, Math.max(w, h) / 24))
  for (let i = 0; i < w * h; i++) {
    const v = g[i] < mean[i] - 12 ? 0 : 255
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v
    d[i * 4 + 3] = 255
  }
}

/** Linear contrast around mid grey. pct 0 = unchanged. In place. */
export function contrastBoost(img: Img, pct: number): void {
  if (pct === 0) return
  const k = 1 + pct / 100, d = img.data
  for (let i = 0; i < d.length; i += 4) {
    d[i] = (d[i] - 128) * k + 128; d[i + 1] = (d[i + 1] - 128) * k + 128; d[i + 2] = (d[i + 2] - 128) * k + 128
  }
}

/** 3x3 sharpen. In place. */
export function sharpen3(img: Img): void {
  const { width: w, height: h, data: d } = img
  const s = new Uint8ClampedArray(d)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4
    const l = (y * w + Math.max(0, x - 1)) * 4, r = (y * w + Math.min(w - 1, x + 1)) * 4
    const u = (Math.max(0, y - 1) * w + x) * 4, b = (Math.min(h - 1, y + 1) * w + x) * 4
    for (let c = 0; c < 3; c++) d[o + c] = 5 * s[o + c] - s[l + c] - s[r + c] - s[u + c] - s[b + c]
  }
}

export type Enhance = 'original' | 'whiteboard' | 'bw'

export function enhance(img: Img, mode: Enhance, contrast: number, sharp: boolean): void {
  if (mode === 'whiteboard') flattenIllumination(img)
  else if (mode === 'bw') adaptiveThreshold(img)
  contrastBoost(img, contrast)
  if (sharp) sharpen3(img)
}

const polyArea = (q: Quad) => {
  let a = 0
  for (let i = 0; i < 4; i++) { const p = q[i], n = q[(i + 1) % 4]; a += p[0] * n[1] - n[0] * p[1] }
  return Math.abs(a) / 2
}

function otsu(g: Float32Array): number {
  const hist = new Float64Array(256)
  for (const v of g) hist[Math.min(255, Math.max(0, Math.round(v)))]++
  const total = g.length
  let sumAll = 0
  for (let i = 0; i < 256; i++) sumAll += i * hist[i]
  let wB = 0, sumB = 0, best = 0, t = 128
  for (let i = 0; i < 256; i++) {
    wB += hist[i]
    if (!wB) continue
    const wF = total - wB
    if (!wF) break
    sumB += i * hist[i]
    const mB = sumB / wB, mF = (sumAll - sumB) / wF
    const between = wB * wF * (mB - mF) ** 2
    if (between > best) { best = between; t = i }
  }
  return t
}

function bestQuad(mask: Uint8Array, w: number, h: number): Quad | null {
  const seen = new Uint8Array(w * h)
  const stack: number[] = []
  let bestArea = 0, bq: Quad | null = null
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || seen[s]) continue
    let area = 0, tl = Infinity, br = -Infinity, tr = -Infinity, bl = Infinity
    let pTL = s, pBR = s, pTR = s, pBL = s
    stack.push(s); seen[s] = 1
    while (stack.length) {
      const p = stack.pop()!
      const x = p % w, y = (p - x) / w
      area++
      const a = x + y, b = x - y
      if (a < tl) { tl = a; pTL = p }
      if (a > br) { br = a; pBR = p }
      if (b > tr) { tr = b; pTR = p }
      if (b < bl) { bl = b; pBL = p }
      if (x > 0 && mask[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; stack.push(p - 1) }
      if (x < w - 1 && mask[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; stack.push(p + 1) }
      if (y > 0 && mask[p - w] && !seen[p - w]) { seen[p - w] = 1; stack.push(p - w) }
      if (y < h - 1 && mask[p + w] && !seen[p + w]) { seen[p + w] = 1; stack.push(p + w) }
    }
    if (area > bestArea) {
      bestArea = area
      const pt = (p: number): Pt => [((p % w) + 0.5) / w, (Math.floor(p / w) + 0.5) / h]
      bq = [pt(pTL), pt(pTR), pt(pBR), pt(pBL)]
    }
  }
  if (!bq || bestArea < 0.12 * w * h || bestArea > 0.97 * w * h) return null
  return polyArea(bq) >= 0.12 ? bq : null
}

/**
 * Best-effort document finder: Otsu threshold, biggest bright (then dark) blob, its four extreme corners.
 * Works on a small copy (<= ~400 px). Returns corners normalised to 0..1, or null when nothing plausible is found.
 */
export function detectQuad(img: Img): Quad | null {
  const { width: w, height: h } = img
  const g = boxBlurGray(grayOf(img), w, h, 1)
  const t = otsu(g)
  for (const bright of [true, false]) {
    const mask = new Uint8Array(w * h)
    for (let i = 0; i < w * h; i++) mask[i] = (g[i] > t) === bright ? 1 : 0
    const q = bestQuad(mask, w, h)
    if (q) return q
  }
  return null
}

export const insetQuad = (f = 0.08): Quad => [[f, f], [1 - f, f], [1 - f, 1 - f], [f, 1 - f]]
