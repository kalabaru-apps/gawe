// HMAC-SHA-256/512 via WebCrypto and webhook signature header parsing. Pure apart from crypto.subtle; runs in browser and Node 24.
export type HmacAlg = 'SHA-256' | 'SHA-512'
export type SigScheme = 'plain' | 'prefix' | 'stripe'

const enc = new TextEncoder()
const bytesOf = (v: string | Uint8Array) => (typeof v === 'string' ? enc.encode(v) : v)

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function fromHex(hex: string): Uint8Array | null {
  const h = hex.replace(/\s+/g, '').toLowerCase()
  if (!/^([0-9a-f]{2})*$/.test(h)) return null
  return Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16))
}

/** HMAC over UTF-8 text or raw bytes. The key is used as given; text keys are UTF-8 encoded. */
export async function hmac(alg: HmacAlg, key: string | Uint8Array, data: string | Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', bytesOf(key) as BufferSource, { name: 'HMAC', hash: alg }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, bytesOf(data) as BufferSource))
}

/** Compare without early exit on the first differing byte. Unequal lengths return false at once (length is not secret for webhooks). */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

export interface ParsedSignature {
  scheme: SigScheme
  /** Hex values offered by the sender. Stripe may send several v1 values during secret rotation. */
  candidates: string[]
  timestamp?: string
}

/**
 * Parse a signature header.
 * - stripe: "t=1700000000,v1=abcd..." (signed string is "t.payload")
 * - prefix: "sha256=abcd..." (GitHub style; the prefix is removed before compare)
 * - plain: "abcd..." (bare hex)
 */
export function parseSignatureHeader(header: string, scheme: SigScheme, prefix = ''): ParsedSignature {
  const h = header.trim()
  if (scheme === 'stripe') {
    const parts = h.split(',').map((p) => p.trim())
    const timestamp = parts.find((p) => p.startsWith('t='))?.slice(2)
    const candidates = parts.filter((p) => p.startsWith('v1=')).map((p) => p.slice(3).toLowerCase())
    return { scheme, candidates, timestamp }
  }
  let v = h
  if (scheme === 'prefix' && prefix && v.startsWith(prefix)) v = v.slice(prefix.length)
  return { scheme, candidates: [v.toLowerCase()] }
}

/** Signed string for Stripe-style headers: "<timestamp>.<payload>". */
export function stripeSignedString(timestamp: string, payload: string): string {
  return `${timestamp}.${payload}`
}

export interface VerifyResult {
  ok: boolean
  expectedHex: string
  reason: string
}

export async function verifySignature(opts: {
  alg: HmacAlg
  secret: string
  payload: string
  header: string
  scheme: SigScheme
  prefix?: string
}): Promise<VerifyResult> {
  const parsed = parseSignatureHeader(opts.header, opts.scheme, opts.prefix)
  if (parsed.scheme === 'stripe' && !parsed.timestamp) return { ok: false, expectedHex: '', reason: 'No t= timestamp in the header.' }
  if (parsed.candidates.length === 0 || parsed.candidates.every((c) => c === '')) {
    return { ok: false, expectedHex: '', reason: 'No signature value found in the header.' }
  }
  const signed = parsed.scheme === 'stripe' ? stripeSignedString(parsed.timestamp ?? '', opts.payload) : opts.payload
  const expectedHex = toHex(await hmac(opts.alg, opts.secret, signed))
  const ok = parsed.candidates.some((c) => constantTimeEqual(c, expectedHex))
  return {
    ok,
    expectedHex,
    reason: ok ? 'Signature matches.' : 'Signature does not match. Check the secret, the exact raw body and the algorithm.',
  }
}

// ponytail: Stripe timestamp tolerance (replay window) is not checked. Add a max-age check when a webhook replay test needs it.
