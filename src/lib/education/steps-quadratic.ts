/** Step-by-step quadratic a x^2 + b x + c = 0. Pure, no DOM. */
import type { Step, Tx } from './steps-matrix.ts'

const g = (n: number) => (Number.isInteger(n) ? String(n) : String(parseFloat(n.toFixed(6))))
const p = (n: number) => (n < 0 ? `(${g(n)})` : g(n))

export function quadraticSteps(a: number, b: number, c: number, tx: Tx): Step[] {
  if (a === 0 || ![a, b, c].every(Number.isFinite)) return []
  const out: Step[] = []
  const D = b * b - 4 * a * c
  out.push({ text: tx('Discriminant D = b^2 - 4ac.', 'Diskriminan D = b^2 - 4ac.'), math: `D = ${p(b)}^2 - 4*${p(a)}*${p(c)} = ${g(b * b)} ${a * c < 0 ? '+' : '-'} ${g(Math.abs(4 * a * c))} = ${g(D)}` })
  const h = -b / (2 * a)
  if (D > 0) {
    const s = Math.sqrt(D)
    out.push({ text: tx('D > 0: two distinct real roots, x = (-b ± sqrt(D)) / 2a.', 'D > 0: dua akar real berbeda, x = (-b ± akar(D)) / 2a.'), math: `sqrt(D) = ${g(s)}\nx1 = (${g(-b)} + ${g(s)}) / ${g(2 * a)} = ${g((-b + s) / (2 * a))}\nx2 = (${g(-b)} - ${g(s)}) / ${g(2 * a)} = ${g((-b - s) / (2 * a))}` })
  } else if (D === 0) {
    out.push({ text: tx('D = 0: one repeated real root, x = -b / 2a.', 'D = 0: satu akar real kembar, x = -b / 2a.'), math: `x = ${g(-b)} / ${g(2 * a)} = ${g(h)}` })
  } else {
    const im = Math.sqrt(-D) / (2 * a)
    out.push({ text: tx('D < 0: no real roots; complex pair x = -b/2a ± i*sqrt(-D)/2a.', 'D < 0: tidak ada akar real; pasangan kompleks x = -b/2a ± i*akar(-D)/2a.'), math: `real = ${g(h)}, imaginary = ±${g(Math.abs(im))}\nx1 = ${g(h)} + ${g(Math.abs(im))}i\nx2 = ${g(h)} - ${g(Math.abs(im))}i` })
  }
  const k = c - (b * b) / (4 * a)
  out.push({ text: tx('Completing the square: factor out a, add and subtract (b/2a)^2.', 'Melengkapkan kuadrat: keluarkan a, tambah dan kurangi (b/2a)^2.'), math: `${g(a)}(x^2 + ${p(b / a)}x) + ${p(c)}\n= ${g(a)}(x + ${p(b / (2 * a))})^2 + (${p(c)} - ${g((b * b) / (4 * a))})` })
  out.push({ text: tx('Vertex form a(x - h)^2 + k, vertex (h, k).', 'Bentuk puncak a(x - h)^2 + k, titik puncak (h, k).'), math: `y = ${g(a)}(x - ${p(h)})^2 + ${p(k)}\nvertex = (${g(h)}, ${g(k)})` })
  return out
}
