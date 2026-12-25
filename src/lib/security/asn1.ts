// Small ASN.1 DER reader and writer, plus an X.509 certificate decoder built on it. Pure; runs in browser and Node 24.
// Supports definite lengths only (DER). Single-byte tags only (no high tag numbers).

export interface AsnNode {
  tag: number
  constructed: boolean
  value: Uint8Array
  children: AsnNode[]
}

const MAX_DEPTH = 32

function readTlv(bytes: Uint8Array, offset: number, depth: number): { node: AsnNode; next: number } {
  if (depth > MAX_DEPTH) throw new Error('ASN.1 nesting too deep.')
  if (offset + 2 > bytes.length) throw new Error('ASN.1 data ends early.')
  const tag = bytes[offset]
  if ((tag & 0x1f) === 0x1f) throw new Error('High tag numbers are not supported.')
  let pos = offset + 1
  let len = bytes[pos++]
  if (len === 0x80) throw new Error('Indefinite length is not DER.')
  if (len > 0x80) {
    const n = len & 0x7f
    if (n > 4) throw new Error('Length field too large.')
    if (pos + n > bytes.length) throw new Error('ASN.1 data ends early.')
    len = 0
    for (let i = 0; i < n; i++) len = len * 256 + bytes[pos++]
  }
  const end = pos + len
  if (end > bytes.length) throw new Error('ASN.1 length runs past the end of the data.')
  const constructed = (tag & 0x20) !== 0
  const value = bytes.subarray(pos, end)
  const children: AsnNode[] = []
  if (constructed) {
    let p = 0
    while (p < value.length) {
      const r = readTlv(value, p, depth + 1)
      children.push(r.node)
      p = r.next
    }
  }
  return { node: { tag, constructed, value, children }, next: end }
}

/** Parse exactly one DER element that fills the whole buffer. */
export function parseDer(bytes: Uint8Array): AsnNode {
  const { node, next } = readTlv(bytes, 0, 0)
  if (next !== bytes.length) throw new Error('Extra bytes after the DER element.')
  return node
}

/** Parse every element in a buffer, for SEQUENCE bodies and multi-value data. */
export function parseAll(bytes: Uint8Array): AsnNode[] {
  const out: AsnNode[] = []
  let p = 0
  while (p < bytes.length) {
    const r = readTlv(bytes, p, 0)
    out.push(r.node)
    p = r.next
  }
  return out
}

// ---- DER writer (used by the JWK/PEM converter) ----

function encodeLength(n: number): Uint8Array {
  if (n < 0x80) return Uint8Array.of(n)
  const bytes: number[] = []
  for (let v = n; v > 0; v = Math.floor(v / 256)) bytes.unshift(v & 0xff)
  return Uint8Array.of(0x80 | bytes.length, ...bytes)
}

export function derTlv(tag: number, ...parts: Uint8Array[]): Uint8Array {
  const body = concat(parts)
  return concat([Uint8Array.of(tag), encodeLength(body.length), body])
}

export function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0))
  let o = 0
  for (const p of parts) { out.set(p, o); o += p.length }
  return out
}

export function encodeOid(dotted: string): Uint8Array {
  const arcs = dotted.split('.').map(Number)
  if (arcs.length < 2 || arcs.some((a) => !Number.isInteger(a) || a < 0)) throw new Error('Bad OID.')
  const body: number[] = [arcs[0] * 40 + arcs[1]]
  for (const arc of arcs.slice(2)) {
    const stack: number[] = [arc & 0x7f]
    for (let v = Math.floor(arc / 128); v > 0; v = Math.floor(v / 128)) stack.unshift((v & 0x7f) | 0x80)
    body.push(...stack)
  }
  return derTlv(0x06, Uint8Array.from(body))
}

// ---- Decoders for primitive values ----

export function decodeOid(v: Uint8Array): string {
  if (v.length === 0) throw new Error('Empty OID.')
  const arcs: number[] = []
  let cur = 0
  for (const b of v) {
    cur = cur * 128 + (b & 0x7f)
    if ((b & 0x80) === 0) { arcs.push(cur); cur = 0 }
  }
  const first = arcs[0]
  const head = first < 40 ? [0, first] : first < 80 ? [1, first - 40] : [2, first - 80]
  return [...head, ...arcs.slice(1)].join('.')
}

/** Unsigned magnitude of an INTEGER as lowercase hex, without leading zero bytes. */
export function decodeIntegerHex(v: Uint8Array): string {
  let start = 0
  while (start < v.length - 1 && v[start] === 0) start++
  return Array.from(v.subarray(start), (b) => b.toString(16).padStart(2, '0')).join('') || '0'
}

export function decodeInteger(v: Uint8Array): number {
  if (v.length > 6) throw new Error('Integer too large for this reader.')
  let n = v[0] & 0x80 ? -1 : 0
  for (const b of v) n = n * 256 + b
  return n
}

export function bitLength(v: Uint8Array): number {
  let start = 0
  while (start < v.length - 1 && v[start] === 0) start++
  const first = v[start]
  if (first === undefined) return 0
  return (v.length - start - 1) * 8 + (32 - Math.clz32(first))
}

/** BIT STRING: returns the payload bytes after the unused-bits byte. */
export function decodeBitString(v: Uint8Array): Uint8Array {
  if (v.length < 1 || v[0] > 7) throw new Error('Bad BIT STRING.')
  return v.subarray(1)
}

export function decodeTime(tag: number, v: Uint8Array): Date {
  const s = new TextDecoder('ascii').decode(v)
  // Both forms end in Z (DER); seconds are optional in the text and treated as 0 when absent.
  let p: RegExpMatchArray | null
  let year: number
  if (tag === 0x17) {
    p = s.match(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/)
    if (!p) throw new Error('Bad UTCTime.')
    const yy = Number(p[1])
    year = yy < 50 ? 2000 + yy : 1900 + yy
  } else if (tag === 0x18) {
    p = s.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/)
    if (!p) throw new Error('Bad GeneralizedTime.')
    year = Number(p[1])
  } else {
    throw new Error('Not a time.')
  }
  const [mon, day, hh, mm, ss] = [p[2], p[3], p[4], p[5], p[6] ?? '0']
  return new Date(Date.UTC(year, Number(mon) - 1, Number(day), Number(hh), Number(mm), Number(ss)))
}

export function decodeText(tag: number, v: Uint8Array): string {
  if (tag === 0x0c) return new TextDecoder('utf-8').decode(v)
  if (tag === 0x1e) return new TextDecoder('utf-16be').decode(v)
  if (tag === 0x13 || tag === 0x16 || tag === 0x1a || tag === 0x14) return new TextDecoder('latin1').decode(v)
  throw new Error('Not a string type.')
}

const STRING_TAGS = new Set([0x0c, 0x13, 0x16, 0x14, 0x1a, 0x1e])

const OID_NAMES: Record<string, string> = {
  '2.5.4.3': 'CN', '2.5.4.4': 'SN', '2.5.4.5': 'serialNumber', '2.5.4.6': 'C', '2.5.4.7': 'L', '2.5.4.8': 'ST',
  '2.5.4.10': 'O', '2.5.4.11': 'OU', '2.5.4.9': 'STREET', '1.2.840.113549.1.9.1': 'emailAddress',
  '1.2.840.113549.1.1.1': 'RSA', '1.2.840.113549.1.1.10': 'RSASSA-PSS', '1.2.840.113549.1.1.11': 'RSA-SHA256',
  '1.2.840.113549.1.1.12': 'RSA-SHA384', '1.2.840.113549.1.1.13': 'RSA-SHA512',
  '1.2.840.10045.2.1': 'EC', '1.2.840.10045.4.3.2': 'ECDSA-SHA256', '1.2.840.10045.4.3.3': 'ECDSA-SHA384',
  '1.2.840.10045.4.3.4': 'ECDSA-SHA512', '1.3.101.112': 'Ed25519', '1.3.101.113': 'Ed448',
  '1.2.840.10045.3.1.7': 'P-256', '1.3.132.0.34': 'P-384', '1.3.132.0.35': 'P-521',
  '2.5.29.14': 'subjectKeyIdentifier', '2.5.29.15': 'keyUsage', '2.5.29.17': 'subjectAltName',
  '2.5.29.19': 'basicConstraints', '2.5.29.31': 'cRLDistributionPoints', '2.5.29.35': 'authorityKeyIdentifier',
  '2.5.29.37': 'extKeyUsage',
}

export function oidName(oid: string): string {
  return OID_NAMES[oid] ?? oid
}

function nameFrom(node: AsnNode): string {
  const parts: string[] = []
  for (const rdn of node.children) {
    for (const atv of rdn.children) {
      const [oidNode, valNode] = atv.children
      if (!oidNode || !valNode) continue
      const key = oidName(decodeOid(oidNode.value))
      const val = STRING_TAGS.has(valNode.tag) ? decodeText(valNode.tag, valNode.value) : `#${Array.from(valNode.value, (b) => b.toString(16).padStart(2, '0')).join('')}`
      parts.push(`${key}=${val}`)
    }
  }
  return parts.join(', ')
}

// ---- X.509 ----

export interface CertInfo {
  version: number
  serialHex: string
  signatureAlg: string
  issuer: string
  subject: string
  notBefore: Date
  notAfter: Date
  publicKeyAlg: string
  sans: string[]
  basicConstraints: string
  selfSigned: boolean
}

export type ValidityState = 'valid' | 'expired' | 'not-yet-valid'

export function validityState(c: { notBefore: Date; notAfter: Date }, now: Date): ValidityState {
  if (now < c.notBefore) return 'not-yet-valid'
  if (now > c.notAfter) return 'expired'
  return 'valid'
}

function describePublicKey(spki: AsnNode): string {
  const alg = spki.children[0]
  const oid = decodeOid(alg.children[0].value)
  if (oid === '1.2.840.113549.1.1.1') {
    const inner = parseDer(decodeBitString(spki.children[1].value))
    const n = inner.children[0].value
    return `RSA ${bitLength(n)} bit`
  }
  if (oid === '1.2.840.10045.2.1') {
    const curve = alg.children[1] ? oidName(decodeOid(alg.children[1].value)) : 'unknown curve'
    return `ECDSA ${curve}`
  }
  return oidName(oid)
}

function parseExtensions(tbs: AsnNode): { sans: string[]; basicConstraints: string } {
  const result = { sans: [] as string[], basicConstraints: 'not present' }
  const holder = tbs.children.find((c) => c.tag === 0xa3)
  if (!holder) return result
  for (const ext of holder.children[0].children) {
    const oid = decodeOid(ext.children[0].value)
    const octet = ext.children[ext.children.length - 1]
    if (oid === '2.5.29.17') {
      for (const gn of parseDer(octet.value).children) {
        if (gn.tag === 0x82) result.sans.push(`DNS:${decodeText(0x16, gn.value)}`)
        else if (gn.tag === 0x86) result.sans.push(`URI:${decodeText(0x16, gn.value)}`)
        else if (gn.tag === 0x81) result.sans.push(`email:${decodeText(0x16, gn.value)}`)
        else if (gn.tag === 0x87) result.sans.push(`IP:${gn.value.length === 4 ? Array.from(gn.value).join('.') : 'IPv6'}`)
      }
    }
    if (oid === '2.5.29.19') {
      const seq = parseDer(octet.value)
      const ca = seq.children.find((c) => c.tag === 0x01)
      const pl = seq.children.find((c) => c.tag === 0x02)
      const isCa = ca ? ca.value[0] !== 0 : false
      result.basicConstraints = `CA: ${isCa ? 'yes' : 'no'}${pl ? `, path length ${decodeInteger(pl.value)}` : ''}`
    }
  }
  return result
}

/** Decode a DER X.509 certificate. Throws a plain Error when the structure is not a certificate. */
export function decodeCertificate(der: Uint8Array): CertInfo {
  const cert = parseDer(der)
  if (cert.tag !== 0x30 || cert.children.length !== 3) throw new Error('Not an X.509 certificate.')
  const tbs = cert.children[0]
  let i = 0
  let version = 1
  if (tbs.children[0].tag === 0xa0) {
    version = decodeInteger(tbs.children[0].children[0].value) + 1
    i = 1
  }
  const serial = tbs.children[i++]
  i++ // inner signature AlgorithmIdentifier; the outer one is read below
  const issuer = tbs.children[i++]
  const validity = tbs.children[i++]
  const subject = tbs.children[i++]
  const spki = tbs.children[i++]
  if (serial.tag !== 0x02 || validity.children.length !== 2 || !spki) throw new Error('Not an X.509 certificate.')
  const issuerStr = nameFrom(issuer)
  const subjectStr = nameFrom(subject)
  const ext = parseExtensions(tbs)
  return {
    version,
    serialHex: decodeIntegerHex(serial.value),
    signatureAlg: oidName(decodeOid(cert.children[1].children[0].value)),
    issuer: issuerStr,
    subject: subjectStr,
    notBefore: decodeTime(validity.children[0].tag, validity.children[0].value),
    notAfter: decodeTime(validity.children[1].tag, validity.children[1].value),
    publicKeyAlg: describePublicKey(spki),
    sans: ext.sans,
    basicConstraints: ext.basicConstraints,
    selfSigned: issuerStr !== '' && issuerStr === subjectStr,
  }
}

/** SHA-256 fingerprint of the DER, uppercase hex pairs separated by colons. */
export async function fingerprintSha256(der: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', der as BufferSource))
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0').toUpperCase()).join(':')
}

/** Hex pairs with colons, the usual display form for serial numbers. */
export function colonHex(hex: string): string {
  return hex.match(/.{1,2}/g)?.join(':') ?? hex
}
