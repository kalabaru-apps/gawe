import { parseSubtitles } from '../media/subtitles.ts'

export interface Seg { start?: number; end?: number; speaker?: string; text: string }
export interface Para { start?: number; speaker?: string; text: string }
export interface TranscriptOptions {
  fillers: 'off' | 'light' | 'strong'
  fillerLang: 'en' | 'id' | 'both'
  repeats: boolean
  capitalize: boolean
  soundCues: boolean
  speakers: 'keep' | 'drop' | 'number'
  pauseMs: number
  maxChars: number
}
export const DEFAULTS: TranscriptOptions = {
  fillers: 'light', fillerLang: 'both', repeats: true, capitalize: true, soundCues: true, speakers: 'keep', pauseMs: 2000, maxChars: 600,
}

const TS = /^\[?((?:\d{1,2}:)?\d{1,2}:\d{2})(?:[.,]\d{1,3})?\]?(?:\s+|$)(.*)$/
export function clockToMs(s: string): number {
  const p = s.split(':').map(Number)
  const [h, m, sec] = p.length === 3 ? p : [0, p[0], p[1]]
  return ((h * 60 + m) * 60 + sec) * 1000
}
export function clock(ms: number): string {
  const t = Math.floor(ms / 1000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(Math.floor(t / 3600))}:${p(Math.floor(t / 60) % 60)}:${p(t % 60)}`
}

// ponytail: "Name: text" is guessed (<= 3 words, each starting uppercase or digit), so "Note: x" reads as a speaker; add a speaker whitelist when it matters
function splitSpeaker(line: string): { speaker?: string; text: string } {
  const m = /^([^:\n]{1,30}):\s+(\S.*)$/.exec(line)
  if (m) {
    const words = m[1].trim().split(/\s+/)
    if (words.length <= 3 && words.every((w) => /^[\p{Lu}\d]/u.test(w))) return { speaker: m[1].trim(), text: m[2] }
  }
  return { text: line }
}

function parseCues(raw: string): Seg[] {
  const { cues } = parseSubtitles(raw)
  const out: Seg[] = []
  let prev = new Set<string>()
  for (const c of cues) {
    let speaker: string | undefined
    const lines: string[] = []
    for (let l of c.text.split('\n')) {
      const v = /<v(?:\.[^ >]*)?\s+([^>]+)>/.exec(l)
      if (v) speaker = v[1].trim()
      l = l.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim()
      if (!l || prev.has(l)) continue // YouTube auto captions repeat the previous line
      lines.push(l)
    }
    prev = new Set(c.text.split('\n').map((l) => l.replace(/<[^>]+>/g, '').trim()).filter(Boolean))
    if (!lines.length) continue
    let text = lines.join(' ')
    if (!speaker) { const s = splitSpeaker(text); speaker = s.speaker; text = s.text }
    out.push({ start: c.start, end: c.end, speaker, text })
  }
  return out
}

function parsePlain(raw: string): Seg[] {
  const lines = raw.split('\n').map((l) => l.trim())
  const out: Seg[] = []
  let time: number | undefined
  let speaker: string | undefined
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]
    if (!l) continue
    if (/^\d+$/.test(l) && TS.test(lines[i + 1] ?? '')) continue
    const z = /^\[?([^\]\n\d][^\]\n]{0,38}?)\]?\s+\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?$/.exec(l)
    if (z && !TS.test(l)) { speaker = z[1].trim(); time = clockToMs(z[2]); continue }
    let rest = l
    const t = TS.exec(l)
    if (t) { time = clockToMs(t[1]); rest = t[2].trim(); if (!rest) continue }
    const s = splitSpeaker(rest)
    if (s.speaker) speaker = s.speaker
    out.push({ start: time, speaker, text: s.text })
    time = undefined
  }
  return out
}

export function parseTranscript(input: string): Seg[] {
  const raw = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  return raw.includes('-->') ? parseCues(raw) : parsePlain(raw)
}

const EN_LIGHT = ['u+m+', 'u+h+m*', 'h+m+', 'e+r+m?', 'you know']
const EN_STRONG = ['i mean']
const ID_LIGHT = ['e+h+', 'anu']
const ID_STRONG = ['ya', 'gitu']
const W = '(?<![\\p{L}\\p{N}\'-])'
const E = '(?![\\p{L}\\p{N}\'-])'

export function removeFillers(text: string, o: Pick<TranscriptOptions, 'fillers' | 'fillerLang'>): { text: string; count: number } {
  if (o.fillers === 'off') return { text, count: 0 }
  const words: string[] = []
  if (o.fillerLang !== 'id') words.push(...EN_LIGHT, ...(o.fillers === 'strong' ? EN_STRONG : []))
  if (o.fillerLang !== 'en') words.push(...ID_LIGHT, ...(o.fillers === 'strong' ? ID_STRONG : []))
  const re = new RegExp(`${W}(?:${words.map((w) => w.replace(/ /g, '\\s+')).join('|')})${E}(?:\\s*,)?[ \\t]*`, 'giu')
  let count = 0
  let t = text.replace(re, () => { count++; return '' })
  t = t.replace(/[ \t]+([,.;:!?])/g, '$1').replace(/,\s*([.!?])/g, '$1').replace(/^[\s,]+/, '').replace(/ {2,}/g, ' ').trim()
  return { text: t, count }
}

export function removeRepeats(text: string): { text: string; count: number } {
  let count = 0
  const t = text.replace(/(?<![\p{L}\p{N}-])(\p{L}+)(?:[ \t]+\1)+(?![\p{L}\p{N}-])/giu, (_m, w) => { count++; return w })
  return { text: t, count }
}

export function capitalize(text: string, lang: 'en' | 'id' | 'both' = 'both'): string {
  let t = text.replace(/(^|[.!?]["')\]]*\s+)(\p{Ll})/gu, (_m, a, c) => a + c.toUpperCase())
  if (lang !== 'id') t = t.replace(/(?<![\p{L}\p{N}'-])i(?=[ ,.!?]|'(?:m|ll|d|ve))/gu, 'I')
  return t
}

export function cleanSegText(text: string, o: TranscriptOptions): string {
  let t = text
  if (o.soundCues) t = t.replace(/\[[^\]\d]{1,30}\]|[\u266A\u266B]+/g, ' ')
  t = removeFillers(t, o).text
  if (o.repeats) t = removeRepeats(t).text
  return t.replace(/\s+/g, ' ').trim()
}

export function buildParagraphs(segs: Seg[], o: TranscriptOptions): Para[] {
  const names = new Map<string, string>()
  const label = (s?: string) => {
    if (!s || o.speakers === 'drop') return undefined
    if (o.speakers === 'keep') return s
    if (!names.has(s)) names.set(s, `Speaker ${names.size + 1}`)
    return names.get(s)
  }
  const paras: (Para & { end?: number })[] = []
  for (const g of segs) {
    const text = cleanSegText(g.text, o)
    if (!text) continue
    const sp = label(g.speaker)
    const cur = paras[paras.length - 1]
    const sameSpeaker = cur && (o.speakers === 'drop' || g.speaker === undefined || cur.speaker === sp)
    const pause = cur?.end !== undefined && g.start !== undefined && g.start - cur.end > o.pauseMs
    const sentenceEnd = cur && /[.!?]["')]*$/.test(cur.text)
    const tooLong = cur && (cur.text.length >= o.maxChars * 1.5 || (cur.text.length >= o.maxChars && sentenceEnd))
    if (cur && sameSpeaker && !pause && !tooLong) {
      cur.text += ' ' + text
      cur.end = g.end ?? cur.end
    } else {
      paras.push({ start: g.start, speaker: sp ?? (sameSpeaker ? cur?.speaker : undefined), text, end: g.end })
    }
  }
  return paras.map((p) => ({ start: p.start, speaker: p.speaker, text: o.capitalize ? capitalize(p.text, o.fillerLang) : p.text }))
}

/** Words in the cleaned body only: no timestamps, no speaker labels. */
export function bodyWords(ps: Para[]): number {
  return ps.reduce((n, p) => n + (p.text.trim() ? p.text.trim().split(/\s+/).length : 0), 0)
}

export interface Render { timestamps: boolean; markdown: boolean }
export function renderParagraphs(ps: Para[], r: Render): string {
  return ps.map((p) => {
    const ts = r.timestamps && p.start !== undefined ? `[${clock(p.start)}] ` : ''
    const sp = p.speaker ? (r.markdown ? `**${p.speaker}:** ` : `${p.speaker}: `) : ''
    return ts + sp + p.text
  }).join('\n\n')
}

export function transcriptClean(input: string, o: TranscriptOptions, r: Render): { text: string; paragraphs: Para[]; removed: { fillers: number; repeats: number } } {
  const segs = parseTranscript(input)
  const paragraphs = buildParagraphs(segs, o)
  let fillers = 0
  let repeats = 0
  for (const s of segs) {
    fillers += removeFillers(s.text, o).count
    if (o.repeats) repeats += removeRepeats(s.text).count
  }
  return { text: renderParagraphs(paragraphs, r), paragraphs, removed: { fillers, repeats } }
}
