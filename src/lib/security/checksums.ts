// Check-digit algorithms with working shown. Pure. A pass proves only that the digits are self-consistent, not that an ID, card or account exists.
import { checkIban } from '../data/validate.ts'

export interface Check {
  valid: boolean
  /** Digit(s) the algorithm expects in the check position, when it can be computed. */
  expected?: string
  /** Language-neutral working lines. */
  steps: string[]
  /** Machine key for a format problem (the component words it). */
  problem?: 'empty' | 'length' | 'chars'
}

const bad = (problem: Check['problem'], steps: string[] = []): Check => ({ valid: false, problem, steps })
const clean = (s: string) => s.replace(/[\s-]/g, '')

// ---- Luhn ----
export function luhnCheckDigit(body: string): number {
  let sum = 0
  for (let i = 0; i < body.length; i++) {
    let d = Number(body[body.length - 1 - i])
    if (i % 2 === 0) { d *= 2; if (d > 9) d -= 9 }
    sum += d
  }
  return (10 - (sum % 10)) % 10
}
export function luhn(raw: string): Check {
  const s = clean(raw)
  if (!s) return bad('empty')
  if (!/^\d+$/.test(s)) return bad('chars')
  if (s.length < 2) return bad('length')
  const steps: string[] = []
  let sum = 0
  for (let i = 0; i < s.length; i++) {
    const idx = s.length - 1 - i
    let d = Number(s[idx])
    if (i % 2 === 1) {
      const dbl = d * 2
      const r = dbl > 9 ? dbl - 9 : dbl
      steps.push(`#${i + 1} ${d} x2 = ${dbl}${dbl > 9 ? ` - 9 = ${r}` : ''}`)
      d = r
    } else steps.push(`#${i + 1} ${d}`)
    sum += d
  }
  steps.push(`sum = ${sum}, ${sum} mod 10 = ${sum % 10}`)
  return { valid: sum % 10 === 0, expected: String(luhnCheckDigit(s.slice(0, -1))), steps }
}

// ---- IBAN ----
export function iban(raw: string): Check {
  const s = raw.replace(/\s+/g, '').toUpperCase()
  if (!s) return bad('empty')
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return bad('chars')
  const moved = s.slice(4) + s.slice(0, 4)
  const numeric = moved.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55))
  let rem = 0
  for (const ch of numeric) rem = (rem * 10 + Number(ch)) % 97
  const steps = [`move first 4 to end: ${moved}`, `letters to numbers (A=10 .. Z=35): ${numeric}`, `${numeric.length}-digit number mod 97 = ${rem} (valid when 1)`]
  const full = checkIban(s)
  // full.valid also enforces the country length table; mod 97 alone is `rem === 1`.
  if (rem === 1 && !full.valid) return { valid: false, problem: 'length', steps }
  return { valid: full.valid, steps }
}

// ---- ISBN / EAN / UPC / ISSN ----
export function isbn10(raw: string): Check {
  const s = clean(raw).toUpperCase()
  if (!s) return bad('empty')
  if (s.length !== 10) return bad('length')
  if (!/^\d{9}[\dX]$/.test(s)) return bad('chars')
  let sum = 0
  const steps: string[] = []
  for (let i = 0; i < 10; i++) {
    const v = s[i] === 'X' ? 10 : Number(s[i])
    sum += v * (10 - i)
    steps.push(`${s[i]} x ${10 - i} = ${v * (10 - i)}`)
  }
  steps.push(`sum = ${sum}, ${sum} mod 11 = ${sum % 11}`)
  const partial = [...s.slice(0, 9)].reduce((a, c, i) => a + Number(c) * (10 - i), 0)
  const need = (11 - (partial % 11)) % 11
  return { valid: sum % 11 === 0, expected: need === 10 ? 'X' : String(need), steps }
}

/** EAN-13, EAN-8 and UPC-A share one rule: weights 3,1,3,1 counted from the digit next to the check digit. */
function gtin(raw: string, len: number[]): Check {
  const s = clean(raw)
  if (!s) return bad('empty')
  if (!/^\d+$/.test(s)) return bad('chars')
  if (!len.includes(s.length)) return bad('length')
  const body = s.slice(0, -1)
  let sum = 0
  const steps: string[] = []
  for (let i = 0; i < body.length; i++) {
    const w = (body.length - 1 - i) % 2 === 0 ? 3 : 1
    sum += Number(body[i]) * w
    steps.push(`${body[i]} x ${w} = ${Number(body[i]) * w}`)
  }
  const exp = (10 - (sum % 10)) % 10
  steps.push(`sum = ${sum}, check = (10 - ${sum % 10}) mod 10 = ${exp}`)
  return { valid: exp === Number(s[s.length - 1]), expected: String(exp), steps }
}
export const ean13 = (raw: string): Check => gtin(raw, [13])
export const ean8 = (raw: string): Check => gtin(raw, [8])
export const upcA = (raw: string): Check => gtin(raw, [12])

export function isbn13(raw: string): Check {
  const s = clean(raw)
  const r = gtin(raw, [13])
  if (r.valid && !/^97[89]/.test(s)) return { ...r, valid: false, problem: 'chars' }
  return r
}

export function issn(raw: string): Check {
  const s = clean(raw).toUpperCase()
  if (!s) return bad('empty')
  if (s.length !== 8) return bad('length')
  if (!/^\d{7}[\dX]$/.test(s)) return bad('chars')
  let sum = 0
  const steps: string[] = []
  for (let i = 0; i < 7; i++) { sum += Number(s[i]) * (8 - i); steps.push(`${s[i]} x ${8 - i} = ${Number(s[i]) * (8 - i)}`) }
  const c = (11 - (sum % 11)) % 11
  const exp = c === 10 ? 'X' : String(c)
  steps.push(`sum = ${sum}, check = (11 - ${sum % 11}) mod 11 = ${exp}`)
  return { valid: exp === s[7], expected: exp, steps }
}

// ---- Verhoeff and Damm ----
const VD = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6], [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1], [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
]
const VP = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1], [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
]
const VINV = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9]
export function verhoeffCheckDigit(body: string): number {
  let c = 0
  const r = [...body].reverse()
  for (let i = 0; i < r.length; i++) c = VD[c][VP[(i + 1) % 8][Number(r[i])]]
  return VINV[c]
}
export function verhoeff(raw: string): Check {
  const s = clean(raw)
  if (!s) return bad('empty')
  if (!/^\d+$/.test(s)) return bad('chars')
  if (s.length < 2) return bad('length')
  let c = 0
  const steps: string[] = []
  const r = [...s].reverse()
  for (let i = 0; i < r.length; i++) {
    const p = VP[i % 8][Number(r[i])]
    const next = VD[c][p]
    steps.push(`digit ${r[i]}: permute p(${i % 8},${r[i]}) = ${p}; c = d(${c},${p}) = ${next}`)
    c = next
  }
  steps.push(`final c = ${c} (valid when 0)`)
  return { valid: c === 0, expected: String(verhoeffCheckDigit(s.slice(0, -1))), steps }
}

const DAMM = [
  [0, 3, 1, 7, 5, 9, 8, 6, 4, 2], [7, 0, 9, 2, 1, 5, 4, 8, 6, 3], [4, 2, 0, 6, 8, 7, 1, 3, 5, 9], [1, 7, 5, 0, 9, 8, 3, 4, 2, 6], [6, 1, 2, 3, 0, 4, 5, 9, 7, 8],
  [3, 6, 7, 4, 2, 0, 9, 5, 8, 1], [5, 8, 6, 9, 7, 2, 0, 1, 3, 4], [8, 9, 4, 5, 3, 6, 2, 0, 1, 7], [9, 4, 3, 8, 6, 1, 7, 2, 0, 5], [2, 5, 8, 1, 4, 3, 6, 7, 9, 0],
]
export function dammInterim(body: string): number { let i = 0; for (const ch of body) i = DAMM[i][Number(ch)]; return i }
export function damm(raw: string): Check {
  const s = clean(raw)
  if (!s) return bad('empty')
  if (!/^\d+$/.test(s)) return bad('chars')
  if (s.length < 2) return bad('length')
  let i = 0
  const steps: string[] = []
  for (const ch of s) { const n = DAMM[i][Number(ch)]; steps.push(`table[${i}][${ch}] = ${n}`); i = n }
  steps.push(`final interim = ${i} (valid when 0)`)
  return { valid: i === 0, expected: String(dammInterim(s.slice(0, -1))), steps }
}

// ---- VIN (North American rule: position 9 is the check digit) ----
const VIN_VAL: Record<string, number> = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 }
const VIN_W = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2]
export function vin(raw: string): Check {
  const s = clean(raw).toUpperCase()
  if (!s) return bad('empty')
  if (s.length !== 17) return bad('length')
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(s)) return bad('chars') // I, O and Q never appear in a VIN
  let sum = 0
  const steps: string[] = []
  for (let i = 0; i < 17; i++) {
    const v = /\d/.test(s[i]) ? Number(s[i]) : VIN_VAL[s[i]]
    sum += v * VIN_W[i]
    if (i !== 8) steps.push(`${s[i]} = ${v} x ${VIN_W[i]} = ${v * VIN_W[i]}`)
  }
  const r = sum % 11
  const exp = r === 10 ? 'X' : String(r)
  steps.push(`sum = ${sum}, ${sum} mod 11 = ${r} -> check digit ${exp} (10 is written X)`)
  return { valid: exp === s[8], expected: exp, steps }
}

// ---- NPWP: no public check-digit rule is used here, format only ----
export function npwpFormat(raw: string): Check {
  const s = raw.replace(/[\s.-]/g, '')
  if (!s) return bad('empty')
  if (!/^\d+$/.test(s)) return bad('chars')
  if (s.length !== 15 && s.length !== 16) return bad('length')
  return { valid: true, steps: [`${s.length} digits`] }
}

// ---- Generators ----
export type GenKind = 'luhn' | 'ean13' | 'upca' | 'ean8' | 'isbn10' | 'isbn13'
/** Append the check digit to `body` (digits only, without check digit). Null when the body has the wrong length. */
export function generate(kind: GenKind, bodyRaw: string): string | null {
  const body = clean(bodyRaw)
  if (!/^\d+$/.test(body)) return null
  const gt = (n: number) => (body.length === n ? body + gtin(body + '0', [n + 1]).expected : null)
  switch (kind) {
    case 'luhn': return body.length >= 1 ? body + luhnCheckDigit(body) : null
    case 'ean13': return gt(12)
    case 'upca': return gt(11)
    case 'ean8': return gt(7)
    case 'isbn13': return body.length === 12 && /^97[89]/.test(body) ? gt(12) : null
    case 'isbn10': return body.length === 9 ? body + isbn10(body + '0').expected : null
  }
}

export type CheckKind = 'luhn' | 'iban' | 'isbn10' | 'isbn13' | 'ean13' | 'ean8' | 'upca' | 'issn' | 'verhoeff' | 'damm' | 'vin' | 'npwp'
export const CHECKERS: Record<CheckKind, (s: string) => Check> = {
  luhn, iban, isbn10, isbn13, ean13, ean8, upca: upcA, issn, verhoeff, damm, vin, npwp: npwpFormat,
}
