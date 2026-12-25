// Letterhead layout maths. Pure: units are mm from the top-left of the page, text widths come from an injected measure function.

export type Measure = (text: string, sizePt: number, bold: boolean) => number // width in pt

export const PT = 25.4 / 72 // mm per pt
export const PAPERS = {
  a4: { name: 'A4', w: 210, h: 297 },
  letter: { name: 'Letter', w: 215.9, h: 279.4 },
  f4: { name: 'F4 (Folio)', w: 215, h: 330 },
} as const
export type PaperKey = keyof typeof PAPERS

export type Op =
  | { k: 'text'; x: number; y: number; size: number; bold: boolean; color: string; align: 'left' | 'center' | 'right'; text: string }
  | { k: 'line'; x1: number; y1: number; x2: number; y2: number; w: number; color: string }
  | { k: 'logo'; x: number; y: number; w: number; h: number }

export type Letterhead = {
  name: string; tagline: string; address: string; phone: string; email: string; website: string; npwp: string
  accent: string
  layout: 'left' | 'center' | 'right'
  rule: 'none' | 'line' | 'double' | 'thick'
  footerLine: boolean
  footerText: string
  paper: PaperKey
  font: 'helvetica' | 'times' | 'courier'
  logo: { w: number; h: number } | null // pixel size of the logo, used for aspect ratio
  logoH: number // mm
  contHeader: boolean
  margin: number // mm
}

const INK = '#222222'
const GREY = '#555555'

/** Standard PDF fonts only draw WinAnsi. Map common typographic characters, replace the rest with ?, and count the replacements. */
export function toWinAnsi(s: string): { text: string; count: number } {
  let count = 0
  const map: Record<string, string> = { '\u2018': "'", '\u2019': "'", '\u201C': '"', '\u201D': '"', '\u2013': '-', '\u2014': '-', '\u2026': '...', '\u2022': '-', '\t': '    ' }
  const text = s.replace(/[^\n\x20-\x7E\u00A0-\u00FF]/gu, (c) => {
    if (map[c] !== undefined) return map[c]
    count++
    return '?'
  })
  return { text, count }
}

/** Greedy word wrap. Paragraphs split on newlines, an empty paragraph stays as an empty line. Words wider than max are cut. */
export function wrapText(text: string, max: number, width: (s: string) => number): string[] {
  const out: string[] = []
  for (const para of text.replace(/\r\n?/g, '\n').split('\n')) {
    const words = para.split(/\s+/).filter(Boolean)
    if (!words.length) { out.push(''); continue }
    let line = ''
    for (let w of words) {
      while (width(w) > max && w.length > 1) {
        let n = w.length - 1
        while (n > 1 && width(w.slice(0, n)) > max) n--
        if (line) { out.push(line); line = '' }
        out.push(w.slice(0, n))
        w = w.slice(n)
      }
      const t = line ? `${line} ${w}` : w
      if (line && width(t) > max) { out.push(line); line = w } else line = t
    }
    out.push(line)
  }
  return out
}

export function fitBox(srcW: number, srcH: number, maxW: number, maxH: number): { w: number; h: number } {
  if (!(srcW > 0) || !(srcH > 0)) return { w: 0, h: 0 }
  const s = Math.min(maxW / srcW, maxH / srcH)
  return { w: srcW * s, h: srcH * s }
}

export function headerOps(o: Letterhead, measure: Measure): { ops: Op[]; endY: number } {
  const P = PAPERS[o.paper]
  const m = o.margin
  const cw = P.w - 2 * m
  const ops: Op[] = []
  const logo = o.logo ? fitBox(o.logo.w, o.logo.h, 45, o.logoH) : null
  const GAP = 5
  const bw = o.layout === 'center' || !logo ? cw : cw - logo.w - GAP
  const lines: { text: string; size: number; bold: boolean; color: string; before: number }[] = []
  const wrap = (t: string, size: number) => wrapText(t, bw, (s) => measure(s, size, false) * PT)
  if (o.name.trim()) lines.push({ text: o.name.trim(), size: 16, bold: true, color: o.accent, before: 0 })
  if (o.tagline.trim()) lines.push({ text: o.tagline.trim(), size: 9, bold: false, color: GREY, before: 0.5 })
  const contact: string[] = []
  if (o.phone.trim()) contact.push(`Tel ${o.phone.trim()}`)
  if (o.email.trim()) contact.push(o.email.trim())
  if (o.website.trim()) contact.push(o.website.trim())
  if (o.npwp.trim()) contact.push(`NPWP ${o.npwp.trim()}`)
  let first = true
  for (const t of [o.address.trim(), contact.join('  |  ')]) {
    if (!t) continue
    for (const l of wrap(t, 8.5)) { lines.push({ text: l, size: 8.5, bold: false, color: GREY, before: first ? 1.5 : 0 }); first = false }
  }
  const top = m
  const logoY = top
  let textTop = top
  let tx = m
  let align: 'left' | 'center' = 'left'
  if (logo) {
    if (o.layout === 'left') { ops.push({ k: 'logo', x: m, y: logoY, ...logo }); tx = m + logo.w + GAP }
    else if (o.layout === 'right') ops.push({ k: 'logo', x: m + cw - logo.w, y: logoY, ...logo })
    else { ops.push({ k: 'logo', x: m + (cw - logo.w) / 2, y: logoY, ...logo }); textTop = top + logo.h + 3 }
  }
  if (o.layout === 'center') { tx = m + cw / 2; align = 'center' }
  let y = textTop
  for (const l of lines) {
    y += l.before
    ops.push({ k: 'text', x: tx, y: y + l.size * PT, size: l.size, bold: l.bold, color: l.color, align, text: l.text })
    y += l.size * PT * 1.25
  }
  const bottom = Math.max(y, logo && o.layout !== 'center' ? logoY + logo.h : 0, logo && o.layout === 'center' ? logoY + logo.h : 0, top)
  let endY = bottom
  const ry = bottom + 2
  const L = (yy: number, w: number) => ops.push({ k: 'line', x1: m, y1: yy, x2: m + cw, y2: yy, w, color: o.accent })
  if (o.rule === 'line') { L(ry, 0.4); endY = ry + 0.4 }
  else if (o.rule === 'double') { L(ry, 0.25); L(ry + 1.2, 0.25); endY = ry + 1.45 }
  else if (o.rule === 'thick') { L(ry + 0.6, 1.2); endY = ry + 1.2 }
  return { ops, endY }
}

export function footerOps(o: Letterhead, measure: Measure): { ops: Op[]; height: number } {
  const P = PAPERS[o.paper]
  const m = o.margin
  const cw = P.w - 2 * m
  const txt = o.footerText.trim()
  if (!o.footerLine && !txt) return { ops: [], height: 0 }
  const lines = txt ? wrapText(txt, cw, (s) => measure(s, 8, false) * PT).slice(0, 2) : []
  const height = 3 + lines.length * 8 * PT * 1.25
  const top = P.h - m - height
  const ops: Op[] = []
  if (o.footerLine) ops.push({ k: 'line', x1: m, y1: top, x2: m + cw, y2: top, w: 0.3, color: o.accent })
  lines.forEach((t, i) => ops.push({ k: 'text', x: m + cw / 2, y: top + 3 + (i + 1) * 8 * PT * 1.25 - 0.8, size: 8, bold: false, color: GREY, align: 'center', text: t }))
  return { ops, height }
}

/**
 * Split body text into pages of lines. first/rest are the top y of the writing area on page 1 and later pages, bottom is the lowest y.
 * Blank lines at the top of a page are dropped.
 */
export function layoutBody(a: { text: string; width: number; fontSize: number; lineMm: number; first: number; rest: number; bottom: number; measure: Measure }): string[][] {
  const lines = wrapText(a.text, a.width, (s) => a.measure(s, a.fontSize, false) * PT)
  const cap = (top: number) => Math.max(1, Math.floor((a.bottom - top) / a.lineMm + 1e-9))
  const pages: string[][] = [[]]
  for (const l of lines) {
    let cur = pages[pages.length - 1]
    if (cur.length >= cap(pages.length === 1 ? a.first : a.rest)) { cur = []; pages.push(cur) }
    if (l === '' && cur.length === 0) continue
    cur.push(l)
  }
  return pages
}

const BODY_SIZE = 11

/** All draw operations per page: letterhead on page 1, optional continuation header on later pages, footer on every page, body text. */
export function composePages(o0: Letterhead, bodyText: string, measure: Measure, contLabel: (n: number) => string): { pages: Op[][]; replaced: number; headerEnd: number } {
  let replaced = 0
  const c = (t: string) => { const r = toWinAnsi(t); replaced += r.count; return r.text }
  const o: Letterhead = { ...o0, name: c(o0.name), tagline: c(o0.tagline), address: c(o0.address), phone: c(o0.phone), email: c(o0.email), website: c(o0.website), npwp: c(o0.npwp), footerText: c(o0.footerText) }
  const body = c(bodyText)
  const P = PAPERS[o.paper]
  const m = o.margin
  const h = headerOps(o, measure)
  const f = footerOps(o, measure)
  const bottom = P.h - m - f.height - (f.height ? 3 : 0)
  const first = h.endY + 8
  const contH = o.contHeader ? 12 : 0
  const rest = m + contH
  const lineMm = BODY_SIZE * PT * 1.4
  const body1 = layoutBody({ text: body, width: P.w - 2 * m, fontSize: BODY_SIZE, lineMm, first, rest, bottom, measure })
  const pages: Op[][] = body1.map((lines, i) => {
    const ops: Op[] = i === 0 ? [...h.ops] : []
    if (i > 0 && o.contHeader) {
      const nm = o.name.trim() || ' '
      ops.push({ k: 'text', x: m, y: m + 3.5, size: 9, bold: true, color: o.accent, align: 'left', text: nm })
      ops.push({ k: 'text', x: P.w - m, y: m + 3.5, size: 9, bold: false, color: GREY, align: 'right', text: c(contLabel(i + 1)) })
      ops.push({ k: 'line', x1: m, y1: m + 6, x2: P.w - m, y2: m + 6, w: 0.2, color: o.accent })
    }
    let y = i === 0 ? first : rest
    for (const l of lines) {
      if (l) ops.push({ k: 'text', x: m, y: y + BODY_SIZE * PT, size: BODY_SIZE, bold: false, color: INK, align: 'left', text: l })
      y += lineMm
    }
    ops.push(...f.ops)
    return ops
  })
  return { pages, replaced, headerEnd: h.endY }
}
