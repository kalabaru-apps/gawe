/** Hand-rolled GIF89a encoder: fixed 256-colour palette, LZW, Netscape loop. DOM-free. */

// ponytail: fixed 216 web-safe cube + 40 greys, no dithering; add median-cut when photos matter.
const GREYS: number[] = (() => {
  const cube = new Set([0, 51, 102, 153, 204, 255])
  const out: number[] = []
  for (let i = 1; out.length < 40 && i < 256; i++) {
    const v = Math.round((i * 255) / 41)
    if (!cube.has(v) && !out.includes(v)) out.push(v)
  }
  for (let v = 1; out.length < 40; v++) if (!cube.has(v) && !out.includes(v)) out.push(v)
  return out.sort((a, b) => a - b)
})()

/** 768-byte RGB palette: indices 0..215 are the 6x6x6 cube, 216..255 greys. */
export const PALETTE: Uint8Array = (() => {
  const p = new Uint8Array(768)
  let i = 0
  for (let r = 0; r < 6; r++) for (let g = 0; g < 6; g++) for (let b = 0; b < 6; b++) { p[i++] = r * 51; p[i++] = g * 51; p[i++] = b * 51 }
  for (const v of GREYS) { p[i++] = v; p[i++] = v; p[i++] = v }
  return p
})()

/** Nearest palette index for one colour. Exact palette colours map to themselves. */
export function nearestIndex(r: number, g: number, b: number): number {
  const cr = Math.round(r / 51)
  const cg = Math.round(g / 51)
  const cb = Math.round(b / 51)
  const ci = cr * 36 + cg * 6 + cb
  const dc = (r - cr * 51) ** 2 + (g - cg * 51) ** 2 + (b - cb * 51) ** 2
  if (dc === 0) return ci
  // nearest grey by luma-ish average
  const avg = (r + g + b) / 3
  let bi = 0
  let bd = Infinity
  for (let k = 0; k < GREYS.length; k++) {
    const d = Math.abs(GREYS[k] - avg)
    if (d < bd) { bd = d; bi = k }
  }
  const v = GREYS[bi]
  const dg = (r - v) ** 2 + (g - v) ** 2 + (b - v) ** 2
  return dg < dc ? 216 + bi : ci
}

export function quantize(rgba: Uint8ClampedArray | Uint8Array, count: number): Uint8Array {
  const out = new Uint8Array(count)
  let last = -1
  let lastIdx = 0
  for (let i = 0; i < count; i++) {
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2]
    const key = (r << 16) | (g << 8) | b
    if (key !== last) { last = key; lastIdx = nearestIndex(r, g, b) }
    out[i] = lastIdx
  }
  return out
}

class BitWriter {
  bytes: number[] = []
  private cur = 0
  private shift = 0
  write(code: number, size: number) {
    this.cur |= code << this.shift
    this.shift += size
    while (this.shift >= 8) { this.bytes.push(this.cur & 255); this.cur >>>= 8; this.shift -= 8 }
  }
  flush() { if (this.shift > 0) this.bytes.push(this.cur & 255); this.cur = 0; this.shift = 0 }
}

/** GIF-flavoured LZW (min code size 8). Returns raw code bytes (no sub-blocking). */
export function lzwEncode(indices: Uint8Array, minSize = 8): Uint8Array {
  const clear = 1 << minSize
  const eoi = clear + 1
  const w = new BitWriter()
  let size = minSize + 1
  let next = eoi + 1
  let table = new Map<number, number>()
  w.write(clear, size)
  if (indices.length === 0) { w.write(eoi, size); w.flush(); return Uint8Array.from(w.bytes) }
  let prefix = indices[0]
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i]
    const key = (prefix << 8) | k
    const hit = table.get(key)
    if (hit !== undefined) { prefix = hit; continue }
    w.write(prefix, size)
    if (next === 4096) {
      w.write(clear, size)
      next = eoi + 1
      size = minSize + 1
      table = new Map()
    } else {
      if (next >= 1 << size) size++
      table.set(key, next++)
    }
    prefix = k
  }
  w.write(prefix, size)
  if (next < 4096 && next >= 1 << size) size++
  w.write(eoi, size)
  w.flush()
  return Uint8Array.from(w.bytes)
}

/** Decoder, used by the self-check and handy for debugging. */
export function lzwDecode(data: Uint8Array, count: number, minSize = 8): Uint8Array {
  const clear = 1 << minSize
  const eoi = clear + 1
  const out = new Uint8Array(count)
  let o = 0
  let size = minSize + 1
  let next = eoi + 1
  const prefix = new Int32Array(4096)
  const suffix = new Uint8Array(4096)
  const stack = new Uint8Array(4097)
  let prev = -1
  let bitBuf = 0
  let bits = 0
  let p = 0
  const first = (c: number) => { while (c >= clear + 2) c = prefix[c]; return c }
  while (o < count) {
    while (bits < size && p < data.length) { bitBuf |= data[p++] << bits; bits += 8 }
    if (bits < size) break
    const code = bitBuf & ((1 << size) - 1)
    bitBuf >>>= size
    bits -= size
    if (code === clear) { size = minSize + 1; next = eoi + 1; prev = -1; continue }
    if (code === eoi) break
    let c = code
    let sp = 0
    if (prev === -1) { out[o++] = code; prev = code; continue }
    if (code >= next) { stack[sp++] = first(prev); c = prev }
    while (c >= clear + 2) { stack[sp++] = suffix[c]; c = prefix[c] }
    stack[sp++] = c
    const f = c
    while (sp > 0 && o < count) out[o++] = stack[--sp]
    if (next < 4096) {
      prefix[next] = prev
      suffix[next] = f
      next++
      if (next === 1 << size && size < 12) size++
    }
    prev = code
  }
  return out
}

export interface GifFrame { indices: Uint8Array; delayCs: number }

export function encodeGif(width: number, height: number, frames: GifFrame[], loop = 0): Uint8Array {
  const b: number[] = []
  const u16 = (v: number) => b.push(v & 255, (v >> 8) & 255)
  for (const ch of 'GIF89a') b.push(ch.charCodeAt(0))
  u16(width); u16(height)
  b.push(0xf7, 0, 0)
  for (let i = 0; i < 768; i++) b.push(PALETTE[i])
  b.push(0x21, 0xff, 11)
  for (const ch of 'NETSCAPE2.0') b.push(ch.charCodeAt(0))
  b.push(3, 1); u16(loop); b.push(0)
  for (const f of frames) {
    b.push(0x21, 0xf9, 4, 0x04); u16(Math.max(2, Math.round(f.delayCs))); b.push(0, 0)
    b.push(0x2c); u16(0); u16(0); u16(width); u16(height); b.push(0)
    b.push(8)
    const lz = lzwEncode(f.indices)
    for (let i = 0; i < lz.length; i += 255) {
      const n = Math.min(255, lz.length - i)
      b.push(n)
      for (let k = 0; k < n; k++) b.push(lz[i + k])
    }
    b.push(0)
  }
  b.push(0x3b)
  return Uint8Array.from(b)
}
