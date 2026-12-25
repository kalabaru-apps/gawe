/** Build, sign and verify JWTs with WebCrypto (HS*, RS*, ES*). Pure aside from globalThis.crypto.subtle. */

export type HsAlg = 'HS256' | 'HS384' | 'HS512'
export const HS_ALGS: HsAlg[] = ['HS256', 'HS384', 'HS512']

const enc = new TextEncoder()
const bs = (u: Uint8Array) => u as unknown as BufferSource

export function b64urlEncode(data: Uint8Array | string): string {
  const u = typeof data === 'string' ? enc.encode(data) : data
  let s = ''
  for (const b of u) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function b64urlDecode(s: string): Uint8Array {
  const p = s.replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(p.padEnd(p.length + ((4 - (p.length % 4)) % 4), '='))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

const HASH: Record<string, string> = { '256': 'SHA-256', '384': 'SHA-384', '512': 'SHA-512' }

async function hmacKey(alg: string, secret: Uint8Array, usage: 'sign' | 'verify') {
  return crypto.subtle.importKey('raw', bs(secret), { name: 'HMAC', hash: HASH[alg.slice(2)] }, false, [usage])
}

export async function signHs(alg: HsAlg, secret: string | Uint8Array, signingInput: string): Promise<string> {
  const k = await hmacKey(alg, typeof secret === 'string' ? enc.encode(secret) : secret, 'sign')
  return b64urlEncode(new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(signingInput))))
}

export type BuildResult = { ok: true; token: string } | { ok: false; error: string }

/** Header alg is forced to the chosen alg; typ defaults to JWT. JSON is minified. */
export async function buildJwt(headerJson: string, payloadJson: string, alg: HsAlg, secret: string): Promise<BuildResult> {
  let h: unknown, p: unknown
  try { h = JSON.parse(headerJson) } catch (e) { return { ok: false, error: 'Header is not valid JSON: ' + (e as Error).message } }
  try { p = JSON.parse(payloadJson) } catch (e) { return { ok: false, error: 'Payload is not valid JSON: ' + (e as Error).message } }
  if (!h || typeof h !== 'object' || Array.isArray(h)) return { ok: false, error: 'Header must be a JSON object' }
  if (p === null || typeof p !== 'object') return { ok: false, error: 'Payload must be a JSON object or array' }
  if (!secret) return { ok: false, error: 'Secret is empty' }
  const header = { typ: 'JWT', ...(h as object), alg }
  const input = b64urlEncode(JSON.stringify(header)) + '.' + b64urlEncode(JSON.stringify(p))
  return { ok: true, token: input + '.' + (await signHs(alg, secret, input)) }
}

export function pemToDer(pem: string): Uint8Array | null {
  const body = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')
  if (!body || !/^[A-Za-z0-9+/=]+$/.test(body)) return null
  try { return Uint8Array.from(atob(body), (c) => c.charCodeAt(0)) } catch { return null }
}

const derLen = (n: number): number[] => (n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255])
/** Wrap a PKCS#1 RSA public key ("BEGIN RSA PUBLIC KEY") into SPKI so WebCrypto accepts it. */
function pkcs1ToSpki(der: Uint8Array): Uint8Array {
  const algId = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00]
  const bits = [0x03, ...derLen(der.length + 1), 0, ...der]
  const body = [...algId, ...bits]
  return Uint8Array.from([0x30, ...derLen(body.length), ...body])
}

export interface VerifyKey { secret?: string | Uint8Array; pem?: string; jwk?: JsonWebKey }
export interface VerifyResult { valid: boolean; alg: string; error?: string }

/** Verify signature only (no exp/nbf check). Algorithm comes from the token header; keys never decide it. */
export async function verifyJwt(token: string, key: VerifyKey): Promise<VerifyResult> {
  const parts = token.trim().split('.')
  if (parts.length !== 3) return { valid: false, alg: '', error: 'A JWT has three dot-separated parts' }
  let alg = ''
  try { alg = String((JSON.parse(new TextDecoder().decode(b64urlDecode(parts[0]))) as { alg?: string }).alg ?? '') } catch { return { valid: false, alg, error: 'Header is not valid base64url JSON' } }
  if (!alg || alg.toLowerCase() === 'none') return { valid: false, alg, error: 'alg "none" means unsigned: nothing to verify, never trust it' }
  const input = enc.encode(parts[0] + '.' + parts[1])
  let sig: Uint8Array
  try { sig = b64urlDecode(parts[2]) } catch { return { valid: false, alg, error: 'Signature is not base64url' } }
  try {
    if (/^HS(256|384|512)$/.test(alg)) {
      const sec = key.secret ?? (key.jwk?.k ? b64urlDecode(key.jwk.k) : undefined)
      if (sec === undefined || sec.length === 0) return { valid: false, alg, error: 'Secret is empty' }
      const k = await hmacKey(alg, typeof sec === 'string' ? enc.encode(sec) : sec, 'verify')
      return { valid: await crypto.subtle.verify('HMAC', k, bs(sig), input), alg }
    }
    const m = /^(RS|ES)(256|384|512)$/.exec(alg)
    if (!m) return { valid: false, alg, error: `Algorithm ${alg} is not supported here (HS, RS and ES 256/384/512 only)` }
    const hash = HASH[m[2]]
    const rsa = m[1] === 'RS'
    const curve = { '256': 'P-256', '384': 'P-384', '512': 'P-521' }[m[2]]
    const params = rsa ? { name: 'RSASSA-PKCS1-v1_5', hash } : { name: 'ECDSA', namedCurve: curve as string }
    let k: CryptoKey
    if (key.jwk) k = await crypto.subtle.importKey('jwk', key.jwk, params as RsaHashedImportParams, false, ['verify'])
    else {
      let der = key.pem ? pemToDer(key.pem) : null
      if (der && rsa && /BEGIN RSA PUBLIC KEY/.test(key.pem ?? '')) der = pkcs1ToSpki(der)
      if (!der) return { valid: false, alg, error: 'Paste a public key as PEM (BEGIN PUBLIC KEY) or JWK' }
      k = await crypto.subtle.importKey('spki', bs(der), params as RsaHashedImportParams, false, ['verify'])
    }
    // ES* signatures are raw r||s (P1363), which is what subtle expects.
    const ok = await crypto.subtle.verify(rsa ? 'RSASSA-PKCS1-v1_5' : { name: 'ECDSA', hash }, k, bs(sig), input)
    return { valid: ok, alg }
  } catch (e) {
    return { valid: false, alg, error: 'Key could not be used' + ((e as Error).message ? ': ' + (e as Error).message : ' (wrong key type or curve for ' + alg + ')') }
  }
}

/** Heuristic warnings, approximate. */
export function secretWarnings(alg: string, secret: string): string[] {
  const out: string[] = []
  if (!secret) return out
  const need = { HS256: 32, HS384: 48, HS512: 64 }[alg as HsAlg] ?? 32
  if (secret.length < need) out.push(`short:${need}`)
  if (/^(secret|password|changeme|admin|test|123456|jwt|key|your-256-bit-secret)$/i.test(secret)) out.push('common')
  return out
}

/** Decode helper used by the UI to prefill claims: now / now+1h in epoch seconds. */
export const nowSec = (): number => Math.floor(Date.now() / 1000)
