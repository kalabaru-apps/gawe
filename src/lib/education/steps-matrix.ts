/** Step-by-step matrix working with exact rational arithmetic (BigInt). Pure, no DOM. */

export interface Step { text: string; math?: string }
export type Tx = (en: string, id: string) => string
type R = { n: bigint; d: bigint }
type M = R[][]

const B = (x: number | string) => BigInt(x)
const bpow = (b: bigint, e: number) => { let r = B(1); for (let i = 0; i < e; i++) r *= b; return r }
const babs = (a: bigint) => (a < B(0) ? -a : a)
const bgcd = (a: bigint, b: bigint): bigint => (b === B(0) ? babs(a) : bgcd(b, a % b))
export const rat = (n: bigint, d: bigint = B(1)): R => {
  if (d < B(0)) { n = -n; d = -d }
  const g = bgcd(n, d) || B(1)
  return { n: n / g, d: d / g }
}
const add = (a: R, b: R) => rat(a.n * b.d + b.n * a.d, a.d * b.d)
const sub = (a: R, b: R) => rat(a.n * b.d - b.n * a.d, a.d * b.d)
const mul = (a: R, b: R) => rat(a.n * b.n, a.d * b.d)
const div = (a: R, b: R) => rat(a.n * b.d, a.d * b.n)
const neg = (a: R) => rat(-a.n, a.d)
const isZero = (a: R) => a.n === B(0)
const ONE = rat(B(1))
const ZERO = rat(B(0))

/** Float to rational via its decimal text. ponytail: values beyond 1e21 or non-finite become 0, add BigNumber input when needed. */
export function toRat(x: number): R {
  if (!Number.isFinite(x)) return ZERO
  let s = x.toString()
  if (/e/i.test(s)) s = x.toFixed(10)
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(s)
  if (!m) return ZERO
  const frac = m[3] ?? ''
  return rat(BigInt((m[1] ?? '') + m[2] + frac), bpow(B(10), frac.length))
}
export const fmtR = (a: R) => (a.d === B(1) ? a.n.toString() : `${a.n}/${a.d}`)
const fmtRow = (r: R[]) => r.map(fmtR).join('  ')
const fmtM = (m: M) => m.map((r) => `[ ${fmtRow(r)} ]`).join('\n')
const toM = (m: number[][]): M => m.map((r) => r.map(toRat))
const wrap = (a: R) => (a.n < B(0) ? `(${fmtR(a)})` : fmtR(a))

function det(m: M): R {
  const n = m.length
  if (n === 1) return m[0][0]
  let t = ZERO
  for (let j = 0; j < n; j++) {
    const minor = m.slice(1).map((r) => r.filter((_, c) => c !== j))
    const term = mul(m[0][j], det(minor))
    t = j % 2 === 0 ? add(t, term) : sub(t, term)
  }
  return t
}

/** Determinant working: formula for 1x1/2x2, cofactor expansion for 3x3, row reduction for larger. */
export function determinantSteps(a: number[][], tx: Tx): Step[] {
  const m = toM(a)
  const n = m.length
  const out: Step[] = []
  if (n === 1) {
    out.push({ text: tx('1x1 matrix: determinant is the single entry.', 'Matriks 1x1: determinan adalah entri tunggal.'), math: `det = ${fmtR(m[0][0])}` })
    return out
  }
  if (n === 2) {
    const [[p, q], [r, s]] = m
    out.push({ text: tx('2x2 formula: det = ad - bc.', 'Rumus 2x2: det = ad - bc.') })
    out.push({ text: tx('Substitute the entries.', 'Substitusi entri.'), math: `det = ${wrap(p)}*${wrap(s)} - ${wrap(q)}*${wrap(r)}` })
    out.push({ text: tx('Multiply.', 'Kalikan.'), math: `det = ${fmtR(mul(p, s))} - ${fmtR(mul(q, r))}` })
    out.push({ text: tx('Result.', 'Hasil.'), math: `det = ${fmtR(det(m))}` })
    return out
  }
  if (n === 3) {
    out.push({ text: tx('Cofactor expansion along row 1: det = sum of a1j * (-1)^(1+j) * M1j.', 'Ekspansi kofaktor sepanjang baris 1: det = jumlah a1j * (-1)^(1+j) * M1j.') })
    let total = ZERO
    const parts: string[] = []
    for (let j = 0; j < 3; j++) {
      const minor = m.slice(1).map((r) => r.filter((_, c) => c !== j))
      const md = det(minor)
      const sign = j % 2 === 0 ? ONE : neg(ONE)
      const term = mul(mul(sign, m[0][j]), md)
      total = add(total, term)
      parts.push(fmtR(term))
      out.push({
        text: tx(`Minor M1${j + 1} (delete row 1, column ${j + 1}) = ${fmtR(md)}`, `Minor M1${j + 1} (hapus baris 1, kolom ${j + 1}) = ${fmtR(md)}`),
        math: `M1${j + 1} = ${wrap(minor[0][0])}*${wrap(minor[1][1])} - ${wrap(minor[0][1])}*${wrap(minor[1][0])} = ${fmtR(md)}`,
      })
      out.push({ text: tx(`Term ${j + 1}: sign * a1${j + 1} * M1${j + 1}`, `Suku ${j + 1}: tanda * a1${j + 1} * M1${j + 1}`), math: `${j % 2 === 0 ? '+' : '-'}${wrap(m[0][j])} * ${wrap(md)} = ${fmtR(term)}` })
    }
    out.push({ text: tx('Add the terms.', 'Jumlahkan suku-suku.'), math: `det = ${parts.join(' + ')} = ${fmtR(total)}` })
    return out
  }
  // n >= 4: row reduction to upper triangular, track swaps and scaling
  out.push({ text: tx('Row reduction to upper-triangular form. Row swaps flip the sign; adding a multiple of a row changes nothing; det = product of the diagonal.', 'Reduksi baris ke bentuk segitiga atas. Tukar baris membalik tanda; menambah kelipatan baris tidak mengubah apa pun; det = hasil kali diagonal.') })
  const w = m.map((r) => [...r])
  let sign = ONE
  for (let c = 0; c < n; c++) {
    let p = -1
    for (let r = c; r < n; r++) if (!isZero(w[r][c])) { p = r; break }
    if (p < 0) {
      out.push({ text: tx(`Column ${c + 1} has no pivot, so det = 0.`, `Kolom ${c + 1} tanpa pivot, jadi det = 0.`), math: 'det = 0' })
      return out
    }
    if (p !== c) {
      ;[w[p], w[c]] = [w[c], w[p]]
      sign = neg(sign)
      out.push({ text: tx(`Swap R${c + 1} and R${p + 1} (sign flips).`, `Tukar R${c + 1} dan R${p + 1} (tanda berbalik).`), math: fmtM(w) })
    }
    for (let r = c + 1; r < n; r++) {
      if (isZero(w[r][c])) continue
      const f = div(w[r][c], w[c][c])
      w[r] = w[r].map((v, k) => sub(v, mul(f, w[c][k])))
      out.push({ text: tx(`R${r + 1} = R${r + 1} - (${fmtR(f)}) * R${c + 1}`, `R${r + 1} = R${r + 1} - (${fmtR(f)}) * R${c + 1}`), math: fmtM(w) })
    }
  }
  const diag = w.map((r, i) => r[i])
  const res = diag.reduce((acc, v) => mul(acc, v), sign)
  out.push({ text: tx('Multiply the diagonal (times the sign from swaps).', 'Kalikan diagonal (dengan tanda dari penukaran).'), math: `det = ${sign.n < B(0) ? '-' : ''}${diag.map(wrap).join(' * ')} = ${fmtR(res)}` })
  return out
}

/** Gauss-Jordan on [A | I]. Singular matrices end with an explanation. */
export function inverseSteps(a: number[][], tx: Tx): Step[] {
  const n = a.length
  const w: M = toM(a).map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? ONE : ZERO))])
  const show = () => w.map((r) => `[ ${fmtRow(r.slice(0, n))} | ${fmtRow(r.slice(n))} ]`).join('\n')
  const out: Step[] = [{ text: tx('Augment A with the identity: [A | I]. Row-reduce until the left side is I; the right side is then A^-1.', 'Gabungkan A dengan identitas: [A | I]. Reduksi baris sampai sisi kiri menjadi I; sisi kanan menjadi A^-1.'), math: show() }]
  for (let c = 0; c < n; c++) {
    let p = -1
    for (let r = c; r < n; r++) if (!isZero(w[r][c])) { p = r; break }
    if (p < 0) {
      out.push({ text: tx(`No pivot in column ${c + 1}: the matrix is singular (det = 0), no inverse exists.`, `Tidak ada pivot di kolom ${c + 1}: matriks singular (det = 0), invers tidak ada.`) })
      return out
    }
    if (p !== c) {
      ;[w[p], w[c]] = [w[c], w[p]]
      out.push({ text: tx(`Swap R${c + 1} and R${p + 1}.`, `Tukar R${c + 1} dan R${p + 1}.`), math: show() })
    }
    const pv = w[c][c]
    if (!(pv.n === B(1) && pv.d === B(1))) {
      w[c] = w[c].map((v) => div(v, pv))
      out.push({ text: tx(`R${c + 1} = R${c + 1} / (${fmtR(pv)})  (make the pivot 1)`, `R${c + 1} = R${c + 1} / (${fmtR(pv)})  (jadikan pivot 1)`), math: show() })
    }
    for (let r = 0; r < n; r++) {
      if (r === c || isZero(w[r][c])) continue
      const f = w[r][c]
      w[r] = w[r].map((v, k) => sub(v, mul(f, w[c][k])))
      out.push({ text: tx(`R${r + 1} = R${r + 1} - (${fmtR(f)}) * R${c + 1}`, `R${r + 1} = R${r + 1} - (${fmtR(f)}) * R${c + 1}`), math: show() })
    }
  }
  out.push({ text: tx('Left side is I, so the right side is the inverse.', 'Sisi kiri adalah I, jadi sisi kanan adalah invers.'), math: fmtM(w.map((r) => r.slice(n))) })
  return out
}

/** Reduced row echelon form of an m x n matrix (an augmented system [A | b] works too). */
export function rrefSteps(a: number[][], tx: Tx): Step[] {
  const w = toM(a)
  const rows = w.length
  const cols = w[0]?.length ?? 0
  const out: Step[] = [{ text: tx('Start matrix.', 'Matriks awal.'), math: fmtM(w) }]
  let lead = 0
  for (let c = 0; c < cols && lead < rows; c++) {
    let p = -1
    for (let r = lead; r < rows; r++) if (!isZero(w[r][c])) { p = r; break }
    if (p < 0) continue
    if (p !== lead) {
      ;[w[p], w[lead]] = [w[lead], w[p]]
      out.push({ text: tx(`Swap R${lead + 1} and R${p + 1}.`, `Tukar R${lead + 1} dan R${p + 1}.`), math: fmtM(w) })
    }
    const pv = w[lead][c]
    if (!(pv.n === B(1) && pv.d === B(1))) {
      w[lead] = w[lead].map((v) => div(v, pv))
      out.push({ text: tx(`R${lead + 1} = R${lead + 1} / (${fmtR(pv)})`, `R${lead + 1} = R${lead + 1} / (${fmtR(pv)})`), math: fmtM(w) })
    }
    for (let r = 0; r < rows; r++) {
      if (r === lead || isZero(w[r][c])) continue
      const f = w[r][c]
      w[r] = w[r].map((v, k) => sub(v, mul(f, w[lead][k])))
      out.push({ text: tx(`R${r + 1} = R${r + 1} - (${fmtR(f)}) * R${lead + 1}`, `R${r + 1} = R${r + 1} - (${fmtR(f)}) * R${lead + 1}`), math: fmtM(w) })
    }
    lead++
  }
  out.push({ text: tx(`Reduced row echelon form. Rank = ${lead}.`, `Bentuk eselon baris tereduksi. Rank = ${lead}.`), math: fmtM(w) })
  return out
}

/** One line per result entry: c_ij = sum of a_ik * b_kj. */
export function multiplySteps(a: number[][], b: number[][], tx: Tx): Step[] {
  const A = toM(a)
  const B = toM(b)
  const out: Step[] = [{ text: tx('Entry c(i,j) = sum over k of a(i,k) * b(k,j).', 'Entri c(i,j) = jumlah a(i,k) * b(k,j) untuk semua k.') }]
  for (let i = 0; i < A.length; i++) {
    for (let j = 0; j < B[0].length; j++) {
      let s = ZERO
      const prods: string[] = []
      const terms: string[] = []
      for (let k = 0; k < B.length; k++) {
        prods.push(`${wrap(A[i][k])}*${wrap(B[k][j])}`)
        const t = mul(A[i][k], B[k][j])
        terms.push(fmtR(t))
        s = add(s, t)
      }
      out.push({ text: `c(${i + 1},${j + 1})`, math: `${prods.join(' + ')} = ${terms.join(' + ')} = ${fmtR(s)}` })
    }
  }
  return out
}

export function entrywiseSteps(a: number[][], b: number[][], sign: 1 | -1, tx: Tx): Step[] {
  const A = toM(a)
  const B = toM(b)
  const out: Step[] = [{ text: sign === 1 ? tx('Add matching entries.', 'Jumlahkan entri yang sesuai.') : tx('Subtract matching entries.', 'Kurangkan entri yang sesuai.') }]
  for (let i = 0; i < A.length; i++) {
    for (let j = 0; j < A[0].length; j++) {
      const r = sign === 1 ? add(A[i][j], B[i][j]) : sub(A[i][j], B[i][j])
      out.push({ text: `(${i + 1},${j + 1})`, math: `${wrap(A[i][j])} ${sign === 1 ? '+' : '-'} ${wrap(B[i][j])} = ${fmtR(r)}` })
    }
  }
  return out
}

export function transposeSteps(a: number[][], tx: Tx): Step[] {
  return [
    { text: tx('Rows become columns: (A^T)(j,i) = A(i,j).', 'Baris menjadi kolom: (A^T)(j,i) = A(i,j).') },
    { text: tx('Result.', 'Hasil.'), math: fmtM(a[0].map((_, j) => a.map((row) => toRat(row[j])))) },
  ]
}

export function matrixSteps(op: string, a: number[][], b: number[][], tx: Tx): Step[] {
  if (!a.length || !a[0]?.length) return []
  switch (op) {
    case 'determinant': return determinantSteps(a, tx)
    case 'inverse': return inverseSteps(a, tx)
    case 'multiply': return multiplySteps(a, b, tx)
    case 'add': return entrywiseSteps(a, b, 1, tx)
    case 'subtract': return entrywiseSteps(a, b, -1, tx)
    case 'transpose': return transposeSteps(a, tx)
    default: return []
  }
}
