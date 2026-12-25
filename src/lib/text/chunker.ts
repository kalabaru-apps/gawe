import { parseHeadings, plainText } from './md-audit.ts'

export type Unit = 'tokens' | 'chars' | 'words'
export type Boundary = 'paragraph' | 'sentence' | 'line' | 'none'
export interface ChunkOptions { unit: Unit; size: number; overlap: number; boundary: Boundary; markdown: boolean }
export interface Chunk { id: number; text: string; start: number; end: number; tokens_est: number; heading_path: string[] }

// ponytail: 4 characters per token is a rough English average; real tokenizers differ by model, add a per-model tokenizer when exact counts matter
export const CHARS_PER_TOKEN = 4
export const estimateTokens = (s: string) => Math.ceil(s.length / CHARS_PER_TOKEN)

const isHigh = (s: string, i: number) => { const c = s.charCodeAt(i); return c >= 0xd800 && c <= 0xdbff }

function lastBreak(text: string, from: number, to: number, boundary: Boundary): number {
  // returns an end index in (from, to] or -1
  const seg = text.slice(from, to)
  const find = (re: RegExp) => {
    let last = -1
    for (const m of seg.matchAll(re)) last = m.index! + m[0].length
    return last < 0 ? -1 : from + last
  }
  const chain: RegExp[] = []
  if (boundary === 'paragraph') chain.push(/\n[ \t]*\n\s*/g)
  if (boundary === 'paragraph' || boundary === 'sentence') chain.push(/[.!?\u3002]["'\u201D)\]]*\s+/g)
  if (boundary !== 'none') chain.push(/\n/g, /\s+/g)
  for (const re of chain) {
    const at = find(re)
    if (at > from) return at
  }
  return -1
}

function chunkRange(text: string, lo: number, hi: number, o: ChunkOptions): [number, number][] {
  const words: number[] = [] // start index of each word
  const wordEnds: number[] = []
  if (o.unit === 'words') for (const m of text.slice(lo, hi).matchAll(/\S+/g)) { words.push(lo + m.index!); wordEnds.push(lo + m.index! + m[0].length) }
  const per = o.unit === 'tokens' ? CHARS_PER_TOKEN : 1
  const size = Math.max(1, Math.floor(o.size))
  const ov = Math.min(Math.max(0, Math.floor(o.overlap)), size - 1)
  const out: [number, number][] = []
  let start = lo
  while (start < hi) {
    let hard: number
    if (o.unit === 'words') {
      const first = words.findIndex((w) => w >= start)
      if (first < 0) break
      const lastIdx = first + size - 1
      hard = lastIdx >= words.length - 1 ? hi : wordEnds[lastIdx]
    } else {
      hard = Math.min(hi, start + size * per)
      if (hard < hi && isHigh(text, hard - 1)) hard--
    }
    let end = hard
    if (hard < hi && o.boundary !== 'none') {
      const minFill = start + Math.floor((hard - start) / 2)
      const b = lastBreak(text, minFill, hard, o.boundary)
      if (b > start) end = b
    }
    if (end <= start) end = Math.min(hi, start + 1)
    out.push([start, end])
    if (end >= hi) break
    let next = end
    if (ov > 0) {
      if (o.unit === 'words') {
        const idx = words.findIndex((w) => w >= end)
        const back = (idx < 0 ? words.length : idx) - ov
        next = back >= 0 && words[back] !== undefined ? words[back] : end
      } else {
        next = end - ov * per
        if (isHigh(text, next - 1)) next--
        if (o.boundary !== 'none' && next > start && !/\s/.test(text[next - 1] ?? ' ')) {
          const m = /\s+/.exec(text.slice(next, end))
          next = m ? next + m.index + m[0].length : end
        }
      }
      if (next <= start) next = end
    }
    start = next
  }
  return out
}

export function chunkText(text: string, o: ChunkOptions): Chunk[] {
  const spans: { lo: number; hi: number; path: string[] }[] = []
  if (o.markdown) {
    const hs = parseHeadings(text)
    const lineStart: number[] = [0]
    for (let i = 0; i < text.length; i++) if (text[i] === '\n') lineStart.push(i + 1)
    const stack: { level: number; text: string }[] = []
    let lo = 0
    let path: string[] = []
    for (const h of hs) {
      const at = lineStart[h.line - 1] ?? text.length
      if (at > lo) spans.push({ lo, hi: at, path })
      while (stack.length && stack[stack.length - 1].level >= h.level) stack.pop()
      stack.push({ level: h.level, text: plainText(h.text) })
      path = stack.map((s) => s.text)
      lo = at
    }
    spans.push({ lo, hi: text.length, path })
  } else spans.push({ lo: 0, hi: text.length, path: [] })
  const out: Chunk[] = []
  for (const s of spans) {
    for (const [a, b] of chunkRange(text, s.lo, s.hi, o)) {
      const t = text.slice(a, b)
      if (!t.trim()) continue
      out.push({ id: out.length + 1, text: t, start: a, end: b, tokens_est: estimateTokens(t), heading_path: s.path })
    }
  }
  return out
}

/** Characters that sit in two chunks (for overlap shading): ranges [start,end) covered by more than one chunk. */
export function overlapRanges(chunks: Chunk[]): [number, number][] {
  const out: [number, number][] = []
  for (let i = 1; i < chunks.length; i++) {
    const a = Math.max(chunks[i].start, chunks[i - 1].start)
    const b = Math.min(chunks[i].end, chunks[i - 1].end)
    if (b > a) out.push([a, b])
  }
  return out
}

export const toJson = (c: Chunk[]) => JSON.stringify(c, null, 2)
export const toJsonl = (c: Chunk[]) => c.map((x) => JSON.stringify(x)).join('\n')
export const fileName = (c: Chunk, total: number) => `chunk-${String(c.id).padStart(String(total).length, '0')}.txt`
