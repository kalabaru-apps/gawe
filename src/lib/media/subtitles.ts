export interface Cue { start: number; end: number; text: string } // milliseconds
export type SubFormat = 'srt' | 'vtt' | 'lrc'
export interface SubIssue { index: number; code: 'overlap' | 'end-before-start' | 'too-long' | 'line-too-long' | 'too-many-lines'; detail?: number }

const TIME = /(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})/

function toMs(h: string | undefined, m: string, s: string, frac: string): number {
  return ((Number(h ?? 0) * 60 + Number(m)) * 60 + Number(s)) * 1000 + Number(frac.padEnd(3, '0'))
}

export function detectFormat(text: string): SubFormat {
  const t = text.replace(/^\uFEFF/, '').trimStart()
  if (t.startsWith('WEBVTT')) return 'vtt'
  if (!t.includes('-->') && /^\[\d+:\d{2}(?:[.:]\d+)?\]/m.test(t)) return 'lrc'
  return 'srt'
}

/** hh:mm:ss,mmm (SRT) or hh:mm:ss.mmm (VTT). Negative clamps to 0. */
export function formatTime(ms: number, sep: ',' | '.' = ','): string {
  const t = Math.max(0, Math.round(ms))
  const p = (n: number, w = 2) => String(n).padStart(w, '0')
  return `${p(Math.floor(t / 3600000))}:${p(Math.floor(t / 60000) % 60)}:${p(Math.floor(t / 1000) % 60)}${sep}${p(t % 1000, 3)}`
}

/** Parses hh:mm:ss,mmm / mm:ss.mmm. Returns null when not a time. */
export function parseTime(s: string): number | null {
  const m = TIME.exec(s.trim())
  return m ? toMs(m[1], m[2], m[3], m[4]) : null
}

function parseLrc(text: string): Cue[] {
  const rows: { start: number; text: string }[] = []
  for (const line of text.split('\n')) {
    const m = /^\s*\[(\d+):(\d{2})(?:[.:](\d{1,3}))?\](.*)$/.exec(line)
    if (m) rows.push({ start: toMs(undefined, m[1], m[2], m[3] ?? '0'), text: m[4].trim() })
  }
  rows.sort((a, b) => a.start - b.start)
  // ponytail: LRC has no end times, so each cue ends where the next starts (last gets 3 s), add word-level LRC when needed
  return rows.map((r, i) => ({ start: r.start, end: rows[i + 1]?.start ?? r.start + 3000, text: r.text }))
}

export function parseSubtitles(input: string): { format: SubFormat; cues: Cue[] } {
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const format = detectFormat(text)
  if (format === 'lrc') return { format, cues: parseLrc(text) }
  const cues: Cue[] = []
  for (const block of text.split(/\n{2,}/)) {
    const lines = block.split('\n')
    const at = lines.findIndex((l) => l.includes('-->'))
    if (at < 0) continue
    const [a, b] = lines[at].split('-->')
    const start = parseTime(a)
    const end = parseTime(b.trim().split(/\s+/)[0] ?? '') // drops VTT cue settings
    if (start === null || end === null) continue
    cues.push({ start, end, text: lines.slice(at + 1).join('\n').trim() })
  }
  return { format, cues }
}

export function toSrt(cues: Cue[]): string {
  return cues.map((c, i) => `${i + 1}\n${formatTime(c.start)} --> ${formatTime(c.end)}\n${c.text}\n`).join('\n')
}
export function toVtt(cues: Cue[]): string {
  return 'WEBVTT\n\n' + cues.map((c) => `${formatTime(c.start, '.')} --> ${formatTime(c.end, '.')}\n${c.text}\n`).join('\n')
}
/** [mm:ss.xx]text, one line per cue; multi-line text is joined with a space. */
export function toLrc(cues: Cue[]): string {
  return cues.map((c) => {
    const cs = Math.floor(Math.max(0, c.start) / 10)
    const p = (n: number) => String(n).padStart(2, '0')
    return `[${p(Math.floor(cs / 6000))}:${p(Math.floor(cs / 100) % 60)}.${p(cs % 100)}]${c.text.replace(/\n+/g, ' ')}`
  }).join('\n') + '\n'
}
export function serialize(cues: Cue[], f: SubFormat): string {
  return f === 'srt' ? toSrt(cues) : f === 'vtt' ? toVtt(cues) : toLrc(cues)
}

export const shiftCues = (cues: Cue[], ms: number): Cue[] =>
  cues.map((c) => ({ ...c, start: Math.max(0, c.start + ms), end: Math.max(0, c.end + ms) }))

/** Multiply every time, e.g. 23.976 -> 25 fps is scaleFactor(23.976, 25). */
export const scaleCues = (cues: Cue[], k: number): Cue[] =>
  cues.map((c) => ({ ...c, start: Math.round(c.start * k), end: Math.round(c.end * k) }))
export const scaleFactor = (fromFps: number, toFps: number): number => (fromFps > 0 && toFps > 0 ? fromFps / toFps : 1)

export function mergeCues(cues: Cue[], i: number): Cue[] {
  if (i < 0 || i >= cues.length - 1) return cues
  const a = cues[i], b = cues[i + 1]
  return [...cues.slice(0, i), { start: a.start, end: Math.max(a.end, b.end), text: `${a.text}\n${b.text}`.trim() }, ...cues.slice(i + 2)]
}

/** Splits one cue in two at its time midpoint; text is split at the word nearest the middle. */
export function splitCue(cues: Cue[], i: number): Cue[] {
  const c = cues[i]
  if (!c) return cues
  const mid = Math.round((c.start + c.end) / 2)
  const lines = c.text.split('\n')
  let a: string, b: string
  if (lines.length > 1) {
    const h = Math.ceil(lines.length / 2)
    a = lines.slice(0, h).join('\n'); b = lines.slice(h).join('\n')
  } else {
    const w = c.text.split(' ')
    const h = Math.ceil(w.length / 2)
    a = w.slice(0, h).join(' '); b = w.slice(h).join(' ')
  }
  return [...cues.slice(0, i), { start: c.start, end: mid, text: a }, { start: mid, end: c.end, text: b }, ...cues.slice(i + 1)]
}

export function replaceAll(cues: Cue[], find: string, repl: string, opts: { regex?: boolean; matchCase?: boolean } = {}): { cues: Cue[]; count: number } {
  if (!find) return { cues, count: 0 }
  let re: RegExp
  try {
    re = new RegExp(opts.regex ? find : find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), opts.matchCase ? 'g' : 'gi')
  } catch {
    return { cues, count: 0 }
  }
  let count = 0
  const out = cues.map((c) => ({ ...c, text: c.text.replace(re, () => { count++; return repl }) }))
  return { cues: out, count }
}

export function validateCues(cues: Cue[]): SubIssue[] {
  const out: SubIssue[] = []
  cues.forEach((c, i) => {
    if (c.end <= c.start) out.push({ index: i, code: 'end-before-start' })
    else if (c.end - c.start > 7000) out.push({ index: i, code: 'too-long', detail: c.end - c.start })
    if (i > 0 && c.start < cues[i - 1].end) out.push({ index: i, code: 'overlap', detail: cues[i - 1].end - c.start })
    const lines = c.text.split('\n')
    if (lines.length > 2) out.push({ index: i, code: 'too-many-lines', detail: lines.length })
    const longest = Math.max(0, ...lines.map((l) => l.length))
    if (longest > 42) out.push({ index: i, code: 'line-too-long', detail: longest })
  })
  return out
}
