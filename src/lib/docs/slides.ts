/** Markdown slide splitter + notes extraction. Pure, no DOM. */

export interface Slide {
  /** Markdown with notes removed. */
  body: string
  notes: string
  /** 0-based line index (in CRLF-normalised text) where this slide starts. */
  startLine: number
}

const FENCE = /^\s{0,3}(`{3,}|~{3,})/

export function extractNotes(md: string): { body: string; notes: string } {
  const notes: string[] = []
  let text = md.replace(/<!--\s*notes?:([\s\S]*?)-->/gi, (_, n: string) => {
    notes.push(n.trim())
    return ''
  })
  const out: string[] = []
  let fence = ''
  for (const line of text.split('\n')) {
    const f = FENCE.exec(line)
    if (f) {
      if (!fence) fence = f[1][0]
      else if (f[1][0] === fence) fence = ''
    }
    const m = !fence && /^\s*Note:\s?(.*)$/.exec(line)
    if (m) notes.push(m[1].trim())
    else out.push(line)
  }
  text = out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  return { body: text, notes: notes.filter(Boolean).join('\n') }
}

export function splitSlides(src: string): Slide[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n')
  let i = 0
  // leading front matter: first line `---`, closed by another `---`
  if (lines[0]?.trim() === '---') {
    const end = lines.findIndex((l, k) => k > 0 && l.trim() === '---')
    if (end > 0) i = end + 1
  }
  const raw: { lines: string[]; start: number }[] = []
  let cur: string[] = []
  let start = i
  let fence = ''
  for (; i < lines.length; i++) {
    const line = lines[i]
    const f = FENCE.exec(line)
    if (f) {
      if (!fence) fence = f[1][0]
      else if (f[1][0] === fence) fence = ''
    }
    if (!fence && /^---\s*$/.test(line)) {
      raw.push({ lines: cur, start })
      cur = []
      start = i + 1
    } else cur.push(line)
  }
  raw.push({ lines: cur, start })
  const slides = raw.map((r) => ({ ...extractNotes(r.lines.join('\n')), startLine: r.start }))
  // a trailing `---` leaves one empty slide at the end: drop it (keep at least one slide)
  while (slides.length > 1 && !slides[slides.length - 1].body && !slides[slides.length - 1].notes) slides.pop()
  return slides
}

/** Index of the slide containing a 0-based line. */
export function slideAtLine(slides: Slide[], line: number): number {
  let idx = 0
  slides.forEach((s, k) => { if (s.startLine <= line) idx = k })
  return idx
}

export const THEMES = {
  light: { label: 'Light', bg: '#ffffff', fg: '#1a1f2e', accent: '#2563eb', code: '#f1f5f9', font: 'system-ui, sans-serif' },
  dark: { label: 'Dark', bg: '#0f172a', fg: '#e2e8f0', accent: '#60a5fa', code: '#1e293b', font: 'system-ui, sans-serif' },
  paper: { label: 'Paper (serif)', bg: '#faf6ec', fg: '#2b2620', accent: '#9a3412', code: '#efe8d6', font: 'Georgia, "Times New Roman", serif' },
  contrast: { label: 'High contrast', bg: '#000000', fg: '#ffffff', accent: '#ffff00', code: '#1a1a1a', font: 'system-ui, sans-serif' },
} as const
export type ThemeId = keyof typeof THEMES

/** CSS for one slide, scoped to `.sl` inside a container-query wrapper. Shared by app preview and exported html. */
export function slideCss(t: ThemeId, ratio: '16:9' | '4:3'): string {
  const th = THEMES[t]
  const ar = ratio === '16:9' ? '16 / 9' : '4 / 3'
  return `.sl-wrap{container-type:inline-size;width:100%;aspect-ratio:${ar}}
.sl{width:100%;height:100%;box-sizing:border-box;overflow:hidden;padding:5cqw 6cqw;background:${th.bg};color:${th.fg};font-family:${th.font};font-size:3cqw;line-height:1.35;print-color-adjust:exact;-webkit-print-color-adjust:exact}
.sl h1{font-size:6cqw;margin:0 0 2cqw;line-height:1.1;color:${th.accent}}
.sl h2{font-size:4.6cqw;margin:0 0 1.6cqw;line-height:1.15;color:${th.accent}}
.sl h3{font-size:3.6cqw;margin:0 0 1.2cqw}
.sl p{margin:0 0 1.4cqw}
.sl ul,.sl ol{margin:0 0 1.4cqw;padding-left:4cqw}
.sl li{margin:.5cqw 0}
.sl code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:2.4cqw;background:${th.code};padding:.1cqw .6cqw;border-radius:.6cqw}
.sl pre{background:${th.code};padding:1.6cqw;border-radius:1cqw;overflow:hidden;margin:0 0 1.4cqw}
.sl pre code{background:none;padding:0;font-size:2.3cqw}
.sl table{border-collapse:collapse;font-size:2.8cqw;margin:0 0 1.4cqw}
.sl th,.sl td{border:.2cqw solid ${th.accent};padding:.8cqw 1.6cqw;text-align:left}
.sl blockquote{margin:0 0 1.4cqw;padding-left:2cqw;border-left:.5cqw solid ${th.accent};opacity:.85}
.sl a{color:${th.accent}}`
}
