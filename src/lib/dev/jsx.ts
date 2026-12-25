// HTML/SVG markup -> React JSX or a Vue template. Own tolerant tokenizer (no DOMParser), so nothing is parsed as live DOM and no script runs. Pure; no DOM.
// ponytail: not a full HTML5 parser (no implied end tags beyond void elements, no foster parenting). Enough for components and icons; check the output for complex documents.

export type TNode =
  | { t: 'el'; tag: string; attrs: { name: string; value: string | null }[]; children: TNode[]; selfClose: boolean }
  | { t: 'text'; text: string }
  | { t: 'comment'; text: string }

export interface Result { out: string; warnings: string[] }

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'])
const RAW = new Set(['script', 'style', 'textarea', 'title'])
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' }

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, e: string) => {
    if (e[0] === '#') {
      const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(cp) && cp <= 0x10ffff ? String.fromCodePoint(cp) : m
    }
    return ENTITIES[e] ?? m
  })
}

export function parseMarkup(src: string): TNode[] {
  const root: TNode & { t: 'el' } = { t: 'el', tag: '#root', attrs: [], children: [], selfClose: false }
  const stack: (TNode & { t: 'el' })[] = [root]
  const top = () => stack[stack.length - 1]
  let i = 0
  const n = src.length
  while (i < n) {
    if (src[i] !== '<') {
      const j = src.indexOf('<', i)
      const end = j < 0 ? n : j
      top().children.push({ t: 'text', text: decodeEntities(src.slice(i, end)) })
      i = end
      continue
    }
    if (src.startsWith('<!--', i)) {
      const j = src.indexOf('-->', i + 4)
      const end = j < 0 ? n : j
      top().children.push({ t: 'comment', text: src.slice(i + 4, end) })
      i = j < 0 ? n : j + 3
      continue
    }
    if (src.startsWith('<![CDATA[', i)) {
      const j = src.indexOf(']]>', i)
      const end = j < 0 ? n : j
      top().children.push({ t: 'text', text: src.slice(i + 9, end) })
      i = j < 0 ? n : j + 3
      continue
    }
    if (src[i + 1] === '!' || src[i + 1] === '?') {
      const j = src.indexOf('>', i)
      i = j < 0 ? n : j + 1
      continue
    }
    if (src[i + 1] === '/') {
      const m = /^<\/([A-Za-z][\w:.-]*)\s*>/.exec(src.slice(i))
      if (!m) { top().children.push({ t: 'text', text: '<' }); i += 1; continue }
      const name = m[1]
      const idx = findOpen(stack, name)
      if (idx > 0) stack.length = idx
      i += m[0].length
      continue
    }
    const m = /^<([A-Za-z][\w:.-]*)/.exec(src.slice(i))
    if (!m) { top().children.push({ t: 'text', text: '<' }); i += 1; continue }
    const tag = m[1]
    i += m[0].length
    const attrs: { name: string; value: string | null }[] = []
    let selfClose = false
    while (i < n) {
      while (i < n && /\s/.test(src[i])) i++
      if (src[i] === '>') { i++; break }
      if (src.startsWith('/>', i)) { selfClose = true; i += 2; break }
      const a = /^([^\s"'>\/=]+)/.exec(src.slice(i))
      if (!a) { i++; continue }
      i += a[0].length
      let value: string | null = null
      let k = i
      while (k < n && /\s/.test(src[k])) k++
      if (src[k] === '=') {
        k++
        while (k < n && /\s/.test(src[k])) k++
        const q = src[k]
        if (q === '"' || q === "'") {
          const e = src.indexOf(q, k + 1)
          const end = e < 0 ? n : e
          value = decodeEntities(src.slice(k + 1, end))
          i = e < 0 ? n : e + 1
        } else {
          const u = /^[^\s>]*/.exec(src.slice(k))![0]
          value = decodeEntities(u)
          i = k + u.length
        }
      }
      attrs.push({ name: a[0], value })
    }
    const lower = tag.toLowerCase()
    const el: TNode & { t: 'el' } = { t: 'el', tag, attrs, children: [], selfClose }
    top().children.push(el)
    if (selfClose || (VOID.has(lower) && !tag.includes(':'))) continue
    if (RAW.has(lower)) {
      const close = new RegExp(`</${tag}\\s*>`, 'i').exec(src.slice(i))
      const end = close ? i + close.index : n
      const text = src.slice(i, end)
      if (text) el.children.push({ t: 'text', text: lower === 'textarea' || lower === 'title' ? decodeEntities(text) : text })
      i = close ? end + close[0].length : n
      continue
    }
    stack.push(el)
  }
  return root.children
}

function findOpen(stack: (TNode & { t: 'el' })[], name: string): number {
  const lower = name.toLowerCase()
  for (let k = stack.length - 1; k > 0; k--) if (stack[k].tag.toLowerCase() === lower) return k
  return -1
}

// ---------- attribute and style mapping ----------

const ATTR_MAP: Record<string, string> = {
  class: 'className', for: 'htmlFor', tabindex: 'tabIndex', readonly: 'readOnly', maxlength: 'maxLength',
  minlength: 'minLength', colspan: 'colSpan', rowspan: 'rowSpan', autocomplete: 'autoComplete', autofocus: 'autoFocus',
  autoplay: 'autoPlay', crossorigin: 'crossOrigin', frameborder: 'frameBorder', contenteditable: 'contentEditable',
  spellcheck: 'spellCheck', accesskey: 'accessKey', novalidate: 'noValidate', datetime: 'dateTime', enctype: 'encType',
  usemap: 'useMap', srcset: 'srcSet', hreflang: 'hrefLang', charset: 'charSet', 'http-equiv': 'httpEquiv', formnovalidate: 'formNoValidate',
}

const camelize = (s: string) => s.replace(/[-:]([a-z])/g, (_, c: string) => c.toUpperCase())

export function jsxAttrName(name: string, warn: (m: string) => void): string | null {
  const lower = name.toLowerCase()
  if (lower.startsWith('on')) { warn(name); return null }
  if (ATTR_MAP[lower]) return ATTR_MAP[lower]
  if (name.startsWith('data-') || name.startsWith('aria-')) return name
  if (name.includes('-') || name.includes(':')) return camelize(name)
  return name
}

/** "color: red; background-color: #fff" -> { color: 'red', backgroundColor: '#fff' } as JSX source. */
export function styleToObject(css: string): string {
  const parts: string[] = []
  for (const decl of css.split(';')) {
    const idx = decl.indexOf(':')
    if (idx < 0) continue
    const prop = decl.slice(0, idx).trim()
    const value = decl.slice(idx + 1).trim()
    if (!prop || !value) continue
    let key: string
    if (prop.startsWith('--')) key = JSON.stringify(prop)
    else {
      const c = camelize(prop.replace(/^-ms-/, 'ms-'))
      key = /^-webkit-/.test(prop) ? `Webkit${c.slice(6).charAt(0).toUpperCase()}${c.slice(7)}` : c
      key = /^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key)
    }
    parts.push(`${key}: '${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`)
  }
  return parts.length ? `{ ${parts.join(', ')} }` : '{}'
}

const jsxStr = (v: string) => (/["\n{}<>]/.test(v) ? `{${JSON.stringify(v)}}` : `"${v}"`)
const jsxText = (t: string) => (/[{}<>&]/.test(t) ? `{${JSON.stringify(t)}}` : t)

// ---------- serializers ----------

export function toJsx(nodes: TNode[]): Result {
  const warnings: string[] = []
  const warn = (m: string) => { if (!warnings.includes(m)) warnings.push(m) }
  const attrsOf = (el: TNode & { t: 'el' }) => {
    const parts: string[] = []
    for (const a of el.attrs) {
      const name = jsxAttrName(a.name, warn)
      if (!name) continue
      if (name === 'style' && a.value !== null) { parts.push(`style={${styleToObject(a.value)}}`); continue }
      if (a.value === null) parts.push(name)
      else parts.push(`${name}=${jsxStr(a.value)}`)
    }
    return parts
  }
  const render = (n: TNode, depth: number): string[] => {
    const pad = '  '.repeat(depth)
    if (n.t === 'text') {
      const t = n.text.replace(/\s+/g, ' ').trim()
      return t ? [`${pad}${jsxText(t)}`] : []
    }
    if (n.t === 'comment') return [`${pad}{/* ${n.text.replace(/\*\//g, '* /').trim()} */}`]
    const attrs = attrsOf(n)
    const open = attrs.length ? `${n.tag} ${attrs.join(' ')}` : n.tag
    const kids = n.children.flatMap((c) => render(c, depth + 1))
    if (kids.length === 0) return [`${pad}<${open} />`]
    if (kids.length === 1 && !kids[0].includes('\n') && n.children.length === 1 && n.children[0].t === 'text') {
      return [`${pad}<${open}>${kids[0].trim()}</${n.tag}>`]
    }
    return [`${pad}<${open}>`, ...kids, `${pad}</${n.tag}>`]
  }
  const lines = nodes.flatMap((n) => render(n, 0))
  return { out: lines.join('\n'), warnings }
}

export function toVue(nodes: TNode[]): Result {
  const warnings: string[] = []
  const attr = (a: { name: string; value: string | null }) => (a.value === null ? a.name : `${a.name}="${a.value.replace(/"/g, '&quot;')}"`)
  const render = (n: TNode, depth: number): string[] => {
    const pad = '  '.repeat(depth)
    if (n.t === 'text') {
      const t = n.text.replace(/\s+/g, ' ').trim()
      return t ? [`${pad}${t.replace(/</g, '&lt;').replace(/>/g, '&gt;')}`] : []
    }
    if (n.t === 'comment') return [`${pad}<!--${n.text}-->`]
    const attrs = n.attrs.map(attr)
    const open = attrs.length ? `${n.tag} ${attrs.join(' ')}` : n.tag
    const kids = n.children.flatMap((c) => render(c, depth + 1))
    if (kids.length === 0 && (n.selfClose || VOID.has(n.tag.toLowerCase()))) return [`${pad}<${open} />`]
    if (kids.length === 0) return [`${pad}<${open}></${n.tag}>`]
    return [`${pad}<${open}>`, ...kids, `${pad}</${n.tag}>`]
  }
  const body = nodes.flatMap((n) => render(n, 1))
  return { out: ['<template>', ...body, '</template>'].join('\n'), warnings }
}

/** Parse markup and convert. Mode jsx or vue. */
export function convert(src: string, mode: 'jsx' | 'vue'): Result {
  const nodes = parseMarkup(src)
  return mode === 'jsx' ? toJsx(nodes) : toVue(nodes)
}
