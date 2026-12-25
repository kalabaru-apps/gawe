/** Git conflict markers (parse, resolve per hunk) and a line-based 3-way merge built on diffLines. Pure. */
import { diffLines } from 'diff'

export interface Hunk {
  /** 1-based line where <<<<<<< starts */
  line: number
  oursLabel: string
  theirsLabel: string
  ours: string[]
  base: string[] | null
  theirs: string[]
}
export type Segment = { text: string[] } | { hunk: Hunk }
export type Pick = 'ours' | 'theirs' | 'both'

export function parseConflicts(text: string): Segment[] {
  const lines = text.split(/\r?\n/)
  const segs: Segment[] = []
  let plain: string[] = []
  let i = 0
  while (i < lines.length) {
    if (!lines[i].startsWith('<<<<<<<')) { plain.push(lines[i]); i++; continue }
    if (plain.length) segs.push({ text: plain })
    plain = []
    const h: Hunk = { line: i + 1, oursLabel: lines[i].slice(7).trim(), theirsLabel: '', ours: [], base: null, theirs: [] }
    let mode: 'ours' | 'base' | 'theirs' = 'ours'
    let closed = false
    for (i++; i < lines.length; i++) {
      const x = lines[i]
      if (mode === 'ours' && x.startsWith('|||||||')) { h.base = []; mode = 'base'; continue }
      if (mode !== 'theirs' && x === '=======') { mode = 'theirs'; continue }
      if (mode === 'theirs' && x.startsWith('>>>>>>>')) { h.theirsLabel = x.slice(7).trim(); closed = true; break }
      if (mode === 'ours') h.ours.push(x)
      else if (mode === 'base') h.base!.push(x)
      else h.theirs.push(x)
    }
    if (!closed) throw new Error(`Conflict starting at line ${h.line} has no >>>>>>> marker.`)
    segs.push({ hunk: h })
    i++
  }
  if (plain.length) segs.push({ text: plain })
  return segs
}

export const hunkCount = (segs: Segment[]) => segs.filter((s) => 'hunk' in s).length

export function pickLines(h: Hunk, pick: Pick): string[] {
  return pick === 'ours' ? h.ours : pick === 'theirs' ? h.theirs : [...h.ours, ...h.theirs]
}

/** Rebuild the file. `pick(index, hunk)` returns the lines for each conflict, in order. */
export function resolveSegments(segs: Segment[], pick: (index: number, h: Hunk) => string[]): string {
  let out: string[] = []
  let k = 0
  for (const s of segs) out = 'text' in s ? out.concat(s.text) : out.concat(pick(k++, s.hunk))
  return out.join('\n')
}

const toLines = (s: string): string[] => {
  if (s === '') return []
  const ls = s.replace(/\r\n/g, '\n').split('\n')
  if (ls[ls.length - 1] === '') ls.pop()
  return ls
}
const asText = (ls: string[]) => ls.map((l) => l + '\n').join('')

interface Change { s: number; e: number; lines: string[] }

/** Changes of `side` against `base`, as base-line ranges [s, e) with replacement lines. */
function changes(base: string[], side: string[]): Change[] {
  const out: Change[] = []
  let cur: Change | null = null
  let bi = 0
  for (const p of diffLines(asText(base), asText(side))) {
    const ls = toLines(p.value)
    if (!p.added && !p.removed) { bi += ls.length; cur = null; continue }
    if (!cur) { cur = { s: bi, e: bi, lines: [] }; out.push(cur) }
    if (p.removed) { cur.e = bi + ls.length; bi += ls.length }
    else cur.lines.push(...ls)
  }
  return out
}

function applyRegion(base: string[], gs: number, ge: number, hs: Change[]): string[] {
  let p = gs
  let res: string[] = []
  for (const h of hs) { res = res.concat(base.slice(p, h.s), h.lines); p = h.e }
  return res.concat(base.slice(p, ge))
}

/** 3-way merge of line arrays. Overlapping edits that differ become a conflict block with markers. */
export function merge3(baseText: string, oursText: string, theirsText: string): { text: string; conflicts: number } {
  const base = toLines(baseText)
  const A = changes(base, toLines(oursText))
  const T = changes(base, toLines(theirsText))
  const out: string[] = []
  let conflicts = 0
  let bi = 0
  let i = 0
  let j = 0
  while (i < A.length || j < T.length) {
    const ga: Change[] = []
    const gt: Change[] = []
    let gs: number
    let ge: number
    if (j >= T.length || (i < A.length && A[i].s <= T[j].s)) { ga.push(A[i]); gs = A[i].s; ge = A[i].e; i++ }
    else { gt.push(T[j]); gs = T[j].s; ge = T[j].e; j++ }
    let grew = true
    while (grew) {
      grew = false
      if (i < A.length && A[i].s <= ge && gs <= A[i].e) { ge = Math.max(ge, A[i].e); ga.push(A[i++]); grew = true }
      if (j < T.length && T[j].s <= ge && gs <= T[j].e) { ge = Math.max(ge, T[j].e); gt.push(T[j++]); grew = true }
    }
    out.push(...base.slice(bi, gs))
    const a = applyRegion(base, gs, ge, ga)
    const t = applyRegion(base, gs, ge, gt)
    if (!gt.length) out.push(...a)
    else if (!ga.length) out.push(...t)
    else if (asText(a) === asText(t)) out.push(...a)
    else {
      conflicts++
      out.push('<<<<<<< ours', ...a, '=======', ...t, '>>>>>>> theirs')
    }
    bi = ge
  }
  out.push(...base.slice(bi))
  return { text: out.join('\n'), conflicts }
}
