// Card sorting analysis: CSV in, co-occurrence similarity, single-linkage clustering, text dendrogram. Pure: no React, no DOM.
// ponytail: single linkage chains loosely related cards together on big sets. Add average linkage when clusters look stringy.
import Papa from 'papaparse'

export interface SortRow { participant: string; card: string; group: string }
export interface ParseResult { rows: SortRow[]; errors: string[] }

/** CSV with columns participant, card, group. A header row is optional. Bad lines are reported, not dropped silently. */
export function parseSortCsv(text: string, cards: string[]): ParseResult {
  const grid = Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), { delimiter: ',', skipEmptyLines: true }).data
  const known = new Set(cards)
  const rows: SortRow[] = []
  const errors: string[] = []
  grid.forEach((cells, i) => {
    const [p = '', c = '', g = ''] = cells.map((s) => String(s).trim())
    if (i === 0 && p.toLowerCase() === 'participant') return
    if (!p || !c || !g) { errors.push(`Line ${i + 1}: needs participant, card, group`); return }
    if (!known.has(c)) { errors.push(`Line ${i + 1}: unknown card "${c}"`); return }
    rows.push({ participant: p, card: c, group: g })
  })
  return { rows, errors }
}

/** Rows for one finished session: groups maps group name to the cards placed in it. */
export function sessionRows(participant: string, groups: Record<string, string[]>): SortRow[] {
  return Object.entries(groups).flatMap(([group, cards]) => cards.map((card) => ({ participant, card, group })))
}

/**
 * Similarity between cards i and j: participants who put both in one group, divided by
 * participants who sorted both. Diagonal is 1. Pairs nobody sorted together stay 0.
 */
export function similarity(cards: string[], rows: SortRow[]): number[][] {
  const n = cards.length
  const idx = new Map(cards.map((c, i) => [c, i]))
  const byParticipant = new Map<string, Map<number, string>>()
  for (const r of rows) {
    const i = idx.get(r.card)
    if (i === undefined) continue
    let m = byParticipant.get(r.participant)
    if (!m) byParticipant.set(r.participant, (m = new Map()))
    m.set(i, r.group) // same card twice from one participant: last one wins
  }
  const together = Array.from({ length: n }, () => new Array<number>(n).fill(0))
  const both = Array.from({ length: n }, () => new Array<number>(n).fill(0))
  for (const m of byParticipant.values()) {
    const placed = [...m.keys()]
    for (const a of placed) for (const b of placed) {
      if (a >= b) continue
      both[a][b]++
      if (m.get(a) === m.get(b)) together[a][b]++
    }
  }
  const sim: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j): number => (i === j ? 1 : 0)))
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
    const s = both[a][b] ? together[a][b] / both[a][b] : 0
    sim[a][b] = s
    sim[b][a] = s
  }
  return sim
}

export interface Merge { id: number; a: number; b: number; left: number[]; right: number[]; similarity: number }

/** Agglomerative clustering, single linkage on similarity (most similar pair merges first). Ties go to the lower index. */
export function singleLinkage(sim: number[][]): Merge[] {
  const n = sim.length
  let active = Array.from({ length: n }, (_, i) => ({ id: i, members: [i] }))
  const merges: Merge[] = []
  while (active.length > 1) {
    let best = -Infinity
    let bi = 0
    let bj = 1
    for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) {
      let s = -Infinity
      for (const a of active[i].members) for (const b of active[j].members) s = Math.max(s, sim[a][b])
      if (s > best) { best = s; bi = i; bj = j }
    }
    const A = active[bi]
    const B = active[bj]
    const merge: Merge = { id: n + merges.length, a: A.id, b: B.id, left: A.members, right: B.members, similarity: best }
    merges.push(merge)
    active = active.filter((_, k) => k !== bi && k !== bj)
    active.push({ id: merge.id, members: [...A.members, ...B.members] })
  }
  return merges
}

/** Merge order as numbered lines: "1. [A, B] + [C] at 0.67". */
export function mergeOrderText(labels: string[], merges: Merge[]): string {
  return merges
    .map((m, k) => `${k + 1}. [${m.left.map((i) => labels[i]).join(', ')}] + [${m.right.map((i) => labels[i]).join(', ')}] at ${m.similarity.toFixed(2)}`)
    .join('\n')
}

/** Text dendrogram: indented tree, each merge shows its similarity. Leaves are "- label". */
export function dendrogramText(labels: string[], merges: Merge[]): string {
  const n = labels.length
  if (n === 0) return ''
  if (n === 1) return `- ${labels[0]}`
  const lines: string[] = []
  const walk = (id: number, depth: number) => {
    const pad = '  '.repeat(depth)
    if (id < n) { lines.push(`${pad}- ${labels[id]}`); return }
    const m = merges[id - n]
    lines.push(`${pad}+ merge at ${m.similarity.toFixed(2)}`)
    walk(m.a, depth + 1)
    walk(m.b, depth + 1)
  }
  walk(merges[merges.length - 1].id, 0)
  return lines.join('\n')
}

/** Similarity matrix as CSV with card labels on both axes. */
export function matrixCsv(cards: string[], sim: number[][]): string {
  return Papa.unparse([['card', ...cards], ...cards.map((c, i) => [c, ...sim[i].map((v) => v.toFixed(3))])], { newline: '\r\n' })
}
