// HTML (as mammoth writes it) to Markdown and plain text. Pure: no DOM, no React, no imports, so Node can run it.
// Covers headings, paragraphs, bold, italic, lists (nested), tables, links, line breaks, blockquotes.
// ponytail: a small tag scanner, not a full HTML parser. Good for mammoth output; add a real parser when raw web HTML is pasted in.

interface El { tag: string; attrs: Record<string, string>; kids: Node[] }
type Node = El | string

const VOID = new Set(['br', 'img', 'hr', 'meta', 'input', 'wbr'])
const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[a-zA-Z_:][-a-zA-Z0-9_:.]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>/g
const ATTR = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

function decode(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m
    }
    return ENT[e] ?? m
  })
}

function parseHtml(html: string): El {
  const root: El = { tag: 'root', attrs: {}, kids: [] }
  const stack: El[] = [root]
  const src = html.replace(/<!--[\s\S]*?-->/g, '')
  const top = () => stack[stack.length - 1]
  let last = 0
  let m: RegExpExecArray | null
  TAG.lastIndex = 0
  while ((m = TAG.exec(src))) {
    const text = src.slice(last, m.index)
    if (text) top().kids.push(decode(text))
    last = TAG.lastIndex
    const [, close, rawName, attrText, selfClose] = m
    const tag = rawName.toLowerCase()
    if (close) {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === tag) { stack.length = i; break }
      }
      continue
    }
    const attrs: Record<string, string> = {}
    for (const a of attrText.matchAll(ATTR)) attrs[a[1].toLowerCase()] = decode(a[2] ?? a[3] ?? a[4] ?? '')
    const el: El = { tag, attrs, kids: [] }
    top().kids.push(el)
    if (!selfClose && !VOID.has(tag)) stack.push(el)
  }
  const tail = src.slice(last)
  if (tail) top().kids.push(decode(tail))
  return root
}

const isEl = (n: Node): n is El => typeof n !== 'string'
const BLOCK = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'ul', 'ol', 'table', 'blockquote', 'div', 'hr', 'section', 'article'])
const hasBlock = (el: El) => el.kids.some((k) => isEl(k) && BLOCK.has(k.tag))

function escapeMd(s: string): string {
  return s.replace(/[\\`*_[\]]/g, '\\$&')
}

/** Wrap text in a mark, keeping the surrounding spaces outside the mark so "**a **" is never produced. */
function wrap(mark: string, s: string): string {
  const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/)!
  return m[2] ? `${m[1]}${mark}${m[2]}${mark}${m[3]}` : s
}

function inline(n: Node): string {
  if (!isEl(n)) return escapeMd(n.replace(/\s+/g, ' '))
  const kids = () => n.kids.map(inline).join('')
  switch (n.tag) {
    case 'strong': case 'b': return wrap('**', kids())
    case 'em': case 'i': return wrap('*', kids())
    case 'code': return wrap('`', kids())
    case 'br': return '\n'
    case 'a': {
      const t = kids().trim()
      return n.attrs.href && t ? `[${t}](${n.attrs.href})` : t
    }
    case 'img': return `[image${n.attrs.alt ? `: ${n.attrs.alt}` : ''}]`
    default: return kids()
  }
}

function cellText(cell: El): string {
  return cell.kids.map(inline).join('').replace(/\s*\n\s*/g, ' ').replace(/\|/g, '\\|').trim()
}

function table(el: El): string {
  const rows: string[][] = []
  const walk = (x: El) => {
    for (const k of x.kids) {
      if (!isEl(k)) continue
      if (k.tag === 'tr') rows.push(k.kids.filter(isEl).filter((c) => c.tag === 'td' || c.tag === 'th').map(cellText))
      else walk(k)
    }
  }
  walk(el)
  if (rows.length === 0) return ''
  const width = rows.reduce((m, r) => Math.max(m, r.length), 1)
  const line = (r: string[]) => `| ${Array.from({ length: width }, (_, i) => r[i] ?? '').join(' | ')} |`
  return [line(rows[0]), `| ${Array(width).fill('---').join(' | ')} |`, ...rows.slice(1).map(line)].join('\n') + '\n\n'
}

function list(el: El, depth: number): string {
  const ordered = el.tag === 'ol'
  let n = ordered && el.attrs.start ? parseInt(el.attrs.start, 10) - 1 : 0
  let out = ''
  for (const li of el.kids) {
    if (!isEl(li) || li.tag !== 'li') continue
    let head = ''
    let tail = ''
    for (const c of li.kids) {
      if (isEl(c) && (c.tag === 'ul' || c.tag === 'ol')) tail += list(c, depth + 1)
      else head += inline(c)
    }
    const text = head.replace(/\s*\n\s*/g, ' ').trim()
    if (!text && !tail) continue
    const marker = ordered ? `${++n}. ` : '- '
    out += `${'  '.repeat(depth)}${marker}${text}\n${tail}`
  }
  return depth === 0 && out ? out + '\n' : out
}

function block(n: Node): string {
  if (!isEl(n)) {
    const t = escapeMd(n.replace(/\s+/g, ' ')).trim()
    return t ? t + '\n\n' : ''
  }
  switch (n.tag) {
    case 'h1': case 'h2': case 'h3': case 'h4': case 'h5': case 'h6': {
      const t = n.kids.map(inline).join('').replace(/\s*\n\s*/g, ' ').trim()
      return t ? `${'#'.repeat(Number(n.tag[1]))} ${t}\n\n` : ''
    }
    case 'p': {
      const t = n.kids.map(inline).join('').trim()
      return t ? t + '\n\n' : ''
    }
    case 'ul': case 'ol': return list(n, 0)
    case 'table': return table(n)
    case 'hr': return '---\n\n'
    case 'blockquote': {
      const t = n.kids.map(block).join('').trim()
      return t ? t.split('\n').map((l) => (l ? `> ${l}` : '>')).join('\n') + '\n\n' : ''
    }
    default: {
      if (hasBlock(n)) return n.kids.map(block).join('')
      const t = n.kids.map(inline).join('').trim()
      return t ? t + '\n\n' : ''
    }
  }
}

/** mammoth HTML to Markdown. Ends with one newline. */
export function htmlToMarkdown(html: string): string {
  const md = parseHtml(html).kids.map(block).join('').replace(/\n{3,}/g, '\n\n').trim()
  return md ? md + '\n' : ''
}

/** Plain text: one line per paragraph, table cells tab-separated, no formatting marks. */
export function htmlToText(html: string): string {
  const text = (n: Node): string => {
    if (!isEl(n)) return n.replace(/\s+/g, ' ')
    const s = n.kids.map(text).join('')
    if (n.tag === 'br') return '\n'
    if (n.tag === 'td' || n.tag === 'th') return s.trim() + '\t'
    if (n.tag === 'tr') return s.replace(/\t$/, '') + '\n'
    if (BLOCK.has(n.tag) || n.tag === 'li') return '\n' + s.trim() + '\n'
    return s
  }
  const out = parseHtml(html).kids.map(text).join('')
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
}
