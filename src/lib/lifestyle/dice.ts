// Dice expression parser and roller. Pure: no React, no DOM.
// Grammar: term (+|- term)*, term = NdX[kh N|kl N] | dX | d% | integer.
// Supported: d, kh (keep highest), kl (keep lowest), +, -. No eval.

export type Term =
  | { kind: 'dice'; sign: 1 | -1; count: number; sides: number; keep?: { mode: 'kh' | 'kl'; n: number } }
  | { kind: 'const'; sign: 1 | -1; value: number }

export interface RolledDie { value: number; kept: boolean }
export interface RolledTerm { term: Term; dice: RolledDie[]; subtotal: number }
export interface RollResult { expression: string; terms: RolledTerm[]; total: number }

const MAX_DICE = 100
const MAX_SIDES = 1000

export function parseExpression(src: string): Term[] {
  const s = src.replace(/\s+/g, '').toLowerCase()
  if (!s) throw new Error('Enter an expression such as 4d6kh3+2.')
  const re = /([+-]?)(?:(\d*)d(%|\d+)(?:(kh|kl)(\d+))?|(\d+))/y
  const terms: Term[] = []
  let pos = 0
  while (pos < s.length) {
    re.lastIndex = pos
    const m = re.exec(s)
    if (!m) throw new Error(`Cannot read "${s.slice(pos)}". Use forms like 2d6+3 or 4d6kh3.`)
    pos = re.lastIndex
    const sign: 1 | -1 = m[1] === '-' ? -1 : 1
    if (m[6] !== undefined) {
      terms.push({ kind: 'const', sign, value: Number(m[6]) })
      continue
    }
    const count = m[2] === '' || m[2] === undefined ? 1 : Number(m[2])
    const sides = m[3] === '%' ? 100 : Number(m[3])
    if (count < 1 || count > MAX_DICE) throw new Error(`Use 1 to ${MAX_DICE} dice per term.`)
    if (sides < 2 || sides > MAX_SIDES) throw new Error(`Die sides must be 2 to ${MAX_SIDES}.`)
    let keep: { mode: 'kh' | 'kl'; n: number } | undefined
    if (m[4]) {
      const n = Number(m[5])
      if (n < 1 || n > count) throw new Error(`Keep count must be 1 to ${count} for ${count}d${sides}.`)
      keep = { mode: m[4] as 'kh' | 'kl', n }
    }
    terms.push({ kind: 'dice', sign, count, sides, keep })
  }
  return terms
}

/** Uniform integer in [1, sides] via rejection sampling on crypto bytes. */
export function randomDie(sides: number, rand: (n: number) => number = cryptoInt): number {
  return rand(sides) + 1
}

function cryptoInt(n: number): number {
  const max = 0x100000000 - (0x100000000 % n)
  const buf = new Uint32Array(1)
  let x: number
  do {
    globalThis.crypto.getRandomValues(buf)
    x = buf[0]
  } while (x >= max)
  return x % n
}

export function roll(src: string, rand?: (n: number) => number): RollResult {
  const terms = parseExpression(src)
  let total = 0
  const out: RolledTerm[] = terms.map((term) => {
    if (term.kind === 'const') {
      const subtotal = term.sign * term.value
      total += subtotal
      return { term, dice: [], subtotal }
    }
    const values = Array.from({ length: term.count }, () => randomDie(term.sides, rand))
    const dice: RolledDie[] = values.map((value) => ({ value, kept: true }))
    if (term.keep) {
      const order = dice.map((d, i) => i).sort((a, b) => dice[a].value - dice[b].value)
      const keepIdx = term.keep.mode === 'kh' ? order.slice(-term.keep.n) : order.slice(0, term.keep.n)
      dice.forEach((d, i) => { d.kept = keepIdx.includes(i) })
    }
    const sum = dice.reduce((acc, d) => acc + (d.kept ? d.value : 0), 0)
    const subtotal = term.sign * sum
    total += subtotal
    return { term, dice, subtotal }
  })
  return { expression: src.trim(), terms: out, total }
}

/** Exact distribution is avoided; Monte Carlo is the estimate the UI labels as such. */
export function simulate(src: string, runs: number, rand?: (n: number) => number): { totals: number[]; mean: number } {
  const totals: number[] = []
  let sum = 0
  for (let i = 0; i < runs; i++) {
    const t = roll(src, rand).total
    totals.push(t)
    sum += t
  }
  return { totals, mean: runs ? sum / runs : 0 }
}

/** Bucket totals into bins for a bar histogram.
 * ponytail: one bin per integer total, so very wide ranges get many bars; add binning when a range over ~200 is common. */
export function histogram(totals: number[]): { value: number; count: number }[] {
  if (!totals.length) return []
  const min = Math.min(...totals)
  const max = Math.max(...totals)
  const counts = new Map<number, number>()
  for (let v = min; v <= max; v++) counts.set(v, 0)
  for (const t of totals) counts.set(t, (counts.get(t) ?? 0) + 1)
  return [...counts.entries()].map(([value, count]) => ({ value, count }))
}
