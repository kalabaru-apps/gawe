// PDF text extraction helpers: group pdfjs text runs into lines, build TXT and Markdown. Pure: no DOM, runs in Node for checks.
// Coordinates are PDF user space: y grows upward, so a larger y is higher on the page.
// ponytail: single reading order top to bottom, left to right. Multi-column pages merge across columns. Add column detection when needed.

export interface TextRun { str: string; x: number; y: number; width: number; height: number }
export interface PageText { page: number; text: string; empty: boolean }

/** Below this many visible characters a page counts as having no text (probably a scan). */
export const BLANK_BELOW = 3

/** Join one line's runs left to right. A gap wider than a quarter of the text height becomes one space. */
function joinLine(line: TextRun[]): string {
  let out = ''
  let prevEnd = 0
  for (const r of line) {
    if (out) {
      const gap = r.x - prevEnd
      const bothSpaced = /\s$/.test(out) || /^\s/.test(r.str)
      if (gap > Math.max(r.height, 1) * 0.25 && !bothSpaced) out += ' '
    }
    out += r.str
    prevEnd = r.x + r.width
  }
  return out.replace(/\s+$/, '')
}

/** Group runs into lines. Runs whose baselines differ by at most half a line height share a line. */
export function groupLines(runs: TextRun[]): string[] {
  const items = runs.filter((r) => r.str.length > 0 && Number.isFinite(r.x) && Number.isFinite(r.y))
  items.sort((a, b) => b.y - a.y || a.x - b.x)
  const lines: TextRun[][] = []
  for (const r of items) {
    const cur = lines[lines.length - 1]
    const ref = cur?.[0]
    if (ref && Math.abs(ref.y - r.y) <= Math.max(ref.height, r.height, 1) * 0.5) cur.push(r)
    else lines.push([r])
  }
  return lines.map((l) => joinLine(l.sort((a, b) => a.x - b.x))).filter((s) => s.length > 0)
}

export function pageText(page: number, runs: TextRun[]): PageText {
  const text = groupLines(runs).join('\n')
  return { page, text, empty: text.replace(/\s/g, '').length < BLANK_BELOW }
}

/** Plain text. Page separators are plain lines so the file reads well in any editor. */
export function pagesToTxt(pages: PageText[], keepEmpty: boolean): string {
  const kept = pages.filter((p) => keepEmpty || !p.empty)
  return kept.map((p) => `--- Page ${p.page} ---\n${p.text}`).join('\n\n') + '\n'
}

/** Escape a leading Markdown marker so a PDF line like "- 2024 total" does not turn into a list. */
export function escapeMdLine(line: string): string {
  return line.replace(/^(\s*)([#>*+-])(\s)/, '$1\\$2$3').replace(/^(\s*\d+)\.(\s)/, '$1\\.$2')
}

/** Markdown with one "## Page n" heading per page. */
export function pagesToMd(pages: PageText[], keepEmpty: boolean): string {
  const kept = pages.filter((p) => keepEmpty || !p.empty)
  return kept
    .map((p) => `## Page ${p.page}\n\n${p.text.split('\n').map(escapeMdLine).join('\n')}`)
    .join('\n\n') + '\n'
}
