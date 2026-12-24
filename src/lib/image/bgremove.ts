/** Pure mask maths for the background remover. Masks are Uint8Array(w*h): 255 keep, 0 remove. Pixel data is RGBA. */

export type Method = 'auto' | 'key' | 'wand'
export type RGB = [number, number, number]
export interface BgParams {
  method: Method
  tol: number // 0..100
  soft: number // 0..100, colour-key edge softness
  key: RGB | null
  wand: [number, number][]
  feather: number // 0..10 px
  grow: number // -5..5 px
}

const thrOf = (tol: number) => tol * 2.5 // RGB distance, max 250

/** Most common colour along the image border (4-bit buckets, averaged). */
export function dominantBorderColor(d: Uint8ClampedArray, w: number, h: number): RGB {
  const m = new Map<number, { n: number; r: number; g: number; b: number }>()
  const add = (x: number, y: number) => {
    const i = (y * w + x) * 4
    const k = ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4)
    const e = m.get(k) ?? { n: 0, r: 0, g: 0, b: 0 }
    e.n++; e.r += d[i]; e.g += d[i + 1]; e.b += d[i + 2]
    m.set(k, e)
  }
  const step = Math.max(1, Math.floor(Math.max(w, h) / 400))
  for (let x = 0; x < w; x += step) { add(x, 0); add(x, h - 1) }
  for (let y = 0; y < h; y += step) { add(0, y); add(w - 1, y) }
  let best = { n: 0, r: 0, g: 0, b: 0 }
  m.forEach((e) => { if (e.n > best.n) best = e })
  return best.n ? [Math.round(best.r / best.n), Math.round(best.g / best.n), Math.round(best.b / best.n)] : [255, 255, 255]
}

/** Connected pixels (4-way) within `thr` of `ref`, grown from seed pixel indexes. 1 = in region. */
export function floodRegion(d: Uint8ClampedArray, w: number, h: number, seeds: number[], ref: RGB, thr: number): Uint8Array {
  const region = new Uint8Array(w * h), stack = new Int32Array(w * h), t2 = thr * thr
  let sp = 0
  const ok = (p: number) => {
    const i = p * 4, dr = d[i] - ref[0], dg = d[i + 1] - ref[1], db = d[i + 2] - ref[2]
    return dr * dr + dg * dg + db * db <= t2
  }
  for (const s of seeds) if (!region[s] && ok(s)) { region[s] = 1; stack[sp++] = s }
  while (sp) {
    const p = stack[--sp], x = p % w
    if (x > 0 && !region[p - 1] && ok(p - 1)) { region[p - 1] = 1; stack[sp++] = p - 1 }
    if (x < w - 1 && !region[p + 1] && ok(p + 1)) { region[p + 1] = 1; stack[sp++] = p + 1 }
    if (p >= w && !region[p - w] && ok(p - w)) { region[p - w] = 1; stack[sp++] = p - w }
    if (p < w * h - w && !region[p + w] && ok(p + w)) { region[p + w] = 1; stack[sp++] = p + w }
  }
  return region
}

/** Chroma-key alpha: 0 inside tolerance, ramps to 255 across the softness band. */
export function chromaAlpha(d: Uint8ClampedArray, w: number, h: number, key: RGB, tol: number, soft: number): Uint8Array {
  const out = new Uint8Array(w * h), thr = thrOf(tol), band = thrOf(soft)
  for (let p = 0; p < w * h; p++) {
    const i = p * 4, dist = Math.hypot(d[i] - key[0], d[i + 1] - key[1], d[i + 2] - key[2])
    out[p] = dist <= thr ? 0 : band <= 0 ? 255 : Math.min(255, Math.round(((dist - thr) / band) * 255))
  }
  return out
}

/** Grow (r > 0, square window) or shrink (r < 0) the kept area. */
export function morph(m: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const rad = Math.abs(r)
  if (!rad) return m
  const grow = r > 0
  const pass = (src: Uint8Array, horiz: boolean) => {
    const out = new Uint8Array(src.length), n = horiz ? w : h, lines = horiz ? h : w
    for (let l = 0; l < lines; l++) for (let i = 0; i < n; i++) {
      let v = grow ? 0 : 255
      for (let k = Math.max(0, i - rad); k <= Math.min(n - 1, i + rad); k++) {
        const s = src[horiz ? l * w + k : k * w + l]
        v = grow ? Math.max(v, s) : Math.min(v, s)
      }
      out[horiz ? l * w + i : i * w + l] = v
    }
    return out
  }
  return pass(pass(m, true), false)
}

function blur1(src: Uint8Array, w: number, h: number, r: number, horiz: boolean) {
  const out = new Uint8Array(src.length), n = horiz ? w : h, lines = horiz ? h : w, pre = new Int32Array(n + 1)
  for (let l = 0; l < lines; l++) {
    for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + src[horiz ? l * w + i : i * w + l]
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - r), b = Math.min(n - 1, i + r)
      out[horiz ? l * w + i : i * w + l] = Math.round((pre[b + 1] - pre[a]) / (b - a + 1))
    }
  }
  return out
}

/** Soften the mask edge: two box-blur passes, about a gaussian of radius r. */
export function feather(m: Uint8Array, w: number, h: number, r: number): Uint8Array {
  if (r <= 0) return m
  let o = m
  for (let i = 0; i < 2; i++) o = blur1(blur1(o, w, h, r, true), w, h, r, false)
  return o
}

/** Mask from the detection method alone (no brush, no refine). */
export function autoMask(d: Uint8ClampedArray, w: number, h: number, p: BgParams): Uint8Array {
  if (p.method === 'key') return chromaAlpha(d, w, h, p.key ?? dominantBorderColor(d, w, h), p.tol, p.soft)
  const m = new Uint8Array(w * h).fill(255), thr = thrOf(p.tol)
  const remove = (r: Uint8Array) => { for (let i = 0; i < r.length; i++) if (r[i]) m[i] = 0 }
  if (p.method === 'auto') {
    const seeds: number[] = []
    for (let x = 0; x < w; x++) seeds.push(x, (h - 1) * w + x)
    for (let y = 0; y < h; y++) seeds.push(y * w, y * w + w - 1)
    remove(floodRegion(d, w, h, seeds, dominantBorderColor(d, w, h), thr))
  } else {
    for (const [x, y] of p.wand) {
      const idx = y * w + x, i = idx * 4
      remove(floodRegion(d, w, h, [idx], [d[i], d[i + 1], d[i + 2]], thr))
    }
  }
  return m
}

/** Apply the brush layer (0 none, 1 force keep, 2 force erase), then shrink/grow and feather. Returns the final alpha. */
export function combine(auto: Uint8Array, brush: Uint8Array | null, w: number, h: number, p: Pick<BgParams, 'grow' | 'feather'>): Uint8Array {
  const m = auto.slice()
  if (brush) for (let i = 0; i < m.length; i++) { if (brush[i] === 1) m[i] = 255; else if (brush[i] === 2) m[i] = 0 }
  return feather(morph(m, w, h, p.grow), w, h, p.feather)
}

export const finalAlpha = (d: Uint8ClampedArray, w: number, h: number, p: BgParams, brush: Uint8Array | null) =>
  combine(autoMask(d, w, h, p), brush, w, h, p)
