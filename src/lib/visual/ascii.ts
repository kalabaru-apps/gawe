/** Text -> ASCII / Unicode tree, flow and sequence diagrams. Pure and deterministic. */

export type Style = 'unicode' | 'ascii' | 'rounded'

interface Chars {
  tl: string; tr: string; bl: string; br: string; h: string; v: string
  tee: string; teeL: string; teeR: string
  arrR: string; arrL: string; arrD: string; dash: string
  treeMid: string; treeLast: string; treeVert: string
}
const UNI: Chars = { tl: '┌', tr: '┐', bl: '└', br: '┘', h: '─', v: '│', tee: '┬', teeL: '┤', teeR: '├', arrR: '▶', arrL: '◀', arrD: '▼', dash: '╌', treeMid: '├── ', treeLast: '└── ', treeVert: '│   ' }
export const CHARS: Record<Style, Chars> = {
  unicode: UNI,
  rounded: { ...UNI, tl: '╭', tr: '╮', bl: '╰', br: '╯', treeLast: '╰── ' },
  ascii: { tl: '+', tr: '+', bl: '+', br: '+', h: '-', v: '|', tee: '+', teeL: '+', teeR: '+', arrR: '>', arrL: '<', arrD: 'v', dash: '.', treeMid: '+-- ', treeLast: '\\-- ', treeVert: '|   ' },
}

// ---------- Tree ----------
export interface TreeNode { name: string; children: TreeNode[] }

const LINE_RE = /^([\s│┃|]*(?:[├└╰┣┗]─+|[+\\`|]-+|[-*+•]\s+|\d+[.)]\s+)?\s*)(.*)$/

/** Indented outline, markdown list or pasted `tree` output -> forest. Depth comes from the column where the name starts. */
export function parseTree(src: string): TreeNode[] {
  const roots: TreeNode[] = []
  const stack: { col: number; node: TreeNode }[] = []
  for (const raw of src.replace(/\t/g, '    ').split(/\r?\n/)) {
    if (!raw.trim()) continue
    const m = LINE_RE.exec(raw)!
    const name = m[2].trim()
    if (!name) continue
    const node: TreeNode = { name, children: [] }
    const col = m[1].length
    while (stack.length && stack[stack.length - 1].col >= col) stack.pop()
    ;(stack.length ? stack[stack.length - 1].node.children : roots).push(node)
    stack.push({ col, node })
  }
  return roots
}

export function renderTree(roots: TreeNode[], style: Style): string {
  const c = CHARS[style]
  const out: string[] = []
  const walk = (nodes: TreeNode[], prefix: string) => {
    nodes.forEach((n, i) => {
      const last = i === nodes.length - 1
      out.push(prefix + (last ? c.treeLast : c.treeMid) + n.name)
      walk(n.children, prefix + (last ? '    ' : c.treeVert))
    })
  }
  for (const r of roots) { out.push(r.name); walk(r.children, '') }
  return out.join('\n')
}

// ---------- Flow ----------
export type Direction = 'horizontal' | 'vertical'

export function parseFlow(src: string): string[][] {
  return src.split(/\r?\n/).map((l) => l.split(/\s*(?:-{1,2}>|→)\s*/).map((s) => s.trim()).filter(Boolean)).filter((a) => a.length)
}

const rep = (s: string, n: number) => s.repeat(Math.max(0, n))

function flowChain(labels: string[], dir: Direction, style: Style): string[] {
  const c = CHARS[style]
  if (dir === 'horizontal') {
    const top: string[] = [], mid: string[] = [], bot: string[] = []
    labels.forEach((l, i) => {
      const w = [...l].length + 4
      top.push(c.tl + rep(c.h, w - 2) + c.tr)
      mid.push(c.v + ' ' + l + ' ' + c.v)
      bot.push(c.bl + rep(c.h, w - 2) + c.br)
      void i
    })
    const arrow = c.h + c.h + c.arrR
    return [top.join('   '), mid.join(arrow), bot.join('   ')]
  }
  const inner = Math.max(...labels.map((l) => [...l].length))
  const w = inner + 4
  const mid = Math.floor(w / 2)
  const rows: string[] = []
  labels.forEach((l, i) => {
    const len = [...l].length
    const left = Math.floor((inner - len) / 2)
    rows.push(c.tl + rep(c.h, w - 2) + c.tr)
    rows.push(c.v + ' ' + rep(' ', left) + l + rep(' ', inner - len - left) + ' ' + c.v)
    if (i < labels.length - 1) {
      rows.push(c.bl + rep(c.h, mid - 1) + c.tee + rep(c.h, w - mid - 2) + c.br)
      rows.push(rep(' ', mid) + c.v)
      rows.push(rep(' ', mid) + c.arrD)
    } else rows.push(c.bl + rep(c.h, w - 2) + c.br)
  })
  return rows
}

function joinCols(cols: string[][], gap: number): string[] {
  const h = Math.max(...cols.map((c) => c.length))
  const widths = cols.map((c) => Math.max(...c.map((r) => [...r].length)))
  return Array.from({ length: h }, (_, r) => cols.map((c, i) => (c[r] ?? '') + rep(' ', widths[i] - [...(c[r] ?? '')].length)).join(rep(' ', gap)).replace(/\s+$/, ''))
}

/** Each input line is drawn as its own chain. ponytail: shared node names are not merged into a graph, add a layered layout when branching flows are needed. */
export function renderFlow(chains: string[][], dir: Direction, style: Style): string {
  if (!chains.length) return ''
  const drawn = chains.map((ch) => flowChain(ch, dir, style))
  if (dir === 'vertical') return joinCols(drawn, 4).join('\n')
  return drawn.map((d) => d.join('\n')).join('\n\n')
}

// ---------- Sequence ----------
export interface SeqMsg { from: string; to: string; text: string; reply: boolean }

export function parseSequence(src: string): { parts: string[]; msgs: SeqMsg[] } {
  const parts: string[] = []
  const msgs: SeqMsg[] = []
  for (const line of src.split(/\r?\n/)) {
    const m = /^\s*([^:>]+?)\s*(--?>)\s*([^:]+?)\s*(?::\s*(.*))?$/.exec(line)
    if (!m) continue
    for (const p of [m[1], m[3]]) if (!parts.includes(p)) parts.push(p)
    msgs.push({ from: m[1], to: m[3], text: (m[4] ?? '').trim(), reply: m[2] === '-->' })
  }
  return { parts, msgs }
}

const len = (s: string) => [...s].length

export function renderSequence(src: string, style: Style): string {
  const { parts, msgs } = parseSequence(src)
  if (!parts.length) return ''
  const c = CHARS[style]
  const wid = parts.map((p) => { const w = len(p) + 4; return w % 2 ? w : w + 1 })
  const half = wid.map((w) => (w - 1) / 2)
  const gaps = parts.slice(1).map((_, i) => half[i] + half[i + 1] + 3)
  const idx = (p: string) => parts.indexOf(p)
  const span = (a: number, b: number) => { let s = 0; for (let i = a; i < b; i++) s += gaps[i]; return s }
  const spans = msgs.map((m) => [Math.min(idx(m.from), idx(m.to)), Math.max(idx(m.from), idx(m.to)), len(m.text)] as const).filter(([a, b]) => b > a).sort((x, y) => x[1] - x[0] - (y[1] - y[0]))
  for (const [a, b, l] of spans) {
    const need = Math.max(l + 4, 4)
    const have = span(a, b)
    if (have < need) gaps[b - 1] += need - have
  }
  const cx: number[] = [half[0]]
  gaps.forEach((g, i) => cx.push(cx[i] + g))
  const selfExtra = Math.max(0, ...msgs.filter((m) => m.from === m.to).map((m) => len(m.text) + 6))
  const W = cx[cx.length - 1] + half[half.length - 1] + 1 + selfExtra

  const mk = () => Array.from({ length: W }, () => ' ')
  const put = (row: string[], x: number, s: string) => { [...s].forEach((ch, i) => { if (x + i >= 0 && x + i < W) row[x + i] = ch }) }
  const rows: string[][] = []
  const lifeRow = () => { const r = mk(); cx.forEach((x) => { r[x] = c.v }); return r }

  const hdr = [mk(), mk(), mk()]
  parts.forEach((p, i) => {
    const x0 = cx[i] - half[i], inner = wid[i] - 2
    put(hdr[0], x0, c.tl + rep(c.h, inner) + c.tr)
    const l = len(p), left = Math.floor((inner - l) / 2)
    put(hdr[1], x0, c.v + rep(' ', left) + p + rep(' ', inner - l - left) + c.v)
    put(hdr[2], x0, c.bl + rep(c.h, half[i] - 1) + c.tee + rep(c.h, half[i] - 1) + c.br)
  })
  rows.push(...hdr)

  for (const m of msgs) {
    const a = cx[idx(m.from)], b = cx[idx(m.to)]
    rows.push(lifeRow())
    const dash = m.reply ? c.dash : c.h
    if (a === b) {
      const t = lifeRow(); put(t, a + 4, m.text); rows.push(t)
      const r1 = lifeRow(); put(r1, a, c.teeR + dash + dash + (style === 'ascii' ? '+' : '┐')); rows.push(r1)
      const r2 = lifeRow(); put(r2, a, c.teeR + c.arrL + dash + (style === 'ascii' ? '+' : '┘')); rows.push(r2)
      continue
    }
    const lo = Math.min(a, b), hi = Math.max(a, b)
    const t = lifeRow(); put(t, lo + Math.floor((hi - lo - len(m.text)) / 2) + 0, m.text); rows.push(t)
    const r = lifeRow()
    for (let x = lo + 1; x < hi; x++) r[x] = dash
    r[lo] = c.teeR; r[hi] = c.teeL
    if (a < b) r[hi - 1] = c.arrR; else r[lo + 1] = c.arrL
    rows.push(r)
  }
  rows.push(lifeRow())
  return rows.map((r) => r.join('').replace(/\s+$/, '')).join('\n')
}

export const SAMPLES = {
  tree: 'my-app\n  src\n    components\n      Button.tsx\n      Card.tsx\n    index.ts\n  public\n    logo.svg\n  package.json',
  flow: 'Start -> Check input? -> Save -> Done\nCheck input? -> Show error',
  sequence: 'Browser -> Server: GET /index.html\nServer -> DB: SELECT page\nDB --> Server: row\nServer --> Browser: 200 OK',
}
