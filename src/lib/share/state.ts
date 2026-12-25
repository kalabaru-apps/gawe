// Pure share-link codec: JSON -> UTF-8 -> base64url. No DOM, no React, no btoa.

export const MAX_SHARE_LENGTH = 4000

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

export type EncodeResult = { ok: true; value: string } | { ok: false; reason: 'too-large' | 'invalid' }

function bytesToBase64Url(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const rest = bytes.length - i
    const b = rest > 1 ? bytes[i + 1] : 0
    const c = rest > 2 ? bytes[i + 2] : 0
    const n = (bytes[i] << 16) | (b << 8) | c
    out += ALPHABET[(n >> 18) & 63] + ALPHABET[(n >> 12) & 63]
    if (rest > 1) out += ALPHABET[(n >> 6) & 63]
    if (rest > 2) out += ALPHABET[n & 63]
  }
  return out
}

function base64UrlToBytes(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) return null
  const bytes = new Uint8Array(Math.floor((s.length * 3) / 4))
  let buf = 0
  let bits = 0
  let o = 0
  for (const ch of s) {
    buf = ((buf << 6) | ALPHABET.indexOf(ch)) & 0xffff
    bits += 6
    if (bits >= 8) {
      bits -= 8
      bytes[o++] = (buf >> bits) & 255
    }
  }
  return bytes
}

export function encodeState(obj: Record<string, unknown>): EncodeResult {
  let json: string | undefined
  try {
    json = JSON.stringify(obj)
  } catch {
    return { ok: false, reason: 'invalid' }
  }
  if (json === undefined) return { ok: false, reason: 'invalid' }
  const value = bytesToBase64Url(new TextEncoder().encode(json))
  if (value.length > MAX_SHARE_LENGTH) return { ok: false, reason: 'too-large' }
  return { ok: true, value }
}

/** Returns the decoded plain object, or null for anything malformed. */
export function decodeState(str: unknown): Record<string, unknown> | null {
  if (typeof str !== 'string' || str.length > MAX_SHARE_LENGTH) return null
  try {
    const bytes = base64UrlToBytes(str)
    if (!bytes) return null
    const parsed: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    return parsed as Record<string, unknown>
  } catch {
    return null
  }
}
