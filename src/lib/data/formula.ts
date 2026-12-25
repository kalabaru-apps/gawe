// Spreadsheet formula engine for the Mini Spreadsheet tool. Pure: no React, no DOM, no eval.
// Tokenizer + recursive-descent parser build an AST; evaluator walks it over a sheet map.

export type Scalar = number | string | boolean | null
export type ErrCode = '#CYCLE!' | '#REF!' | '#DIV/0!' | '#VALUE!' | '#NAME?' | '#N/A' | '#NUM!'
export interface FErr { readonly err: ErrCode }
export type Value = Scalar | FErr

export const MAX_COL = 16384 // XFD
export const MAX_ROW = 1048576

export function isErr(v: unknown): v is FErr {
  return typeof v === 'object' && v !== null && 'err' in v
}
const E = (err: ErrCode): FErr => ({ err })

export class FormulaSyntaxError extends Error {}

// ---------- cell addresses ----------

export function colToNum(letters: string): number {
  let n = 0
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n
}

export function colLetters(n: number): string {
  let s = ''
  let x = n
  while (x > 0) {
    const m = (x - 1) % 26
    s = String.fromCharCode(65 + m) + s
    x = Math.floor((x - 1) / 26)
  }
  return s
}

/** "B7" -> {row: 7, col: 2}. Returns null when not a cell address. */
export function parseAddr(addr: string): { row: number; col: number } | null {
  const m = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(addr.trim())
  if (!m) return null
  return { row: Number(m[2]), col: colToNum(m[1]) }
}

export const addrOf = (row: number, col: number) => `${colLetters(col)}${row}`

// ---------- tokenizer ----------

type Tok =
  | { k: 'num'; v: number }
  | { k: 'str'; v: string }
  | { k: 'ref'; v: string }
  | { k: 'id'; v: string }
  | { k: 'op'; v: string }

const OPS2 = ['<>', '<=', '>=']
const OPS1 = '+-*/^&=<>(),;:'

export function tokenize(src: string): Tok[] {
  const out: Tok[] = []
  let i = 0
  while (i < src.length) {
    const ch = src[i]
    if (/\s/.test(ch)) { i++; continue }
    if (ch === '"') {
      let j = i + 1
      let s = ''
      for (;;) {
        if (j >= src.length) throw new FormulaSyntaxError('Text is missing its closing quote (").')
        if (src[j] === '"') {
          if (src[j + 1] === '"') { s += '"'; j += 2; continue }
          break
        }
        s += src[j++]
      }
      out.push({ k: 'str', v: s })
      i = j + 1
      continue
    }
    const rest = src.slice(i)
    const num = /^(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?/.exec(rest)
    if (num) { out.push({ k: 'num', v: Number(num[0]) }); i += num[0].length; continue }
    const ref = /^\$?[A-Za-z]{1,3}\$?\d+(?![A-Za-z0-9_(.])/.exec(rest)
    if (ref) { out.push({ k: 'ref', v: ref[0] }); i += ref[0].length; continue }
    const id = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(rest)
    if (id) { out.push({ k: 'id', v: id[0] }); i += id[0].length; continue }
    const two = OPS2.find((o) => rest.startsWith(o))
    if (two) { out.push({ k: 'op', v: two }); i += 2; continue }
    if (OPS1.includes(ch)) { out.push({ k: 'op', v: ch === ';' ? ',' : ch }); i++; continue }
    throw new FormulaSyntaxError(`Unexpected character "${ch}" at position ${i + 1}.`)
  }
  return out
}

// ---------- parser ----------

export type Node =
  | { k: 'lit'; v: Scalar }
  | { k: 'ref'; row: number; col: number }
  | { k: 'range'; r1: number; c1: number; r2: number; c2: number }
  | { k: 'fn'; name: string; args: Node[] }
  | { k: 'bin'; op: string; l: Node; r: Node }
  | { k: 'neg'; x: Node }
  | { k: 'err'; code: ErrCode }

/** Parse "=..." or "..." (leading = optional). Throws FormulaSyntaxError on bad syntax. */
export function parseFormula(text: string): Node {
  const src = text.startsWith('=') ? text.slice(1) : text
  const toks = tokenize(src)
  let p = 0
  const peek = () => toks[p]
  const isOp = (v: string) => peek()?.k === 'op' && peek().v === v
  const takeOp = () => String((toks[p++] as { v: unknown }).v)
  const eat = (v: string) => { if (!isOp(v)) throw new FormulaSyntaxError(`Expected "${v}".`); p++ }

  function cellNode(t: string): Node {
    const a = parseAddr(t)
    if (!a || a.row > MAX_ROW || a.col > MAX_COL) return { k: 'err', code: '#REF!' }
    return { k: 'ref', row: a.row, col: a.col }
  }

  function primary(): Node {
    const t = peek()
    if (!t) throw new FormulaSyntaxError('The formula ends too early.')
    if (t.k === 'num') { p++; return { k: 'lit', v: t.v } }
    if (t.k === 'str') { p++; return { k: 'lit', v: t.v } }
    if (t.k === 'ref') {
      p++
      const a = cellNode(t.v)
      if (isOp(':') && toks[p + 1]?.k === 'ref') {
        p++
        const b = cellNode(String(toks[p++].v))
        if (a.k !== 'ref' || b.k !== 'ref') return { k: 'err', code: '#REF!' }
        return { k: 'range', r1: Math.min(a.row, b.row), c1: Math.min(a.col, b.col), r2: Math.max(a.row, b.row), c2: Math.max(a.col, b.col) }
      }
      return a
    }
    if (t.k === 'id') {
      p++
      if (isOp('(')) {
        p++
        const args: Node[] = []
        if (!isOp(')')) {
          for (;;) {
            if (isOp(',') || isOp(')')) args.push({ k: 'lit', v: null })
            else args.push(expr())
            if (isOp(',')) { p++; continue }
            break
          }
        }
        eat(')')
        return { k: 'fn', name: t.v.toUpperCase(), args }
      }
      const u = t.v.toUpperCase()
      if (u === 'TRUE' || u === 'FALSE') return { k: 'lit', v: u === 'TRUE' }
      return { k: 'err', code: '#NAME?' }
    }
    if (isOp('(')) { p++; const e = expr(); eat(')'); return e }
    throw new FormulaSyntaxError(`Unexpected "${String(t.v)}".`)
  }

  // Excel precedence: negation binds tighter than ^, so -2^2 = 4.
  function negOrPrimary(): Node {
    if (isOp('-')) { p++; return { k: 'neg', x: negOrPrimary() } }
    if (isOp('+')) { p++; return negOrPrimary() }
    return primary()
  }
  function power(): Node {
    let l = negOrPrimary()
    while (isOp('^')) { p++; l = { k: 'bin', op: '^', l, r: negOrPrimary() } }
    return l
  }
  function term(): Node {
    let l = power()
    while (isOp('*') || isOp('/')) { const op = takeOp(); l = { k: 'bin', op, l, r: power() } }
    return l
  }
  function additive(): Node {
    let l = term()
    while (isOp('+') || isOp('-')) { const op = takeOp(); l = { k: 'bin', op, l, r: term() } }
    return l
  }
  function concat(): Node {
    let l = additive()
    while (isOp('&')) { p++; l = { k: 'bin', op: '&', l, r: additive() } }
    return l
  }
  function expr(): Node {
    let l = concat()
    while (isOp('=') || isOp('<>') || isOp('<') || isOp('>') || isOp('<=') || isOp('>=')) {
      const op = takeOp()
      l = { k: 'bin', op, l, r: concat() }
    }
    return l
  }

  if (toks.length === 0) throw new FormulaSyntaxError('The formula is empty.')
  const root = expr()
  if (p < toks.length) throw new FormulaSyntaxError(`Unexpected "${String(toks[p].v)}" after the formula.`)
  return root
}

/** Every cell address and range the formula reads, as text (for "depends on" lists). */
export function precedentsOf(node: Node): string[] {
  const out: string[] = []
  const walk = (n: Node) => {
    if (n.k === 'ref') out.push(addrOf(n.row, n.col))
    else if (n.k === 'range') out.push(`${addrOf(n.r1, n.c1)}:${addrOf(n.r2, n.c2)}`)
    else if (n.k === 'fn') n.args.forEach(walk)
    else if (n.k === 'bin') { walk(n.l); walk(n.r) }
    else if (n.k === 'neg') walk(n.x)
  }
  walk(node)
  return out
}

// ---------- coercion ----------

const NUMERIC = /^\s*[-+]?(\d+(\.\d+)?|\.\d+)([eE][-+]?\d+)?\s*$/

function toNumber(v: Value): number | FErr {
  if (isErr(v)) return v
  if (typeof v === 'number') return v
  if (typeof v === 'boolean') return v ? 1 : 0
  if (v === null) return 0
  return NUMERIC.test(v) ? Number(v) : E('#VALUE!')
}

function toText(v: Value): string | FErr {
  if (isErr(v)) return v
  if (v === null) return ''
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Number(v.toPrecision(15)))
  return v
}

function toBool(v: Value): boolean | FErr {
  if (isErr(v)) return v
  if (typeof v === 'boolean') return v
  if (typeof v === 'number') return v !== 0
  if (v === null) return false
  const u = v.toUpperCase()
  if (u === 'TRUE') return true
  if (u === 'FALSE') return false
  return E('#VALUE!')
}

/** Excel-style ROUND: half away from zero. The exponent string avoids float drift (2.675 -> 2.68). */
export function excelRound(x: number, digits: number): number {
  const f = 10 ** Math.trunc(digits)
  const sign = x < 0 ? -1 : 1
  // toPrecision(15) strips the binary noise (2.675 * 100 = 267.49999999999997) before rounding.
  const scaled = Number((Math.abs(x) * f).toPrecision(15))
  return (sign * Math.round(scaled)) / f
}

// ---------- comparison ----------

function rank(v: Value): number {
  if (typeof v === 'number' || v === null) return 0
  if (typeof v === 'string') return 1
  return 2
}

export function compareValues(a: Value, b: Value): number {
  // Empty cell compares as 0 against numbers, "" against text, FALSE against booleans.
  const na = a === null ? (typeof b === 'string' ? '' : typeof b === 'boolean' ? false : 0) : a
  const nb = b === null ? (typeof a === 'string' ? '' : typeof a === 'boolean' ? false : 0) : b
  const ra = rank(na), rb = rank(nb)
  if (ra !== rb) return ra < rb ? -1 : 1
  if (typeof na === 'number' && typeof nb === 'number') return na === nb ? 0 : na < nb ? -1 : 1
  if (typeof na === 'string' && typeof nb === 'string') {
    const x = na.toLowerCase(), y = nb.toLowerCase()
    return x === y ? 0 : x < y ? -1 : 1
  }
  if (typeof na === 'boolean' && typeof nb === 'boolean') return na === nb ? 0 : na ? 1 : -1
  return 0
}

// ---------- criteria (COUNTIF / SUMIF) ----------

/** Does one cell value match a criterion such as 5, ">5", "<>x", "abc". */
export function matchesCriterion(cell: Value, crit: Value): boolean {
  if (isErr(cell)) return false
  const text = typeof crit === 'string' ? crit : toText(crit) as string
  const m = /^(<>|<=|>=|=|<|>)?([\s\S]*)$/.exec(text)!
  const op = m[1] ?? ''
  const operand = m[2]
  const opNum = NUMERIC.test(operand) ? Number(operand) : null
  if (typeof cell === 'number' && opNum !== null) {
    if (op === '' || op === '=') return cell === opNum
    if (op === '<>') return cell !== opNum
    if (op === '<') return cell < opNum
    if (op === '>') return cell > opNum
    if (op === '<=') return cell <= opNum
    if (op === '>=') return cell >= opNum
  }
  const cellText = cell === null ? '' : (toText(cell) as string).toLowerCase()
  const want = operand.toLowerCase()
  if (op === '' || op === '=') return cellText === want
  if (op === '<>') return cellText !== want
  // Excel: a numeric "greater than" criterion never matches text cells.
  if (typeof cell !== 'string' || opNum !== null) return false
  if (op === '<') return cellText < want
  if (op === '>') return cellText > want
  if (op === '<=') return cellText <= want
  return cellText >= want
}

// ---------- evaluator ----------

type Ctx = {
  get: (row: number, col: number) => Value
  range: (n: Extract<Node, { k: 'range' }>) => Value[][]
}

type Fn = (args: Node[], ctx: Ctx, ev: (n: Node) => Value) => Value

/** Flatten args: ranges give their cells, scalars give one value each. Errors in cells are returned as errors. */
function flatten(args: Node[], ctx: Ctx, ev: (n: Node) => Value): Value[] | FErr {
  const out: Value[] = []
  for (const a of args) {
    if (a.k === 'range') {
      for (const row of ctx.range(a)) for (const v of row) {
        if (isErr(v)) return v
        out.push(v)
      }
    } else {
      const v = ev(a)
      if (isErr(v)) return v
      out.push(v)
    }
  }
  return out
}

/** Numbers for SUM/AVERAGE/MIN/MAX: text and blanks inside ranges are skipped, direct text must be numeric. */
function numbersOf(args: Node[], ctx: Ctx, ev: (n: Node) => Value): number[] | FErr {
  const out: number[] = []
  for (const a of args) {
    if (a.k === 'range') {
      for (const row of ctx.range(a)) for (const v of row) {
        if (isErr(v)) return v
        if (typeof v === 'number') out.push(v)
      }
    } else {
      const n = toNumber(ev(a))
      if (isErr(n)) return n
      out.push(n)
    }
  }
  return out
}

function rangeOrScalar(node: Node, ctx: Ctx, ev: (n: Node) => Value): Value[][] | FErr {
  if (node.k === 'range') return ctx.range(node)
  const v = ev(node)
  return isErr(v) ? v : [[v]]
}

const FUNCS: Record<string, { min: number; max: number; fn: Fn }> = {
  SUM: { min: 1, max: Infinity, fn: (a, c, e) => { const n = numbersOf(a, c, e); return isErr(n) ? n : n.reduce((s, x) => s + x, 0) } },
  AVERAGE: {
    min: 1, max: Infinity,
    fn: (a, c, e) => {
      const n = numbersOf(a, c, e)
      if (isErr(n)) return n
      return n.length === 0 ? E('#DIV/0!') : n.reduce((s, x) => s + x, 0) / n.length
    },
  },
  MIN: { min: 1, max: Infinity, fn: (a, c, e) => { const n = numbersOf(a, c, e); return isErr(n) ? n : n.length ? n.reduce((m, x) => Math.min(m, x)) : 0 } },
  MAX: { min: 1, max: Infinity, fn: (a, c, e) => { const n = numbersOf(a, c, e); return isErr(n) ? n : n.length ? n.reduce((m, x) => Math.max(m, x)) : 0 } },
  COUNT: {
    min: 1, max: Infinity,
    fn: (a, c, e) => {
      let k = 0
      for (const x of a) {
        if (x.k === 'range') for (const row of c.range(x)) for (const v of row) { if (typeof v === 'number') k++ }
        else if (typeof e(x) === 'number') k++
      }
      return k
    },
  },
  COUNTA: {
    min: 1, max: Infinity,
    fn: (a, c, e) => {
      let k = 0
      for (const x of a) {
        if (x.k === 'range') for (const row of c.range(x)) for (const v of row) { if (v !== null && v !== '') k++ }
        else { const v = e(x); if (v !== null && v !== '') k++ }
      }
      return k
    },
  },
  IF: {
    min: 2, max: 3,
    // Lazy: only the chosen branch is evaluated, so a #DIV/0! in the other branch does not leak.
    fn: (a, _c, e) => {
      const cond = toBool(e(a[0]))
      if (isErr(cond)) return cond
      if (cond) return e(a[1])
      return a.length > 2 ? e(a[2]) : false
    },
  },
  AND: {
    min: 1, max: Infinity,
    fn: (a, c, e) => boolsOf(a, c, e, (xs) => xs.every(Boolean)),
  },
  OR: {
    min: 1, max: Infinity,
    fn: (a, c, e) => boolsOf(a, c, e, (xs) => xs.some(Boolean)),
  },
  ROUND: {
    min: 2, max: 2,
    fn: (a, _c, e) => {
      const x = toNumber(e(a[0])); if (isErr(x)) return x
      const d = toNumber(e(a[1])); if (isErr(d)) return d
      return excelRound(x, d)
    },
  },
  VLOOKUP: {
    min: 3, max: 4,
    // ponytail: exact match only. Approximate match (4th arg TRUE or omitted) is not implemented, add when a user needs sorted-range lookups.
    fn: (a, c, e) => {
      const key = e(a[0]); if (isErr(key)) return key
      if (a[1].k !== 'range') return E('#VALUE!')
      const table = c.range(a[1])
      const idx = toNumber(e(a[2])); if (isErr(idx)) return idx
      const col = Math.trunc(idx)
      if (col < 1) return E('#VALUE!')
      if (table.length && col > table[0].length) return E('#REF!')
      for (const row of table) {
        if (row[0] === null || isErr(row[0])) continue
        if (compareValues(row[0], key) === 0 && typeof row[0] === typeof key) {
          const hit = row[col - 1]
          return isErr(hit) ? hit : hit ?? 0
        }
      }
      return E('#N/A')
    },
  },
  COUNTIF: {
    min: 2, max: 2,
    fn: (a, c, e) => {
      const crit = e(a[1]); if (isErr(crit)) return crit
      const cells = rangeOrScalar(a[0], c, e)
      if (isErr(cells)) return cells
      let k = 0
      for (const row of cells) for (const v of row) if (matchesCriterion(v, crit)) k++
      return k
    },
  },
  SUMIF: {
    min: 2, max: 3,
    fn: (a, c, e) => {
      const crit = e(a[1]); if (isErr(crit)) return crit
      const cells = rangeOrScalar(a[0], c, e); if (isErr(cells)) return cells
      const sums = a.length > 2 ? rangeOrScalar(a[2], c, e) : cells
      if (isErr(sums)) return sums
      let total = 0
      for (let r = 0; r < cells.length; r++) for (let k = 0; k < cells[r].length; k++) {
        if (!matchesCriterion(cells[r][k], crit)) continue
        const s = sums[r]?.[k]
        if (isErr(s)) return s
        if (typeof s === 'number') total += s
      }
      return total
    },
  },
  CONCAT: {
    min: 1, max: Infinity,
    fn: (a, c, e) => {
      const vals = flatten(a, c, e)
      if (isErr(vals)) return vals
      let s = ''
      for (const v of vals) { const t = toText(v); if (isErr(t)) return t; s += t }
      return s
    },
  },
  LEN: {
    min: 1, max: 1,
    fn: (a, _c, e) => { const t = toText(e(a[0])); return isErr(t) ? t : t.length },
  },
  UPPER: { min: 1, max: 1, fn: (a, _c, e) => { const t = toText(e(a[0])); return isErr(t) ? t : t.toUpperCase() } },
  LOWER: { min: 1, max: 1, fn: (a, _c, e) => { const t = toText(e(a[0])); return isErr(t) ? t : t.toLowerCase() } },
}

function boolsOf(args: Node[], ctx: Ctx, ev: (n: Node) => Value, combine: (xs: boolean[]) => boolean): Value {
  const xs: boolean[] = []
  for (const a of args) {
    if (a.k === 'range') {
      for (const row of ctx.range(a)) for (const v of row) {
        if (isErr(v)) return v
        if (typeof v === 'boolean') xs.push(v)
        else if (typeof v === 'number') xs.push(v !== 0)
      }
    } else {
      const b = toBool(ev(a)); if (isErr(b)) return b
      xs.push(b)
    }
  }
  return xs.length ? combine(xs) : E('#VALUE!')
}

export const KNOWN_FUNCTIONS = Object.keys(FUNCS)

function evalNode(n: Node, ctx: Ctx): Value {
  const ev = (x: Node) => evalNode(x, ctx)
  switch (n.k) {
    case 'lit': return n.v
    case 'err': return E(n.code)
    case 'ref': return ctx.get(n.row, n.col)
    case 'range': return E('#VALUE!') // a range in scalar position; ranges only work inside functions
    case 'neg': {
      const x = toNumber(ev(n.x)); return isErr(x) ? x : -x
    }
    case 'bin': {
      if (n.op === '&') {
        const l = toText(ev(n.l)); if (isErr(l)) return l
        const r = toText(ev(n.r)); if (isErr(r)) return r
        return l + r
      }
      const lv = ev(n.l)
      const rv = ev(n.r)
      if (isErr(lv)) return lv
      if (isErr(rv)) return rv
      if (['=', '<>', '<', '>', '<=', '>='].includes(n.op)) {
        const c = compareValues(lv, rv)
        return n.op === '=' ? c === 0 : n.op === '<>' ? c !== 0 : n.op === '<' ? c < 0 : n.op === '>' ? c > 0 : n.op === '<=' ? c <= 0 : c >= 0
      }
      const a = toNumber(lv); if (isErr(a)) return a
      const b = toNumber(rv); if (isErr(b)) return b
      if (n.op === '+') return a + b
      if (n.op === '-') return a - b
      if (n.op === '*') return a * b
      if (n.op === '/') return b === 0 ? E('#DIV/0!') : a / b
      if (n.op === '^') {
        if (a === 0 && b < 0) return E('#DIV/0!')
        const r = a ** b
        return Number.isFinite(r) ? r : E('#NUM!')
      }
      return E('#VALUE!')
    }
    case 'fn': {
      const f = FUNCS[n.name]
      if (!f) return E('#NAME?')
      if (n.args.length < f.min || n.args.length > f.max) return E('#VALUE!')
      return f.fn(n.args, ctx, ev)
    }
  }
}

// ---------- sheet ----------

export interface SheetResult {
  /** Computed value per address ("A1"). Only non-empty cells are present. */
  values: Record<string, Value>
  /** Parse error text per formula address. The cell shows #VALUE!. */
  errors: Record<string, string>
  /** Addresses that sit on a reference cycle. */
  cyclic: string[]
  /** "Depends on" list per formula address. */
  precedents: Record<string, string[]>
}

/** Raw text to value: numbers, TRUE/FALSE, text. Empty string is an empty cell. */
export function rawToValue(raw: string): Scalar {
  if (raw === '') return null
  if (NUMERIC.test(raw)) return Number(raw)
  const u = raw.trim().toUpperCase()
  if (u === 'TRUE') return true
  if (u === 'FALSE') return false
  return raw
}

/** Evaluate every formula in a sheet. raw: address -> typed text. Formulas start with "=". */
export function evaluateSheet(raw: Record<string, string>): SheetResult {
  const formulas: Record<string, Node> = {}
  const errors: Record<string, string> = {}
  const precedents: Record<string, string[]> = {}
  for (const [addr, text] of Object.entries(raw)) {
    if (!text.startsWith('=')) continue
    try {
      const node = parseFormula(text)
      formulas[addr] = node
      precedents[addr] = precedentsOf(node)
    } catch (e) {
      errors[addr] = e instanceof Error ? e.message : 'Formula error.'
    }
  }
  const fKeys = Object.keys(formulas)
  const cellsIn = (p: string): string[] => {
    const m = /^([A-Z]+\d+)(?::([A-Z]+\d+))?$/.exec(p)
    if (!m) return []
    const a = parseAddr(m[1])!
    const b = parseAddr(m[2] ?? m[1])!
    return fKeys.filter((k) => {
      const c = parseAddr(k)!
      return c.row >= Math.min(a.row, b.row) && c.row <= Math.max(a.row, b.row) && c.col >= Math.min(a.col, b.col) && c.col <= Math.max(a.col, b.col)
    })
  }
  // Static dependency graph between formula cells, then Tarjan SCC for cycles.
  const edges: Record<string, string[]> = {}
  for (const k of fKeys) {
    edges[k] = precedents[k].flatMap((p) => (p.includes(':') ? cellsIn(p) : [p])).filter((p) => formulas[p])
  }
  const cyclic = new Set<string>()
  let index = 0
  const idx: Record<string, number> = {}
  const low: Record<string, number> = {}
  const onStack = new Set<string>()
  const stack: string[] = []
  const strong = (v: string) => {
    idx[v] = low[v] = index++
    stack.push(v); onStack.add(v)
    for (const w of edges[v] ?? []) {
      if (idx[w] === undefined) { strong(w); low[v] = Math.min(low[v], low[w]) }
      else if (onStack.has(w)) low[v] = Math.min(low[v], idx[w])
    }
    if (low[v] === idx[v]) {
      const comp: string[] = []
      let w: string
      do { w = stack.pop()!; onStack.delete(w); comp.push(w) } while (w !== v)
      if (comp.length > 1 || (edges[v] ?? []).includes(v)) comp.forEach((c) => cyclic.add(c))
    }
  }
  for (const k of fKeys) if (idx[k] === undefined) strong(k)

  const memo: Record<string, Value> = {}
  const inProgress = new Set<string>()
  const cellValue = (addr: string): Value => {
    if (addr in memo) return memo[addr]
    if (cyclic.has(addr) || inProgress.has(addr)) return E('#CYCLE!')
    const text = raw[addr] ?? ''
    if (!formulas[addr]) return rawToValue(text)
    if (errors[addr]) return E('#VALUE!')
    inProgress.add(addr)
    const r = evalNode(formulas[addr], ctx)
    inProgress.delete(addr)
    const v = r === null ? 0 : r // a formula that points at an empty cell shows 0, as Excel does
    memo[addr] = v
    return v
  }
  const ctx: Ctx = {
    get: (row, col) => cellValue(addrOf(row, col)),
    range: (n) => {
      const rows: Value[][] = []
      for (let r = n.r1; r <= n.r2; r++) {
        const line: Value[] = []
        for (let c = n.c1; c <= n.c2; c++) line.push(ctx.get(r, c))
        rows.push(line)
      }
      return rows
    },
  }

  const values: Record<string, Value> = {}
  for (const addr of Object.keys(raw)) {
    const v = cellValue(addr)
    if (v !== null && v !== '') values[addr] = v
  }
  for (const k of fKeys) if (!(k in values) && cyclic.has(k)) values[k] = E('#CYCLE!')
  for (const k of Object.keys(errors)) values[k] = E('#VALUE!')
  return { values, errors, cyclic: [...cyclic].sort(), precedents }
}

/** Display text for a computed value, as shown in the grid and in CSV export. */
export function displayValue(v: Value | undefined): string {
  if (v === undefined || v === null) return ''
  if (isErr(v)) return v.err
  return toText(v) as string
}

// ---------- grid I/O helpers ----------

/** RFC 4180 CSV with quotes where needed. Rows are arrays of display text. */
export function toCsvText(rows: string[][]): string {
  return rows.map((r) => r.map((f) => (/[",\n\r]/.test(f) ? `"${f.replace(/"/g, '""')}"` : f)).join(',')).join('\r\n')
}

/** Parse clipboard text (TSV from spreadsheets, or CSV) into a matrix. Trailing blank line dropped. */
export function parseClipboard(text: string): string[][] {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n')
  return lines.map((l) => l.split('\t'))
}
