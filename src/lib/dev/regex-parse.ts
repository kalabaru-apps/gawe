/** Small regex parser (JS syntax subset) -> AST, plain-language explanation, railroad layout. Pure, no DOM. */

export type Node =
  | { t: 'lit'; v: string }
  | { t: 'any' }
  | { t: 'esc'; v: string } // \d \w \s \b \B \D \W \S, \n etc
  | { t: 'class'; neg: boolean; items: string[] }
  | { t: 'anchor'; v: '^' | '$' }
  | { t: 'group'; kind: 'capture' | 'noncapture' | 'named' | 'lookahead' | 'neglookahead' | 'lookbehind' | 'neglookbehind'; name?: string; n?: number; body: Node }
  | { t: 'backref'; v: string }
  | { t: 'rep'; min: number; max: number; lazy: boolean; body: Node }
  | { t: 'alt'; alts: Node[] }
  | { t: 'seq'; items: Node[] }

export class RegexSyntaxError extends Error {}

export function parseRegex(src: string): Node {
  let i = 0
  let cap = 0
  const peek = () => src[i]

  function alt(): Node {
    const alts: Node[] = [seq()]
    while (peek() === '|') { i++; alts.push(seq()) }
    return alts.length === 1 ? alts[0] : { t: 'alt', alts }
  }
  function seq(): Node {
    const items: Node[] = []
    while (i < src.length && peek() !== '|' && peek() !== ')') {
      let atomNode = atom()
      const q = quant()
      if (q) atomNode = { t: 'rep', ...q, body: atomNode }
      items.push(atomNode)
    }
    return items.length === 1 ? items[0] : { t: 'seq', items }
  }
  function quant(): { min: number; max: number; lazy: boolean } | null {
    const c = peek()
    let min: number, max: number
    if (c === '*') { min = 0; max = Infinity; i++ }
    else if (c === '+') { min = 1; max = Infinity; i++ }
    else if (c === '?') { min = 0; max = 1; i++ }
    else if (c === '{') {
      const m = /^\{(\d+)(?:(,)(\d*))?\}/.exec(src.slice(i))
      if (!m) return null
      min = Number(m[1])
      max = m[2] ? (m[3] === '' ? Infinity : Number(m[3])) : min
      i += m[0].length
    } else return null
    const lazy = peek() === '?'
    if (lazy) i++
    return { min, max, lazy }
  }
  function atom(): Node {
    const c = src[i++]
    switch (c) {
      case '.': return { t: 'any' }
      case '^': case '$': return { t: 'anchor', v: c }
      case '(': {
        let kind: Extract<Node, { t: 'group' }>['kind'] = 'capture'
        let name: string | undefined
        if (src.startsWith('?:', i)) { kind = 'noncapture'; i += 2 }
        else if (src.startsWith('?=', i)) { kind = 'lookahead'; i += 2 }
        else if (src.startsWith('?!', i)) { kind = 'neglookahead'; i += 2 }
        else if (src.startsWith('?<=', i)) { kind = 'lookbehind'; i += 3 }
        else if (src.startsWith('?<!', i)) { kind = 'neglookbehind'; i += 3 }
        else if (src.startsWith('?<', i)) {
          const e = src.indexOf('>', i)
          if (e < 0) throw new RegexSyntaxError('Unterminated group name')
          name = src.slice(i + 2, e); kind = 'named'; i = e + 1
        }
        const n = kind === 'capture' || kind === 'named' ? ++cap : undefined
        const body = alt()
        if (peek() !== ')') throw new RegexSyntaxError('Missing )')
        i++
        return { t: 'group', kind, name, n, body }
      }
      case '[': return charClass()
      case '\\': return escape()
      case '*': case '+': case '?': throw new RegexSyntaxError(`Nothing to repeat before ${c}`)
      default: return { t: 'lit', v: c }
    }
  }
  function escape(): Node {
    const c = src[i++]
    if (c === undefined) throw new RegexSyntaxError('Trailing backslash')
    if (/[1-9]/.test(c)) { let d = c; while (/\d/.test(peek() ?? '')) d += src[i++]; return { t: 'backref', v: d } }
    if (c === 'k' && peek() === '<') { const e = src.indexOf('>', i); if (e < 0) throw new RegexSyntaxError('Bad \\k'); const v = src.slice(i + 1, e); i = e + 1; return { t: 'backref', v } }
    if (c === 'u' || c === 'x') {
      const m = (c === 'x' ? /^[0-9a-fA-F]{2}/ : /^[0-9a-fA-F]{4}|^\{[0-9a-fA-F]+\}/).exec(src.slice(i))
      if (m) { i += m[0].length; return { t: 'esc', v: c + m[0] } }
    }
    if (c === 'p' || c === 'P') {
      const m = /^\{[^}]*\}/.exec(src.slice(i))
      if (m) { i += m[0].length; return { t: 'esc', v: c + m[0] } }
    }
    if (/[dDwWsSbBnrtfv0]/.test(c)) return { t: 'esc', v: c }
    return { t: 'lit', v: c }
  }
  function charClass(): Node {
    const neg = peek() === '^'
    if (neg) i++
    const items: string[] = []
    while (i < src.length && peek() !== ']') {
      let a = src[i++]
      if (a === '\\') a += src[i++] ?? ''
      if (peek() === '-' && src[i + 1] !== ']' && i + 1 < src.length) {
        i++
        let b = src[i++]
        if (b === '\\') b += src[i++] ?? ''
        items.push(`${a}-${b}`)
      } else items.push(a)
    }
    if (peek() !== ']') throw new RegexSyntaxError('Missing ]')
    i++
    return { t: 'class', neg, items }
  }

  const ast = alt()
  if (i < src.length) throw new RegexSyntaxError('Unmatched )')
  return ast
}

/** Compact one-line form of the AST for tests and debugging. */
export function astString(n: Node): string {
  switch (n.t) {
    case 'lit': return n.v
    case 'any': return '.'
    case 'esc': return '\\' + n.v
    case 'anchor': return n.v
    case 'backref': return '\\' + n.v
    case 'class': return `[${n.neg ? '^' : ''}${n.items.join('')}]`
    case 'group': return `(${n.kind === 'capture' ? '' : n.kind + ':'}${astString(n.body)})`
    case 'rep': return `${astString(n.body)}{${n.min},${n.max === Infinity ? '' : n.max}${n.lazy ? '?' : ''}}`
    case 'alt': return n.alts.map(astString).join('|')
    case 'seq': return n.items.map(astString).join(' ')
  }
}

// ---------------------------------------------------------------- explain
export interface Explained { token: string; en: string; id: string; depth: number }

const ESC_TEXT: Record<string, [string, string]> = {
  d: ['a digit (0-9)', 'satu angka (0-9)'],
  D: ['a non-digit', 'satu karakter bukan angka'],
  w: ['a word character (letter, digit, underscore)', 'karakter kata (huruf, angka, garis bawah)'],
  W: ['a non-word character', 'karakter bukan kata'],
  s: ['whitespace (space, tab, newline)', 'spasi (spasi, tab, baris baru)'],
  S: ['a non-whitespace character', 'karakter bukan spasi'],
  b: ['a word boundary', 'batas kata'],
  B: ['a position that is not a word boundary', 'posisi yang bukan batas kata'],
  n: ['a newline', 'baris baru'], r: ['a carriage return', 'carriage return'], t: ['a tab', 'tab'],
  f: ['a form feed', 'form feed'], v: ['a vertical tab', 'tab vertikal'], 0: ['the NUL character', 'karakter NUL'],
}

function quantText(min: number, max: number, lazy: boolean): [string, string] {
  let en: string, id: string
  if (min === 0 && max === Infinity) { en = 'zero or more times'; id = 'nol kali atau lebih' }
  else if (min === 1 && max === Infinity) { en = 'one or more times'; id = 'satu kali atau lebih' }
  else if (min === 0 && max === 1) { en = 'optionally (zero or one time)'; id = 'opsional (nol atau satu kali)' }
  else if (min === max) { en = `exactly ${min} time${min === 1 ? '' : 's'}`; id = `tepat ${min} kali` }
  else if (max === Infinity) { en = `${min} or more times`; id = `${min} kali atau lebih` }
  else { en = `between ${min} and ${max} times`; id = `antara ${min} dan ${max} kali` }
  if (lazy) { en += ', as few as possible (lazy)'; id += ', sesedikit mungkin (lazy)' }
  else if (!(min === max)) { en += ', as many as possible (greedy)'; id += ', sebanyak mungkin (greedy)' }
  return [en, id]
}

function describe(n: Node): [string, string] {
  switch (n.t) {
    case 'lit': return [`the character "${n.v}"`, `karakter "${n.v}"`]
    case 'any': return ['any character (except newline unless the s flag is set)', 'karakter apa saja (kecuali baris baru, kecuali flag s aktif)']
    case 'esc': {
      const t = ESC_TEXT[n.v]
      if (t) return t
      if (n.v[0] === 'u' || n.v[0] === 'x') return [`the character with code ${n.v.slice(1)}`, `karakter dengan kode ${n.v.slice(1)}`]
      return [`Unicode property ${n.v.slice(1)}${n.v[0] === 'P' ? ' (negated)' : ''}`, `properti Unicode ${n.v.slice(1)}${n.v[0] === 'P' ? ' (negasi)' : ''}`]
    }
    case 'anchor': return n.v === '^' ? ['start of the input (or of a line with the m flag)', 'awal teks (atau awal baris dengan flag m)'] : ['end of the input (or of a line with the m flag)', 'akhir teks (atau akhir baris dengan flag m)']
    case 'backref': return [`the same text as captured by group ${n.v}`, `teks yang sama dengan hasil tangkapan grup ${n.v}`]
    case 'class': {
      const list = n.items.map((x) => (x.length > 1 && x[0] !== '\\' ? `"${x}"` : `"${x}"`)).join(', ')
      return n.neg ? [`any one character NOT in: ${list}`, `satu karakter yang TIDAK ada di: ${list}`] : [`any one character from: ${list}`, `satu karakter dari: ${list}`]
    }
    case 'group': {
      const g: Record<string, [string, string]> = {
        capture: [`capturing group ${n.n}`, `grup tangkapan ${n.n}`],
        named: [`named capturing group "${n.name}" (number ${n.n})`, `grup tangkapan bernama "${n.name}" (nomor ${n.n})`],
        noncapture: ['non-capturing group', 'grup tanpa tangkapan'],
        lookahead: ['lookahead: what follows must match (not consumed)', 'lookahead: yang mengikuti harus cocok (tidak dikonsumsi)'],
        neglookahead: ['negative lookahead: what follows must NOT match', 'negative lookahead: yang mengikuti TIDAK boleh cocok'],
        lookbehind: ['lookbehind: what precedes must match', 'lookbehind: yang mendahului harus cocok'],
        neglookbehind: ['negative lookbehind: what precedes must NOT match', 'negative lookbehind: yang mendahului TIDAK boleh cocok'],
      }
      return g[n.kind]
    }
    case 'rep': { const q = quantText(n.min, n.max, n.lazy); const b = describe(n.body); return [`${b[0]}, ${q[0]}`, `${b[1]}, ${q[1]}`] }
    case 'alt': return ['either of these alternatives', 'salah satu dari alternatif ini']
    case 'seq': return ['these in order', 'berurutan']
  }
}

/** Token-by-token explanation, nested by depth. */
export function explainRegex(ast: Node, src?: string): Explained[] {
  const out: Explained[] = []
  const walk = (n: Node, d: number) => {
    if (n.t === 'seq') { n.items.forEach((x) => walk(x, d)); return }
    const [en, id] = describe(n)
    out.push({ token: astSource(n), en: n.t === 'alt' ? `${en} (separated by |)` : en, id, depth: d })
    if (n.t === 'group') walk(n.body, d + 1)
    else if (n.t === 'rep' && n.body.t === 'group') walk(n.body.body, d + 1)
    else if (n.t === 'alt') n.alts.forEach((a) => walk(a, d + 1))
  }
  if (src !== undefined && src === '') return out
  walk(ast, 0)
  return out
}

export function explainFlags(flags: string): { flag: string; en: string; id: string }[] {
  const T: Record<string, [string, string]> = {
    g: ['global: find all matches', 'global: cari semua kecocokan'],
    i: ['ignore case', 'abaikan huruf besar/kecil'],
    m: ['multiline: ^ and $ match at each line', 'multiline: ^ dan $ cocok di tiap baris'],
    s: ['dotAll: . also matches newline', 'dotAll: . juga cocok dengan baris baru'],
    u: ['unicode: full Unicode support', 'unicode: dukungan Unicode penuh'],
    y: ['sticky: match only at lastIndex', 'sticky: cocok hanya di lastIndex'],
    d: ['indices: report match start/end positions', 'indices: laporkan posisi awal/akhir'],
    v: ['unicodeSets: extended class syntax', 'unicodeSets: sintaks kelas yang diperluas'],
  }
  return [...new Set(flags.split(''))].filter((f) => T[f]).map((f) => ({ flag: f, en: T[f][0], id: T[f][1] }))
}

/** Source text of a node (round trip, approximate for escapes). */
export function astSource(n: Node): string {
  switch (n.t) {
    case 'lit': return /[.*+?^${}()|[\]\\/]/.test(n.v) ? '\\' + n.v : n.v
    case 'any': return '.'
    case 'esc': return '\\' + n.v
    case 'anchor': return n.v
    case 'backref': return /^\d+$/.test(n.v) ? '\\' + n.v : `\\k<${n.v}>`
    case 'class': return `[${n.neg ? '^' : ''}${n.items.join('')}]`
    case 'group': {
      const p = { capture: '', noncapture: '?:', named: `?<${n.name}>`, lookahead: '?=', neglookahead: '?!', lookbehind: '?<=', neglookbehind: '?<!' }[n.kind]
      return `(${p}${astSource(n.body)})`
    }
    case 'rep': {
      const q = n.min === 0 && n.max === Infinity ? '*' : n.min === 1 && n.max === Infinity ? '+' : n.min === 0 && n.max === 1 ? '?' : n.min === n.max ? `{${n.min}}` : `{${n.min},${n.max === Infinity ? '' : n.max}}`
      return astSource(n.body) + q + (n.lazy ? '?' : '')
    }
    case 'alt': return n.alts.map(astSource).join('|')
    case 'seq': return n.items.map(astSource).join('')
  }
}

// ---------------------------------------------------------------- railroad layout
export type Shape =
  | { k: 'box'; x: number; y: number; w: number; h: number; text: string; kind: 'lit' | 'class' | 'esc' | 'group' | 'anchor' | 'backref' }
  | { k: 'path'; d: string }
  | { k: 'label'; x: number; y: number; text: string }

export interface Railroad { width: number; height: number; shapes: Shape[] }

interface Box { w: number; h: number; up: number; draw: (x: number, y: number, out: Shape[]) => void } // y = rail line; up = height above the rail

const CH = 7.2 // px per mono char
const PAD = 8
const GAP = 14
const BOXH = 24

function line(x1: number, y1: number, x2: number, y2: number, out: Shape[]) {
  out.push({ k: 'path', d: `M${x1} ${y1}L${x2} ${y2}` })
}

function terminal(text: string, kind: 'lit' | 'class' | 'esc' | 'anchor' | 'backref' | 'group'): Box {
  const t = text.length > 28 ? text.slice(0, 27) + '…' : text
  const w = Math.max(24, t.length * CH + PAD * 2)
  return { w, h: BOXH, up: BOXH / 2, draw: (x, y, out) => out.push({ k: 'box', x, y: y - BOXH / 2, w, h: BOXH, text: t, kind }) }
}

function seqBox(items: Box[]): Box {
  if (!items.length) return { w: GAP, h: 2, up: 1, draw: (x, y, out) => line(x, y, x + GAP, y, out) }
  const up = Math.max(...items.map((b) => b.up))
  const down = Math.max(...items.map((b) => b.h - b.up))
  const w = items.reduce((s, b) => s + b.w, 0) + GAP * (items.length - 1)
  return {
    w, h: up + down, up,
    draw: (x, y, out) => {
      let cx = x
      items.forEach((b, i) => {
        b.draw(cx, y, out)
        cx += b.w
        if (i < items.length - 1) { line(cx, y, cx + GAP, y, out); cx += GAP }
      })
    },
  }
}

function altBox(alts: Box[]): Box {
  const w = Math.max(...alts.map((b) => b.w)) + GAP * 2
  const V = 8
  const offsets: number[] = [] // rail y of each alt, relative to first rail
  let y = 0
  alts.forEach((b, i) => {
    if (i === 0) { y = 0 } else {
      const prev = alts[i - 1]
      y += prev.h - prev.up + V + b.up
    }
    offsets.push(y)
  })
  const up = alts[0].up
  const last = alts.length - 1
  const h = up + offsets[last] + (alts[last].h - alts[last].up)
  return {
    w, h, up,
    draw: (x, ry, out) => {
      alts.forEach((b, i) => {
        const by = ry + offsets[i]
        const bx = x + GAP + (w - GAP * 2 - b.w) / 2
        b.draw(bx, by, out)
        line(x + GAP, by, bx, by, out)
        line(bx + b.w, by, x + w - GAP, by, out)
        if (i > 0) {
          out.push({ k: 'path', d: `M${x} ${ry}Q${x + GAP / 2} ${ry} ${x + GAP / 2} ${ry + 6}L${x + GAP / 2} ${by - 6}Q${x + GAP / 2} ${by} ${x + GAP} ${by}` })
          out.push({ k: 'path', d: `M${x + w} ${ry}Q${x + w - GAP / 2} ${ry} ${x + w - GAP / 2} ${ry + 6}L${x + w - GAP / 2} ${by - 6}Q${x + w - GAP / 2} ${by} ${x + w - GAP} ${by}` })
        }
      })
      line(x, ry, x + GAP, ry, out)
      line(x + w - GAP, ry, x + w, ry, out)
    },
  }
}

function repBox(body: Box, min: number, max: number, lazy: boolean): Box {
  const loop = max > 1
  const skip = min === 0
  const w = body.w + (loop || skip ? GAP * 2 : 0)
  const label = `${min}${max === min ? '' : max === Infinity ? '+' : `-${max}`}x${lazy ? ' lazy' : ''}`
  const showLabel = loop && !(min === 0 && max === Infinity) && !(min === 1 && max === Infinity) || (loop && lazy)
  const above = skip ? 18 : 0
  const below = loop ? 22 : 0
  const up = body.up + above
  const h = up + (body.h - body.up) + below
  return {
    w, h, up,
    draw: (x, y, out) => {
      const bx = x + (loop || skip ? GAP : 0)
      body.draw(bx, y, out)
      if (loop || skip) { line(x, y, bx, y, out); line(bx + body.w, y, x + w, y, out) }
      if (skip) {
        const ty = y - body.up - 8
        out.push({ k: 'path', d: `M${x + 4} ${y}Q${x + GAP} ${y} ${x + GAP} ${y - 8}L${x + GAP} ${ty + 6}Q${x + GAP} ${ty} ${x + GAP + 6} ${ty}L${x + w - GAP - 6} ${ty}Q${x + w - GAP} ${ty} ${x + w - GAP} ${ty + 6}L${x + w - GAP} ${y - 8}Q${x + w - GAP} ${y} ${x + w - 4} ${y}` })
      }
      if (loop) {
        const by = y + (body.h - body.up) + 10
        out.push({ k: 'path', d: `M${bx + body.w} ${y}Q${bx + body.w + GAP / 2} ${y} ${bx + body.w + GAP / 2} ${y + 8}L${bx + body.w + GAP / 2} ${by - 6}Q${bx + body.w + GAP / 2} ${by} ${bx + body.w - 2} ${by}L${bx + 2} ${by}Q${bx - GAP / 2} ${by} ${bx - GAP / 2} ${by - 6}L${bx - GAP / 2} ${y + 8}Q${bx - GAP / 2} ${y} ${bx} ${y}` })
        if (showLabel) out.push({ k: 'label', x: bx + body.w / 2, y: by + 11, text: label })
      }
    },
  }
}

function build(n: Node): Box {
  switch (n.t) {
    case 'lit': return terminal(`"${n.v}"`, 'lit')
    case 'any': return terminal('any char', 'esc')
    case 'esc': return terminal(describeShort(n.v), 'esc')
    case 'anchor': return terminal(n.v === '^' ? 'start' : 'end', 'anchor')
    case 'backref': return terminal(`ref ${n.v}`, 'backref')
    case 'class': return terminal(`${n.neg ? 'not ' : ''}[${n.items.join(' ')}]`, 'class')
    case 'group': {
      const tag = n.kind === 'capture' ? `group ${n.n}` : n.kind === 'named' ? `${n.name} (${n.n})` : n.kind === 'noncapture' ? 'group' : n.kind.replace('neg', 'not ')
      return groupBox(tag, build(n.body))
    }
    case 'rep': return repBox(build(n.body), n.min, n.max, n.lazy)
    case 'alt': return altBox(n.alts.map(build))
    case 'seq': return seqBox(n.items.map(build))
  }
}

function describeShort(v: string): string {
  const m: Record<string, string> = { d: 'digit', D: 'non-digit', w: 'word', W: 'non-word', s: 'space', S: 'non-space', b: 'word edge', B: 'not word edge', n: 'newline', r: 'CR', t: 'tab', f: 'FF', v: 'VT', 0: 'NUL' }
  return m[v] ?? '\\' + v
}

function groupBox(tag: string, inner: Box): Box {
  const P = 10
  const top = 16
  const w = inner.w + P * 2
  return {
    w, h: inner.h + top + P, up: inner.up + top,
    draw: (x, y, out) => {
      out.push({ k: 'box', x, y: y - inner.up - top, w, h: inner.h + top + P, text: '', kind: 'group' })
      out.push({ k: 'label', x: x + w / 2, y: y - inner.up - top + 11, text: tag })
      line(x, y, x + P, y, out)
      inner.draw(x + P, y, out)
      line(x + P + inner.w, y, x + w, y, out)
    },
  }
}

export function toRailroad(ast: Node): Railroad {
  const body = build(ast)
  const M = 16
  const w = body.w + M * 2 + 24
  const h = body.h + 24
  const shapes: Shape[] = []
  const ry = 12 + body.up
  line(0, ry, M, ry, shapes)
  body.draw(M, ry, shapes)
  line(M + body.w, ry, w, ry, shapes)
  shapes.push({ k: 'path', d: `M0 ${ry - 5}L0 ${ry + 5}` }, { k: 'path', d: `M${w} ${ry - 5}L${w} ${ry + 5}` })
  return { width: w, height: h, shapes }
}
