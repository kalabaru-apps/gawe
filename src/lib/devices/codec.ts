// Pure: pack and unpack a pairing code (one SDP offer or answer) as base64url text.
// Layout: [version byte][UTF-8 JSON {k, s}]. Version 1 = raw, 2 = deflate-raw.

export type SignalKind = 'offer' | 'answer'
export interface Signal { kind: SignalKind; sdp: string }

const RAW = 1
const DEFLATED = 2
const MAX_TEXT = 200_000
const MAX_PAYLOAD = 1_000_000

export function canCompress(): boolean {
  return typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined'
}

type Transformer = { readable: ReadableStream<Uint8Array>; writable: WritableStream<BufferSource> }

async function transform(input: Uint8Array, t: Transformer, limit: number): Promise<Uint8Array> {
  const reader = new Blob([input as BlobPart]).stream().pipeThrough(t).getReader()
  const parts: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > limit) { await reader.cancel(); throw new Error('Link code expands too large') }
    parts.push(value)
  }
  const out = new Uint8Array(total)
  let o = 0
  for (const p of parts) { out.set(p, o); o += p.byteLength }
  return out
}

function toB64Url(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromB64Url(text: string): Uint8Array {
  const b = atob(text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '='))
  const out = new Uint8Array(b.length)
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i)
  return out
}

/** Compresses when the browser has CompressionStream and the result is smaller; otherwise raw. */
export async function encodeSignal(sig: Signal, compress = true): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify({ k: sig.kind, s: sig.sdp }))
  let bytes = new Uint8Array(json.length + 1)
  bytes[0] = RAW
  bytes.set(json, 1)
  if (compress && canCompress()) {
    const z = await transform(json, new CompressionStream('deflate-raw'), MAX_PAYLOAD)
    if (z.length + 1 < bytes.length) {
      bytes = new Uint8Array(z.length + 1)
      bytes[0] = DEFLATED
      bytes.set(z, 1)
    }
  }
  return toB64Url(bytes)
}

export async function decodeSignal(text: string): Promise<Signal> {
  const clean = text.replace(/\s+/g, '')
  if (!clean || clean.length > MAX_TEXT || !/^[A-Za-z0-9_-]+$/.test(clean)) throw new Error('Not a valid link code')
  let bytes: Uint8Array
  try { bytes = fromB64Url(clean) } catch { throw new Error('Not a valid link code') }
  const body = bytes.subarray(1)
  let json: Uint8Array
  if (bytes[0] === RAW) json = body
  else if (bytes[0] === DEFLATED) {
    if (!canCompress()) throw new Error('This browser cannot read this compressed code')
    json = await transform(body, new DecompressionStream('deflate-raw'), MAX_PAYLOAD)
  } else throw new Error('Unknown link code version')
  let obj: Record<string, unknown>
  try { obj = JSON.parse(new TextDecoder().decode(json)) as Record<string, unknown> } catch { throw new Error('Not a valid link code') }
  const kind = obj?.k
  const sdp = obj?.s
  if ((kind !== 'offer' && kind !== 'answer') || typeof sdp !== 'string' || !sdp.startsWith('v=0') || !sdp.includes('a=fingerprint:')) {
    throw new Error('Not a valid link code')
  }
  return { kind, sdp }
}
