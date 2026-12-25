/** Source map v3 reading: Base64 VLQ, mappings, position lookup and stack trace parsing. Pure. */

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const B64_INDEX: Record<string, number> = {}
for (let i = 0; i < B64.length; i++) B64_INDEX[B64[i]] = i

export function encodeVlq(n: number): string {
  let v = n < 0 ? (-n << 1) | 1 : n << 1
  let out = ''
  do {
    let d = v & 31
    v >>>= 5
    if (v > 0) d |= 32
    out += B64[d]
  } while (v > 0)
  return out
}

/** Decode a run of VLQ values, e.g. "IAAM" gives [4, 0, 0, 6]. Throws on a bad character. */
export function decodeVlq(s: string): number[] {
  const out: number[] = []
  let shift = 0, value = 0
  for (const ch of s) {
    const d = B64_INDEX[ch]
    if (d === undefined) throw new Error(`Invalid Base64 VLQ character "${ch}"`)
    value += (d & 31) * 2 ** shift
    if (d & 32) shift += 5
    else {
      out.push(value % 2 === 1 ? -Math.floor(value / 2) : Math.floor(value / 2))
      value = 0; shift = 0
    }
  }
  if (shift !== 0) throw new Error('Truncated VLQ value')
  return out
}

export interface SourceMapJson { version: number; file?: string; sourceRoot?: string; sources: string[]; sourcesContent?: (string | null)[]; names?: string[]; mappings: string }
/** All positions 0-based here. */
export interface Segment { genCol: number; source: number; origLine: number; origCol: number; name: number }
export interface Decoded { lines: Segment[][]; map: SourceMapJson }

/** Segments without a source (1 field) are skipped; they only mark "unmapped". */
export function decodeMappings(mappings: string): Segment[][] {
  const lines: Segment[][] = []
  let source = 0, oLine = 0, oCol = 0, name = 0
  for (const lineStr of mappings.split(';')) {
    const segs: Segment[] = []
    let genCol = 0
    if (lineStr) {
      for (const seg of lineStr.split(',')) {
        if (!seg) continue
        const f = decodeVlq(seg)
        genCol += f[0]
        if (f.length >= 4) {
          source += f[1]; oLine += f[2]; oCol += f[3]
          if (f.length >= 5) name += f[4]
          segs.push({ genCol, source, origLine: oLine, origCol: oCol, name: f.length >= 5 ? name : -1 })
        } else if (f.length !== 1) throw new Error('A mapping segment must have 1, 4 or 5 fields')
      }
    }
    lines.push(segs)
  }
  return lines
}

export function parseSourceMap(text: string): { decoded?: Decoded; error?: string } {
  let j: any // eslint-disable-line @typescript-eslint/no-explicit-any
  try { j = JSON.parse(text.replace(/^\)\]\}'[^\n]*\n/, '')) } catch { return { error: 'Not valid JSON.' } }
  if (!j || typeof j !== 'object') return { error: 'Not a source map object.' }
  if (Array.isArray(j.sections)) return { error: 'Index maps (with "sections") are not supported here.' }
  if (j.version !== 3) return { error: `Expected "version": 3, found ${JSON.stringify(j.version)}.` }
  if (!Array.isArray(j.sources) || typeof j.mappings !== 'string') return { error: 'Missing "sources" array or "mappings" string.' }
  try { return { decoded: { lines: decodeMappings(j.mappings), map: j as SourceMapJson } } } catch (e) { return { error: e instanceof Error ? e.message : 'Cannot decode mappings.' } }
}

export interface Original { source: string; sourceIndex: number; line: number; column: number; name: string | null }

/** line is 1-based, column is 0-based (the source-map library convention). Returns 1-based line, 0-based column. */
export function originalPositionFor(d: Decoded, line: number, column: number): Original | null {
  const segs = d.lines[line - 1]
  if (!segs || !segs.length) return null
  let lo = 0, hi = segs.length - 1, best = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (segs[mid].genCol <= column) { best = mid; lo = mid + 1 } else hi = mid - 1
  }
  if (best < 0) return null
  const s = segs[best]
  const root = d.map.sourceRoot ? d.map.sourceRoot.replace(/\/?$/, '/') : ''
  return { source: root + (d.map.sources[s.source] ?? `(source ${s.source})`), sourceIndex: s.source, line: s.origLine + 1, column: s.origCol, name: s.name >= 0 ? d.map.names?.[s.name] ?? null : null }
}

export interface Frame { raw: string; fn: string; file: string; line: number; col: number }

/** Chrome "at fn (file:line:col)" and Firefox "fn@file:line:col". Non-frame lines are returned as strings. */
export function parseStack(text: string): (Frame | string)[] {
  return text.replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim() !== '').map((raw) => {
    const c = /^\s*at\s+(?:(.*?)\s+\()?(.*?):(\d+):(\d+)\)?\s*$/.exec(raw)
    if (c) return { raw, fn: c[1] ?? '', file: c[2], line: Number(c[3]), col: Number(c[4]) }
    const f = /^\s*(.*?)@(.*?):(\d+):(\d+)\s*$/.exec(raw)
    if (f) return { raw, fn: f[1], file: f[2], line: Number(f[3]), col: Number(f[4]) }
    return raw
  })
}

export function sourceContext(d: Decoded, sourceIndex: number, line: number, around = 2): { n: number; text: string; hit: boolean }[] | null {
  const content = d.map.sourcesContent?.[sourceIndex]
  if (typeof content !== 'string') return null
  const all = content.split('\n')
  const from = Math.max(1, line - around), to = Math.min(all.length, line + around)
  const out = []
  for (let n = from; n <= to; n++) out.push({ n, text: all[n - 1], hit: n === line })
  return out
}
