import { BY_SYMBOL } from './elements.ts'

export type Counts = Record<string, number>
export type Parsed = { ok: true; counts: Counts } | { ok: false; error: string }

/** Parse a molecular formula: parentheses, brackets, hydrates (CuSO4.5H2O, CuSO4*5H2O, CuSO4·5H2O). Charges are not accepted here. */
export function parseFormula(input: string): Parsed {
  const s = input.replace(/\s+/g, '').replace(/[·•*]/g, '.')
  if (!s) return { ok: false, error: 'Type a formula, for example H2O or Ca(OH)2.' }
  const parts = s.split('.')
  const total: Counts = {}
  for (let pi = 0; pi < parts.length; pi++) {
    let part = parts[pi]
    let mult = 1
    if (pi > 0) {
      const m = /^(\d+)/.exec(part)
      if (m) { mult = parseInt(m[1], 10); part = part.slice(m[1].length) }
    }
    if (!part) return { ok: false, error: 'Empty part after a dot in the formula.' }
    const r = parseGroup(part)
    if (!r.ok) return r
    for (const k of Object.keys(r.counts)) total[k] = (total[k] ?? 0) + r.counts[k] * mult
  }
  return { ok: true, counts: total }
}

function parseGroup(s: string): Parsed {
  const stack: Counts[] = [{}]
  let i = 0
  const readNum = (): number => {
    let j = i
    while (j < s.length && s[j] >= '0' && s[j] <= '9') j++
    const n = j > i ? parseInt(s.slice(i, j), 10) : 1
    i = j
    return n
  }
  while (i < s.length) {
    const c = s[i]
    if (c === '(' || c === '[') {
      stack.push({})
      i++
    } else if (c === ')' || c === ']') {
      i++
      if (stack.length < 2) return { ok: false, error: 'Closing bracket without an opening one.' }
      const inner = stack.pop() as Counts
      const n = readNum()
      const top = stack[stack.length - 1]
      for (const k of Object.keys(inner)) top[k] = (top[k] ?? 0) + inner[k] * n
    } else if (c >= 'A' && c <= 'Z') {
      let sym = c
      i++
      if (i < s.length && s[i] >= 'a' && s[i] <= 'z') { sym += s[i]; i++ }
      if (!BY_SYMBOL[sym]) {
        // retry one-letter symbol when the lowercase letter was meant to be a new token is not valid in chemistry
        return { ok: false, error: `"${sym}" is not an element symbol. Capital letter starts each element (Co is cobalt, CO is carbon monoxide).` }
      }
      const n = readNum()
      const top = stack[stack.length - 1]
      top[sym] = (top[sym] ?? 0) + n
    } else {
      return { ok: false, error: `Unexpected character "${c}" in formula.` }
    }
  }
  if (stack.length !== 1) return { ok: false, error: 'Opening bracket without a closing one.' }
  if (Object.keys(stack[0]).length === 0) return { ok: false, error: 'No elements found.' }
  return { ok: true, counts: stack[0] }
}

export function molarMass(counts: Counts): number {
  let m = 0
  for (const k of Object.keys(counts)) m += BY_SYMBOL[k].mass * counts[k]
  return m
}

export function percentComposition(counts: Counts): { symbol: string; count: number; mass: number; percent: number }[] {
  const M = molarMass(counts)
  return Object.keys(counts).map((k) => {
    const mass = BY_SYMBOL[k].mass * counts[k]
    return { symbol: k, count: counts[k], mass, percent: (mass / M) * 100 }
  })
}

// ---- solve-for-one-unknown helpers: pass null for the unknown ----
export const R_KPA_L = 8.314462618 // kPa L / (mol K)

export const P_UNITS: Record<string, number> = { kPa: 1, atm: 101.325, mmHg: 101.325 / 760, bar: 100, Pa: 0.001 }
export const V_UNITS: Record<string, number> = { L: 1, mL: 0.001, 'm3': 1000 }

export function toKelvin(v: number, unit: string): number {
  if (unit === 'C') return v + 273.15
  if (unit === 'F') return ((v - 32) * 5) / 9 + 273.15
  return v
}
export function fromKelvin(k: number, unit: string): number {
  if (unit === 'C') return k - 273.15
  if (unit === 'F') return ((k - 273.15) * 9) / 5 + 32
  return k
}

/** PV = nRT. Inputs in SI-ish base: P kPa, V litres, n mol, T kelvin. Exactly one must be null. */
export function idealGas(p: number | null, v: number | null, n: number | null, t: number | null): { name: 'P' | 'V' | 'n' | 'T'; value: number } | { error: string } {
  const unknown = [p, v, n, t].filter((x) => x === null).length
  if (unknown !== 1) return { error: 'Leave exactly one of P, V, n, T empty.' }
  if ([p, v, n, t].some((x) => x !== null && !Number.isFinite(x))) return { error: 'Enter numbers only.' }
  const pos = (x: number | null) => x === null || x > 0
  if (!pos(p) || !pos(v) || !pos(t)) return { error: 'Pressure, volume and absolute temperature must be above zero.' }
  if (n !== null && n < 0) return { error: 'Moles cannot be negative.' }
  if (p === null) return n === 0 ? { error: 'Moles must be above zero to find pressure.' } : { name: 'P', value: (n! * R_KPA_L * t!) / v! }
  if (v === null) return n === 0 ? { error: 'Moles must be above zero to find volume.' } : { name: 'V', value: (n! * R_KPA_L * t!) / p }
  if (n === null) return { name: 'n', value: (p * v) / (R_KPA_L * t!) }
  if (n === 0) return { error: 'Moles must be above zero to find temperature.' }
  return { name: 'T', value: (p * v) / (n * R_KPA_L) }
}

/** C1V1 = C2V2, one null. */
export function dilution(c1: number | null, v1: number | null, c2: number | null, v2: number | null): { name: 'C1' | 'V1' | 'C2' | 'V2'; value: number } | { error: string } {
  const a = [c1, v1, c2, v2]
  if (a.filter((x) => x === null).length !== 1) return { error: 'Leave exactly one of C1, V1, C2, V2 empty.' }
  if (a.some((x) => x !== null && (!Number.isFinite(x) || x <= 0))) return { error: 'Values must be numbers above zero.' }
  if (c1 === null) return { name: 'C1', value: (c2! * v2!) / v1! }
  if (v1 === null) return { name: 'V1', value: (c2! * v2!) / c1 }
  if (c2 === null) return { name: 'C2', value: (c1 * v1) / v2! }
  return { name: 'V2', value: (c1 * v1) / c2 }
}

/** P1V1/T1 = P2V2/T2 with one null of the six (T in kelvin). */
export function combinedGas(x: (number | null)[]): { index: number; value: number } | { error: string } {
  const [p1, v1, t1, p2, v2, t2] = x
  if (x.filter((q) => q === null).length !== 1) return { error: 'Leave exactly one of the six boxes empty.' }
  if (x.some((q) => q !== null && (!Number.isFinite(q) || q <= 0))) return { error: 'All values must be numbers above zero (temperature in kelvin).' }
  const i = x.indexOf(null)
  // p1 v1 t2 = p2 v2 t1
  const val = [
    () => (p2! * v2! * t1!) / (v1! * t2!),
    () => (p2! * v2! * t1!) / (p1! * t2!),
    () => (p1! * v1! * t2!) / (p2! * v2!),
    () => (p1! * v1! * t2!) / (v2! * t1!),
    () => (p1! * v1! * t2!) / (p2! * t1!),
    () => (p2! * v2! * t1!) / (p1! * v1!),
  ][i]()
  return { index: i, value: val }
}

export const KW = 1e-14

export interface PhResult { h: number; oh: number; ph: number; poh: number }

/** Strong monoprotic-or-more acid, c in mol/L, n = H+ per formula unit. Includes water autoionisation so very dilute acids stay sensible. */
export function strongAcid(c: number, n = 1): PhResult {
  const a = n * c
  const h = (a + Math.sqrt(a * a + 4 * KW)) / 2
  return fromH(h)
}
export function strongBase(c: number, n = 1): PhResult {
  const b = n * c
  const oh = (b + Math.sqrt(b * b + 4 * KW)) / 2
  return fromH(KW / oh)
}
export function fromH(h: number): PhResult {
  const oh = KW / h
  return { h, oh, ph: -Math.log10(h), poh: -Math.log10(oh) }
}
export function fromPh(ph: number): PhResult { return fromH(Math.pow(10, -ph)) }

/** pH = pKa + log10([A-]/[HA]); pass null for the unknown among ph, pka, ratio ([A-]/[HA]). */
export function hendersonHasselbalch(ph: number | null, pka: number | null, ratio: number | null): { name: 'pH' | 'pKa' | 'ratio'; value: number } | { error: string } {
  if ([ph, pka, ratio].filter((x) => x === null).length !== 1) return { error: 'Leave exactly one box empty.' }
  if ([ph, pka, ratio].some((x) => x !== null && !Number.isFinite(x))) return { error: 'Enter numbers only.' }
  if (ratio !== null && ratio <= 0) return { error: 'The ratio [A-]/[HA] must be above zero.' }
  if (ph === null) return { name: 'pH', value: pka! + Math.log10(ratio!) }
  if (pka === null) return { name: 'pKa', value: ph - Math.log10(ratio!) }
  return { name: 'ratio', value: Math.pow(10, ph - pka) }
}

/** Molarity M = n/V = m/(M_r V). Exactly one of molarity (mol/L), moles, mass (g), volume (L) is null; molar mass g/mol is given. */
export function molarity(m: number | null, mass: number | null, vol: number | null, mm: number): { name: 'M' | 'mass' | 'V'; value: number } | { error: string } {
  if (!(mm > 0)) return { error: 'Molar mass must be above zero.' }
  if ([m, mass, vol].filter((x) => x === null).length !== 1) return { error: 'Leave exactly one of molarity, mass, volume empty.' }
  if ([m, mass, vol].some((x) => x !== null && (!Number.isFinite(x) || x < 0))) return { error: 'Values must be zero or more.' }
  if (m === null) return vol! > 0 ? { name: 'M', value: mass! / mm / vol! } : { error: 'Volume must be above zero.' }
  if (mass === null) return { name: 'mass', value: m * vol! * mm }
  return m > 0 ? { name: 'V', value: mass / mm / m } : { error: 'Molarity must be above zero to find volume.' }
}
