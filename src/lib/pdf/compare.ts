// Pure logic for PDF compare: text assembly, word diff per page, pixel diff, report. No DOM.
import { diffWords, diffWordsWithSpace } from 'diff'

export interface TextItem {
  str: string
  x: number
  y: number
  width?: number
  height?: number
  hasEOL?: boolean
}

/** Join pdfjs text items in reading order: newline when y jumps, space when x leaves a gap. */
export function assembleText(items: TextItem[]): string {
  let out = ''
  let prev: TextItem | null = null
  for (const it of items) {
    if (!it.str && !it.hasEOL) continue
    if (prev) {
      const h = Math.max(prev.height || 0, it.height || 0, 4)
      if (Math.abs(it.y - prev.y) > h * 0.6) out += '\n'
      else {
        const gap = it.x - (prev.x + (prev.width ?? 0))
        if (gap > h * 0.15 && !/\s$/.test(out) && !/^\s/.test(it.str)) out += ' '
      }
    }
    out += it.str
    if (it.hasEOL && !out.endsWith('\n')) out += '\n'
    prev = it
  }
  return out
}

export interface CompareOptions { ignoreWhitespace: boolean; ignoreCase: boolean }
export interface Part { value: string; added?: boolean; removed?: boolean }
export type PageStatus = 'same' | 'changed' | 'added-page' | 'removed-page'
export interface PageDiff { page: number; status: PageStatus; added: number; removed: number; parts: Part[] }

export const countWords = (s: string) => s.split(/\s+/).filter(Boolean).length

export function summarizeParts(parts: Part[]): { added: number; removed: number } {
  let added = 0
  let removed = 0
  for (const p of parts) {
    if (p.added) added += countWords(p.value)
    else if (p.removed) removed += countWords(p.value)
  }
  return { added, removed }
}

export function diffPageText(a: string, b: string, o: CompareOptions): Part[] {
  const norm = (s: string) => (o.ignoreWhitespace ? s.replace(/\s+/g, ' ').trim() : s)
  const fn = o.ignoreWhitespace ? diffWords : diffWordsWithSpace
  return fn(norm(a), norm(b), { ignoreCase: o.ignoreCase }) as Part[]
}

/** Page-aligned comparison. Extra pages on either side count as wholesale added or removed. */
// ponytail: page-aligned diff; add whole-document alignment when pages are inserted in the middle
export function comparePageTexts(a: string[], b: string[], o: CompareOptions): PageDiff[] {
  const out: PageDiff[] = []
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (i >= b.length) {
      out.push({ page: i + 1, status: 'removed-page', added: 0, removed: countWords(a[i]), parts: [{ value: a[i], removed: true }] })
    } else if (i >= a.length) {
      out.push({ page: i + 1, status: 'added-page', added: countWords(b[i]), removed: 0, parts: [{ value: b[i], added: true }] })
    } else {
      const parts = diffPageText(a[i], b[i], o)
      const { added, removed } = summarizeParts(parts)
      out.push({ page: i + 1, status: added || removed ? 'changed' : 'same', added, removed, parts })
    }
  }
  return out
}

export function summarizePages(d: PageDiff[]) {
  const changed = d.filter((p) => p.status !== 'same')
  return {
    compared: d.length,
    changedPages: changed.length,
    identicalPages: d.length - changed.length,
    added: d.reduce((n, p) => n + p.added, 0),
    removed: d.reduce((n, p) => n + p.removed, 0),
  }
}

export interface PixelData { data: ArrayLike<number>; width: number; height: number }

/** Percent (0-100) of pixels where any RGB channel differs by more than `threshold`. Compares the overlapping area. */
export function pixelDiffPercent(a: PixelData, b: PixelData, threshold = 24): number {
  const w = Math.min(a.width, b.width)
  const h = Math.min(a.height, b.height)
  const total = Math.max(a.width * a.height, b.width * b.height)
  if (!w || !h) return total ? 100 : 0
  let diff = total - w * h // area present in only one image counts as changed
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * a.width + x) * 4
      const j = (y * b.width + x) * 4
      if (
        Math.abs(a.data[i] - b.data[j]) > threshold ||
        Math.abs(a.data[i + 1] - b.data[j + 1]) > threshold ||
        Math.abs(a.data[i + 2] - b.data[j + 2]) > threshold
      ) diff++
    }
  }
  return (diff / total) * 100
}

export function buildCompareReport(nameA: string, nameB: string, d: PageDiff[]): string {
  const s = summarizePages(d)
  const L = [
    'PDF compare report',
    `A (original): ${nameA}`,
    `B (revised):  ${nameB}`,
    `Pages compared: ${s.compared}, with changes: ${s.changedPages}, identical: ${s.identicalPages}`,
    `Words added: ${s.added}, removed: ${s.removed}`,
  ]
  for (const p of d) {
    if (p.status === 'same') continue
    L.push('', `Page ${p.page}${p.status === 'added-page' ? ' (only in B)' : p.status === 'removed-page' ? ' (only in A)' : ''}: +${p.added} -${p.removed}`)
    for (const part of p.parts) {
      const t = part.value.replace(/\s+/g, ' ').trim()
      if (!t) continue
      if (part.added) L.push(`  + ${t}`)
      else if (part.removed) L.push(`  - ${t}`)
    }
  }
  if (s.changedPages === 0) L.push('', 'No differences in text.')
  return L.join('\n')
}
