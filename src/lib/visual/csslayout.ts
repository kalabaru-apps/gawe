/** CSS Grid / Flexbox builder logic. Pure: state in, CSS and HTML strings out. */

export type Decl = [string, string]

const LEN = '(?:\\d*\\.?\\d+(?:px|%|em|rem|vw|vh|fr|ch|vmin|vmax|cm|mm|in|pt)|0)'
const LEN_RE = new RegExp(`^${LEN}$`)
const KEYWORDS = new Set(['auto', 'min-content', 'max-content'])

/** Split on top-level whitespace, keeping parenthesised groups intact. Returns null when parens are unbalanced. */
export function splitTop(s: string, sep: RegExp = /\s/): string[] | null {
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of s.trim()) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (depth < 0) return null
    if (depth === 0 && sep.test(ch)) { if (cur) out.push(cur); cur = ''; continue }
    cur += ch
  }
  if (depth !== 0) return null
  if (cur) out.push(cur)
  return out
}

function trackError(tok: string, inRepeat = false): string {
  if (KEYWORDS.has(tok) || LEN_RE.test(tok)) return ''
  const m = /^([a-z-]+)\((.*)\)$/i.exec(tok)
  if (!m) return `"${tok}" is not a valid track size`
  const [, fn, body] = m
  const args = splitTop(body, /,/) ?? null
  if (!args) return `Unbalanced parentheses in "${tok}"`
  if (fn === 'minmax') {
    if (args.length !== 2) return 'minmax() needs two values, like minmax(100px, 1fr)'
    for (const a of args) { const e = trackError(a.trim(), true); if (e) return e }
    return ''
  }
  if (fn === 'fit-content') {
    return args.length === 1 && LEN_RE.test(args[0].trim()) ? '' : 'fit-content() needs one length'
  }
  if (fn === 'repeat') {
    if (inRepeat) return 'repeat() cannot be nested'
    if (args.length < 2) return 'repeat() needs a count and a track list'
    const count = args[0].trim()
    if (!/^\d+$/.test(count) && count !== 'auto-fill' && count !== 'auto-fit') return 'repeat() count must be a number, auto-fill or auto-fit'
    if (/^\d+$/.test(count) && Number(count) < 1) return 'repeat() count must be at least 1'
    const list = parseTracks(args.slice(1).join(','), true)
    return list.ok ? '' : list.error
  }
  return `Unknown function ${fn}()`
}

/** Validate a grid-template-columns/rows value. */
export function parseTracks(s: string, inRepeat = false): { ok: boolean; error: string } {
  const toks = splitTop(s)
  if (!toks) return { ok: false, error: 'Unbalanced parentheses' }
  if (!toks.length) return { ok: false, error: 'Enter at least one track, e.g. 1fr 200px' }
  for (const t of toks) { const e = trackError(t, inRepeat); if (e) return { ok: false, error: e } }
  return { ok: true, error: '' }
}

/** Number of explicit tracks (auto-fill / auto-fit count as 1). Returns 0 when invalid. */
export function countTracks(s: string): number {
  if (!parseTracks(s).ok) return 0
  let n = 0
  for (const t of splitTop(s) ?? []) {
    const m = /^repeat\((.*)\)$/i.exec(t)
    if (!m) { n++; continue }
    const args = splitTop(m[1], /,/) ?? []
    const c = args[0].trim()
    const inner = splitTop(args.slice(1).join(','))?.length ?? 1
    n += (/^\d+$/.test(c) ? Number(c) : 1) * inner
  }
  return n
}

export type Align = 'stretch' | 'start' | 'center' | 'end'
export type Content = 'start' | 'center' | 'end' | 'space-between' | 'space-around' | 'space-evenly' | 'stretch'

export interface GridItem { colStart: number; colSpan: number; rowStart: number; rowSpan: number }
export interface GridState {
  cols: string; rows: string; colGap: number; rowGap: number
  justifyItems: Align; alignItems: Align; justifyContent: Content; alignContent: Content
  items: GridItem[]
}
export const defaultGridItem = (): GridItem => ({ colStart: 0, colSpan: 1, rowStart: 0, rowSpan: 1 })

export const DEFAULT_GRID: GridState = {
  cols: 'repeat(3, 1fr)', rows: 'auto', colGap: 12, rowGap: 12,
  justifyItems: 'stretch', alignItems: 'stretch', justifyContent: 'start', alignContent: 'start',
  items: Array.from({ length: 6 }, defaultGridItem),
}

const span = (start: number, n: number) => (start > 0 ? (n > 1 ? `${start} / span ${n}` : `${start}`) : n > 1 ? `span ${n}` : '')

export function gridContainerDecls(g: GridState): Decl[] {
  const d: Decl[] = [['display', 'grid'], ['grid-template-columns', g.cols.trim()], ['grid-template-rows', g.rows.trim()]]
  d.push(g.colGap === g.rowGap ? ['gap', `${g.colGap}px`] : ['gap', `${g.rowGap}px ${g.colGap}px`])
  if (g.justifyItems !== 'stretch') d.push(['justify-items', g.justifyItems])
  if (g.alignItems !== 'stretch') d.push(['align-items', g.alignItems])
  if (g.justifyContent !== 'start') d.push(['justify-content', g.justifyContent])
  if (g.alignContent !== 'start') d.push(['align-content', g.alignContent])
  return d
}
export function gridItemDecls(it: GridItem): Decl[] {
  const d: Decl[] = []
  const c = span(it.colStart, it.colSpan); const r = span(it.rowStart, it.rowSpan)
  if (c) d.push(['grid-column', c])
  if (r) d.push(['grid-row', r])
  return d
}

export type Dir = 'row' | 'row-reverse' | 'column' | 'column-reverse'
export type FlexJustify = 'flex-start' | 'center' | 'flex-end' | 'space-between' | 'space-around' | 'space-evenly'
export type FlexAlign = 'stretch' | 'flex-start' | 'center' | 'flex-end' | 'baseline'
export interface FlexItem { grow: number; shrink: number; basis: string; order: number; alignSelf: 'auto' | FlexAlign }
export interface FlexState {
  direction: Dir; wrap: 'nowrap' | 'wrap' | 'wrap-reverse'; justify: FlexJustify; align: FlexAlign
  alignContent: 'normal' | FlexJustify | 'stretch'; gap: number
  items: FlexItem[]
}
export const defaultFlexItem = (): FlexItem => ({ grow: 0, shrink: 1, basis: 'auto', order: 0, alignSelf: 'auto' })
export const DEFAULT_FLEX: FlexState = {
  direction: 'row', wrap: 'wrap', justify: 'flex-start', align: 'stretch', alignContent: 'normal', gap: 12,
  items: Array.from({ length: 5 }, defaultFlexItem),
}

export function flexContainerDecls(f: FlexState): Decl[] {
  const d: Decl[] = [['display', 'flex']]
  if (f.direction !== 'row') d.push(['flex-direction', f.direction])
  if (f.wrap !== 'nowrap') d.push(['flex-wrap', f.wrap])
  if (f.justify !== 'flex-start') d.push(['justify-content', f.justify])
  if (f.align !== 'stretch') d.push(['align-items', f.align])
  if (f.alignContent !== 'normal') d.push(['align-content', f.alignContent])
  if (f.gap) d.push(['gap', `${f.gap}px`])
  return d
}
export function flexItemDecls(it: FlexItem): Decl[] {
  const d: Decl[] = []
  if (it.grow !== 0 || it.shrink !== 1 || it.basis !== 'auto') d.push(['flex', `${it.grow} ${it.shrink} ${it.basis.trim() || 'auto'}`])
  if (it.order !== 0) d.push(['order', String(it.order)])
  if (it.alignSelf !== 'auto') d.push(['align-self', it.alignSelf])
  return d
}

const rule = (sel: string, decls: Decl[]) => `${sel} {\n${decls.map(([p, v]) => `  ${p}: ${v};`).join('\n')}\n}`

export function gridCss(g: GridState): string {
  const parts = [rule('.container', gridContainerDecls(g))]
  g.items.forEach((it, i) => { const d = gridItemDecls(it); if (d.length) parts.push(rule(`.item-${i + 1}`, d)) })
  return parts.join('\n\n')
}
export function flexCss(f: FlexState): string {
  const parts = [rule('.container', flexContainerDecls(f))]
  f.items.forEach((it, i) => { const d = flexItemDecls(it); if (d.length) parts.push(rule(`.item-${i + 1}`, d)) })
  return parts.join('\n\n')
}
export function layoutHtml(n: number): string {
  const lines = Array.from({ length: n }, (_, i) => `  <div class="item-${i + 1}">${i + 1}</div>`)
  return `<div class="container">\n${lines.join('\n')}\n</div>`
}

export const toCamel = (p: string) => p.replace(/-([a-z])/g, (_, c) => c.toUpperCase())
export function declsToStyle(d: Decl[]): Record<string, string> {
  return Object.fromEntries(d.map(([p, v]) => [toCamel(p), v]))
}

const gi = (cs: number, cspan: number, rs: number, rspan: number): GridItem => ({ colStart: cs, colSpan: cspan, rowStart: rs, rowSpan: rspan })
export const GRID_PRESETS: { name: string; state: GridState }[] = [
  { name: 'Holy grail', state: { ...DEFAULT_GRID, cols: '180px 1fr 180px', rows: 'auto 1fr auto', items: [gi(1, 3, 1, 1), gi(0, 1, 2, 1), gi(0, 1, 2, 1), gi(0, 1, 2, 1), gi(1, 3, 3, 1)] } },
  { name: 'Card grid', state: { ...DEFAULT_GRID, cols: 'repeat(auto-fill, minmax(140px, 1fr))', rows: 'auto', items: Array.from({ length: 8 }, defaultGridItem) } },
  { name: 'Sidebar', state: { ...DEFAULT_GRID, cols: '220px 1fr', rows: 'auto', items: [gi(1, 1, 1, 1), gi(2, 1, 1, 1)] } },
  { name: '12-col', state: { ...DEFAULT_GRID, cols: 'repeat(12, 1fr)', rows: 'auto', colGap: 8, rowGap: 8, items: [gi(0, 12, 0, 1), gi(0, 8, 0, 1), gi(0, 4, 0, 1), gi(0, 4, 0, 1), gi(0, 4, 0, 1), gi(0, 4, 0, 1)] } },
]
export const FLEX_PRESETS: { name: string; state: FlexState }[] = [
  { name: 'Row, wrap', state: DEFAULT_FLEX },
  { name: 'Centered', state: { ...DEFAULT_FLEX, wrap: 'nowrap', justify: 'center', align: 'center', items: Array.from({ length: 3 }, defaultFlexItem) } },
  { name: 'Space between', state: { ...DEFAULT_FLEX, wrap: 'nowrap', justify: 'space-between', items: Array.from({ length: 4 }, defaultFlexItem) } },
  { name: 'Stack', state: { ...DEFAULT_FLEX, direction: 'column', wrap: 'nowrap', items: Array.from({ length: 4 }, defaultFlexItem) } },
  { name: 'Fill row', state: { ...DEFAULT_FLEX, wrap: 'nowrap', items: [{ ...defaultFlexItem(), basis: '160px' }, { ...defaultFlexItem(), grow: 1 }, { ...defaultFlexItem(), grow: 1 }] } },
]
