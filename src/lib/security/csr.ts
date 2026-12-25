// PKCS#10 CSR and self-signed X.509 v3 builder. Pure DER assembly on top of the existing asn1.ts helpers; signing and key generation use globalThis.crypto.subtle.
import { derTlv, concat, encodeOid, parseDer } from './asn1.ts'
import { toPem } from './pem.ts'

export type KeyKind = 'rsa-2048' | 'rsa-3072' | 'ec-p256' | 'ec-p384'
export const KEY_KINDS: KeyKind[] = ['rsa-2048', 'rsa-3072', 'ec-p256', 'ec-p384']
const isRsa = (k: KeyKind) => k.startsWith('rsa')

export interface Subject { cn: string; o?: string; ou?: string; c?: string; st?: string; l?: string; email?: string }
export interface KeyPair { publicKey: CryptoKey; privateKey: CryptoKey; kind: KeyKind }

const T = { seq: 0x30, set: 0x31, int: 0x02, bits: 0x03, octets: 0x04, null: 0x05, bool: 0x01, utf8: 0x0c, printable: 0x13, ia5: 0x16, utc: 0x17, gen: 0x18 }
const seq = (...p: Uint8Array[]) => derTlv(T.seq, ...p)
const enc = new TextEncoder()

/** DER INTEGER from unsigned big-endian bytes (strips leading zeros, adds one when the top bit is set). */
export function derUnsigned(b: Uint8Array): Uint8Array {
  let i = 0
  while (i < b.length - 1 && b[i] === 0) i++
  const v = b.subarray(i)
  return derTlv(T.int, v[0] & 0x80 ? concat([Uint8Array.of(0), v]) : v)
}

/** WebCrypto ECDSA signatures are IEEE P1363 (r||s); X.509 wants SEQUENCE { INTEGER r, INTEGER s }. */
export function ecdsaRawToDer(raw: Uint8Array): Uint8Array {
  const h = raw.length / 2
  return seq(derUnsigned(raw.subarray(0, h)), derUnsigned(raw.subarray(h)))
}
export function ecdsaDerToRaw(der: Uint8Array, size: number): Uint8Array {
  const n = parseDer(der)
  const out = new Uint8Array(size * 2)
  n.children.forEach((c, k) => {
    let v = c.value
    while (v.length > size && v[0] === 0) v = v.subarray(1)
    out.set(v, k * size + (size - v.length))
  })
  return out
}

// ---- names ----
const OID = { cn: '2.5.4.3', c: '2.5.4.6', l: '2.5.4.7', st: '2.5.4.8', o: '2.5.4.10', ou: '2.5.4.11', email: '1.2.840.113549.1.9.1' }
const ATTR_ORDER: [keyof Subject, string, number][] = [['c', OID.c, T.printable], ['st', OID.st, T.utf8], ['l', OID.l, T.utf8], ['o', OID.o, T.utf8], ['ou', OID.ou, T.utf8], ['cn', OID.cn, T.utf8], ['email', OID.email, T.ia5]]

export function encodeName(s: Subject): Uint8Array {
  const rdns: Uint8Array[] = []
  for (const [key, oid, tag] of ATTR_ORDER) {
    const v = s[key]?.trim()
    if (v) rdns.push(derTlv(T.set, seq(encodeOid(oid), derTlv(tag, enc.encode(v)))))
  }
  return seq(...rdns)
}

// ---- subjectAltName ----
export function parseIp(text: string): Uint8Array | null {
  const t = text.trim()
  const m4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(t)
  if (m4) { const o = m4.slice(1).map(Number); return o.every((n) => n <= 255) ? Uint8Array.from(o) : null }
  if (!/^[0-9a-fA-F:.]+$/.test(t) || !t.includes(':') || (t.match(/::/g) ?? []).length > 1) return null
  const [head, tail] = t.split('::')
  const hs = head ? head.split(':') : []
  const ts = tail !== undefined && tail ? tail.split(':') : []
  const groups = t.includes('::') ? [...hs, ...Array(8 - hs.length - ts.length).fill('0'), ...ts] : hs
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-fA-F]{1,4}$/.test(g))) return null
  return Uint8Array.from(groups.flatMap((g) => { const n = parseInt(g, 16); return [n >> 8, n & 255] }))
}
const DNS_RE = /^(\*\.)?([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i

export interface SanEntry { type: 'dns' | 'ip'; value: string }
/** Split free text (commas, spaces, newlines) into SAN entries. Invalid items are returned separately. */
export function parseSans(text: string): { ok: SanEntry[]; bad: string[] } {
  const ok: SanEntry[] = []
  const bad: string[] = []
  for (const item of text.split(/[\s,;]+/).filter(Boolean)) {
    if (parseIp(item)) ok.push({ type: 'ip', value: item })
    else if (DNS_RE.test(item) && item.length <= 253) ok.push({ type: 'dns', value: item })
    else bad.push(item)
  }
  return { ok, bad }
}
function sanValue(sans: SanEntry[]): Uint8Array {
  return seq(...sans.map((s) => s.type === 'dns' ? derTlv(0x82, enc.encode(s.value)) : derTlv(0x87, parseIp(s.value)!)))
}
const extension = (oid: string, critical: boolean, value: Uint8Array) =>
  seq(encodeOid(oid), ...(critical ? [derTlv(T.bool, Uint8Array.of(0xff))] : []), derTlv(T.octets, value))

// ---- algorithms ----
const SIG_RSA = seq(encodeOid('1.2.840.113549.1.1.11'), derTlv(T.null))
const SIG_EC = seq(encodeOid('1.2.840.10045.4.3.2'))

export async function generateKeyPair(kind: KeyKind): Promise<KeyPair> {
  const subtle = globalThis.crypto.subtle
  const pair = isRsa(kind)
    ? await subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: kind === 'rsa-2048' ? 2048 : 3072, publicExponent: Uint8Array.of(1, 0, 1), hash: 'SHA-256' }, true, ['sign', 'verify'])
    : await subtle.generateKey({ name: 'ECDSA', namedCurve: kind === 'ec-p256' ? 'P-256' : 'P-384' }, true, ['sign', 'verify'])
  return { publicKey: pair.publicKey, privateKey: pair.privateKey, kind }
}

async function sign(kp: KeyPair, data: Uint8Array): Promise<Uint8Array> {
  const subtle = globalThis.crypto.subtle
  if (isRsa(kp.kind)) return new Uint8Array(await subtle.sign({ name: 'RSASSA-PKCS1-v1_5' }, kp.privateKey, data as BufferSource))
  return ecdsaRawToDer(new Uint8Array(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, data as BufferSource)))
}
const spkiOf = async (kp: KeyPair) => new Uint8Array(await globalThis.crypto.subtle.exportKey('spki', kp.publicKey))
export async function privateKeyPem(kp: KeyPair): Promise<string> {
  return toPem('PRIVATE KEY', new Uint8Array(await globalThis.crypto.subtle.exportKey('pkcs8', kp.privateKey)))
}

export interface Built { der: Uint8Array; pem: string; /** The exact bytes that were signed. */ signed: Uint8Array }

export async function buildCsr(kp: KeyPair, subject: Subject, sans: SanEntry[]): Promise<Built> {
  const attrs = sans.length
    ? derTlv(0xa0, seq(encodeOid('1.2.840.113549.1.9.14'), derTlv(T.set, seq(extension('2.5.29.17', false, sanValue(sans))))))
    : derTlv(0xa0)
  const info = seq(derTlv(T.int, Uint8Array.of(0)), encodeName(subject), await spkiOf(kp), attrs)
  const sig = await sign(kp, info)
  const der = seq(info, isRsa(kp.kind) ? SIG_RSA : SIG_EC, derTlv(T.bits, concat([Uint8Array.of(0), sig])))
  return { der, pem: toPem('CERTIFICATE REQUEST', der), signed: info }
}

export interface CertOptions { days: number; isCa: boolean; now?: Date }

function derTime(d: Date): Uint8Array {
  const p = (n: number, w = 2) => String(n).padStart(w, '0')
  const body = `${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`
  const y = d.getUTCFullYear()
  return y >= 1950 && y < 2050 ? derTlv(T.utc, enc.encode(p(y % 100) + body)) : derTlv(T.gen, enc.encode(p(y, 4) + body))
}

/** Self-signed v3 certificate. Subject and issuer are the same name. */
export async function buildSelfSigned(kp: KeyPair, subject: Subject, sans: SanEntry[], opt: CertOptions): Promise<Built> {
  const subtle = globalThis.crypto.subtle
  const now = opt.now ?? new Date()
  const notBefore = new Date(now.getTime() - 5 * 60_000) // small back-dating absorbs clock skew
  const notAfter = new Date(now.getTime() + opt.days * 86_400_000)
  const serial = globalThis.crypto.getRandomValues(new Uint8Array(16))
  serial[0] &= 0x7f
  if (serial[0] === 0) serial[0] = 1
  const spki = await spkiOf(kp)
  const keyBits = parseDer(spki).children[1].value.subarray(1)
  const ski = new Uint8Array(await subtle.digest('SHA-1', keyBits as BufferSource))
  // keyUsage bits: digitalSignature 0x80, keyEncipherment 0x20 (RSA only), keyCertSign 0x04, cRLSign 0x02
  const ku = 0x80 | (isRsa(kp.kind) && !opt.isCa ? 0x20 : 0) | (opt.isCa ? 0x06 : 0)
  const unused = ku === 0 ? 0 : Math.min(7, Math.log2(ku & -ku))
  const exts = [
    extension('2.5.29.19', true, seq(...(opt.isCa ? [derTlv(T.bool, Uint8Array.of(0xff))] : []))),
    extension('2.5.29.15', true, derTlv(T.bits, Uint8Array.of(unused, ku))),
    ...(opt.isCa ? [] : [extension('2.5.29.37', false, seq(encodeOid('1.3.6.1.5.5.7.3.1')))]),
    extension('2.5.29.14', false, derTlv(T.octets, ski)),
    ...(sans.length ? [extension('2.5.29.17', false, sanValue(sans))] : []),
  ]
  const alg = isRsa(kp.kind) ? SIG_RSA : SIG_EC
  const name = encodeName(subject)
  const tbs = seq(derTlv(0xa0, derTlv(T.int, Uint8Array.of(2))), derTlv(T.int, serial), alg, name, seq(derTime(notBefore), derTime(notAfter)), name, spki, derTlv(0xa3, seq(...exts)))
  const sig = await sign(kp, tbs)
  const der = seq(tbs, alg, derTlv(T.bits, concat([Uint8Array.of(0), sig])))
  return { der, pem: toPem('CERTIFICATE', der), signed: tbs }
}

/** Problems with the form input, as keys for the component to word. */
export function validateInput(s: Subject, sansText: string): string[] {
  const out: string[] = []
  if (!s.cn.trim()) out.push('cnMissing')
  if (s.c && !/^[A-Za-z]{2}$/.test(s.c.trim())) out.push('countryLen')
  if (s.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email.trim())) out.push('emailBad')
  if (parseSans(sansText).bad.length) out.push('sanBad')
  if (!sansText.trim() && s.cn.trim()) out.push('sanEmpty')
  return out
}
