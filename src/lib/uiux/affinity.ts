// Affinity wall model: group bounds, reading-order outline (Markdown), keyboard nudge with clamping, word wrap for PNG. Pure: no React, no DOM.
// ponytail: group boxes are the bounding box of their notes, so groups that overlap draw overlapping boxes. Add convex hulls when a wall gets dense.
export const TAG_IDS = ['pain', 'idea', 'fact', 'quote'] as const
export type AffTag = (typeof TAG_IDS)[number]
export const TAG_COLOUR: Record<AffTag, string> = { pain: '#fecaca', idea: '#fef08a', fact: '#bfdbfe', quote: '#bbf7d0' }

export interface WallNote { id: string; text: string; x: number; y: number; tag: AffTag; groupId: string | null }
export interface WallGroup { id: string; label: string }

export const NOTE_W = 160
export const NOTE_H = 120

export interface Bounds { id: string; label: string; x: number; y: number; w: number; h: number; count: number }

/** Box around each non-empty group's notes, padded. Empty groups are left out. */
export function groupBounds(notes: WallNote[], groups: WallGroup[], pad = 12): Bounds[] {
  const out: Bounds[] = []
  for (const g of groups) {
    const m = notes.filter((n) => n.groupId === g.id)
    if (m.length === 0) continue
    const minX = Math.min(...m.map((n) => n.x))
    const minY = Math.min(...m.map((n) => n.y))
    const maxX = Math.max(...m.map((n) => n.x + NOTE_W))
    const maxY = Math.max(...m.map((n) => n.y + NOTE_H))
    out.push({ id: g.id, label: g.label, x: minX - pad, y: minY - pad, w: maxX - minX + 2 * pad, h: maxY - minY + 2 * pad, count: m.length })
  }
  return out
}

/** Top to bottom, then left to right. */
export function readingOrder(a: WallNote, b: WallNote): number {
  return a.y - b.y || a.x - b.x
}

export interface Outline { sections: { label: string; notes: WallNote[] }[]; ungrouped: WallNote[] }

export function outline(notes: WallNote[], groups: WallGroup[]): Outline {
  const sections = groups
    .map((g) => ({ label: g.label, notes: notes.filter((n) => n.groupId === g.id).sort(readingOrder) }))
    .filter((s) => s.notes.length > 0)
  const known = new Set(groups.map((g) => g.id))
  const ungrouped = notes.filter((n) => n.groupId === null || !known.has(n.groupId)).sort(readingOrder)
  return { sections, ungrouped }
}

export function outlineMarkdown(o: Outline): string {
  const line = (n: WallNote) => `- ${n.text} (${n.tag})`
  const parts = ['# Affinity outline', '']
  for (const s of o.sections) parts.push(`## ${s.label} (${s.notes.length})`, ...s.notes.map(line), '')
  if (o.ungrouped.length) parts.push('## Ungrouped', ...o.ungrouped.map(line), '')
  return parts.join('\n')
}

/** Arrow keys move a note by 8 px, or 40 px with Shift, clamped to the board. Other keys return null. */
export function nudge(x: number, y: number, key: string, shift: boolean, boardW: number, boardH: number): { x: number; y: number } | null {
  const step = shift ? 40 : 8
  const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[key]
  if (!d) return null
  const clamp = (v: number, max: number) => Math.min(Math.max(0, v), Math.max(0, max))
  return { x: clamp(x + d[0], boardW - NOTE_W), y: clamp(y + d[1], boardH - NOTE_H) }
}

/** Greedy word wrap. fits(line) decides with real measurement (canvas measureText). A word too long for one line is split by characters. */
export function wrapWith(text: string, fits: (line: string) => boolean): string[] {
  const lines: string[] = []
  let cur = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word
    if (fits(next)) { cur = next; continue }
    if (cur) lines.push(cur)
    cur = ''
    let rest = word
    while (!fits(rest) && rest.length > 1) {
      let k = rest.length - 1
      while (k > 1 && !fits(rest.slice(0, k))) k--
      lines.push(rest.slice(0, k))
      rest = rest.slice(k)
    }
    cur = rest
  }
  if (cur) lines.push(cur)
  return lines
}
