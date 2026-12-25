/**
 * LSB steganography on RGBA pixels (red, green, blue low bit; alpha untouched).
 * Layout: "GSTG" | flags u8 (bit0 = encrypted) | length u32 | crc32 u32 | payload.
 * Payload (before encryption) = kind u8 (0 text, 1 file) | nameLen u16 | name utf8 | data.
 * Encrypted payload = salt16 | iv12 | AES-GCM ciphertext. Not secure against steganalysis.
 */

export const HEADER = 13
export type StegoCode = 'too-big' | 'no-message' | 'password-needed' | 'wrong-password' | 'corrupt' | 'transparent'
export class StegoError extends Error {
  code: StegoCode
  constructor(code: StegoCode, msg: string) { super(msg); this.code = code }
}

/** Payload bytes that fit in a w x h image (header excluded). Encryption adds 44 bytes (salt, iv, tag). */
export const capacity = (w: number, h: number) => Math.max(0, Math.floor((w * h * 3) / 8) - HEADER)

let table: Uint32Array | null = null
export function crc32(d: Uint8Array): number {
  if (!table) { table = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0 } }
  let c = 0xffffffff
  for (let i = 0; i < d.length; i++) c = table[(c ^ d[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function writeBits(px: Uint8ClampedArray, bytes: Uint8Array, bitStart: number) {
  let bit = bitStart
  for (const byte of bytes) for (let i = 7; i >= 0; i--, bit++) {
    const ch = Math.floor(bit / 3), idx = ch * 4 + (bit % 3)
    px[idx] = (px[idx] & 0xfe) | ((byte >> i) & 1)
  }
}
function readBits(px: Uint8ClampedArray, nBytes: number, bitStart: number): Uint8Array {
  const out = new Uint8Array(nBytes)
  let bit = bitStart
  for (let n = 0; n < nBytes; n++) { let v = 0; for (let i = 0; i < 8; i++, bit++) v = (v << 1) | (px[Math.floor(bit / 3) * 4 + (bit % 3)] & 1); out[n] = v }
  return out
}

const subtle = () => globalThis.crypto.subtle
async function key(password: string, salt: Uint8Array) {
  const base = await subtle().importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
  return subtle().deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: 200_000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export function pack(kind: 0 | 1, name: string, data: Uint8Array): Uint8Array {
  const nb = new TextEncoder().encode(name).slice(0, 255)
  const out = new Uint8Array(3 + nb.length + data.length)
  out[0] = kind; out[1] = 0; out[2] = nb.length
  out.set(nb, 3); out.set(data, 3 + nb.length)
  return out
}
export function unpack(b: Uint8Array): { kind: 0 | 1; name: string; data: Uint8Array } {
  if (b.length < 3 || (b[0] !== 0 && b[0] !== 1)) throw new StegoError('corrupt', 'Hidden data is damaged.')
  const nl = b[2]
  if (3 + nl > b.length) throw new StegoError('corrupt', 'Hidden data is damaged.')
  return { kind: b[0] as 0 | 1, name: new TextDecoder().decode(b.subarray(3, 3 + nl)), data: b.slice(3 + nl) }
}

export const encryptedSize = (n: number) => n + 16 + 12 + 16

/** Returns a new pixel array with the message embedded. Pixels must be fully opaque (flatten first), else the colour bits would be altered by the browser. */
export async function embed(rgba: Uint8ClampedArray, w: number, h: number, kind: 0 | 1, name: string, data: Uint8Array, password = ''): Promise<Uint8ClampedArray> {
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] !== 255) throw new StegoError('transparent', 'Image has transparent pixels. Flatten it onto a solid colour first.')
  let payload = pack(kind, name, data)
  if (password) {
    const salt = globalThis.crypto.getRandomValues(new Uint8Array(16)), iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
    const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, await key(password, salt), payload as BufferSource))
    payload = new Uint8Array(28 + ct.length); payload.set(salt); payload.set(iv, 16); payload.set(ct, 28)
  }
  if (payload.length > capacity(w, h)) throw new StegoError('too-big', `Message is ${payload.length} bytes but this image holds ${capacity(w, h)}.`)
  const head = new Uint8Array(HEADER)
  head.set([0x47, 0x53, 0x54, 0x47, password ? 1 : 0])
  const dv = new DataView(head.buffer)
  dv.setUint32(5, payload.length); dv.setUint32(9, crc32(payload))
  const out = new Uint8ClampedArray(rgba)
  writeBits(out, head, 0)
  writeBits(out, payload, HEADER * 8)
  return out
}

export function hasMessage(rgba: Uint8ClampedArray): { found: boolean; encrypted: boolean } {
  if (rgba.length < HEADER * 8 * 4 / 3) return { found: false, encrypted: false }
  const h = readBits(rgba, 5, 0)
  return { found: h[0] === 0x47 && h[1] === 0x53 && h[2] === 0x54 && h[3] === 0x47, encrypted: (h[4] & 1) === 1 }
}

export async function extract(rgba: Uint8ClampedArray, w: number, h: number, password = ''): Promise<{ kind: 0 | 1; name: string; data: Uint8Array }> {
  const st = hasMessage(rgba)
  if (!st.found) throw new StegoError('no-message', 'No hidden message found in this image.')
  const head = readBits(rgba, HEADER, 0)
  const dv = new DataView(head.buffer)
  const len = dv.getUint32(5)
  if (len > capacity(w, h)) throw new StegoError('corrupt', 'Hidden data is damaged (length does not fit the image).')
  const payload = readBits(rgba, len, HEADER * 8)
  if (crc32(payload) !== dv.getUint32(9)) throw new StegoError('corrupt', 'Hidden data is damaged. The image was probably resized or recompressed.')
  if (!st.encrypted) return unpack(payload)
  if (!password) throw new StegoError('password-needed', 'This message is encrypted. Enter the password.')
  try {
    const pt = await subtle().decrypt({ name: 'AES-GCM', iv: payload.slice(16, 28) as BufferSource }, await key(password, payload.slice(0, 16)), payload.slice(28) as BufferSource)
    return unpack(new Uint8Array(pt))
  } catch (e) {
    if (e instanceof StegoError) throw e
    throw new StegoError('wrong-password', 'Wrong password, or the data is damaged.')
  }
}
