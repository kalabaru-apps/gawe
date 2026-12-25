/** GraphQL tokenizer, formatter, minifier, validator, SDL parser and query generator. Pure, no DOM. */

export type TokKind = 'punct' | 'name' | 'int' | 'float' | 'string' | 'comment'
export interface Tok { kind: TokKind; value: string; line: number; col: number }
export interface GqlError { line: number; col: number; message: string }

const PUNCT = new Set(['!', '$', '&', '(', ')', ':', '=', '@', '[', ']', '{', '|', '}'])
const isNameStart = (c: string) => /[A-Za-z_]/.test(c)
const isNameChar = (c: string) => /[A-Za-z0-9_]/.test(c)
const isDigit = (c: string) => c >= '0' && c <= '9'

/** Commas and whitespace are insignificant and dropped. Comments are kept as tokens. */
export function tokenize(src: string): { tokens: Tok[]; errors: GqlError[] } {
  const tokens: Tok[] = []
  const errors: GqlError[] = []
  let i = 0, line = 1, col = 1
  const adv = (n = 1) => {
    for (let k = 0; k < n; k++) {
      if (src[i] === '\n') { line++; col = 1 } else col++
      i++
    }
  }
  while (i < src.length) {
    const c = src[i]
    if (c === ' ' || c === '\t' || c === '\r' || c === '\n' || c === ',' || c === '\uFEFF') { adv(); continue }
    const sl = line, sc = col, start = i
    if (c === '#') {
      while (i < src.length && src[i] !== '\n' && src[i] !== '\r') adv()
      tokens.push({ kind: 'comment', value: src.slice(start, i).trimEnd(), line: sl, col: sc })
      continue
    }
    if (c === '.') {
      if (src.startsWith('...', i)) { adv(3); tokens.push({ kind: 'punct', value: '...', line: sl, col: sc }) }
      else { errors.push({ line, col, message: 'Unexpected "." (expected "...")' }); adv() }
      continue
    }
    if (PUNCT.has(c)) { adv(); tokens.push({ kind: 'punct', value: c, line: sl, col: sc }); continue }
    if (c === '"') {
      if (src.startsWith('"""', i)) {
        adv(3)
        let closed = false
        while (i < src.length) {
          if (src.startsWith('\\"""', i)) { adv(4); continue }
          if (src.startsWith('"""', i)) { adv(3); closed = true; break }
          adv()
        }
        if (!closed) errors.push({ line: sl, col: sc, message: 'Unterminated block string' })
        tokens.push({ kind: 'string', value: src.slice(start, i), line: sl, col: sc })
      } else {
        adv()
        let closed = false
        while (i < src.length && src[i] !== '\n') {
          if (src[i] === '\\') { adv(2); continue }
          if (src[i] === '"') { adv(); closed = true; break }
          adv()
        }
        if (!closed) errors.push({ line: sl, col: sc, message: 'Unterminated string' })
        tokens.push({ kind: 'string', value: src.slice(start, i), line: sl, col: sc })
      }
      continue
    }
    if (isNameStart(c)) {
      while (i < src.length && isNameChar(src[i])) adv()
      tokens.push({ kind: 'name', value: src.slice(start, i), line: sl, col: sc })
      continue
    }
    if (isDigit(c) || c === '-') {
      adv()
      while (i < src.length && isDigit(src[i])) adv()
      let isFloat = false
      if (src[i] === '.' && !src.startsWith('...', i)) { isFloat = true; adv(); while (i < src.length && isDigit(src[i])) adv() }
      if (src[i] === 'e' || src[i] === 'E') {
        isFloat = true; adv()
        if (src[i] === '+' || src[i] === '-') adv()
        while (i < src.length && isDigit(src[i])) adv()
      }
      const v = src.slice(start, i)
      if (!/^-?\d/.test(v)) errors.push({ line: sl, col: sc, message: `Invalid number "${v}"` })
      tokens.push({ kind: isFloat ? 'float' : 'int', value: v, line: sl, col: sc })
      continue
    }
    errors.push({ line, col, message: `Unexpected character "${c}"` })
    adv()
  }
  return { tokens, errors }
}

const DEF_KEYWORDS = new Set(['query', 'mutation', 'subscription', 'fragment', 'schema', 'type', 'interface', 'union', 'enum', 'input', 'scalar', 'directive', 'extend'])

export function validate(src: string): GqlError[] {
  const { tokens, errors } = tokenize(src)
  const errs = [...errors]
  const stack: Tok[] = []
  const pair: Record<string, string> = { '}': '{', ')': '(', ']': '[' }
  const sig = tokens.filter((t) => t.kind !== 'comment')
  for (const t of sig) {
    if (t.kind !== 'punct') continue
    if (t.value === '{' || t.value === '(' || t.value === '[') stack.push(t)
    else if (pair[t.value]) {
      const top = stack.pop()
      if (!top) errs.push({ line: t.line, col: t.col, message: `Unexpected "${t.value}" with no matching "${pair[t.value]}"` })
      else if (top.value !== pair[t.value]) errs.push({ line: t.line, col: t.col, message: `"${t.value}" does not match "${top.value}" opened at ${top.line}:${top.col}` })
    }
  }
  for (const t of stack) errs.push({ line: t.line, col: t.col, message: `"${t.value}" is never closed` })

  // basic grammar: walk top-level definitions
  let depth = 0
  for (let i = 0; i < sig.length; i++) {
    const t = sig[i]
    const n = sig[i + 1]
    if (t.kind === 'punct' && (t.value === '{' || t.value === '(' || t.value === '[')) depth++
    else if (t.kind === 'punct' && (t.value === '}' || t.value === ')' || t.value === ']')) depth = Math.max(0, depth - 1)
    if (t.kind === 'punct' && t.value === '{' && n && n.kind === 'punct' && n.value === '}') {
      errs.push({ line: t.line, col: t.col, message: 'Empty braces: a selection set or body needs at least one item' })
    }
    if (t.kind === 'punct' && t.value === ':' && !(sig[i - 1] && (sig[i - 1].kind === 'name' || (sig[i - 1].kind === 'punct' && sig[i - 1].value === ')'))) ) {
      errs.push({ line: t.line, col: t.col, message: 'Unexpected ":"' })
    }
    if (depth === 0 && t.kind === 'name' && (t.value === 'fragment')) {
      const a = sig[i + 1], b = sig[i + 2], c = sig[i + 3]
      if (!a || a.kind !== 'name' || !b || b.value !== 'on' || !c || c.kind !== 'name') {
        errs.push({ line: t.line, col: t.col, message: 'Fragment must look like: fragment Name on Type { ... }' })
      }
    }
  }
  // top-level tokens
  depth = 0
  let expectDef = true
  for (let i = 0; i < sig.length; i++) {
    const t = sig[i]
    if (t.kind === 'punct' && (t.value === '{' || t.value === '(' || t.value === '[')) {
      if (depth === 0 && expectDef && t.value !== '{') errs.push({ line: t.line, col: t.col, message: `Unexpected "${t.value}" at top level` })
      depth++
      expectDef = false
      continue
    }
    if (t.kind === 'punct' && (t.value === '}' || t.value === ')' || t.value === ']')) {
      depth = Math.max(0, depth - 1)
      continue
    }
    if (depth > 0) continue
    if (t.kind === 'name' && DEF_KEYWORDS.has(t.value)) { expectDef = false; continue }
    if (expectDef && t.kind !== 'string') {
      errs.push({ line: t.line, col: t.col, message: `Unexpected "${t.value}": a definition should start with query, mutation, subscription, fragment, type, ... or "{"` })
      expectDef = false
    }
    if (t.kind === 'punct' && t.value === '}') expectDef = true
  }
  errs.sort((a, b) => a.line - b.line || a.col - b.col)
  return errs
}

// ---------------------------------------------------------------- minify

export function minify(src: string): string {
  const { tokens } = tokenize(src)
  let out = ''
  let prev: Tok | null = null
  const wordy = (t: Tok) => t.kind === 'name' || t.kind === 'int' || t.kind === 'float'
  for (const t of tokens) {
    if (t.kind === 'comment') continue
    if (prev && wordy(prev) && wordy(t)) out += ' '
    else if (prev && prev.kind === 'punct' && prev.value === '...' && t.value === 'on') out += ''
    else if (prev && wordy(prev) && t.kind === 'string') out += ''
    out += t.value
    prev = t
  }
  return out
}

// ---------------------------------------------------------------- format

const IND = '  '
const LINE_MAX = 80

function isPunct(t: Tok | undefined, v: string) { return !!t && t.kind === 'punct' && t.value === v }

/** Render tokens (no comments) on one line. Inserts ", " between list items and object fields. */
function inlineJoin(toks: Tok[]): string {
  let out = ''
  const stack: string[] = []
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]
    const p = toks[i - 1]
    const v = t.value
    const top = stack[stack.length - 1]
    if (t.kind === 'punct') {
      if (v === '{' || v === '[' || v === '(') {
        if (v === '(' ) out += ''
        else if (p && !(isPunct(p, '(') || isPunct(p, '['))) out += isPunct(p, '{') || p.kind !== 'punct' || isPunct(p, ':') || isPunct(p, '=') || isPunct(p, '!') || isPunct(p, ']') || isPunct(p, ')') ? ' ' : ''
        else if (v === '{' && p && isPunct(p, '[')) out += ''
        if (v === '[' && p && (isPunct(p, '[') ) ) out = out
        // list/object item separator when a value starts right after a value ends
        stack.push(v)
        out += v
        if (v === '{') out += ' '
        continue
      }
      if (v === '}' || v === ']' || v === ')') {
        stack.pop()
        if (v === '}') out += ' }'
        else out += v
        continue
      }
      if (v === ':') { out += ':'; continue }
      if (v === '!') { out += '!'; continue }
      if (v === '$') { out += (p && !isPunct(p, '(') && !isPunct(p, '[') && !isPunct(p, ':') ? ' ' : (isPunct(p, ':') ? ' ' : '')) + '$'; continue }
      if (v === '@') { out += (p ? ' ' : '') + '@'; continue }
      if (v === '=' || v === '|' || v === '&') { out += ` ${v}`; continue }
      if (v === '...') { out += (p ? ' ' : '') + '...'; continue }
    }
    // name / number / string
    let sep = ''
    if (p) {
      if (isPunct(p, ':') || isPunct(p, '=') || isPunct(p, '|') || isPunct(p, '&')) sep = ' '
      else if (isPunct(p, '$') || isPunct(p, '@') || isPunct(p, '(') || isPunct(p, '[') || isPunct(p, '{')) sep = ''
      else if (isPunct(p, '...')) sep = v === 'on' ? ' ' : ''
      else if (isPunct(p, '!') || isPunct(p, ']') || isPunct(p, ')') || isPunct(p, '}')) sep = (top === '[' || top === '{') && (isPunct(p, ']') || isPunct(p, '}')) ? ', ' : ' '
      else {
        // previous is a value token
        if (top === '[') sep = ', '
        else if (top === '{') sep = isPunct(toks[i + 1], ':') ? ', ' : ' '
        else sep = ' '
      }
      if (isPunct(p, '!') && top === '[' && false) sep = ', '
    }
    out += sep + v
  }
  return out
}

/** Split argument tokens (between parens) into one chunk per argument or variable definition. */
function splitArgs(inner: Tok[]): Tok[][] {
  const chunks: Tok[][] = []
  let cur: Tok[] = []
  let depth = 0
  for (let i = 0; i < inner.length; i++) {
    const t = inner[i]
    if (t.kind === 'punct' && (t.value === '{' || t.value === '[' || t.value === '(')) depth++
    if (t.kind === 'punct' && (t.value === '}' || t.value === ']' || t.value === ')')) depth--
    const p = inner[i - 1]
    const isStart = depth === 0 && cur.length > 0 && (
      (t.kind === 'punct' && t.value === '$' && !isPunct(p, ':') && !isPunct(p, '=')) ||
      (t.kind === 'name' && isPunct(inner[i + 1], ':') && !isPunct(p, '$')) ||
      t.kind === 'comment' || (p && p.kind === 'comment')
    )
    // a "$" or "name:" boundary only when the previous chunk is a complete value
    if (isStart && !(p && (isPunct(p, ':') || isPunct(p, '=') || isPunct(p, '@') || isPunct(p, '$')))) { chunks.push(cur); cur = [] }
    cur.push(t)
  }
  if (cur.length) chunks.push(cur)
  return chunks
}

export function format(src: string): string {
  const { tokens } = tokenize(src)
  const out: string[] = []
  let line = ''
  let depth = 0 // indent level
  const brace: string[] = [] // 'sel' for body braces
  const flush = () => { if (line.trim()) out.push(line.replace(/\s+$/, '')); line = '' }
  const startLine = () => { flush(); line = IND.repeat(depth) }
  const blank = () => { flush(); if (out.length && out[out.length - 1] !== '') out.push('') }
  let prev: Tok | undefined
  let prevPrev: Tok | undefined
  let afterDescription = false

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    if (t.kind === 'comment') {
      const trailing = prev && prev.line === t.line && line.trim() !== ''
      if (trailing) { line += ' ' + t.value; flush() }
      else { startLine(); line += t.value; flush() }
      // keep prev for item-break logic
      continue
    }
    const atBody = depth > 0
    const v = t.value

    if (t.kind === 'punct' && v === '(') {
      // find matching paren
      let d = 0, j = i
      for (; j < tokens.length; j++) {
        if (isPunct(tokens[j], '(')) d++
        else if (isPunct(tokens[j], ')')) { d--; if (d === 0) break }
      }
      if (j >= tokens.length) { line += '('; prevPrev = prev; prev = t; continue }
      const innerAll = tokens.slice(i + 1, j)
      const hasComment = innerAll.some((x) => x.kind === 'comment')
      const chunks = splitArgs(innerAll)
      const inline = '(' + chunks.map((c) => inlineJoin(c.filter((x) => x.kind !== 'comment'))).join(', ') + ')'
      if (!hasComment && (line + inline).length <= LINE_MAX && !inline.includes('\n')) {
        line += inline
      } else {
        line += '('
        flush()
        depth++
        for (const c of chunks) {
          if (c.length === 1 && c[0].kind === 'comment') { line = IND.repeat(depth) + c[0].value; flush(); continue }
          const body = c.filter((x) => x.kind !== 'comment')
          const cm = c.filter((x) => x.kind === 'comment')
          for (const k of cm) { line = IND.repeat(depth) + k.value; flush() }
          line = IND.repeat(depth) + inlineJoin(body)
          flush()
        }
        depth--
        line = IND.repeat(depth) + ')'
      }
      prevPrev = tokens[j - 1]; prev = tokens[j]
      i = j
      continue
    }

    if (t.kind === 'punct' && v === '{') {
      if (depth === 0 && (!prev || isPunct(prev, '}') || (prev && prev.kind === 'string'))) { if (!prev || isPunct(prev, '}')) blank(); else startLine(); line = '' ; line += '{' }
      else line += (line.trim() === '' ? '' : ' ') + '{'
      brace.push('{')
      flush()
      depth++
      prevPrev = prev; prev = t
      continue
    }
    if (t.kind === 'punct' && v === '}') {
      flush()
      depth = Math.max(0, depth - 1)
      brace.pop()
      line = IND.repeat(depth) + '}'
      prevPrev = prev; prev = t
      // closing brace: next token decides spacing; flush now
      flush()
      continue
    }

    // new-item detection
    let newItem = false
    let newDef = false
    if (depth === 0) {
      const startsDef = (t.kind === 'name' && DEF_KEYWORDS.has(v) && !(prev && prev.kind === 'name' && prev.value === 'extend') && !(prev && prev.kind === 'punct' && ['@', ':', '=', '|', '&', '$'].includes(prev.value)))
        || t.kind === 'string'
      if (startsDef && prev) {
        if (afterDescription) newItem = true
        else newDef = true
      }
      if (t.kind === 'string') afterDescription = true
      else afterDescription = false
    } else if (prev) {
      const pv = prev.value
      const cont = prev.kind === 'punct' && [':', '=', '@', '$', '[', '|', '&', '...', '('].includes(pv)
      const isOnAfterSpread = prev.kind === 'name' && prev.value === 'on' && isPunct(prevPrev, '...')
      const itemStart = t.kind === 'name' || t.kind === 'string' || isPunct(t, '...') || isPunct(t, '@') && false
      if (itemStart && !cont && !isOnAfterSpread && !(prev.kind === 'name' && isPunct(prevPrev, '@')) && !(isPunct(prev, '...') ) ) {
        newItem = !(isPunct(prev, '{'))
      }
      // "... on Foo" and "...Frag": the name after "..." never starts a new item (covered by cont)
      if (t.kind === 'punct' && v === '@') newItem = false
    }
    if (newDef) blank()
    if (newItem || newDef) { flush(); line = IND.repeat(depth) }
    else if (line.trim() === '' && depth > 0) line = IND.repeat(depth)

    // spacing within the line
    const lp = line.trimEnd().slice(-1)
    if (t.kind === 'punct') {
      if (v === ':') line += ':'
      else if (v === '!') line += '!'
      else if (v === '$') line += (line.trim() === '' || lp === '(' ? '' : ' ') + '$'
      else if (v === '@') line += (line.trim() === '' ? '' : ' ') + '@'
      else if (v === '=' || v === '|' || v === '&') line += ` ${v}`
      else if (v === '...') line += (line.trim() === '' ? '' : ' ') + '...'
      else if (v === '[') line += (line.trim() === '' || lp === '[' ? '' : ' ') + '['
      else if (v === ']' || v === ')') line += v
      else line += v
    } else {
      let sep = ' '
      if (line.trim() === '') sep = ''
      else if (prev && prev.kind === 'punct' && ['$', '@', '[', '('].includes(prev.value)) sep = ''
      else if (prev && isPunct(prev, '...')) sep = v === 'on' ? ' ' : ''
      else if (prev && isPunct(prev, ':')) sep = ' '
      else if (prev && prev.kind === 'punct' && ['=', '|', '&'].includes(prev.value)) sep = ' '
      else if (prev && isPunct(prev, '[')) sep = ''
      // list items inside [ ] in SDL types never repeat names; fine
      line += sep + v
    }
    if (t.kind === 'string' && depth === 0 && afterDescription) flush()
    prevPrev = prev; prev = t
    void atBody
  }
  flush()
  while (out.length && out[out.length - 1] === '') out.pop()
  return out.join('\n') + (out.length ? '\n' : '')
}

// ---------------------------------------------------------------- SDL

export interface SdlArg { name: string; type: string; hasDefault: boolean }
export interface SdlField { name: string; args: SdlArg[]; type: string }
export interface SdlType {
  kind: 'object' | 'interface' | 'input' | 'enum' | 'union' | 'scalar'
  name: string
  fields: SdlField[]
  values: string[]
  members: string[]
}
export interface Sdl { types: Record<string, SdlType>; roots: { query: string; mutation: string; subscription: string } }

export const baseType = (t: string) => t.replace(/[\[\]!]/g, '')
const typeStr = (toks: Tok[]) => toks.map((t) => t.value).join('')

export function parseSdl(src: string): Sdl {
  const { tokens } = tokenize(src)
  const toks = tokens.filter((t) => t.kind !== 'comment' && t.kind !== 'string' || (t.kind === 'string' && false))
  const types: Record<string, SdlType> = {}
  const roots = { query: 'Query', mutation: 'Mutation', subscription: 'Subscription' }
  let i = 0
  const skipDirectives = () => {
    while (isPunct(toks[i], '@')) {
      i += 2
      if (isPunct(toks[i], '(')) i = matchClose(i, '(', ')') + 1
    }
  }
  const matchClose = (from: number, o: string, c: string) => {
    let d = 0
    for (let j = from; j < toks.length; j++) {
      if (isPunct(toks[j], o)) d++
      else if (isPunct(toks[j], c)) { d--; if (d === 0) return j }
    }
    return toks.length - 1
  }
  /** read a type reference starting at i, return the string */
  const readType = (): string => {
    const start = i
    let depth = 0
    for (; i < toks.length; i++) {
      const t = toks[i]
      if (isPunct(t, '[')) depth++
      else if (isPunct(t, ']')) depth--
      else if (t.kind === 'name' && depth === 0) { i++; if (isPunct(toks[i], '!')) i++; break }
      if (depth === 0 && isPunct(t, ']')) { i++; if (isPunct(toks[i], '!')) i++; break }
      if (depth === 0 && isPunct(t, ']')) break
    }
    // ensure list closes with possible "!"
    return typeStr(toks.slice(start, i))
  }
  const readArgs = (): SdlArg[] => {
    const args: SdlArg[] = []
    i++ // (
    while (i < toks.length && !isPunct(toks[i], ')')) {
      if (toks[i].kind !== 'name') { i++; continue }
      const name = toks[i].value
      i += 2 // name :
      const type = readType()
      let hasDefault = false
      if (isPunct(toks[i], '=')) {
        hasDefault = true
        i++
        let d = 0
        while (i < toks.length) {
          if (isPunct(toks[i], '[') || isPunct(toks[i], '{')) d++
          if (isPunct(toks[i], ']') || isPunct(toks[i], '}')) d--
          i++
          if (d === 0) break
        }
      }
      skipDirectives()
      args.push({ name, type, hasDefault })
    }
    i++ // )
    return args
  }
  while (i < toks.length) {
    let t = toks[i]
    if (t.kind === 'string') { i++; continue }
    if (t.kind === 'name' && t.value === 'extend') { i++; t = toks[i] }
    if (!t) break
    if (t.kind === 'name' && t.value === 'schema') {
      i++
      skipDirectives()
      if (isPunct(toks[i], '{')) {
        const end = matchClose(i, '{', '}')
        for (let j = i + 1; j < end; j++) {
          if (toks[j].kind === 'name' && isPunct(toks[j + 1], ':') && toks[j + 2]?.kind === 'name') {
            const k = toks[j].value as 'query' | 'mutation' | 'subscription'
            if (k in roots) roots[k] = toks[j + 2].value
          }
        }
        i = end + 1
      }
      continue
    }
    const kindMap: Record<string, SdlType['kind']> = { type: 'object', interface: 'interface', input: 'input', enum: 'enum', union: 'union', scalar: 'scalar' }
    if (t.kind === 'name' && kindMap[t.value] && toks[i + 1]?.kind === 'name') {
      const kind = kindMap[t.value]
      const name = toks[i + 1].value
      i += 2
      const def: SdlType = types[name] ?? { kind, name, fields: [], values: [], members: [] }
      if (kind === 'object' || kind === 'interface') {
        if (toks[i]?.kind === 'name' && toks[i].value === 'implements') {
          i++
          while (i < toks.length && !isPunct(toks[i], '{') && !isPunct(toks[i], '@') && !(toks[i].kind === 'name' && kindMap[toks[i].value] && toks[i - 1].kind === 'name' && false)) {
            if (toks[i].kind === 'name' && DEF_KEYWORDS.has(toks[i].value) && !isPunct(toks[i - 1], '&') && toks[i - 1].value !== 'implements') break
            i++
          }
        }
      }
      skipDirectives()
      if (kind === 'union') {
        if (isPunct(toks[i], '=')) {
          i++
          while (i < toks.length && (toks[i].kind === 'name' || isPunct(toks[i], '|'))) {
            if (toks[i].kind === 'name') {
              if (DEF_KEYWORDS.has(toks[i].value) && !isPunct(toks[i - 1], '|') && !isPunct(toks[i - 1], '=')) break
              def.members.push(toks[i].value)
            }
            i++
          }
        }
      } else if (kind !== 'scalar' && isPunct(toks[i], '{')) {
        const end = matchClose(i, '{', '}')
        i++
        if (kind === 'enum') {
          while (i < end) {
            if (toks[i].kind === 'name') def.values.push(toks[i].value)
            i++
            skipDirectives()
          }
        } else {
          while (i < end) {
            if (toks[i].kind !== 'name') { i++; continue }
            const fname = toks[i].value
            i++
            let args: SdlArg[] = []
            if (isPunct(toks[i], '(')) args = readArgs()
            if (!isPunct(toks[i], ':')) continue
            i++
            const type = readType()
            if (isPunct(toks[i], '=')) { i++; i++ } // input field default, simple scalar assumed
            skipDirectives()
            def.fields.push({ name: fname, args, type })
          }
        }
        i = end + 1
      }
      types[name] = def
      continue
    }
    i++
  }
  return { types, roots }
}

// ---------------------------------------------------------------- query builder

export interface FieldNode {
  path: string
  name: string
  type: string
  args: SdlArg[]
  composite: boolean
  children: FieldNode[]
  cut?: boolean
}

const isComposite = (s: Sdl, t: string) => {
  const d = s.types[baseType(t)]
  return !!d && (d.kind === 'object' || d.kind === 'interface' || d.kind === 'union')
}

/** Tree of selectable fields below a root operation type. Depth-limited so recursive types stop. */
export function fieldTree(s: Sdl, op: 'query' | 'mutation' | 'subscription', maxDepth = 3): FieldNode[] {
  const root = s.types[s.roots[op]]
  if (!root) return []
  const build = (t: SdlType, prefix: string, depth: number): FieldNode[] =>
    t.fields.map((f) => {
      const path = prefix ? `${prefix}.${f.name}` : f.name
      const composite = isComposite(s, f.type)
      const target = s.types[baseType(f.type)]
      const canDescend = composite && depth < maxDepth && target && target.kind !== 'union'
      return { path, name: f.name, type: f.type, args: f.args, composite, children: canDescend ? build(target, path, depth + 1) : [], cut: composite && !canDescend }
    })
  return build(root, '', 1)
}

const required = (a: SdlArg) => a.type.endsWith('!') && !a.hasDefault
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1)

export interface GenResult { query: string; variables: Record<string, unknown> }

/** selected: set of dotted paths. A selected composite with no selected children gets __typename. */
export function generateQuery(s: Sdl, op: 'query' | 'mutation' | 'subscription', selected: Set<string>, opName = ''): GenResult {
  const tree = fieldTree(s, op, 6)
  const vars: { name: string; type: string }[] = []
  const used = new Map<string, string>()
  const claim = (field: string, a: SdlArg): string => {
    let n = a.name
    if (used.has(n) && used.get(n) !== a.type) n = field + cap(a.name)
    used.set(n, a.type)
    if (!vars.some((v) => v.name === n)) vars.push({ name: n, type: a.type })
    return n
  }
  const render = (nodes: FieldNode[], depth: number): string[] => {
    const lines: string[] = []
    for (const n of nodes) {
      if (!selected.has(n.path)) continue
      const reqArgs = n.args.filter(required)
      const argStr = reqArgs.length ? `(${reqArgs.map((a) => `${a.name}: $${claim(n.name, a)}`).join(', ')})` : ''
      const pad = IND.repeat(depth)
      if (n.composite) {
        const sub = render(n.children, depth + 1)
        const body = sub.length ? sub : [`${IND.repeat(depth + 1)}__typename`]
        lines.push(`${pad}${n.name}${argStr} {`, ...body, `${pad}}`)
      } else lines.push(`${pad}${n.name}${argStr}`)
    }
    return lines
  }
  const body = render(tree, 1)
  if (!body.length) return { query: '', variables: {} }
  const head = `${op}${opName ? ' ' + opName : ''}${vars.length ? `(${vars.map((v) => `$${v.name}: ${v.type}`).join(', ')})` : ''}`
  const variables: Record<string, unknown> = {}
  for (const v of vars) {
    const b = baseType(v.type)
    variables[v.name] = v.type.includes('[') ? [] : b === 'Int' || b === 'Float' ? 0 : b === 'Boolean' ? false : b === 'ID' || b === 'String' ? '' : null
  }
  return { query: `${head} {\n${body.join('\n')}\n}`, variables }
}

/** Default operation name from type and first selected top-level field: Query->Get<Field>, Mutation->Run<Field>, Subscription->Watch<Field>. */
export function defaultOpName(s: Sdl, op: 'query' | 'mutation' | 'subscription', selected: Set<string>): string {
  const root = s.types[s.roots[op]]
  const first = root?.fields.find((f) => selected.has(f.name)) ?? root?.fields[0]
  if (!first) return ''
  return (op === 'query' ? 'Get' : op === 'mutation' ? 'Run' : 'Watch') + cap(first.name)
}
