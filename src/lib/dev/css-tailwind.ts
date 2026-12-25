/** CSS declarations to Tailwind v4 utility classes. Common properties only; the rest become [prop:value]. Pure. */

export interface Decl { prop: string; value: string }
export interface Group { selector: string; classes: string[]; arbitrary: string[]; notes: string[] }
export interface Options { palette: boolean }

// ponytail: only classic Tailwind hex values I am sure of (gray, red, blue, green + white/black); add more families when verified against the v4 theme.
const PALETTE: Record<string, string> = {
  '#ffffff': 'white', '#000000': 'black',
  '#f9fafb': 'gray-50', '#f3f4f6': 'gray-100', '#e5e7eb': 'gray-200', '#d1d5db': 'gray-300', '#9ca3af': 'gray-400', '#6b7280': 'gray-500', '#4b5563': 'gray-600', '#374151': 'gray-700', '#1f2937': 'gray-800', '#111827': 'gray-900', '#030712': 'gray-950',
  '#fef2f2': 'red-50', '#fee2e2': 'red-100', '#fecaca': 'red-200', '#fca5a5': 'red-300', '#f87171': 'red-400', '#ef4444': 'red-500', '#dc2626': 'red-600', '#b91c1c': 'red-700', '#991b1b': 'red-800', '#7f1d1d': 'red-900',
  '#eff6ff': 'blue-50', '#dbeafe': 'blue-100', '#bfdbfe': 'blue-200', '#93c5fd': 'blue-300', '#60a5fa': 'blue-400', '#3b82f6': 'blue-500', '#2563eb': 'blue-600', '#1d4ed8': 'blue-700', '#1e40af': 'blue-800', '#1e3a8a': 'blue-900',
  '#f0fdf4': 'green-50', '#dcfce7': 'green-100', '#bbf7d0': 'green-200', '#86efac': 'green-300', '#4ade80': 'green-400', '#22c55e': 'green-500', '#16a34a': 'green-600', '#15803d': 'green-700', '#166534': 'green-800', '#14532d': 'green-900',
}

const us = (s: string) => s.trim().replace(/\s+/g, '_')
const num = (n: number) => String(Math.round(n * 1000) / 1000)
const varOf = (v: string) => { const m = /^var\((--[\w-]+)\)$/.exec(v.trim()); return m ? `(${m[1]})` : null }
const arb = (v: string) => varOf(v) ?? `[${us(v)}]`

/** Spacing token: 16px -> 4, 1px -> px, 0 -> 0, odd values -> [13px]. Sign handled by caller. */
function space(v: string): string {
  v = v.trim()
  if (v === '0' || /^0(px|rem|em|%)$/.test(v)) return '0'
  if (v === 'auto') return 'auto'
  let m = /^(\d*\.?\d+)px$/.exec(v)
  if (m) {
    const px = Number(m[1])
    if (px === 1) return 'px'
    if (Number.isInteger(px) && px % 2 === 0) return num(px / 4)
    return `[${v}]`
  }
  m = /^(\d*\.?\d+)rem$/.exec(v)
  if (m) return num(Number(m[1]) * 4)
  return arb(v)
}

function signed(prefix: string, v: string): string {
  v = v.trim()
  if (v.startsWith('-') && v !== '-') {
    const t = space(v.slice(1))
    return t.startsWith('[') || t.startsWith('(') ? `${prefix}-[${us(v)}]` : `-${prefix}-${t}`
  }
  return `${prefix}-${space(v)}`
}

function fraction(p: number): string | null {
  if (p === 100) return 'full'
  for (const d of [2, 3, 4, 5, 6, 12]) for (let n = 1; n < d; n++) if (Math.abs((100 * n) / d - p) < 0.01) {
    const g = (a: number, b: number): number => (b ? g(b, a % b) : a)
    if (g(n, d) === 1) return `${n}/${d}`
  }
  return null
}

function size(prefix: string, v: string, axis: 'w' | 'h'): string {
  v = v.trim()
  const kw: Record<string, string> = { auto: 'auto', 'min-content': 'min', 'max-content': 'max', 'fit-content': 'fit', none: 'none' }
  if (kw[v]) return `${prefix}-${kw[v]}`
  if (axis === 'w' && v === '100vw') return `${prefix}-screen`
  if (axis === 'h' && v === '100vh') return `${prefix}-screen`
  if (v === '100dvh' && axis === 'h') return `${prefix}-dvh`
  const m = /^(\d*\.?\d+)%$/.exec(v)
  if (m) { const f = fraction(Number(m[1])); if (f) return `${prefix}-${f}` }
  return `${prefix}-${space(v)}`
}

function hex6(h: string): string | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(h.trim())
  if (!m) return null
  let x = m[1].toLowerCase()
  if (x.length === 3) x = x.split('').map((c) => c + c).join('')
  return '#' + x
}

function color(prefix: string, v: string, o: Options): string {
  v = v.trim()
  const lv = v.toLowerCase()
  if (lv === 'transparent') return `${prefix}-transparent`
  if (lv === 'currentcolor') return `${prefix}-current`
  const vr = varOf(v)
  if (vr) return `${prefix}-(color:${vr.slice(1, -1)})`
  const h = hex6(v)
  if (h) {
    if (o.palette && PALETTE[h]) return `${prefix}-${PALETTE[h]}`
    return `${prefix}-[${h === v.toLowerCase() ? h : v.toLowerCase()}]`
  }
  if (lv === 'white' || lv === 'black') return `${prefix}-${lv}`
  return `${prefix}-[${us(v.replace(/\s*,\s*/g, ','))}]`
}

const isColor = (v: string) => /^(#[0-9a-f]{3,8}|rgba?\(|hsla?\(|oklch\(|transparent$|currentcolor$|white$|black$|var\(--[\w-]+\)$)/i.test(v.trim()) || NAMED.has(v.trim().toLowerCase())
const NAMED = new Set(['red', 'blue', 'green', 'yellow', 'orange', 'purple', 'pink', 'gray', 'grey', 'brown', 'cyan', 'magenta', 'navy', 'teal', 'silver', 'gold'])

/** Split on separators outside parentheses and quotes. */
export function splitTop(s: string, sep: string): string[] {
  const out: string[] = []
  let depth = 0, q = '', cur = ''
  for (const ch of s) {
    if (q) { cur += ch; if (ch === q) q = ''; continue }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue }
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === sep && depth === 0) { out.push(cur); cur = ''; continue }
    cur += ch
  }
  if (cur.trim()) out.push(cur)
  return out
}

const words = (v: string) => splitTop(v.trim().replace(/\s+/g, ' '), ' ').map((x) => x.trim()).filter(Boolean)

function box(prefix: string, v: string, sides: boolean): string[] | null {
  const w = words(v)
  const mk = (p: string, x: string) => signedLike(p, x)
  if (w.length === 1) return [mk(prefix, w[0])]
  if (w.length === 2) return w[0] === w[1] ? [mk(prefix, w[0])] : [mk(prefix + 'y', w[0]), mk(prefix + 'x', w[1])]
  if (w.length === 3) return [mk(prefix + 't', w[0]), mk(prefix + 'x', w[1]), mk(prefix + 'b', w[2])]
  if (w.length === 4) return [mk(prefix + 't', w[0]), mk(prefix + 'r', w[1]), mk(prefix + 'b', w[2]), mk(prefix + 'l', w[3])]
  void sides
  return null
}
const signedLike = (p: string, x: string) => signed(p, x)

const TEXT_SIZES: Record<string, string> = { '12px': 'xs', '0.75rem': 'xs', '14px': 'sm', '0.875rem': 'sm', '16px': 'base', '1rem': 'base', '18px': 'lg', '1.125rem': 'lg', '20px': 'xl', '1.25rem': 'xl', '24px': '2xl', '1.5rem': '2xl', '30px': '3xl', '1.875rem': '3xl', '36px': '4xl', '2.25rem': '4xl', '48px': '5xl', '3rem': '5xl', '60px': '6xl', '3.75rem': '6xl', '72px': '7xl', '4.5rem': '7xl', '96px': '8xl', '6rem': '8xl', '128px': '9xl', '8rem': '9xl' }
const WEIGHTS: Record<string, string> = { '100': 'thin', '200': 'extralight', '300': 'light', '400': 'normal', '500': 'medium', '600': 'semibold', '700': 'bold', '800': 'extrabold', '900': 'black', normal: 'normal', bold: 'bold' }
const RADII: Record<string, string> = { '0': 'rounded-none', '2px': 'rounded-xs', '4px': 'rounded-sm', '0.25rem': 'rounded-sm', '6px': 'rounded-md', '0.375rem': 'rounded-md', '8px': 'rounded-lg', '0.5rem': 'rounded-lg', '12px': 'rounded-xl', '0.75rem': 'rounded-xl', '16px': 'rounded-2xl', '1rem': 'rounded-2xl', '24px': 'rounded-3xl', '1.5rem': 'rounded-3xl', '9999px': 'rounded-full', '999px': 'rounded-full', '50%': 'rounded-full' }
const LEADING: Record<string, string> = { '1': 'leading-none', '1.25': 'leading-tight', '1.375': 'leading-snug', '1.5': 'leading-normal', '1.625': 'leading-relaxed', '2': 'leading-loose' }
const TRACKING: Record<string, string> = { '-0.05em': 'tracking-tighter', '-0.025em': 'tracking-tight', '0': 'tracking-normal', '0em': 'tracking-normal', '0.025em': 'tracking-wide', '0.05em': 'tracking-wider', '0.1em': 'tracking-widest' }

const MAP = (m: Record<string, string>) => (v: string): string | null => m[v.trim().toLowerCase()] ?? null
const DISPLAY = MAP({ block: 'block', 'inline-block': 'inline-block', inline: 'inline', flex: 'flex', 'inline-flex': 'inline-flex', grid: 'grid', 'inline-grid': 'inline-grid', none: 'hidden', contents: 'contents', table: 'table', 'flow-root': 'flow-root' })
const JUSTIFY = MAP({ 'flex-start': 'justify-start', start: 'justify-start', 'flex-end': 'justify-end', end: 'justify-end', center: 'justify-center', 'space-between': 'justify-between', 'space-around': 'justify-around', 'space-evenly': 'justify-evenly', normal: 'justify-normal', stretch: 'justify-stretch' })
const ITEMS = MAP({ 'flex-start': 'items-start', start: 'items-start', 'flex-end': 'items-end', end: 'items-end', center: 'items-center', baseline: 'items-baseline', stretch: 'items-stretch' })
const SELF = MAP({ auto: 'self-auto', 'flex-start': 'self-start', start: 'self-start', 'flex-end': 'self-end', end: 'self-end', center: 'self-center', stretch: 'self-stretch', baseline: 'self-baseline' })

function track(prefix: string, v: string): string {
  v = v.trim()
  if (v === 'none') return `${prefix}-none`
  const m = /^repeat\(\s*(\d+)\s*,\s*(?:minmax\(\s*0(?:px)?\s*,\s*1fr\s*\)|1fr)\s*\)$/.exec(v)
  if (m) return `${prefix}-${m[1]}`
  return `${prefix}-[${us(v.replace(/\s*,\s*/g, ','))}]`
}

/** Returns classes, or null when the declaration has no utility mapping here. */
export function convertDecl(prop: string, rawValue: string, o: Options = { palette: true }): string[] | null {
  prop = prop.trim().toLowerCase()
  let value = rawValue.trim()
  let imp = false
  if (/\s*!important$/i.test(value)) { imp = true; value = value.replace(/\s*!important$/i, '').trim() }
  const r = convertInner(prop, value, o)
  if (!r) return null
  return imp ? r.map((c) => c + '!') : r
}

function convertInner(prop: string, v: string, o: Options): string[] | null {
  const lv = v.toLowerCase()
  const one = (c: string | null | undefined) => (c ? [c] : null)
  switch (prop) {
    case 'display': return one(DISPLAY(v))
    case 'position': return ['static', 'relative', 'absolute', 'fixed', 'sticky'].includes(lv) ? [lv] : null
    case 'flex-direction': return one(MAP({ row: 'flex-row', column: 'flex-col', 'row-reverse': 'flex-row-reverse', 'column-reverse': 'flex-col-reverse' })(v))
    case 'flex-wrap': return one(MAP({ wrap: 'flex-wrap', nowrap: 'flex-nowrap', 'wrap-reverse': 'flex-wrap-reverse' })(v))
    case 'flex': {
      const c = MAP({ '1': 'flex-1', '1 1 0%': 'flex-1', '1 1 0': 'flex-1', '1 1 0px': 'flex-1', auto: 'flex-auto', '1 1 auto': 'flex-auto', none: 'flex-none', '0 0 auto': 'flex-none', initial: 'flex-initial', '0 1 auto': 'flex-initial' })(v)
      return c ? [c] : [`flex-[${us(v)}]`]
    }
    case 'flex-grow': return lv === '1' ? ['grow'] : lv === '0' ? ['grow-0'] : [`grow-[${v}]`]
    case 'flex-shrink': return lv === '1' ? ['shrink'] : lv === '0' ? ['shrink-0'] : [`shrink-[${v}]`]
    case 'justify-content': return one(JUSTIFY(v))
    case 'align-items': return one(ITEMS(v))
    case 'align-self': return one(SELF(v))
    case 'gap': { const w = words(v); return w.length === 2 ? [`gap-y-${space(w[0])}`, `gap-x-${space(w[1])}`] : [`gap-${space(v)}`] }
    case 'column-gap': return [`gap-x-${space(v)}`]
    case 'row-gap': return [`gap-y-${space(v)}`]
    case 'grid-template-columns': return [track('grid-cols', v)]
    case 'grid-template-rows': return [track('grid-rows', v)]
    case 'padding': return box('p', v, true)
    case 'margin': return box('m', v, true)
    case 'padding-top': return [signed('pt', v)]
    case 'padding-right': return [signed('pr', v)]
    case 'padding-bottom': return [signed('pb', v)]
    case 'padding-left': return [signed('pl', v)]
    case 'margin-top': return [signed('mt', v)]
    case 'margin-right': return [signed('mr', v)]
    case 'margin-bottom': return [signed('mb', v)]
    case 'margin-left': return [signed('ml', v)]
    case 'width': return [size('w', v, 'w')]
    case 'height': return [size('h', v, 'h')]
    case 'min-width': return [size('min-w', v, 'w')]
    case 'min-height': return [size('min-h', v, 'h')]
    case 'max-width': return [size('max-w', v, 'w')]
    case 'max-height': return [size('max-h', v, 'h')]
    case 'top': return [size('top', v, 'w').replace(/-(screen|min|max|fit|none)$/, `-[${us(v)}]`)]
    case 'right': return [size('right', v, 'w').replace(/-(screen|min|max|fit|none)$/, `-[${us(v)}]`)]
    case 'bottom': return [size('bottom', v, 'w').replace(/-(screen|min|max|fit|none)$/, `-[${us(v)}]`)]
    case 'left': return [size('left', v, 'w').replace(/-(screen|min|max|fit|none)$/, `-[${us(v)}]`)]
    case 'inset': { const t = size('inset', v, 'w'); return [t.replace(/-(screen|min|max|fit|none)$/, `-[${us(v)}]`)] }
    case 'z-index': return lv === 'auto' ? ['z-auto'] : /^-?\d+$/.test(v) ? [v.startsWith('-') ? `-z-${v.slice(1)}` : `z-${v}`] : [`z-[${v}]`]
    case 'opacity': {
      const n = Number(v)
      if (!Number.isFinite(n) || n < 0 || n > 1) return null
      const pct = Math.round(n * 1000) / 10
      return Number.isInteger(pct) ? [`opacity-${pct}`] : [`opacity-[${v}]`]
    }
    case 'overflow': return one(MAP({ auto: 'overflow-auto', hidden: 'overflow-hidden', visible: 'overflow-visible', scroll: 'overflow-scroll', clip: 'overflow-clip' })(v))
    case 'overflow-x': return one(MAP({ auto: 'overflow-x-auto', hidden: 'overflow-x-hidden', visible: 'overflow-x-visible', scroll: 'overflow-x-scroll', clip: 'overflow-x-clip' })(v))
    case 'overflow-y': return one(MAP({ auto: 'overflow-y-auto', hidden: 'overflow-y-hidden', visible: 'overflow-y-visible', scroll: 'overflow-y-scroll', clip: 'overflow-y-clip' })(v))
    case 'text-align': return one(MAP({ left: 'text-left', center: 'text-center', right: 'text-right', justify: 'text-justify', start: 'text-start', end: 'text-end' })(v))
    case 'color': return [color('text', v, o)]
    case 'background-color': return [color('bg', v, o)]
    case 'background': return isColor(v) ? [color('bg', v, o)] : null
    case 'border-color': return [color('border', v, o)]
    case 'font-size': return [TEXT_SIZES[lv] ? `text-${TEXT_SIZES[lv]}` : `text-[${us(v)}]`]
    case 'font-weight': return [WEIGHTS[lv] ? `font-${WEIGHTS[lv]}` : `font-[${v}]`]
    case 'font-style': return lv === 'italic' ? ['italic'] : lv === 'normal' ? ['not-italic'] : null
    case 'font-family': return lv === 'sans-serif' ? ['font-sans'] : lv === 'serif' ? ['font-serif'] : lv === 'monospace' ? ['font-mono'] : null
    case 'text-decoration': case 'text-decoration-line': return one(MAP({ underline: 'underline', 'line-through': 'line-through', overline: 'overline', none: 'no-underline' })(v))
    case 'text-transform': return one(MAP({ uppercase: 'uppercase', lowercase: 'lowercase', capitalize: 'capitalize', none: 'normal-case' })(v))
    case 'line-height': {
      if (LEADING[lv]) return [LEADING[lv]]
      if (/^\d*\.?\d+(px|rem)$/.test(lv)) { const t = space(lv); if (!t.startsWith('[')) return [`leading-${t}`] }
      return [`leading-${varOf(v) ?? `[${us(v)}]`}`]
    }
    case 'letter-spacing': return [TRACKING[lv] ?? `tracking-[${us(v)}]`]
    case 'white-space': return one(MAP({ normal: 'whitespace-normal', nowrap: 'whitespace-nowrap', pre: 'whitespace-pre', 'pre-wrap': 'whitespace-pre-wrap', 'pre-line': 'whitespace-pre-line' })(v))
    case 'text-overflow': return one(MAP({ ellipsis: 'text-ellipsis', clip: 'text-clip' })(v))
    case 'box-sizing': return one(MAP({ 'border-box': 'box-border', 'content-box': 'box-content' })(v))
    case 'object-fit': return one(MAP({ contain: 'object-contain', cover: 'object-cover', fill: 'object-fill', none: 'object-none', 'scale-down': 'object-scale-down' })(v))
    case 'visibility': return one(MAP({ hidden: 'invisible', visible: 'visible' })(v))
    case 'pointer-events': return one(MAP({ none: 'pointer-events-none', auto: 'pointer-events-auto' })(v))
    case 'user-select': return one(MAP({ none: 'select-none', text: 'select-text', all: 'select-all', auto: 'select-auto' })(v))
    case 'cursor': return /^[a-z-]+$/.test(lv) ? [`cursor-${lv}`] : null
    case 'aspect-ratio': { const m = /^(\d+)\s*\/\s*(\d+)$/.exec(v); return m && m[1] === m[2] ? ['aspect-square'] : m && m[1] === '16' && m[2] === '9' ? ['aspect-video'] : [`aspect-[${v.replace(/\s+/g, '')}]`] }
    case 'box-shadow': return lv === 'none' ? ['shadow-none'] : [`shadow-[${us(v.replace(/\s*,\s*/g, ','))}]`]
    case 'border-radius': return RADII[lv] ? [RADII[lv]] : [`rounded-[${us(v)}]`]
    case 'border-top-left-radius': return [`rounded-tl-${radiusTok(lv, v)}`]
    case 'border-top-right-radius': return [`rounded-tr-${radiusTok(lv, v)}`]
    case 'border-bottom-left-radius': return [`rounded-bl-${radiusTok(lv, v)}`]
    case 'border-bottom-right-radius': return [`rounded-br-${radiusTok(lv, v)}`]
    case 'border-width': return [borderWidth('border', v)]
    case 'border-top-width': return [borderWidth('border-t', v)]
    case 'border-right-width': return [borderWidth('border-r', v)]
    case 'border-bottom-width': return [borderWidth('border-b', v)]
    case 'border-left-width': return [borderWidth('border-l', v)]
    case 'border-style': return one(MAP({ solid: 'border-solid', dashed: 'border-dashed', dotted: 'border-dotted', double: 'border-double', none: 'border-none', hidden: 'border-hidden' })(v))
    case 'border': case 'border-top': case 'border-right': case 'border-bottom': case 'border-left': {
      const side = prop === 'border' ? '' : '-' + prop.slice(7, 8)
      if (lv === 'none' || lv === '0') return [prop === 'border' ? 'border-0' : `border${side}-0`]
      const out: string[] = []
      for (const part of words(v)) {
        if (/^(solid|dashed|dotted|double)$/i.test(part)) { if (part.toLowerCase() !== 'solid') out.push(`border-${part.toLowerCase()}`) }
        else if (/^-?\d*\.?\d+(px|rem|em)?$/.test(part)) out.push(borderWidth('border' + side, part))
        else if (isColor(part)) out.push(color('border', part, o))
        else return null
      }
      if (!out.some((c) => /^border(-[trbl])?(-\d+|-\[|-0)?$/.test(c) && !/^border-(solid|dashed|dotted|double)/.test(c)) && words(v).length) {
        // colour/style only: still need the width utility so the border shows
        out.unshift('border' + side)
      }
      return out
    }
    case 'transition': {
      if (lv === 'none') return ['transition-none']
      const out: string[] = []
      const parts = splitTop(v, ',')
      if (parts.length > 1) return null
      const w = words(v)
      const prop0 = w.find((x) => /^[a-z-]+$/.test(x) && !/^(ease|ease-in|ease-out|ease-in-out|linear)$/.test(x))
      out.push(prop0 === 'all' ? 'transition-all' : prop0 === 'opacity' ? 'transition-opacity' : prop0 === 'transform' ? 'transition-transform' : prop0 === 'colors' ? 'transition-colors' : prop0 ? `transition-[${prop0}]` : 'transition')
      const times = w.filter((x) => /^\d*\.?\d+m?s$/.test(x))
      if (times[0]) out.push(`duration-${ms(times[0])}`)
      if (times[1]) out.push(`delay-${ms(times[1])}`)
      const ease = w.find((x) => /^(ease|ease-in|ease-out|ease-in-out|linear)$/.test(x))
      if (ease === 'linear' || ease === 'ease-in' || ease === 'ease-out' || ease === 'ease-in-out') out.push(`ease-${ease === 'linear' ? 'linear' : ease.slice(5)}`)
      else if (ease === 'ease') out.push('ease-[ease]')
      return out
    }
    case 'transition-property': return lv === 'all' ? ['transition-all'] : lv === 'none' ? ['transition-none'] : [`transition-[${us(v)}]`]
    case 'transition-duration': return /^\d*\.?\d+m?s$/.test(lv) ? [`duration-${ms(lv)}`] : null
    case 'transition-delay': return /^\d*\.?\d+m?s$/.test(lv) ? [`delay-${ms(lv)}`] : null
    case 'transition-timing-function': return one(MAP({ linear: 'ease-linear', 'ease-in': 'ease-in', 'ease-out': 'ease-out', 'ease-in-out': 'ease-in-out' })(v))
    default: return null
  }
}

function ms(v: string): string { return v.endsWith('ms') ? num(parseFloat(v)) : num(parseFloat(v) * 1000) }
function radiusTok(lv: string, v: string): string { const c = RADII[lv]; return c ? c.slice('rounded-'.length) : `[${us(v)}]` }
function borderWidth(prefix: string, v: string): string {
  const t = v.trim().toLowerCase()
  if (t === '0' || t === '0px') return `${prefix}-0`
  if (t === '1px') return prefix
  if (['2px', '4px', '8px'].includes(t)) return `${prefix}-${parseInt(t, 10)}`
  return `${prefix}-[${us(t)}]`
}

// ---------------------------------------------------------------- parsing

export function parseDecls(body: string): Decl[] {
  return splitTop(body.replace(/\/\*[\s\S]*?\*\//g, ''), ';').map((d) => {
    const i = d.indexOf(':')
    return i < 0 ? null : { prop: d.slice(0, i).trim(), value: d.slice(i + 1).trim() }
  }).filter((d): d is Decl => !!d && d.prop !== '' && d.value !== '')
}

export function parseCss(text: string): { rules: { selector: string; decls: Decl[] }[]; skipped: string[] } {
  const src = text.replace(/\/\*[\s\S]*?\*\//g, '')
  if (!src.includes('{')) return { rules: [{ selector: '(declarations)', decls: parseDecls(src) }], skipped: [] }
  const rules: { selector: string; decls: Decl[] }[] = []
  const skipped: string[] = []
  let i = 0
  while (i < src.length) {
    const open = src.indexOf('{', i)
    if (open < 0) break
    const head = src.slice(i, open).trim()
    let depth = 1, j = open + 1
    while (j < src.length && depth > 0) { if (src[j] === '{') depth++; else if (src[j] === '}') depth--; j++ }
    const body = src.slice(open + 1, j - 1)
    if (head.startsWith('@')) skipped.push(head.split(/\s+/).slice(0, 3).join(' '))
    else if (body.includes('{')) skipped.push(head + ' (nested rules)')
    else rules.push({ selector: head, decls: parseDecls(body) })
    i = j
  }
  return { rules, skipped }
}

export function convertCss(text: string, o: Options = { palette: true }): { groups: Group[]; skipped: string[] } {
  const { rules, skipped } = parseCss(text)
  const groups = rules.map((r) => {
    const classes: string[] = [], arbitrary: string[] = [], notes: string[] = []
    for (const d of r.decls) {
      const c = convertDecl(d.prop, d.value, o)
      if (c) classes.push(...c)
      else {
        const imp = /\s*!important$/i.test(d.value)
        const val = d.value.replace(/\s*!important$/i, '')
        arbitrary.push(`[${d.prop.toLowerCase()}:${us(val)}]${imp ? '!' : ''}`)
      }
    }
    const pm = /:(hover|focus|active|focus-visible|disabled|first-child|last-child)$/.exec(r.selector)
    const pre = pm ? ({ 'first-child': 'first', 'last-child': 'last' }[pm[1]] ?? pm[1]) + ':' : ''
    const pf = (x: string) => (pre ? pre + x : x)
    return { selector: r.selector, classes: Array.from(new Set(classes)).map(pf), arbitrary: arbitrary.map(pf), notes }
  })
  return { groups, skipped }
}
