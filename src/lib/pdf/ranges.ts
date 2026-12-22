// Page-range text such as "1-3, 5, 8-" to zero-based page indices. Pure.

/** "1-3,5,8-" with 10 pages gives [0,1,2,4,7,8,9]. Returns an error string for bad input. Order is kept, duplicates removed. */
export function parsePageRanges(text: string, pageCount: number): { pages: number[]; error: string } {
  const src = text.trim()
  if (!src) return { pages: [], error: '' }
  const seen = new Set<number>()
  const pages: number[] = []
  for (const raw of src.split(',')) {
    const part = raw.trim()
    if (!part) continue
    const m = part.match(/^(\d*)\s*-\s*(\d*)$/) ?? part.match(/^(\d+)$/)
    if (!m) return { pages: [], error: `"${part}" is not a page or range. Use 1-3, 5, 8-` }
    let from: number
    let to: number
    if (m.length === 2) {
      from = to = Number(m[1])
    } else {
      from = m[1] === '' ? 1 : Number(m[1])
      to = m[2] === '' ? pageCount : Number(m[2])
    }
    if (from < 1 || to < 1) return { pages: [], error: 'Pages start at 1.' }
    if (from > pageCount || to > pageCount) return { pages: [], error: `This PDF has ${pageCount} page${pageCount === 1 ? '' : 's'}.` }
    if (from > to) return { pages: [], error: `"${part}" goes backwards.` }
    for (let p = from; p <= to; p++) {
      if (!seen.has(p - 1)) { seen.add(p - 1); pages.push(p - 1) }
    }
  }
  return { pages, error: '' }
}

/** Zero-based indices to compact text: [0,1,2,4] gives "1-3, 5". */
export function formatPageRanges(indices: number[]): string {
  const sorted = [...new Set(indices)].sort((a, b) => a - b)
  const out: string[] = []
  for (let i = 0; i < sorted.length; ) {
    let j = i
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++
    out.push(j > i ? `${sorted[i] + 1}-${sorted[j] + 1}` : `${sorted[i] + 1}`)
    i = j + 1
  }
  return out.join(', ')
}
