// Pure helpers for PDF redaction: pattern matching, box maths. No DOM, no React.

export interface Box {
  id: string
  /** zero-based page index */
  page: number
  /** PDF points, origin top-left of the unrotated page */
  x: number
  y: number
  w: number
  h: number
  /** set for boxes made by "Find matches"; the term or pattern name */
  auto?: string
}

export interface Rect { x: number; y: number; w: number; h: number }
export interface Toggles { email: boolean; phone: boolean; id: boolean; card: boolean }
export interface Match { start: number; end: number; label: string }

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g
const PHONE = /\+?\(?\d[\d\s().-]{7,18}\d/g
const IDLIKE = /\b\d{3}-\d{2}-\d{4}\b/g
const CARD = /\b\d(?:[ -]?\d){12,15}\b/g

const digits = (s: string) => s.replace(/\D/g, '').length

/** "a@b.com, 555 1234\nfoo" gives ["a@b.com", "555 1234", "foo"]. */
export function parseTerms(text: string): string[] {
  return [...new Set(text.split(/[\n,]/).map((t) => t.trim()).filter(Boolean))]
}

/** Find matches of the quick patterns and literal terms. Earlier kinds win overlaps: card, id, email, terms, phone. */
export function findMatches(text: string, terms: string[], on: Toggles): Match[] {
  const found: Match[] = []
  const add = (re: RegExp, label: string, ok: (s: string) => boolean) => {
    for (const m of text.matchAll(re)) if (ok(m[0])) found.push({ start: m.index!, end: m.index! + m[0].length, label })
  }
  if (on.card) add(CARD, 'card number', (s) => digits(s) >= 13 && digits(s) <= 16)
  if (on.id) add(IDLIKE, 'ID number', () => true)
  if (on.email) add(EMAIL, 'email', () => true)
  const lower = text.toLowerCase()
  for (const term of terms) {
    const t = term.toLowerCase()
    for (let i = lower.indexOf(t); i !== -1; i = lower.indexOf(t, i + t.length)) found.push({ start: i, end: i + t.length, label: term })
  }
  if (on.phone) add(PHONE, 'phone', (s) => digits(s) >= 9 && digits(s) <= 15 && !/^\d{3}-\d{2}-\d{4}$/.test(s.trim()))
  const kept: Match[] = []
  for (const m of found) if (!kept.some((k) => m.start < k.end && k.start < m.end)) kept.push(m)
  return kept.sort((a, b) => a.start - b.start)
}

/** Narrow a text item's rect to chars [start,end). */
// ponytail: proportional widths, assume monospace-like spacing; add per-glyph widths when exactness is needed
export function narrowRect(r: Rect, len: number, start: number, end: number): Rect {
  if (len <= 0) return r
  return { x: r.x + (r.w * start) / len, y: r.y, w: (r.w * (end - start)) / len, h: r.h }
}

/** True when the two rects share area (touching edges do not count). */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

/** Any two corners to a positive rect, clamped to the page. */
export function normalizeRect(x1: number, y1: number, x2: number, y2: number, pageW: number, pageH: number): Rect {
  const cx = (v: number) => Math.min(Math.max(v, 0), pageW)
  const cy = (v: number) => Math.min(Math.max(v, 0), pageH)
  const [ax, bx] = [cx(x1), cx(x2)].sort((p, q) => p - q)
  const [ay, by] = [cy(y1), cy(y2)].sort((p, q) => p - q)
  return { x: ax, y: ay, w: bx - ax, h: by - ay }
}

/** Move a rect by dx,dy points, keeping it inside the page. */
export function moveRect(r: Rect, dx: number, dy: number, pageW: number, pageH: number): Rect {
  return { ...r, x: Math.min(Math.max(r.x + dx, 0), Math.max(0, pageW - r.w)), y: Math.min(Math.max(r.y + dy, 0), Math.max(0, pageH - r.h)) }
}

export const pointsToCanvas = (r: Rect, scale: number): Rect => ({ x: r.x * scale, y: r.y * scale, w: r.w * scale, h: r.h * scale })
export const canvasToPoints = (r: Rect, scale: number): Rect => ({ x: r.x / scale, y: r.y / scale, w: r.w / scale, h: r.h / scale })

/** Scale for burning a page: about 2x, longer side capped at maxPx. */
export function burnScale(pageW: number, pageH: number, maxPx = 3000, target = 2): number {
  return Math.min(target, maxPx / Math.max(pageW, pageH))
}
