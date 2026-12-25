/** Punycode (RFC 3492) and IDNA-style host labels (xn--). Pure, runs in Node and the browser. */

const BASE = 36
const TMIN = 1
const TMAX = 26
const SKEW = 38
const DAMP = 700
const INITIAL_BIAS = 72
const INITIAL_N = 128

function adapt(delta: number, points: number, first: boolean): number {
  let d = first ? Math.floor(delta / DAMP) : Math.floor(delta / 2)
  d += Math.floor(d / points)
  let k = 0
  while (d > ((BASE - TMIN) * TMAX) >> 1) {
    d = Math.floor(d / (BASE - TMIN))
    k += BASE
  }
  return k + Math.floor(((BASE - TMIN + 1) * d) / (d + SKEW))
}

function threshold(k: number, bias: number): number {
  if (k <= bias) return TMIN
  if (k >= bias + TMAX) return TMAX
  return k - bias
}

function digitChar(d: number): string {
  return String.fromCharCode(d < 26 ? d + 97 : d + 22) // 0-25 a-z, 26-35 0-9
}

function digitValue(cp: number): number {
  if (cp >= 48 && cp <= 57) return cp - 22 // 0-9
  if (cp >= 65 && cp <= 90) return cp - 65 // A-Z
  if (cp >= 97 && cp <= 122) return cp - 97 // a-z
  return BASE
}

/** Unicode label to punycode (without the xn-- prefix). */
export function punyEncode(input: string): string {
  const cps = Array.from(input, (c) => c.codePointAt(0) as number)
  let out = ''
  for (const c of cps) if (c < 0x80) out += String.fromCharCode(c)
  const basic = out.length
  let handled = basic
  if (basic > 0) out += '-'
  let n = INITIAL_N
  let delta = 0
  let bias = INITIAL_BIAS
  while (handled < cps.length) {
    let m = Infinity
    for (const c of cps) if (c >= n && c < m) m = c
    delta += (m - n) * (handled + 1)
    n = m
    for (const c of cps) {
      if (c < n) delta++
      if (c === n) {
        let q = delta
        for (let k = BASE; ; k += BASE) {
          const t = threshold(k, bias)
          if (q < t) break
          out += digitChar(t + ((q - t) % (BASE - t)))
          q = Math.floor((q - t) / (BASE - t))
        }
        out += digitChar(q)
        bias = adapt(delta, handled + 1, handled === basic)
        delta = 0
        handled++
      }
    }
    delta++
    n++
  }
  return out
}

/** Punycode (without xn-- prefix) back to Unicode. Throws on malformed input. */
export function punyDecode(input: string): string {
  const out: number[] = []
  const sep = input.lastIndexOf('-')
  const basic = sep < 0 ? 0 : sep
  for (let j = 0; j < basic; j++) {
    const c = input.charCodeAt(j)
    if (c >= 0x80) throw new Error('Non-basic character in punycode')
    out.push(c)
  }
  let n = INITIAL_N
  let i = 0
  let bias = INITIAL_BIAS
  let idx = basic > 0 ? basic + 1 : 0
  while (idx < input.length) {
    const oldi = i
    let w = 1
    for (let k = BASE; ; k += BASE) {
      if (idx >= input.length) throw new Error('Truncated punycode')
      const digit = digitValue(input.charCodeAt(idx++))
      if (digit >= BASE) throw new Error('Bad punycode digit')
      i += digit * w
      const t = threshold(k, bias)
      if (digit < t) break
      w *= BASE - t
    }
    const len = out.length + 1
    bias = adapt(i - oldi, len, oldi === 0)
    n += Math.floor(i / len)
    if (n > 0x10ffff) throw new Error('Punycode code point out of range')
    i %= len
    out.splice(i, 0, n)
    i++
  }
  return String.fromCodePoint(...out)
}

/** Unicode host to ASCII host. Lowercases and NFC-normalises labels. Not a full UTS #46 mapping. */
// ponytail: no full UTS #46 mapping table (no ß or fullwidth folding). Add a mapper when IDN edge cases matter.
export function hostToAscii(host: string): string {
  return host
    .split('.')
    .map((label) => {
      const norm = label.normalize('NFC').toLowerCase()
      return /[^\x00-\x7f]/.test(norm) ? `xn--${punyEncode(norm)}` : norm
    })
    .join('.')
}

/** ASCII host with xn-- labels back to Unicode. Bad labels are left as they are. */
export function hostToUnicode(host: string): string {
  return host
    .split('.')
    .map((label) => {
      if (!/^xn--/i.test(label)) return label
      try {
        return punyDecode(label.slice(4).toLowerCase())
      } catch {
        return label
      }
    })
    .join('.')
}
