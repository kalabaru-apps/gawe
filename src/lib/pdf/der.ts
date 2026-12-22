// Tiny DER/BER reader for CMS and X.509 inspection. No dependencies, no DOM.
// ponytail: single-byte-friendly reader (no streaming, constructed strings not merged); add a full ASN.1 library when exotic BER shows up.

export interface DerNode {
  tag: number
  cls: number
  constructed: boolean
  start: number
  hdr: number
  len: number
  end: number
  indefinite: boolean
  src: Uint8Array
}

export function readNode(src: Uint8Array, pos = 0, limit = src.length, depth = 0): DerNode {
  if (depth > 32) throw new Error('DER nesting too deep')
  if (pos + 2 > limit) throw new Error('DER truncated')
  const first = src[pos]
  let p = pos + 1
  let tag = first & 0x1f
  if (tag === 0x1f) {
    tag = 0
    for (;;) {
      if (p >= limit) throw new Error('DER truncated')
      const b = src[p++]
      tag = tag * 128 + (b & 0x7f)
      if (!(b & 0x80)) break
    }
  }
  if (p >= limit) throw new Error('DER truncated')
  const lb = src[p++]
  let len = 0
  let indefinite = false
  if (lb < 0x80) len = lb
  else if (lb === 0x80) indefinite = true
  else {
    const n = lb & 0x7f
    if (n > 4 || p + n > limit) throw new Error('DER bad length')
    for (let i = 0; i < n; i++) len = len * 256 + src[p++]
  }
  const hdr = p - pos
  const constructed = !!(first & 0x20)
  let end: number
  if (indefinite) {
    if (!constructed) throw new Error('DER bad indefinite length')
    let q = p
    for (;;) {
      if (q + 2 > limit) throw new Error('DER truncated')
      if (src[q] === 0 && src[q + 1] === 0) { end = q + 2; break }
      q = readNode(src, q, limit, depth + 1).end
    }
    len = end - 2 - p
  } else {
    end = p + len
    if (end > limit) throw new Error('DER truncated')
  }
  return { tag, cls: first >> 6, constructed, start: pos, hdr, len, end, indefinite, src }
}

export function content(n: DerNode): Uint8Array {
  return n.src.subarray(n.start + n.hdr, n.start + n.hdr + n.len)
}

export function children(n: DerNode): DerNode[] {
  if (!n.constructed) return []
  const out: DerNode[] = []
  const stop = n.start + n.hdr + n.len
  let p = n.start + n.hdr
  while (p < stop) {
    const c = readNode(n.src, p, stop)
    out.push(c)
    p = c.end
  }
  return out
}

/** Whole encoded node, header included. */
export function raw(n: DerNode): Uint8Array {
  return n.src.subarray(n.start, n.end)
}

export const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')

export function decodeOid(b: Uint8Array): string {
  if (b.length === 0) return ''
  const parts: number[] = []
  let v = 0
  for (let i = 0; i < b.length; i++) {
    v = v * 128 + (b[i] & 0x7f)
    if (!(b[i] & 0x80)) {
      if (parts.length === 0) {
        if (v < 80) parts.push(Math.floor(v / 40), v % 40)
        else parts.push(2, v - 80)
      } else parts.push(v)
      v = 0
    }
  }
  return parts.join('.')
}

export const oidOf = (n: DerNode) => decodeOid(content(n))

export function intHex(n: DerNode): string {
  let b = content(n)
  while (b.length > 1 && b[0] === 0) b = b.subarray(1)
  return hex(b).toUpperCase()
}

export function decodeString(n: DerNode): string {
  const b = content(n)
  if (n.tag === 0x1e) {
    let s = ''
    for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode((b[i] << 8) | b[i + 1])
    return s
  }
  if (n.tag === 0x0c) return new TextDecoder('utf-8').decode(b)
  let s = ''
  for (const x of b) s += String.fromCharCode(x)
  return s
}

/** UTCTime (tag 23) or GeneralizedTime (tag 24). Returns null when unreadable. */
export function parseTime(n: DerNode): Date | null {
  const s = decodeString(n)
  const m = n.tag === 0x17
    ? /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?(?:\.\d+)?(Z|[+-]\d{4})?$/.exec(s)
    : /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?(?:\.\d+)?(Z|[+-]\d{4})?$/.exec(s)
  if (!m) return null
  let year = Number(m[1])
  if (n.tag === 0x17) year += year >= 50 ? 1900 : 2000
  let t = Date.UTC(year, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0))
  const z = m[7]
  if (z && z !== 'Z') t -= (z[0] === '-' ? -1 : 1) * (Number(z.slice(1, 3)) * 60 + Number(z.slice(3, 5))) * 60000
  return new Date(t)
}

export const RDN_NAMES: Record<string, string> = {
  '2.5.4.3': 'CN',
  '2.5.4.10': 'O',
  '2.5.4.11': 'OU',
  '2.5.4.6': 'C',
  '1.2.840.113549.1.9.1': 'E',
  '2.5.4.7': 'L',
  '2.5.4.8': 'ST',
}

/** X.501 Name to ordered [short name or OID, value] pairs. */
export function parseName(n: DerNode): [string, string][] {
  const out: [string, string][] = []
  for (const rdn of children(n)) {
    for (const atv of children(rdn)) {
      const kv = children(atv)
      if (kv.length < 2) continue
      const oid = oidOf(kv[0])
      out.push([RDN_NAMES[oid] ?? oid, decodeString(kv[1])])
    }
  }
  return out
}

export const nameToString = (pairs: [string, string][]) => pairs.map(([k, v]) => `${k}=${v}`).join(', ')
export const nameGet = (pairs: [string, string][], key: string) => pairs.find(([k]) => k === key)?.[1] ?? ''
