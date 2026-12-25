/** Layout for the code-to-image renderer: tabs, wrapping, gutter, canvas size. Pure; the component draws. */

export interface CodeTheme {
  id: string
  name: string
  nameId: string
  bg: string
  fg: string
  muted: string // line numbers and window dots
  chrome: string // title bar
}

// Three light and three dark. Meaning is carried by text, never by colour alone, so the set works for colour-blind readers.
export const THEMES: CodeTheme[] = [
  { id: 'paper', name: 'Paper (light)', nameId: 'Kertas (terang)', bg: '#ffffff', fg: '#1f2328', muted: '#6e7781', chrome: '#f6f8fa' },
  { id: 'sand', name: 'Sand (light)', nameId: 'Pasir (terang)', bg: '#fbf7ee', fg: '#2b2418', muted: '#7d6f57', chrome: '#efe7d4' },
  { id: 'ice', name: 'Ice (light)', nameId: 'Es (terang)', bg: '#f3f7fb', fg: '#14283b', muted: '#5b7088', chrome: '#e1eaf3' },
  { id: 'slate', name: 'Slate (dark)', nameId: 'Batu tulis (gelap)', bg: '#0d1117', fg: '#e6edf3', muted: '#8b949e', chrome: '#161b22' },
  { id: 'ink', name: 'Ink (dark)', nameId: 'Tinta (gelap)', bg: '#1e1e2e', fg: '#cdd6f4', muted: '#9399b2', chrome: '#181825' },
  { id: 'night', name: 'Night (dark)', nameId: 'Malam (gelap)', bg: '#282a36', fg: '#f8f8f2', muted: '#a4a8b8', chrome: '#21222c' },
]

// ponytail: no syntax colours; fixed 100-column wrap. Add a highlighter or a wrap setting when needed.
export const WRAP_COLS = 100 // longer lines wrap here
export const FONT_PX = 14
export const CHAR_W = FONT_PX * 0.6 // monospace advance, approximate; wide CJK glyphs may overflow
export const LINE_H = Math.round(FONT_PX * 1.5)
export const CHROME_H = 36
export const MAX_SIDE = 16384 // browser canvas side limit (Safari is lower; check fitsCanvas)
export const MAX_AREA = 268435456 // 16384 * 16384 pixels

export function expandTabs(text: string, tab = 4): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => {
      let col = 0
      let out = ''
      for (const ch of line) {
        if (ch === '\t') {
          const n = tab - (col % tab)
          out += ' '.repeat(n)
          col += n
        } else {
          out += ch
          col += 1
        }
      }
      return out
    })
    .join('\n')
}

/** Split one line into chunks of at most cols code points. An empty line gives one empty chunk. */
export function wrapLine(line: string, cols: number): string[] {
  const chars = [...line]
  if (chars.length <= cols) return [line]
  const out: string[] = []
  for (let i = 0; i < chars.length; i += cols) out.push(chars.slice(i, i + cols).join(''))
  return out
}

export interface CodeRow { no: number | null; text: string }

/** Rows to draw. The line number appears on the first chunk of each source line only. */
export function layoutRows(code: string, cols = WRAP_COLS): CodeRow[] {
  const rows: CodeRow[] = []
  expandTabs(code).split('\n').forEach((line, i) => {
    wrapLine(line, cols).forEach((text, j) => rows.push({ no: j === 0 ? i + 1 : null, text }))
  })
  return rows
}

export interface CanvasOpts {
  padding: number
  lineNumbers: boolean
  chrome: boolean
}

/** Logical canvas size in px at 1x (before the export scale). */
export function canvasSize(rows: CodeRow[], opts: CanvasOpts): { width: number; height: number; gutter: number } {
  const lastNo = rows.reduce((m, r) => Math.max(m, r.no ?? 0), 1)
  const digits = String(lastNo).length
  const gutter = opts.lineNumbers ? (digits + 2) * CHAR_W : 0
  const longest = rows.reduce((m, r) => Math.max(m, [...r.text].length), 1)
  const width = Math.ceil(opts.padding * 2 + gutter + longest * CHAR_W)
  const height = Math.ceil(opts.padding * 2 + (opts.chrome ? CHROME_H : 0) + rows.length * LINE_H)
  return { width, height, gutter }
}

/** Export check: scale 1 or 2, sides and total area must fit the canvas limits. */
export function fitsCanvas(width: number, height: number, scale: number): boolean {
  const w = width * scale
  const h = height * scale
  return w <= MAX_SIDE && h <= MAX_SIDE && w * h <= MAX_AREA
}
