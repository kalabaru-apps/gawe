/** Step-by-step descriptive statistics. Pure, no DOM. Quartiles use the inclusive linear method (Excel QUARTILE.INC / R type 7). */
import type { Step, Tx } from './steps-matrix.ts'

const g = (n: number) => (Number.isInteger(n) ? String(n) : String(parseFloat(n.toPrecision(10))))
const list = (a: number[], max = 12) => (a.length > max ? `${a.slice(0, max).map(g).join(', ')}, ... (${a.length})` : a.map(g).join(', '))

export function quartileInc(sorted: number[], q: number): number {
  const pos = q * (sorted.length - 1)
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}

export function statsSteps(values: number[], tx: Tx): Step[] {
  const n = values.length
  if (n === 0) return []
  const out: Step[] = []
  const sorted = [...values].sort((a, b) => a - b)
  const sum = values.reduce((s, v) => s + v, 0)
  const mean = sum / n
  out.push({ text: tx(`Mean = sum / n, with n = ${n}.`, `Rata-rata = jumlah / n, dengan n = ${n}.`), math: `${list(values)}\nsum = ${g(sum)}\nmean = ${g(sum)} / ${n} = ${g(mean)}` })

  const mid = Math.floor(n / 2)
  out.push({
    text: tx('Median: sort, then take the middle value (average the two middle values when n is even).', 'Median: urutkan, lalu ambil nilai tengah (rata-rata dua nilai tengah bila n genap).'),
    math: `${list(sorted)}\n` + (n % 2 === 1 ? `median = x(${mid + 1}) = ${g(sorted[mid])}` : `median = (${g(sorted[mid - 1])} + ${g(sorted[mid])}) / 2 = ${g((sorted[mid - 1] + sorted[mid]) / 2)}`),
  })

  const devs = values.map((v) => v - mean)
  const sq = devs.map((d) => d * d)
  const ss = sq.reduce((s, v) => s + v, 0)
  out.push({ text: tx('Deviations from the mean (x - mean) and their squares.', 'Selisih terhadap rata-rata (x - rata-rata) dan kuadratnya.'), math: values.map((v, i) => `(${g(v)} - ${g(mean)})^2 = ${g(sq[i])}`).slice(0, 20).join('\n') + (n > 20 ? '\n...' : '') })
  out.push({ text: tx('Sum of squared deviations (SS).', 'Jumlah kuadrat selisih (SS).'), math: `SS = ${g(ss)}` })
  const pv = ss / n
  out.push({ text: tx('Population variance = SS / n; standard deviation = square root.', 'Varians populasi = SS / n; simpangan baku = akarnya.'), math: `variance = ${g(ss)} / ${n} = ${g(pv)}\nsd = sqrt(${g(pv)}) = ${g(Math.sqrt(pv))}` })
  if (n > 1) {
    const sv = ss / (n - 1)
    out.push({ text: tx('Sample variance = SS / (n - 1) (Bessel correction); standard deviation = square root.', 'Varians sampel = SS / (n - 1) (koreksi Bessel); simpangan baku = akarnya.'), math: `variance = ${g(ss)} / ${n - 1} = ${g(sv)}\nsd = sqrt(${g(sv)}) = ${g(Math.sqrt(sv))}` })
  } else {
    out.push({ text: tx('Sample variance needs n >= 2.', 'Varians sampel butuh n >= 2.') })
  }
  const lines = [0.25, 0.75].map((q, i) => {
    const pos = q * (n - 1)
    return `Q${i * 2 + 1}: position = ${q} * (${n} - 1) = ${g(pos)} (0-based), Q${i * 2 + 1} = ${g(quartileInc(sorted, q))}`
  })
  out.push({
    text: tx('Quartiles: inclusive linear interpolation (Excel QUARTILE.INC, R type 7). Other tools may use other methods and differ slightly.', 'Kuartil: interpolasi linear inklusif (Excel QUARTILE.INC, R tipe 7). Alat lain bisa memakai metode lain dan hasilnya sedikit berbeda.'),
    math: `${lines.join('\n')}\nIQR = ${g(quartileInc(sorted, 0.75) - quartileInc(sorted, 0.25))}`,
  })
  return out
}
