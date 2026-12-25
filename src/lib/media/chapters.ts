export interface Chapter { time: number; title: string } // seconds
export interface ChapterIssue { code: 'first-not-zero' | 'too-few' | 'too-short' | 'not-ascending' | 'empty-title'; index?: number }

export const MIN_CHAPTERS = 3
export const MIN_LENGTH = 10

/** 3725 -> 1:02:05, 90 -> 1:30 */
export function formatStamp(sec: number): string {
  const t = Math.max(0, Math.floor(sec))
  const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

/** '1:02:03' or '12:30' to seconds, null when not a timestamp. */
export function parseStamp(s: string): number | null {
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/.exec(s.trim())
  if (!m) return null
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3])
}

const LINE = /^\s*[-*\u2022]?\s*((?:\d+:)?\d{1,2}:\d{2})\s*[-\u2013\u2014:|]?\s*(.*)$/

/** Takes chapters from lines that start with a timestamp; every other line is ignored. */
export function parseChapters(text: string): Chapter[] {
  const out: Chapter[] = []
  for (const line of text.split(/\r?\n/)) {
    const m = LINE.exec(line)
    const t = m ? parseStamp(m[1]) : null
    if (m && t !== null) out.push({ time: t, title: m[2].trim() })
  }
  return out
}

export const chaptersToText = (cs: Chapter[]): string => cs.map((c) => `${formatStamp(c.time)} ${c.title}`.trimEnd()).join('\n')

export function validateChapters(cs: Chapter[], totalSec?: number): ChapterIssue[] {
  const out: ChapterIssue[] = []
  if (cs.length > 0 && cs[0].time !== 0) out.push({ code: 'first-not-zero', index: 0 })
  if (cs.length < MIN_CHAPTERS) out.push({ code: 'too-few' })
  cs.forEach((c, i) => {
    if (!c.title.trim()) out.push({ code: 'empty-title', index: i })
    const next = i + 1 < cs.length ? cs[i + 1].time : totalSec && totalSec > 0 ? totalSec : undefined
    if (i + 1 < cs.length && cs[i + 1].time <= c.time) out.push({ code: 'not-ascending', index: i + 1 })
    else if (next !== undefined && next - c.time < MIN_LENGTH) out.push({ code: 'too-short', index: i })
  })
  return out
}
