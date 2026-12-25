/** HTML to Markdown with its own small tokenizer (no DOM). Sanitise with DOMPurify in the component first. */
// ponytail: handles common paste HTML (Word, Docs, web), not arbitrary HTML; add a real parser (parse5) when exotic markup matters.

export type MdNode = { t: 'text'; v: string } | { t: 'el'; tag: string; attrs: Record<string, string>; kids: MdNode[] }
type El = Extract<MdNode, { t: 'el' }>

const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'col', 'wbr', 'source'])
const RAW = new Set(['script', 'style'])
const DROP = new Set(['script', 'style', 'head', 'title', 'meta', 'link', 'xml', 'o:p', 'noscript', 'template', 'object', 'iframe', 'svg'])
const BLOCK = new Set(['p', 'div', 'section', 'article', 'header', 'footer', 'main', 'nav', 'aside', 'figure', 'figcaption', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'pre', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'dl', 'dt', 'dd', 'body', 'html', 'details', 'summary'])

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '\u2014', ndash: '\u2013', hellip: '\u2026', rsquo: '\u2019', lsquo: '\u2018', ldquo: '\u201c', rdquo: '\u201d', copy: '\u00a9', reg: '\u00ae', trade: '\u2122', bull: '\u2022', middot: '\u00b7', laquo: '\u00ab', raquo: '\u00bb', times: '\u00d7' }
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m
    }
    return ENT[e.toLowerCase()] ?? m
  })
}

export function parseHtml(html: string): MdNode[] {
  const root: El = { t: 'el', tag: '#root', attrs: {}, kids: [] }
  const stack: El[] = [root]
  const top = () => stack[stack.length - 1]
  const closeTo = (tag: string, stopAt: string[]) => {
    for (let i = stack.length - 1; i > 0; i--) {
      if (stack[i].tag === tag) { stack.length = i; return true }
      if (stopAt.includes(stack[i].tag)) return false
    }
    return false
  }
  let i = 0
  const n = html.length
  const pushText = (v: string) => { if (v) top().kids.push({ t: 'text', v: decodeEntities(v) }) }
  while (i < n) {
    const lt = html.indexOf('<', i)
    if (lt < 0) { pushText(html.slice(i)); break }
    if (lt > i) pushText(html.slice(i, lt))
    i = lt
    if (html.startsWith('<!--', i)) {
      const e = html.indexOf('-->', i + 4)
      i = e < 0 ? n : e + 3
      continue
    }
    if (html[i + 1] === '!' || html[i + 1] === '?') {
      const e = html.indexOf('>', i)
      i = e < 0 ? n : e + 1
      continue
    }
    const m = /^<(\/?)([A-Za-z][\w:-]*)/.exec(html.slice(i, i + 64))
    if (!m) { pushText('<'); i++; continue }
    let j = i + m[0].length
    const attrs: Record<string, string> = {}
    let selfClose = false
    while (j < n && html[j] !== '>') {
      if (html[j] === '/' ) { selfClose = true; j++; continue }
      if (/\s/.test(html[j])) { j++; continue }
      const am = /^([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/.exec(html.slice(j, j + 4000))
      if (!am) { j++; continue }
      attrs[am[1].toLowerCase()] = decodeEntities(am[2] ?? am[3] ?? am[4] ?? '')
      j += am[0].length
      selfClose = false
    }
    i = j + 1
    const tag = m[2].toLowerCase()
    if (m[1]) { closeTo(tag, ['table', 'ul', 'ol']); continue }
    if (RAW.has(tag) && !selfClose) {
      const re = new RegExp(`</${tag}\\s*>`, 'i')
      const rest = html.slice(i)
      const mm = re.exec(rest)
      i = mm ? i + mm.index + mm[0].length : n
      continue
    }
    // implied end tags
    if (tag === 'li') closeTo('li', ['ul', 'ol'])
    else if (tag === 'td' || tag === 'th') { if (!closeTo('td', ['tr', 'table'])) closeTo('th', ['tr', 'table']) }
    else if (tag === 'tr') closeTo('tr', ['table'])
    else if (tag === 'p' || BLOCK.has(tag)) { if (top().tag === 'p') stack.pop() }
    const el: El = { t: 'el', tag, attrs, kids: [] }
    top().kids.push(el)
    if (!VOID.has(tag) && !selfClose) stack.push(el)
  }
  return root.kids
}

// ---------- conversion ----------

const style = (el: El, prop: string) => {
  const m = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, 'i').exec(el.attrs.style ?? '')
  return m ? m[1].trim().toLowerCase() : ''
}
const isBoldStyle = (v: string) => v === 'bold' || v === 'bolder' || Number(v) >= 600
const textOf = (nodes: MdNode[]): string => nodes.map((n) => (n.t === 'text' ? n.v : textOf(n.kids))).join('')

function escapeText(s: string): string {
  return s.replace(/[\\`*[\]]/g, '\\$&').replace(/(^|[^\w])_|_([^\w]|$)/g, (m) => m.replace('_', '\\_')).replace(/^(\s*)([#>])/, '$1\\$2').replace(/^(\s*)(\d+)\.(\s)/, '$1$2\\.$3').replace(/^(\s*)([-+])(\s)/, '$1\\$2$3')
}

function wrap(mark: string, inner: string): string {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(inner) as RegExpExecArray
  return m[2] ? `${m[1]}${mark}${m[2]}${mark}${m[3]}` : inner
}

const linkUrl = (u: string) => u.replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29')

function inline(nodes: MdNode[], pre = false): string {
  let out = ''
  for (const n of nodes) {
    if (n.t === 'text') { out += pre ? n.v : escapeText(n.v.replace(/[ \t\r\n\u00a0]+/g, ' ')); continue }
    if (DROP.has(n.tag)) continue
    if (n.tag === 'span' && /mso-list\s*:\s*ignore/i.test(n.attrs.style ?? '')) continue
    const inner = () => inline(n.kids, pre)
    switch (n.tag) {
      case 'br': out += '  \n'; break
      case 'b': case 'strong': out += style(n, 'font-weight') === 'normal' ? inner() : wrap('**', inner()); break
      case 'i': case 'em': case 'cite': out += wrap('*', inner()); break
      case 'del': case 's': case 'strike': out += wrap('~~', inner()); break
      case 'code': case 'kbd': case 'samp': {
        const t = textOf(n.kids).replace(/\s+/g, ' ')
        const fence = t.includes('`') ? '``' : '`'
        out += t ? `${fence}${t.includes('`') ? ' ' : ''}${t}${t.includes('`') ? ' ' : ''}${fence}` : ''
        break
      }
      case 'a': {
        const href = (n.attrs.href ?? '').trim()
        const t = inner()
        out += href && !/^javascript:/i.test(href) && t.trim() ? `[${t.trim()}](${linkUrl(href)})` : t
        break
      }
      case 'img': {
        const src = n.attrs.src ?? ''
        out += src && !src.startsWith('data:') ? `![${(n.attrs.alt ?? '').replace(/[\]\n]/g, ' ')}](${linkUrl(src)})` : ''
        break
      }
      case 'sup': case 'sub': out += `<${n.tag}>${inner()}</${n.tag}>`; break
      case 'span': case 'font': case 'u': case 'mark': case 'small': case 'label': {
        let t = inner()
        const fs = style(n, 'font-style'), fw = style(n, 'font-weight'), td = style(n, 'text-decoration')
        if (fw && isBoldStyle(fw)) t = wrap('**', t)
        if (fs === 'italic') t = wrap('*', t)
        if (td.includes('line-through')) t = wrap('~~', t)
        out += t
        break
      }
      default: out += inner()
    }
  }
  return out
}

/** Word pastes lists as <p class=MsoListParagraph style="mso-list:l0 level1 lfo1">: rebuild real lists from them. */
function fixWordLists(nodes: MdNode[]): MdNode[] {
  const out: MdNode[] = []
  let lists: { level: number; el: El }[] = []
  const flush = () => { lists = [] }
  for (const n of nodes) {
    const ms = n.t === 'el' && n.tag === 'p' ? /mso-list\s*:\s*(?!ignore)[^;]*?level(\d+)/i.exec(n.attrs.style ?? '') : null
    if (n.t !== 'el' || !ms) { if (!(n.t === 'text' && !n.v.trim())) flush(); out.push(n); continue }
    const level = Number(ms[1])
    const marker = n.kids.find((k) => k.t === 'el' && k.tag === 'span' && /mso-list\s*:\s*ignore/i.test(k.attrs.style ?? ''))
    const ordered = marker ? /^\s*(\d+|[a-z]|[ivxlc]+)[.)]/i.test(textOf([marker])) : false
    const li: El = { t: 'el', tag: 'li', attrs: {}, kids: n.kids }
    while (lists.length && lists[lists.length - 1].level > level) lists.pop()
    let cur = lists[lists.length - 1]
    if (!cur || cur.level < level) {
      const list: El = { t: 'el', tag: ordered ? 'ol' : 'ul', attrs: {}, kids: [] }
      if (cur) { const last = cur.el.kids[cur.el.kids.length - 1] as El | undefined; if (last) last.kids.push(list); else cur.el.kids.push({ t: 'el', tag: 'li', attrs: {}, kids: [list] }) }
      else out.push(list)
      cur = { level, el: list }
      lists.push(cur)
    }
    cur.el.kids.push(li)
  }
  return out
}

function renderList(el: El, depth: number): string {
  const ordered = el.tag === 'ol'
  let idx = Number(el.attrs.start) || 1
  const items: string[] = []
  for (const k of el.kids) {
    if (k.t !== 'el' || k.tag !== 'li') continue
    const marker = ordered ? `${idx++}. ` : '- '
    const body = blocks(k.kids, depth + 1).split('\n')
    const pad = ' '.repeat(marker.length)
    items.push(marker + body.map((l, i) => (i ? (l ? pad + l : l) : l)).join('\n'))
  }
  return items.join('\n')
}

function cellText(el: El): string {
  return blocks(el.kids, 0).replace(/\s*\n+\s*/g, ' ').replace(/\|/g, '\\|').trim()
}

function renderTable(el: El): string {
  const rows: { cells: string[]; head: boolean }[] = []
  const walk = (nodes: MdNode[], inHead: boolean) => {
    for (const k of nodes) {
      if (k.t !== 'el') continue
      if (k.tag === 'tr') {
        const cells = k.kids.filter((c): c is El => c.t === 'el' && (c.tag === 'td' || c.tag === 'th'))
        rows.push({ cells: cells.map(cellText), head: inHead || (cells.length > 0 && cells.every((c) => c.tag === 'th')) })
      } else walk(k.kids, inHead || k.tag === 'thead')
    }
  }
  walk(el.kids, false)
  if (!rows.length) return ''
  const w = Math.max(...rows.map((r) => r.cells.length))
  const pad = (c: string[]) => Array.from({ length: w }, (_, i) => c[i] ?? '')
  const line = (c: string[]) => `| ${pad(c).join(' | ')} |`
  const [first, ...rest] = rows
  return [line(first.cells), `| ${Array(w).fill('---').join(' | ')} |`, ...rest.map((r) => line(r.cells))].join('\n')
}

function blocks(nodesIn: MdNode[], depth: number): string {
  const nodes = fixWordLists(nodesIn)
  const out: string[] = []
  let run: MdNode[] = []
  const flush = () => {
    const t = inline(run).replace(/[ \t]+\n/g, (m) => (m.startsWith('  ') ? '  \n' : '\n')).trim()
    if (t) out.push(t)
    run = []
  }
  for (const n of nodes) {
    if (n.t === 'text' || !BLOCK.has(n.tag) || DROP.has(n.tag)) { if (n.t === 'el' && DROP.has(n.tag)) continue; run.push(n); continue }
    flush()
    switch (n.tag) {
      case 'h1': case 'h2': case 'h3': case 'h4': case 'h5': case 'h6': {
        const t = inline(n.kids).replace(/\s+/g, ' ').trim()
        if (t) out.push(`${'#'.repeat(Number(n.tag[1]))} ${t.replace(/^\*\*(.*)\*\*$/, '$1')}`)
        break
      }
      case 'hr': out.push('---'); break
      case 'ul': case 'ol': { const t = renderList(n, depth); if (t) out.push(t); break }
      case 'li': { const t = blocks(n.kids, depth); if (t) out.push(`- ${t}`); break }
      case 'table': { const t = renderTable(n); if (t) out.push(t); break }
      case 'pre': {
        const code = n.kids.find((k): k is El => k.t === 'el' && k.tag === 'code')
        const cls = (code?.attrs.class ?? n.attrs.class ?? '')
        const lang = /(?:language|lang)-([\w+-]+)/.exec(cls)?.[1] ?? ''
        const text = textOf(code ? code.kids : n.kids).replace(/\n$/, '')
        const fence = text.includes('```') ? '~~~' : '```'
        out.push(`${fence}${lang}\n${text}\n${fence}`)
        break
      }
      case 'blockquote': {
        const t = blocks(n.kids, depth)
        if (t) out.push(t.split('\n').map((l) => (l ? `> ${l}` : '>')).join('\n'))
        break
      }
      case 'tr': case 'thead': case 'tbody': case 'tfoot': { const t = renderTable({ ...n, tag: 'table', kids: [n] }); if (t) out.push(t); break }
      default: { const t = blocks(n.kids, depth); if (t) out.push(t) }
    }
  }
  flush()
  // tight inside a list item, loose elsewhere
  return out.join(depth > 0 ? '\n' : '\n\n')
}

export function htmlToMarkdown(html: string): string {
  const md = blocks(parseHtml(html), 0)
  return md.replace(/\n{3,}/g, '\n\n').replace(/[ \t]+$/gm, (m, off: number, s: string) => (m.length >= 2 && s[off + m.length] === '\n' && /\S/.test(s[off - 1] ?? '') ? '  ' : '')).trim() + '\n'
}
