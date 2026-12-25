/** Indonesian number to words (terbilang), for amounts in letters and contracts. Integers only. */
const UNITS = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan']

function below1000(n: number): string {
  const parts: string[] = []
  const h = Math.floor(n / 100)
  const r = n % 100
  if (h === 1) parts.push('seratus')
  else if (h > 1) parts.push(`${UNITS[h]} ratus`)
  if (r >= 10 && r < 20) {
    parts.push(r === 10 ? 'sepuluh' : r === 11 ? 'sebelas' : `${UNITS[r - 10]} belas`)
  } else {
    const t = Math.floor(r / 10), u = r % 10
    if (t === 1) parts.push('sepuluh')
    else if (t > 1) parts.push(`${UNITS[t]} puluh`)
    if (u) parts.push(UNITS[u])
  }
  return parts.join(' ')
}

/** Returns the words for a non-negative integer, e.g. 1234 -> "seribu dua ratus tiga puluh empat". */
export function terbilang(value: number): string {
  if (!Number.isInteger(value) || value < 0) throw new RangeError('terbilang needs a non-negative integer')
  if (value === 0) return 'nol'
  const groups: [number, string][] = [
    [1e12, 'triliun'], [1e9, 'miliar'], [1e6, 'juta'], [1000, 'ribu'],
  ]
  let rest = value
  const out: string[] = []
  for (const [size, name] of groups) {
    const q = Math.floor(rest / size)
    if (q > 0) {
      // "seribu" for exactly one thousand, otherwise "<n> ribu"
      out.push(size === 1000 && q === 1 ? 'seribu' : `${below1000(q)} ${name}`)
      rest %= size
    }
  }
  if (rest > 0) out.push(below1000(rest))
  return out.join(' ').replace(/\s+/g, ' ').trim()
}

/** Rupiah amount in words, e.g. 1500000 -> "satu juta lima ratus ribu rupiah". */
export function rupiahWords(value: number): string {
  return `${terbilang(Math.round(value))} rupiah`
}
