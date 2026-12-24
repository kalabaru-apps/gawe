// Electronics helpers: colour code, E-series, Ohm's law, RC/RL/RLC, reactance. SI units throughout.

export interface ColorDef { name: string; hex: string; digit: number | null; mult: number; tol: number | null; ppm: number | null }
export const COLORS: ColorDef[] = [
  { name: 'black', hex: '#111111', digit: 0, mult: 1, tol: null, ppm: 250 },
  { name: 'brown', hex: '#7a4a21', digit: 1, mult: 10, tol: 1, ppm: 100 },
  { name: 'red', hex: '#d62828', digit: 2, mult: 100, tol: 2, ppm: 50 },
  { name: 'orange', hex: '#f77f00', digit: 3, mult: 1e3, tol: null, ppm: 15 },
  { name: 'yellow', hex: '#f4d03f', digit: 4, mult: 1e4, tol: null, ppm: 25 },
  { name: 'green', hex: '#2e9e4f', digit: 5, mult: 1e5, tol: 0.5, ppm: null },
  { name: 'blue', hex: '#2563eb', digit: 6, mult: 1e6, tol: 0.25, ppm: 10 },
  { name: 'violet', hex: '#8b3fd1', digit: 7, mult: 1e7, tol: 0.1, ppm: 5 },
  { name: 'grey', hex: '#8a8a8a', digit: 8, mult: 1e8, tol: 0.05, ppm: null },
  { name: 'white', hex: '#f5f5f5', digit: 9, mult: 1e9, tol: null, ppm: null },
  { name: 'gold', hex: '#c9a227', digit: null, mult: 0.1, tol: 5, ppm: null },
  { name: 'silver', hex: '#b8b8c0', digit: null, mult: 0.01, tol: 10, ppm: null },
  { name: 'none', hex: 'transparent', digit: null, mult: NaN, tol: 20, ppm: null },
]
const byName = (n: string) => COLORS.find((c) => c.name === n)

export interface Decoded { ohms: number; tol: number; ppm: number | null }
/** bands: 4 = d d mult tol, 5 = d d d mult tol, 6 = 5 + tempco. Returns null if a band is invalid in its slot. */
export function decodeBands(bands: string[]): Decoded | null {
  const n = bands.length
  if (n < 4 || n > 6) return null
  const nd = n === 4 ? 2 : 3
  let mant = 0
  for (let i = 0; i < nd; i++) {
    const d = byName(bands[i])?.digit
    if (d == null) return null
    mant = mant * 10 + d
  }
  const m = byName(bands[nd])
  const t = byName(bands[nd + 1])
  if (!m || !Number.isFinite(m.mult) || t?.tol == null) return null
  let ppm: number | null = null
  if (n === 6) { const p = byName(bands[5]); if (!p || p.ppm == null) return null; ppm = p.ppm }
  return { ohms: mant * m.mult, tol: t.tol, ppm }
}

/** Bands for a value. Returns null when out of range (needs 0.01 ohm .. ~ 99.9 Gohm). */
export function encodeOhms(ohms: number, nBands: 4 | 5 | 6, tolName = 'gold', ppmName = 'brown'): string[] | null {
  if (!(ohms > 0) || !Number.isFinite(ohms)) return null
  const nd = nBands === 4 ? 2 : 3
  let e = Math.floor(Math.log10(ohms) + 1e-12)
  let mant = Math.round(ohms / 10 ** (e - (nd - 1)))
  if (mant >= 10 ** nd) { mant = Math.round(mant / 10); e++ }
  const mexp = e - (nd - 1)
  const mult = COLORS.find((c) => Number.isFinite(c.mult) && Math.abs(Math.log10(c.mult) - mexp) < 1e-9)
  if (!mult) return null
  const digits = String(mant).padStart(nd, '0').split('').map((d) => COLORS.find((c) => c.digit === +d)!.name)
  const out = [...digits, mult.name, tolName]
  if (nBands === 6) out.push(ppmName)
  return out
}

const E12 = [1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2]
const E24 = [1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1]
const E96 = [1.00, 1.02, 1.05, 1.07, 1.10, 1.13, 1.15, 1.18, 1.21, 1.24, 1.27, 1.30, 1.33, 1.37, 1.40, 1.43, 1.47, 1.50, 1.54, 1.58, 1.62, 1.65, 1.69, 1.74, 1.78, 1.82, 1.87, 1.91, 1.96, 2.00, 2.05, 2.10, 2.15, 2.21, 2.26, 2.32, 2.37, 2.43, 2.49, 2.55, 2.61, 2.67, 2.74, 2.80, 2.87, 2.94, 3.01, 3.09, 3.16, 3.24, 3.32, 3.40, 3.48, 3.57, 3.65, 3.74, 3.83, 3.92, 4.02, 4.12, 4.22, 4.32, 4.42, 4.53, 4.64, 4.75, 4.87, 4.99, 5.11, 5.23, 5.36, 5.49, 5.62, 5.76, 5.90, 6.04, 6.19, 6.34, 6.49, 6.65, 6.81, 6.98, 7.15, 7.32, 7.50, 7.68, 7.87, 8.06, 8.25, 8.45, 8.66, 8.87, 9.09, 9.31, 9.53, 9.76]
export const E_SERIES = { E12, E24, E96 }
export type ESeries = keyof typeof E_SERIES

export function nearestE(ohms: number, series: ESeries): number | null {
  if (!(ohms > 0) || !Number.isFinite(ohms)) return null
  const dec = Math.floor(Math.log10(ohms))
  let best = 0, bd = Infinity
  for (let d = dec - 1; d <= dec + 1; d++) {
    for (const m of [...E_SERIES[series], 10]) {
      const v = m * 10 ** d
      const dist = Math.abs(Math.log(v / ohms))
      if (dist < bd) { bd = dist; best = v }
    }
  }
  return +best.toPrecision(6)
}

export const seriesSum = (v: number[]) => v.reduce((a, b) => a + b, 0)
/** Parallel combination of resistances (or inductances, or series capacitors). 0 if any is 0. */
export function parallel(v: number[]): number {
  if (!v.length) return NaN
  if (v.some((x) => x === 0)) return 0
  return 1 / v.reduce((a, b) => a + 1 / b, 0)
}

export interface Ohm { V: number; I: number; R: number; P: number }
/** Give exactly two of V, I, R, P (others undefined/NaN); returns all four or null. */
export function solveOhm(g: Partial<Ohm>): Ohm | null {
  const has = (k: keyof Ohm) => typeof g[k] === 'number' && Number.isFinite(g[k] as number)
  const keys = (['V', 'I', 'R', 'P'] as const).filter(has)
  if (keys.length !== 2) return null
  const { V, I, R, P } = g as Partial<Ohm>
  let v: number, i: number, r: number, p: number
  const k = keys.join('')
  if (k === 'VI') { v = V!; i = I!; r = v / i; p = v * i }
  else if (k === 'VR') { v = V!; r = R!; i = v / r; p = v * v / r }
  else if (k === 'VP') { v = V!; p = P!; i = p / v; r = v * v / p }
  else if (k === 'IR') { i = I!; r = R!; v = i * r; p = i * i * r }
  else if (k === 'IP') { i = I!; p = P!; v = p / i; r = p / (i * i) }
  else { r = R!; p = P!; i = Math.sqrt(p / r); v = Math.sqrt(p * r) }
  if (![v, i, r, p].every(Number.isFinite)) return null
  return { V: v, I: i, R: r, P: p }
}

export const divider = (vin: number, r1: number, r2: number, rload = Infinity) => {
  const r2e = Number.isFinite(rload) ? parallel([r2, rload]) : r2
  const d = r1 + r2e
  return d === 0 ? NaN : (vin * r2e) / d
}
export function ledResistor(vs: number, vf: number, iA: number) {
  if (!(iA > 0) || !(vs > vf)) return null
  const r = (vs - vf) / iA
  return { R: r, P: (vs - vf) * iA, nearestE24: nearestE(r, 'E24') }
}

// RC / RL / RLC
export const rcCutoff = (r: number, c: number) => 1 / (2 * Math.PI * r * c)
export const rlCutoff = (r: number, l: number) => r / (2 * Math.PI * l)
export const rcCharge = (V: number, tau: number, t: number) => V * (1 - Math.exp(-t / tau))
export const rcDischarge = (V: number, tau: number, t: number) => V * Math.exp(-t / tau)
export const rlcF0 = (l: number, c: number) => 1 / (2 * Math.PI * Math.sqrt(l * c))
export interface Resonance { f0: number; Q: number; bw: number }
export function rlcResonance(topology: 'series' | 'parallel', r: number, l: number, c: number): Resonance {
  const f0 = rlcF0(l, c)
  const Q = topology === 'series' ? Math.sqrt(l / c) / r : r * Math.sqrt(c / l)
  return { f0, Q, bw: f0 / Q }
}
export interface Cx { re: number; im: number }
export const cmag = (z: Cx) => Math.hypot(z.re, z.im)
export const cphase = (z: Cx) => (Math.atan2(z.im, z.re) * 180) / Math.PI
const cdiv = (a: Cx, b: Cx): Cx => { const d = b.re * b.re + b.im * b.im; return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d } }
export function rlcImpedance(topology: 'series' | 'parallel', r: number, l: number, c: number, f: number): Cx {
  const w = 2 * Math.PI * f
  if (topology === 'series') return { re: r, im: w * l - 1 / (w * c) }
  return cdiv({ re: 1, im: 0 }, { re: 1 / r, im: w * c - 1 / (w * l) })
}

export type BodeKind = 'rc-low' | 'rc-high' | 'rlc-c' | 'rlc-r' | 'rlc-l'
/** Transfer function of a first-order RC or series RLC (output across C, R or L). */
export function bodePoint(kind: BodeKind, r: number, l: number, c: number, f: number): { db: number; deg: number } {
  const w = 2 * Math.PI * f
  let h: Cx
  if (kind === 'rc-low') h = cdiv({ re: 1, im: 0 }, { re: 1, im: w * r * c })
  else if (kind === 'rc-high') h = cdiv({ re: 0, im: w * r * c }, { re: 1, im: w * r * c })
  else {
    const den = { re: 1 - w * w * l * c, im: w * r * c }
    const num = kind === 'rlc-c' ? { re: 1, im: 0 } : kind === 'rlc-r' ? { re: 0, im: w * r * c } : { re: -w * w * l * c, im: 0 }
    h = cdiv(num, den)
  }
  return { db: 20 * Math.log10(cmag(h)), deg: cphase(h) }
}

// Reactance
export const xc = (f: number, c: number) => 1 / (2 * Math.PI * f * c)
export const xl = (f: number, l: number) => 2 * Math.PI * f * l

// SI prefixes
export const PREFIXES: { sym: string; f: number }[] = [
  { sym: 'p', f: 1e-12 }, { sym: 'n', f: 1e-9 }, { sym: 'u', f: 1e-6 }, { sym: 'm', f: 1e-3 }, { sym: '', f: 1 },
  { sym: 'k', f: 1e3 }, { sym: 'M', f: 1e6 }, { sym: 'G', f: 1e9 },
]
/** Engineering notation: 4700 -> "4.7 k". unit appended. */
export function eng(v: number, unit = '', digits = 4): string {
  if (!Number.isFinite(v)) return '-'
  if (v === 0) return `0 ${unit}`.trim()
  const a = Math.abs(v)
  let p = PREFIXES[0]
  for (const x of PREFIXES) if (a >= x.f * 0.99995) p = x
  return `${+(v / p.f).toPrecision(digits)} ${p.sym}${unit}`.trim()
}

/** Parse "4.7k", "159n", "10 uF", "2.2M", "1e3". Case matters for m (milli) and M (mega). NaN if invalid. */
export function parseSI(s: string): number {
  const m = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([pnuµmkKMG]?)\s*(?:Ω|ohms?|F|H|V|A|Hz|W|s)?\s*$/i.exec(s)
  if (!m) return NaN
  const p = m[2] === 'K' ? 'k' : m[2] === 'µ' ? 'u' : m[2]
  const f = PREFIXES.find((x) => x.sym === p)?.f ?? 1
  return Number(m[1]) * f
}
/** Split on commas, semicolons, whitespace. Returns values or the first bad token. */
export function parseSIList(s: string): { values: number[]; bad?: string } {
  const toks = s.split(/[\s,;]+/).filter(Boolean)
  const values: number[] = []
  for (const t of toks) { const v = parseSI(t); if (!Number.isFinite(v)) return { values, bad: t }; values.push(v) }
  return { values }
}
