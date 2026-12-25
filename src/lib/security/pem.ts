// PEM and base64 helpers shared by the key tools. Pure, no DOM; runs in browser and Node 24.

const B64 = /^[A-Za-z0-9+/]*={0,2}$/

export function bytesToBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

/** Strict base64: whitespace is ignored, anything else that is not base64 throws. */
export function base64ToBytes(text: string): Uint8Array {
  const clean = text.replace(/\s+/g, '')
  if (!B64.test(clean) || clean.length % 4 === 1) throw new Error('Not valid base64.')
  const bin = atob(clean)
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

export function base64urlEncode(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** base64url (RFC 4648 section 5), padding optional. Throws on characters outside the alphabet. */
export function base64urlDecode(text: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) throw new Error('Not valid base64url.')
  const std = text.replace(/-/g, '+').replace(/_/g, '/')
  return base64ToBytes(std + '='.repeat((4 - (std.length % 4)) % 4))
}

/** Wrap DER bytes in a PEM block with 64-character lines. */
export function toPem(label: string, der: Uint8Array): string {
  const b64 = bytesToBase64(der)
  const lines = b64.match(/.{1,64}/g) ?? []
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----\n`
}

export interface PemBlock { label: string; der: Uint8Array }

/** Every PEM block in the text. Text outside blocks is ignored. */
export function fromPem(text: string): PemBlock[] {
  const out: PemBlock[] = []
  const re = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/g
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    const body = m[2].replace(/[^A-Za-z0-9+/=]/g, '')
    out.push({ label: m[1], der: base64ToBytes(body) })
  }
  return out
}
