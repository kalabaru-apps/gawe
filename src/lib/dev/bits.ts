/** Bitwise ops (BigInt, fixed width two's complement) and IEEE-754 float32/float64 encode/decode. Pure, no DOM. */

export type Width = 8 | 16 | 32 | 64
export type BitOp = 'and' | 'or' | 'xor' | 'not' | 'shl' | 'shr' | 'ushr'

export const maskOf = (w: Width): bigint => (BigInt(1) << BigInt(w)) - BigInt(1)
export const toUnsigned = (v: bigint, w: Width): bigint => v & maskOf(w)
export const toSigned = (v: bigint, w: Width): bigint => {
  const u = toUnsigned(v, w)
  return u >> BigInt(w - 1) ? u - (BigInt(1) << BigInt(w)) : u
}

/** Parse 0x / 0b / 0o / decimal (optional leading minus, two's complement wrap). Null when invalid. */
export function parseBig(s: string): bigint | null {
  let t = s.trim().replace(/[_\s]/g, '')
  if (!t) return null
  let neg = false
  if (t[0] === '-') { neg = true; t = t.slice(1) }
  else if (t[0] === '+') t = t.slice(1)
  let re = /^\d+$/
  if (/^0[xX]/.test(t)) re = /^0[xX][0-9a-fA-F]+$/
  else if (/^0[bB]/.test(t)) re = /^0[bB][01]+$/
  else if (/^0[oO]/.test(t)) re = /^0[oO][0-7]+$/
  if (!re.test(t)) return null
  const v = BigInt(t)
  return neg ? -v : v
}

/** Apply op; a and b are wrapped to width first. Result is the unsigned pattern. b is the shift count for shifts. */
export function bitOp(op: BitOp, a: bigint, b: bigint, w: Width): bigint {
  const ua = toUnsigned(a, w)
  const ub = toUnsigned(b, w)
  switch (op) {
    case 'and': return ua & ub
    case 'or': return ua | ub
    case 'xor': return ua ^ ub
    case 'not': return toUnsigned(~ua, w)
    case 'shl': return b < BigInt(0) || b >= BigInt(w) ? BigInt(0) : toUnsigned(ua << b, w)
    case 'ushr': return b < BigInt(0) || b >= BigInt(w) ? BigInt(0) : ua >> b
    case 'shr': {
      const s = toSigned(ua, w)
      const n = b < BigInt(0) || b >= BigInt(w) ? BigInt(w - 1) : b
      return toUnsigned(s >> n, w)
    }
  }
  return ub
}

export const bitsOf = (v: bigint, w: Width): string => toUnsigned(v, w).toString(2).padStart(w, '0')
export const hexOf = (v: bigint, w: Width): string => '0x' + toUnsigned(v, w).toString(16).toUpperCase().padStart(w / 4, '0')
export const flipBit = (v: bigint, i: number, w: Width): bigint => toUnsigned(v ^ (BigInt(1) << BigInt(i)), w)

// ---------------- IEEE-754
export type FloatKind = 'f32' | 'f64'
export const FLOAT = {
  f32: { total: 32, exp: 8, man: 23, bias: 127 },
  f64: { total: 64, exp: 11, man: 52, bias: 1023 },
} as const

export function encodeFloat(x: number, kind: FloatKind): bigint {
  const dv = new DataView(new ArrayBuffer(8))
  if (kind === 'f32') { dv.setFloat32(0, x); return BigInt(dv.getUint32(0)) }
  dv.setFloat64(0, x)
  return dv.getBigUint64(0)
}

export function decodeFloat(bits: bigint, kind: FloatKind): number {
  const dv = new DataView(new ArrayBuffer(8))
  if (kind === 'f32') { dv.setUint32(0, Number(bits & BigInt('0xffffffff'))); return dv.getFloat32(0) }
  dv.setBigUint64(0, bits & maskOf(64))
  return dv.getFloat64(0)
}

export type FloatClass = 'zero' | 'subnormal' | 'normal' | 'infinity' | 'nan'
export interface FloatParts {
  sign: number
  expBits: string
  manBits: string
  exp: bigint
  man: bigint
  cls: FloatClass
  /** unbiased exponent (subnormals use 1 - bias) */
  e: number
  /** exact value as decimal string (NaN / Infinity as words) */
  exact: string
}

export function floatParts(bits: bigint, kind: FloatKind): FloatParts {
  const f = FLOAT[kind]
  const u = bits & ((BigInt(1) << BigInt(f.total)) - BigInt(1))
  const man = u & ((BigInt(1) << BigInt(f.man)) - BigInt(1))
  const exp = (u >> BigInt(f.man)) & ((BigInt(1) << BigInt(f.exp)) - BigInt(1))
  const sign = Number(u >> BigInt(f.total - 1))
  const maxExp = (BigInt(1) << BigInt(f.exp)) - BigInt(1)
  let cls: FloatClass = 'normal'
  if (exp === maxExp) cls = man === BigInt(0) ? 'infinity' : 'nan'
  else if (exp === BigInt(0)) cls = man === BigInt(0) ? 'zero' : 'subnormal'
  const e = cls === 'subnormal' ? 1 - f.bias : Number(exp) - f.bias
  let exact: string
  if (cls === 'nan') exact = 'NaN'
  else if (cls === 'infinity') exact = sign ? '-Infinity' : 'Infinity'
  else if (cls === 'zero') exact = sign ? '-0' : '0'
  else {
    const m = cls === 'normal' ? man | (BigInt(1) << BigInt(f.man)) : man
    exact = (sign ? '-' : '') + exactDecimal(m, e - f.man)
  }
  return { sign, expBits: exp.toString(2).padStart(f.exp, '0'), manBits: man.toString(2).padStart(f.man, '0'), exp, man, cls, e, exact }
}

/** m * 2^k as an exact decimal string. */
export function exactDecimal(m: bigint, k: number): string {
  if (k >= 0) return (m << BigInt(k)).toString()
  const d = -k
  const n = m * BigInt(5) ** BigInt(d) // m / 2^d = m*5^d / 10^d
  const s = n.toString().padStart(d + 1, '0')
  const out = s.slice(0, s.length - d) + '.' + s.slice(s.length - d)
  return out.replace(/\.?0+$/, '') || '0'
}

/** Parse "0.1", "-1.5e3" into scaled BigInt; null if not a plain decimal. */
export function parseDecimal(s: string): { n: bigint; scale: number } | null {
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(s.trim())
  if (!m || (!m[2] && !m[3])) return null
  const frac = m[3] ?? ''
  let scale = frac.length - (m[4] ? parseInt(m[4], 10) : 0)
  let n = BigInt((m[2] || '0') + frac)
  if (scale < 0) { n *= BigInt(10) ** BigInt(-scale); scale = 0 }
  return { n: m[1] === '-' ? -n : n, scale }
}

/** exact(float) - typed decimal, as a signed decimal string. Null if not computable. */
export function roundingError(text: string, bits: bigint, kind: FloatKind): string | null {
  const p = floatParts(bits, kind)
  const dec = parseDecimal(text)
  if (!dec || (p.cls !== 'normal' && p.cls !== 'subnormal' && p.cls !== 'zero')) return null
  const ex = parseDecimal(p.exact === '-0' ? '0' : p.exact)
  if (!ex) return null
  const sc = Math.max(ex.scale, dec.scale)
  const a = ex.n * BigInt(10) ** BigInt(sc - ex.scale)
  const b = dec.n * BigInt(10) ** BigInt(sc - dec.scale)
  const diff = a - b
  if (diff === BigInt(0)) return '0'
  const neg = diff < BigInt(0)
  const s = (neg ? -diff : diff).toString().padStart(sc + 1, '0')
  const str = sc ? (s.slice(0, s.length - sc) + '.' + s.slice(s.length - sc)).replace(/\.?0+$/, '') : s
  return (neg ? '-' : '+') + str
}

export function parseHexBits(s: string, kind: FloatKind): bigint | null {
  const t = s.trim().replace(/^0[xX]/, '').replace(/[\s_]/g, '')
  if (!/^[0-9a-fA-F]+$/.test(t) || t.length > FLOAT[kind].total / 4) return null
  return BigInt('0x' + t)
}
