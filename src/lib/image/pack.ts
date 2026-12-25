/** Shelf rectangle packing for sprite sheets. Pure. */

export interface PackItem { name: string; w: number; h: number }
export interface Placed extends PackItem { x: number; y: number }
export interface PackResult { width: number; height: number; placed: Placed[]; tooWide: string[] }

const pow2 = (n: number) => { let p = 1; while (p < n) p *= 2; return p }

/**
 * Tallest-first shelf packing. padding is added between and around sprites.
 * ponytail: shelf packing wastes some space vs MaxRects, add MaxRects when sheets must be tighter.
 */
export function packShelf(items: PackItem[], opts: { maxWidth: number; padding: number; pow2: boolean }): PackResult {
  const pad = Math.max(0, Math.round(opts.padding))
  const maxW = Math.max(1, Math.round(opts.maxWidth))
  const sorted = [...items].sort((a, b) => b.h - a.h || b.w - a.w || a.name.localeCompare(b.name))
  const placed: Placed[] = []
  const tooWide: string[] = []
  let x = pad, y = pad, rowH = 0, usedW = 0
  for (const it of sorted) {
    if (it.w + pad * 2 > maxW) { tooWide.push(it.name); continue }
    if (x + it.w + pad > maxW) { y += rowH + pad; x = pad; rowH = 0 }
    placed.push({ ...it, x, y })
    x += it.w + pad
    rowH = Math.max(rowH, it.h)
    usedW = Math.max(usedW, x)
  }
  let width = placed.length ? usedW : 0
  let height = placed.length ? y + rowH + pad : 0
  if (opts.pow2 && placed.length) { width = pow2(width); height = pow2(height) }
  return { width, height, placed, tooWide }
}

export const cssClass = (name: string) => 'sprite-' + (name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'img')

/** Make names unique after cleaning, keeping order. */
export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>()
  return names.map((n) => {
    const k = cssClass(n)
    const c = seen.get(k) ?? 0
    seen.set(k, c + 1)
    return c ? `${n}#${c + 1}` : n
  })
}

export function buildCss(p: PackResult, sheetFile: string): string {
  const lines = [`.sprite { display: inline-block; background-image: url("${sheetFile}"); background-repeat: no-repeat; }`]
  const used = new Set<string>()
  for (const s of p.placed) {
    let c = cssClass(s.name); let n = 2
    while (used.has(c)) c = `${cssClass(s.name)}-${n++}`
    used.add(c)
    lines.push(`.${c} { width: ${s.w}px; height: ${s.h}px; background-position: ${s.x ? `-${s.x}px` : '0'} ${s.y ? `-${s.y}px` : '0'}; }`)
  }
  return lines.join('\n')
}

export function buildAtlas(p: PackResult, sheetFile: string): string {
  return JSON.stringify({ image: sheetFile, size: { w: p.width, h: p.height }, frames: p.placed.map(({ name, x, y, w, h }) => ({ name, x, y, w, h })) }, null, 2)
}
