import { parseFormula, molarMass, type Counts } from './chemlab.ts'

export interface Species {
  text: string
  formula: string
  counts: Counts
  charge: number
  side: 'L' | 'R'
  isElectron: boolean
  mass: number
}

export type SpeciesParse = { ok: true; formula: string; counts: Counts; charge: number; isElectron: boolean } | { ok: false; error: string }

/** One species such as H2O, 2H2O (leading number ignored), Cu2+, SO4^2-, Fe^3+, MnO4-, CuSO4.5H2O, e-. */
export function parseSpecies(raw: string): SpeciesParse {
  let s = raw.trim().replace(/\s+/g, '')
  if (!s) return { ok: false, error: 'Empty formula (check for a stray + or arrow).' }
  if (s === 'e-' || s === 'e^-' || s === 'e') return { ok: true, formula: 'e-', counts: {}, charge: -1, isElectron: true }
  s = s.replace(/^\d+(?=[A-Z(\[])/, '')
  let charge = 0
  // Caret form is exact (SO4^2-). Without a caret: digit+plus is a cation charge (Cu2+); a trailing minus is always -1 (MnO4- is MnO4 with charge -1).
  const m = /\^(\d?)([+-])$/.exec(s) ?? /(\d)(\+)$/.exec(s) ?? /()([+-])$/.exec(s)
  if (m) {
    charge = (m[1] ? parseInt(m[1], 10) : 1) * (m[2] === '+' ? 1 : -1)
    s = s.slice(0, m.index)
  }
  s = s.replace(/\^$/, '')
  const p = parseFormula(s)
  if (!p.ok) return { ok: false, error: `${raw.trim()}: ${p.error}` }
  return { ok: true, formula: s, counts: p.counts, charge, isElectron: false }
}

const ARROW = /<->|<=>|<-->|->|-->|=>|→|⇌|⟶|=/
const SPLIT_PLUS = /\s+\+\s+|(?<=[A-Za-z0-9)\]+-])\+(?=[A-Z(])/

export type EqParse = { ok: true; species: Species[] } | { ok: false; error: string }

export function parseEquation(eq: string): EqParse {
  const halves = eq.split(ARROW)
  if (halves.length !== 2) return { ok: false, error: 'Write the equation with one arrow, for example Fe + O2 -> Fe2O3.' }
  const species: Species[] = []
  for (let h = 0; h < 2; h++) {
    const parts = halves[h].trim().split(SPLIT_PLUS)
    for (const part of parts) {
      const r = parseSpecies(part)
      if (!r.ok) return r
      species.push({ text: part.trim(), formula: r.formula, counts: r.counts, charge: r.charge, side: h === 0 ? 'L' : 'R', isElectron: r.isElectron, mass: r.isElectron ? 0 : molarMass(r.counts) })
    }
  }
  return { ok: true, species }
}

// ---- exact rational arithmetic ----
type Frac = { n: bigint; d: bigint }
const babs = (a: bigint) => (a < BigInt(0) ? -a : a)
function bgcd(a: bigint, b: bigint): bigint { a = babs(a); b = babs(b); while (b) { [a, b] = [b, a % b] } return a }
function frac(n: bigint, d = BigInt(1)): Frac {
  if (d < BigInt(0)) { n = -n; d = -d }
  const g = bgcd(n, d) || BigInt(1)
  return { n: n / g, d: d / g }
}
const sub = (a: Frac, b: Frac) => frac(a.n * b.d - b.n * a.d, a.d * b.d)
const mul = (a: Frac, b: Frac) => frac(a.n * b.n, a.d * b.d)
const div = (a: Frac, b: Frac) => frac(a.n * b.d, a.d * b.n)

/** Reduced row echelon form in place; returns pivot column list. */
function rref(m: Frac[][], cols: number): number[] {
  const pivots: number[] = []
  let r = 0
  for (let c = 0; c < cols && r < m.length; c++) {
    let p = -1
    for (let i = r; i < m.length; i++) if (m[i][c].n !== BigInt(0)) { p = i; break }
    if (p < 0) continue
    ;[m[r], m[p]] = [m[p], m[r]]
    const pv = m[r][c]
    m[r] = m[r].map((x) => div(x, pv))
    for (let i = 0; i < m.length; i++) {
      if (i !== r && m[i][c].n !== BigInt(0)) {
        const f = m[i][c]
        m[i] = m[i].map((x, k) => sub(x, mul(f, m[r][k])))
      }
    }
    pivots.push(c)
    r++
  }
  return pivots
}

export interface AtomRow { element: string; left: number; right: number }
export type BalanceResult =
  | { ok: true; species: Species[]; coeffs: number[]; atoms: AtomRow[]; chargeLeft: number; chargeRight: number }
  | { ok: false; error: string; species?: Species[] }

export function balance(eq: string): BalanceResult {
  const parsed = parseEquation(eq)
  if (!parsed.ok) return parsed
  const species = parsed.species
  const n = species.length
  if (n < 2) return { ok: false, error: 'Need at least one species on each side.', species }
  const elements: string[] = []
  for (const sp of species) for (const k of Object.keys(sp.counts)) if (!elements.includes(k)) elements.push(k)
  const hasCharge = species.some((s) => s.charge !== 0)
  const rows: Frac[][] = elements.map((el) => species.map((sp) => frac(BigInt((sp.counts[el] ?? 0) * (sp.side === 'L' ? 1 : -1)))))
  if (hasCharge) rows.push(species.map((sp) => frac(BigInt(sp.charge * (sp.side === 'L' ? 1 : -1)))))
  const pivots = rref(rows, n)
  const free: number[] = []
  for (let c = 0; c < n; c++) if (!pivots.includes(c)) free.push(c)
  if (free.length === 0) return { ok: false, error: 'Impossible: no set of positive coefficients can balance this. Check the formulas and that every element appears on both sides.', species }
  if (free.length > 1) {
    return { ok: false, error: `Underdetermined: ${free.length} independent ways to balance (the species can combine in more than one reaction). Split it into separate reactions, or remove species.`, species }
  }
  const f = free[0]
  const x: Frac[] = new Array(n).fill(null).map(() => frac(BigInt(0)))
  x[f] = frac(BigInt(1))
  pivots.forEach((pc, r) => { x[pc] = frac(-rows[r][f].n, rows[r][f].d) })
  let L = BigInt(1)
  for (const v of x) L = (L * v.d) / bgcd(L, v.d)
  let ints = x.map((v) => (v.n * L) / v.d)
  let g = BigInt(0)
  for (const v of ints) g = bgcd(g, v)
  ints = ints.map((v) => v / (g || BigInt(1)))
  if (ints.every((v) => v <= BigInt(0))) ints = ints.map((v) => -v)
  if (ints.some((v) => v <= BigInt(0))) {
    return { ok: false, error: ints.some((v) => v === BigInt(0)) ? 'Impossible: one species cannot take part in any balanced version of this reaction.' : 'Impossible: balancing would need a negative coefficient, so this reaction cannot occur as written.', species }
  }
  if (ints.some((v) => v > BigInt(1000000))) return { ok: false, error: 'Coefficients are unreasonably large; check the formulas.', species }
  const coeffs = ints.map(Number)
  const atoms: AtomRow[] = elements.map((el) => ({ element: el, left: 0, right: 0 }))
  let chargeLeft = 0, chargeRight = 0
  species.forEach((sp, i) => {
    atoms.forEach((a) => { const v = (sp.counts[a.element] ?? 0) * coeffs[i]; if (sp.side === 'L') a.left += v; else a.right += v })
    if (sp.side === 'L') chargeLeft += sp.charge * coeffs[i]; else chargeRight += sp.charge * coeffs[i]
  })
  return { ok: true, species, coeffs, atoms, chargeLeft, chargeRight }
}

const chargeText = (c: number): string => (c === 0 ? '' : (Math.abs(c) === 1 ? '' : String(Math.abs(c))) + (c > 0 ? '+' : '-'))

export function formatEquation(species: Species[], coeffs: number[], latex = false): string {
  const side = (s: 'L' | 'R') => species.map((sp, i) => ({ sp, c: coeffs[i] })).filter((o) => o.sp.side === s).map(({ sp, c }) => {
    let f = sp.isElectron ? 'e-' : sp.formula + (sp.charge ? (latex ? '^' : '') + chargeText(sp.charge) : '')
    if (latex) f = f.replace(/\./g, '*')
    return (c === 1 ? '' : String(c)) + (latex ? '' : c === 1 ? '' : ' ') + f
  }).join(' + ')
  const body = `${side('L')} -> ${side('R')}`
  return latex ? `\\ce{${body}}` : body
}

export interface StoichResult {
  extent: number
  limiting: number | null
  moles: number[]
  leftover: (number | null)[]
}

/** given[i] = moles of species i supplied (null = unknown). Reactants given -> limiting reagent; else the first given product sets the extent. */
export function stoich(species: Species[], coeffs: number[], given: (number | null)[]): StoichResult | { error: string } {
  if (given.some((g) => g !== null && (!Number.isFinite(g) || g < 0))) return { error: 'Amounts must be zero or more.' }
  const reactants = species.map((s, i) => i).filter((i) => species[i].side === 'L' && given[i] !== null)
  const pool = reactants.length ? reactants : species.map((s, i) => i).filter((i) => given[i] !== null)
  if (pool.length === 0) return { error: 'Enter an amount for at least one species.' }
  let extent = Infinity
  let limiting: number | null = null
  for (const i of pool) {
    const e = (given[i] as number) / coeffs[i]
    if (e < extent) { extent = e; limiting = i }
  }
  const moles = coeffs.map((c) => c * extent)
  const leftover = species.map((s, i) => (s.side === 'L' && given[i] !== null ? (given[i] as number) - coeffs[i] * extent : null))
  return { extent, limiting, moles, leftover }
}

export function percentYield(actual: number, theoretical: number): number | null {
  return theoretical > 0 && Number.isFinite(actual) ? (actual / theoretical) * 100 : null
}

export const AVOGADRO = 6.02214076e23
