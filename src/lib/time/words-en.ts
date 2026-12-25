// Integer to English words, for the Terbilang tool's English line. Pure, no DOM.
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']

function below1000(n: number): string {
  const h = Math.floor(n / 100), r = n % 100
  const parts: string[] = []
  if (h) parts.push(`${ONES[h]} hundred`)
  if (r) parts.push(r < 20 ? ONES[r] : r % 10 ? `${TENS[Math.floor(r / 10)]}-${ONES[r % 10]}` : TENS[Math.floor(r / 10)])
  return parts.join(' ')
}

/** Non-negative integer below 1e15, e.g. 1234 -> "one thousand two hundred thirty-four". */
export function numberToWordsEn(value: number): string {
  if (!Number.isInteger(value) || value < 0 || value >= 1e15) throw new RangeError('integer 0 to 999999999999999 only')
  if (value === 0) return 'zero'
  const groups: [number, string][] = [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1000, 'thousand']]
  let rest = value
  const out: string[] = []
  for (const [size, name] of groups) {
    const q = Math.floor(rest / size)
    if (q > 0) {
      out.push(`${below1000(q)} ${name}`)
      rest %= size
    }
  }
  if (rest > 0) out.push(below1000(rest))
  return out.join(' ')
}
