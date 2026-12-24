/** SVG Studio logic: string-based so it runs in node and the browser. Never parses into the live DOM. */

// ponytail: regex scanning, not a full XML parser; add DOMParser-based walk when exotic markup (CDATA styles, entities) matters.

export function sanitizeSvg(src: string): string {
  return src
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<script[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<script\b[^>]*\/>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject\s*>/gi, '')
    .replace(/<foreignObject\b[^>]*\/>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href\s*=\s*)(["'])\s*javascript:[^"']*\2/gi, '$1$2#$2')
}

export function isSvg(src: string): boolean {
  return /<svg[\s>]/i.test(src)
}

const COLOR_PROPS = ['fill', 'stroke', 'stop-color', 'flood-color', 'lighting-color']
const PROP_RE = COLOR_PROPS.join('|')

export function normalizeColor(c: string): string {
  const v = c.trim().toLowerCase()
  const m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(v)
  if (m) return `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}`
  const rgb = /^rgb\(\s*(\d+)\s*[, ]\s*(\d+)\s*[, ]\s*(\d+)\s*\)$/.exec(v)
  if (rgb) return '#' + [rgb[1], rgb[2], rgb[3]].map((n) => Math.min(255, +n).toString(16).padStart(2, '0')).join('')
  return v
}

const skipColor = (v: string) => /^(none|inherit|transparent|context-fill|context-stroke)$/i.test(v) || /^url\(/i.test(v)

/** Walk every colour-valued attribute and style property. fn returns new value or undefined to keep. */
function mapColors(src: string, fn: (value: string) => string | undefined): string {
  const attr = new RegExp(`(\\s(?:${PROP_RE})\\s*=\\s*)(["'])([^"']*)\\2`, 'gi')
  const style = new RegExp(`((?:^|[;\\s"'{])(?:${PROP_RE})\\s*:\\s*)([^;"'}]+)`, 'gi')
  return src
    .replace(attr, (m, pre, q, val) => { const r = fn(val.trim()); return r === undefined ? m : `${pre}${q}${r}${q}` })
    .replace(style, (m, pre, val) => { const r = fn(val.trim()); return r === undefined ? m : `${pre}${r}` })
}

export function extractColors(src: string): { color: string; count: number }[] {
  const counts = new Map<string, number>()
  mapColors(src, (v) => {
    if (!skipColor(v)) { const k = normalizeColor(v); counts.set(k, (counts.get(k) ?? 0) + 1) }
    return undefined
  })
  return [...counts].map(([color, count]) => ({ color, count })).sort((a, b) => b.count - a.count)
}

export function replaceColor(src: string, from: string, to: string): string {
  const f = normalizeColor(from)
  return mapColors(src, (v) => (!skipColor(v) && normalizeColor(v) === f ? to : undefined))
}

export function toCurrentColor(src: string): string {
  return mapColors(src, (v) => (skipColor(v) ? undefined : 'currentColor'))
}

/** Root <svg ...> opening tag: [start, end) indexes. */
function rootTag(src: string): { start: number; end: number; text: string } | null {
  const m = /<svg\b[^>]*>/i.exec(src)
  return m ? { start: m.index, end: m.index + m[0].length, text: m[0] } : null
}

export function getRootAttr(src: string, name: string): string | null {
  const r = rootTag(src)
  if (!r) return null
  const m = new RegExp(`\\s${name}\\s*=\\s*(["'])([^"']*)\\1`, 'i').exec(r.text)
  return m ? m[2] : null
}

export function setRootAttr(src: string, name: string, value: string | null): string {
  const r = rootTag(src)
  if (!r) return src
  let tag = r.text.replace(new RegExp(`\\s${name}\\s*=\\s*(["'])[^"']*\\1`, 'i'), '')
  if (value !== null) tag = tag.replace(/^<svg\b/i, `<svg ${name}="${value.replace(/"/g, '&quot;')}"`)
  return src.slice(0, r.start) + tag + src.slice(r.end)
}

const num = (s: string | null) => { const n = parseFloat(s ?? ''); return Number.isFinite(n) && n > 0 ? n : null }

export function parseViewBox(src: string): [number, number, number, number] | null {
  const v = getRootAttr(src, 'viewBox')
  if (!v) return null
  const p = v.trim().split(/[\s,]+/).map(Number)
  return p.length === 4 && p.every(Number.isFinite) && p[2] > 0 && p[3] > 0 ? (p as [number, number, number, number]) : null
}

/** Pixel size the SVG renders at on its own. */
export function intrinsicSize(src: string): { w: number; h: number } {
  const vb = parseViewBox(src)
  const w = num(getRootAttr(src, 'width')), h = num(getRootAttr(src, 'height'))
  if (w && h) return { w, h }
  if (vb) return w ? { w, h: (w * vb[3]) / vb[2] } : h ? { w: (h * vb[2]) / vb[3], h } : { w: vb[2], h: vb[3] }
  return { w: w ?? 300, h: h ?? 150 }
}

export function setViewBox(src: string, vb: [number, number, number, number]): string {
  return setRootAttr(src, 'viewBox', vb.map((n) => +n.toFixed(3)).join(' '))
}

/** Grow the viewBox by pad user units on every side. Creates a viewBox from width/height when missing. */
export function addPadding(src: string, pad: number): string {
  const vb = parseViewBox(src) ?? (() => { const s = intrinsicSize(src); return [0, 0, s.w, s.h] as [number, number, number, number] })()
  return setViewBox(src, [vb[0] - pad, vb[1] - pad, vb[2] + pad * 2, vb[3] + pad * 2])
}

export function makeResponsive(src: string): string {
  let out = src
  if (!parseViewBox(out)) { const s = intrinsicSize(out); out = setViewBox(out, [0, 0, s.w, s.h]) }
  return setRootAttr(setRootAttr(out, 'width', null), 'height', null)
}

/** Make a standalone-renderable SVG (for <img>): ensure xmlns and a concrete size. */
export function forImage(src: string): string {
  let out = sanitizeSvg(src)
  if (!/xmlns\s*=/.test(rootTag(out)?.text ?? '')) out = setRootAttr(out, 'xmlns', 'http://www.w3.org/2000/svg')
  if (!getRootAttr(out, 'width') || !getRootAttr(out, 'height')) {
    const s = intrinsicSize(out)
    out = setRootAttr(setRootAttr(out, 'height', String(Math.round(s.h * 1000) / 1000)), 'width', String(Math.round(s.w * 1000) / 1000))
  }
  return out
}

export interface SvgInfo {
  bytes: number
  viewBox: string
  width: string
  height: string
  paths: number
  shapes: number
  groups: number
  gradients: number
  text: number
  tree: { tag: string; depth: number; id: string }[]
}

export function inspectSvg(src: string): SvgInfo {
  const tree: SvgInfo['tree'] = []
  const stack: string[] = []
  const counts: Record<string, number> = {}
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w:.-]*)([^>]*?)(\/?)>/g
  let m: RegExpExecArray | null
  while ((m = re.exec(src))) {
    if (!m[2]) continue
    const tag = m[2].toLowerCase()
    if (m[1]) { const i = stack.lastIndexOf(tag); if (i >= 0) stack.length = i; continue }
    counts[tag] = (counts[tag] ?? 0) + 1
    if (tree.length < 300) tree.push({ tag, depth: stack.length, id: /\sid\s*=\s*["']([^"']*)["']/.exec(m[3])?.[1] ?? '' })
    if (!m[4]) stack.push(tag)
  }
  const sum = (...t: string[]) => t.reduce((n, k) => n + (counts[k] ?? 0), 0)
  return {
    bytes: new TextEncoder().encode(src).length,
    viewBox: getRootAttr(src, 'viewBox') ?? '',
    width: getRootAttr(src, 'width') ?? '',
    height: getRootAttr(src, 'height') ?? '',
    paths: sum('path'),
    shapes: sum('rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon'),
    groups: sum('g'),
    gradients: sum('lineargradient', 'radialgradient'),
    text: sum('text', 'tspan'),
    tree,
  }
}

/** PNG-in-ICO: ICONDIR(6) + ICONDIRENTRY(16 each) + raw PNG blobs. Sizes 1..256. */
export function makeIco(entries: { size: number; png: Uint8Array }[]): Uint8Array {
  const n = entries.length
  const total = 6 + 16 * n + entries.reduce((s, e) => s + e.png.length, 0)
  const out = new Uint8Array(total)
  const dv = new DataView(out.buffer)
  dv.setUint16(2, 1, true) // type: icon
  dv.setUint16(4, n, true)
  let off = 6 + 16 * n
  entries.forEach((e, i) => {
    const p = 6 + 16 * i
    out[p] = e.size >= 256 ? 0 : e.size
    out[p + 1] = e.size >= 256 ? 0 : e.size
    dv.setUint16(p + 4, 1, true) // planes
    dv.setUint16(p + 6, 32, true) // bpp
    dv.setUint32(p + 8, e.png.length, true)
    dv.setUint32(p + 12, off, true)
    out.set(e.png, off)
    off += e.png.length
  })
  return out
}
