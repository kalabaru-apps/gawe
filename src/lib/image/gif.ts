// GIF89a encoder: median-cut palette, LZW, no dependencies. Pure, no DOM, runs in Node for the check.

export type Rgb = [number, number, number]

export interface GifFrame {
  /** one palette index per pixel, length = width * height */
  index: Uint8Array
  delayMs: number
}

/** Longest side capped at max, never upscaled. */
export function gifSize(w: number, h: number, max = 800): { w: number; h: number } {
  const W = Math.max(1, Math.round(w))
  const H = Math.max(1, Math.round(h))
  const s = Math.min(1, max / Math.max(W, H))
  return { w: Math.max(1, Math.round(W * s)), h: Math.max(1, Math.round(H * s)) }
}

const key = (r: number, g: number, b: number) => (r << 16) | (g << 8) | b

/** Colour counts over all frames. Alpha is ignored: composite onto a background first. */
export function countColors(frames: Uint8ClampedArray[]): Map<number, number> {
  const counts = new Map<number, number>()
  for (const px of frames) {
    for (let i = 0; i < px.length; i += 4) {
      const k = key(px[i], px[i + 1], px[i + 2])
      counts.set(k, (counts.get(k) ?? 0) + 1)
    }
  }
  return counts
}

interface Item { c: Rgb; n: number }

const range = (box: Item[], ch: number) => {
  let lo = 255, hi = 0
  for (const x of box) { lo = Math.min(lo, x.c[ch]); hi = Math.max(hi, x.c[ch]) }
  return hi - lo
}

/** Median cut: repeatedly split the widest-range box at its weighted median. Returns up to max colours. */
export function medianCut(counts: Map<number, number>, max = 256): Rgb[] {
  const cap = Math.min(256, Math.max(2, Math.floor(max)))
  const items: Item[] = [...counts].map(([k, n]) => ({ n, c: [k >> 16, (k >> 8) & 255, k & 255] as Rgb }))
  if (items.length === 0) return [[0, 0, 0]]
  if (items.length <= cap) return items.map((x) => x.c)
  const boxes: Item[][] = [items]
  while (boxes.length < cap) {
    let bi = -1, best = -1
    boxes.forEach((b, i) => {
      if (b.length < 2) return
      const r = Math.max(range(b, 0), range(b, 1), range(b, 2))
      if (r > best) { best = r; bi = i }
    })
    if (bi < 0) break
    const [box] = boxes.splice(bi, 1)
    const ch = [0, 1, 2].sort((a, b) => range(box, b) - range(box, a))[0]
    box.sort((a, b) => a.c[ch] - b.c[ch])
    const total = box.reduce((s, x) => s + x.n, 0)
    let acc = 0, cut = 1
    for (let i = 0; i < box.length - 1; i++) {
      acc += box[i].n
      if (acc * 2 >= total) { cut = i + 1; break }
    }
    boxes.push(box.slice(0, cut), box.slice(cut))
  }
  return boxes.map((b) => {
    const n = b.reduce((s, x) => s + x.n, 0)
    const avg = [0, 1, 2].map((ch) => Math.round(b.reduce((s, x) => s + x.c[ch] * x.n, 0) / n)) as Rgb
    return avg
  })
}

function nearest(palette: Rgb[], r: number, g: number, b: number): number {
  let best = 0, bd = Infinity
  for (let i = 0; i < palette.length; i++) {
    const p = palette[i]
    const d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2
    if (d < bd) { bd = d; best = i }
  }
  return best
}

/** Map RGBA pixels to palette indexes (alpha ignored). */
export function indexFrame(rgba: Uint8ClampedArray, palette: Rgb[]): Uint8Array {
  const out = new Uint8Array(rgba.length / 4)
  const cache = new Map<number, number>()
  for (let p = 0, i = 0; i < rgba.length; i += 4, p++) {
    const k = key(rgba[i], rgba[i + 1], rgba[i + 2])
    let idx = cache.get(k)
    if (idx === undefined) { idx = nearest(palette, rgba[i], rgba[i + 1], rgba[i + 2]); cache.set(k, idx) }
    out[p] = idx
  }
  return out
}

/** GIF LZW. Code width grows with the table; table full -> clear code. */
function lzw(index: Uint8Array, m: number): number[] {
  const clear = 1 << m, eoi = clear + 1, base = eoi + 1
  const out: number[] = []
  const dict = new Map<number, number>()
  let buf = 0, nbits = 0, next = base
  const width = () => { let c = m + 1; while (c < 12 && (1 << c) < next) c++; return c }
  const emit = (code: number) => {
    buf |= code << nbits
    nbits += width()
    while (nbits >= 8) { out.push(buf & 255); buf >>>= 8; nbits -= 8 }
  }
  emit(clear)
  let prefix = index[0]
  for (let i = 1; i < index.length; i++) {
    const k = index[i]
    const kk = prefix * 256 + k
    const found = dict.get(kk)
    if (found !== undefined) { prefix = found; continue }
    emit(prefix)
    dict.set(kk, next++)
    if (next === 4096) { emit(clear); dict.clear(); next = base }
    prefix = k
  }
  emit(prefix)
  next++ // decoder adds one entry after the last data code; keep widths in step
  emit(eoi)
  if (nbits > 0) out.push(buf & 255)
  return out
}

/**
 * Encode frames into a looping GIF. palette: up to 256 colours, padded to a power of two.
 * loop 0 = forever. Delay is stored in 1/100 s; 20 ms minimum (browsers treat shorter as 100 ms).
 * ponytail: one global palette for all frames, no per-frame local tables; add local tables when colour drift shows.
 */
export function encodeGif(w: number, h: number, palette: Rgb[], frames: GifFrame[], loop = 0): Uint8Array {
  if (frames.length === 0) throw new Error('No frames to encode.')
  if (!(w >= 1 && h >= 1 && w <= 65535 && h <= 65535)) throw new Error('GIF size must be 1 to 65535 px per side.')
  const bits = Math.max(1, Math.ceil(Math.log2(Math.max(2, palette.length))))
  const size = 1 << bits
  const minCode = Math.max(2, bits)
  const b: number[] = []
  const u16 = (v: number) => b.push(v & 255, (v >> 8) & 255)
  for (const ch of 'GIF89a') b.push(ch.charCodeAt(0))
  u16(w); u16(h)
  b.push(0x80 | ((bits - 1) << 4) | (bits - 1), 0, 0) // global table, colour resolution, background 0, aspect 0
  for (let i = 0; i < size; i++) {
    const c = palette[i] ?? [0, 0, 0]
    b.push(c[0], c[1], c[2])
  }
  // NETSCAPE2.0 loop extension
  b.push(0x21, 0xff, 11, ...Array.from('NETSCAPE2.0', (c) => c.charCodeAt(0)), 3, 1)
  u16(loop); b.push(0)
  for (const f of frames) {
    if (f.index.length !== w * h) throw new Error('Frame size does not match GIF size.')
    const cs = Math.min(65535, Math.max(2, Math.round(f.delayMs / 10)))
    b.push(0x21, 0xf9, 4, 0x04) // graphic control: keep frame, no transparency
    u16(cs); b.push(0, 0)
    b.push(0x2c); u16(0); u16(0); u16(w); u16(h); b.push(0) // image descriptor, no local table
    b.push(minCode)
    const data = lzw(f.index, minCode)
    for (let o = 0; o < data.length; o += 255) {
      const chunk = data.slice(o, o + 255)
      b.push(chunk.length, ...chunk)
    }
    b.push(0)
  }
  b.push(0x3b)
  return Uint8Array.from(b)
}
