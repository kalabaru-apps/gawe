/** Step-by-step fraction arithmetic. Pure, no DOM. Inputs are already-parsed {num, den}. */
import type { Step, Tx } from './steps-matrix.ts'

export interface Frac { num: number; den: number }
export type FracOp = '+' | '-' | '*' | '/'

const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b))
const lcm = (a: number, b: number) => Math.abs(a * b) / (gcd(a, b) || 1)
const f = (x: Frac) => (x.den === 1 ? `${x.num}` : `${x.num}/${x.den}`)

export function mixed(x: Frac): string {
  if (x.den === 1 || Math.abs(x.num) < x.den) return f(x)
  const w = Math.trunc(x.num / x.den)
  const r = Math.abs(x.num % x.den)
  return r === 0 ? `${w}` : `${w} ${r}/${x.den}`
}

function simplify(n: number, d: number, tx: Tx, out: Step[]): Frac {
  if (d < 0) { n = -n; d = -d }
  const g = gcd(n, d) || 1
  if (g === 1) {
    out.push({ text: tx(`gcd(${Math.abs(n)}, ${d}) = 1, already in lowest terms.`, `gcd(${Math.abs(n)}, ${d}) = 1, sudah paling sederhana.`), math: f({ num: n, den: d }) })
  } else {
    out.push({ text: tx(`gcd(${Math.abs(n)}, ${d}) = ${g}. Divide top and bottom by ${g}.`, `gcd(${Math.abs(n)}, ${d}) = ${g}. Bagi pembilang dan penyebut dengan ${g}.`), math: `${n}/${d} = ${n / g}/${d / g}` })
  }
  return { num: n / g, den: d / g }
}

export function fractionSteps(a: Frac, op: FracOp, b: Frac, tx: Tx): Step[] {
  const out: Step[] = []
  const sym = op === '*' ? '×' : op === '/' ? '÷' : op === '-' ? '−' : '+'
  out.push({ text: tx('Problem.', 'Soal.'), math: `${f(a)} ${sym} ${f(b)}` })
  let n: number
  let d: number
  if (op === '+' || op === '-') {
    const L = lcm(a.den, b.den)
    out.push({ text: tx(`Common denominator = lcm(${a.den}, ${b.den}) = ${L}.`, `Penyebut sama = kpk(${a.den}, ${b.den}) = ${L}.`) })
    const an = a.num * (L / a.den)
    const bn = b.num * (L / b.den)
    out.push({
      text: tx(`Rewrite each fraction over ${L}.`, `Ubah tiap pecahan ke penyebut ${L}.`),
      math: `${f(a)} = ${an}/${L},  ${f(b)} = ${bn}/${L}`,
    })
    n = op === '+' ? an + bn : an - bn
    d = L
    out.push({ text: tx(op === '+' ? 'Add the numerators.' : 'Subtract the numerators.', op === '+' ? 'Jumlahkan pembilang.' : 'Kurangkan pembilang.'), math: `${an}/${L} ${sym} ${bn}/${L} = ${n}/${d}` })
  } else if (op === '*') {
    n = a.num * b.num
    d = a.den * b.den
    out.push({ text: tx('Multiply numerators and denominators.', 'Kalikan pembilang dan penyebut.'), math: `(${a.num} × ${b.num}) / (${a.den} × ${b.den}) = ${n}/${d}` })
  } else {
    if (b.num === 0) {
      out.push({ text: tx('Cannot divide by zero.', 'Tidak bisa dibagi nol.') })
      return out
    }
    out.push({ text: tx('Dividing = multiplying by the reciprocal of the second fraction.', 'Membagi = mengalikan dengan kebalikan pecahan kedua.'), math: `${f(a)} × ${b.num < 0 ? '-' : ''}${b.den}/${Math.abs(b.num)}` })
    n = a.num * b.den
    d = a.den * b.num
    if (d < 0) { n = -n; d = -d }
    out.push({ text: tx('Multiply numerators and denominators.', 'Kalikan pembilang dan penyebut.'), math: `${n}/${d}` })
  }
  const r = simplify(n, d, tx, out)
  out.push({ text: tx('Result.', 'Hasil.'), math: f(r) })
  if (r.den !== 1 && Math.abs(r.num) > r.den) {
    out.push({ text: tx('As a mixed number.', 'Sebagai bilangan campuran.'), math: `${r.num}/${r.den} = ${mixed(r)}` })
  }
  return out
}
