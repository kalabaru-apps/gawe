// Boolean expressions, truth tables, Quine-McCluskey, Karnaugh maps, gate netlists. Pure logic.

export type Op = 'and' | 'or' | 'xor' | 'nand' | 'nor' | 'xnor' | 'imp' | 'iff'
export type Node =
  | { t: 'const'; v: boolean }
  | { t: 'var'; n: string }
  | { t: 'not'; a: Node }
  | { t: 'bin'; op: Op; a: Node; b: Node }

export interface ParseError { message: string; pos: number }
export const MAX_VARS = 6

type Tok = { k: 'id' | 'const' | 'bin' | 'not' | 'lp' | 'rp' | 'eof'; v: string; pos: number; op?: Op; val?: boolean }

const WORDS: Record<string, Op | 'not'> = {
  and: 'and', or: 'or', xor: 'xor', nand: 'nand', nor: 'nor', xnor: 'xnor', implies: 'imp', imp: 'imp', iff: 'iff', not: 'not',
}

function tokenize(src: string): Tok[] | ParseError {
  const out: Tok[] = []
  let i = 0
  while (i < src.length) {
    const ch = src[i]
    if (/\s/.test(ch)) { i++; continue }
    const rest = src.slice(i)
    const sym = (s: string[], t: Omit<Tok, 'pos' | 'v'>) => {
      const m = s.find((x) => rest.startsWith(x))
      if (!m) return false
      out.push({ ...t, v: m, pos: i } as Tok)
      i += m.length
      return true
    }
    if (sym(['<->', '<=>', '\u2194', '=='], { k: 'bin', op: 'iff' })) continue
    if (sym(['->', '=>', '\u2192', '\u21d2'], { k: 'bin', op: 'imp' })) continue
    if (sym(['&&', '&', '*', '\u2227', '\u00b7'], { k: 'bin', op: 'and' })) continue
    if (sym(['||', '|', '+', '\u2228'], { k: 'bin', op: 'or' })) continue
    if (sym(['^', '\u2295'], { k: 'bin', op: 'xor' })) continue
    if (sym(['!', '~', '\u00ac'], { k: 'not' })) continue
    if (ch === '(') { out.push({ k: 'lp', v: ch, pos: i }); i++; continue }
    if (ch === ')') { out.push({ k: 'rp', v: ch, pos: i }); i++; continue }
    const num = /^[01](?![A-Za-z0-9_])/.exec(rest)
    if (num) { out.push({ k: 'const', v: num[0], pos: i, val: num[0] === '1' }); i++; continue }
    const id = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest)
    if (id) {
      const w = id[0]
      const lw = w.toLowerCase()
      if (lw === 'true') out.push({ k: 'const', v: w, pos: i, val: true })
      else if (lw === 'false') out.push({ k: 'const', v: w, pos: i, val: false })
      else if (WORDS[lw] === 'not') out.push({ k: 'not', v: w, pos: i })
      else if (WORDS[lw]) out.push({ k: 'bin', v: w, pos: i, op: WORDS[lw] as Op })
      else out.push({ k: 'id', v: w, pos: i })
      i += w.length
      continue
    }
    return { message: `Unexpected character "${ch}". Use letters for variables and & | ! ^ -> <-> or AND OR NOT XOR.`, pos: i }
  }
  out.push({ k: 'eof', v: '', pos: src.length })
  return out
}

const LEVEL: Record<Op, number> = { iff: 1, imp: 2, or: 3, nor: 3, xor: 4, xnor: 4, and: 5, nand: 5 }

export type Parsed = { ok: true; ast: Node; vars: string[] } | { ok: false; error: ParseError }

export function parse(src: string): Parsed {
  if (!src.trim()) return { ok: false, error: { message: 'Type an expression, for example  A & (B | !C).', pos: 0 } }
  const toks = tokenize(src)
  if (!Array.isArray(toks)) return { ok: false, error: toks }
  let p = 0
  const peek = () => toks[p]
  const fail = (message: string, pos: number): never => { throw { message, pos } as ParseError }
  const describe = (t: Tok) => (t.k === 'eof' ? 'the end of the expression' : `"${t.v}"`)

  const level = (lv: number): Node => {
    if (lv === 6) return unary()
    const next = () => level(lv + 1)
    if (lv === 2) {
      // implication: right associative
      const l = next()
      if (peek().k === 'bin' && LEVEL[peek().op as Op] === 2) { p++; return { t: 'bin', op: 'imp', a: l, b: level(2) } }
      return l
    }
    let l = next()
    while (peek().k === 'bin' && LEVEL[peek().op as Op] === lv) {
      const op = peek().op as Op
      p++
      l = { t: 'bin', op, a: l, b: next() }
    }
    return l
  }
  function unary(): Node {
    const t = peek()
    if (t.k === 'not') { p++; return { t: 'not', a: unary() } }
    if (t.k === 'id') { p++; return { t: 'var', n: t.v } }
    if (t.k === 'const') { p++; return { t: 'const', v: !!t.val } }
    if (t.k === 'lp') {
      p++
      if (peek().k === 'rp') fail('Empty parentheses: put an expression between ( and ).', peek().pos)
      const e = level(1)
      if (peek().k !== 'rp') fail(`Missing ")" to close the "(" at position ${t.pos + 1}. Found ${describe(peek())}.`, peek().pos)
      p++
      return e
    }
    return fail(`Expected a variable, 0/1 or "(" but found ${describe(t)}.`, t.pos)
  }
  try {
    const ast = level(1)
    if (peek().k !== 'eof') {
      const t = peek()
      fail(t.k === 'rp' ? 'Unmatched ")": there is no "(" before it.' : `Unexpected ${describe(t)}: an operator is missing before it.`, t.pos)
    }
    const vars = collectVars(ast)
    if (vars.length > MAX_VARS) return { ok: false, error: { message: `At most ${MAX_VARS} variables are supported; this has ${vars.length} (${vars.join(', ')}).`, pos: 0 } }
    return { ok: true, ast, vars }
  } catch (e) {
    if (e && typeof e === 'object' && 'pos' in e) return { ok: false, error: e as ParseError }
    throw e
  }
}

export function collectVars(n: Node, acc = new Set<string>()): string[] {
  if (n.t === 'var') acc.add(n.n)
  else if (n.t === 'not') collectVars(n.a, acc)
  else if (n.t === 'bin') { collectVars(n.a, acc); collectVars(n.b, acc) }
  return [...acc].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
}

export function evalNode(n: Node, env: Map<string, boolean>): boolean {
  switch (n.t) {
    case 'const': return n.v
    case 'var': return env.get(n.n) === true
    case 'not': return !evalNode(n.a, env)
    case 'bin': {
      const a = evalNode(n.a, env)
      const b = evalNode(n.b, env)
      switch (n.op) {
        case 'and': return a && b
        case 'or': return a || b
        case 'xor': return a !== b
        case 'nand': return !(a && b)
        case 'nor': return !(a || b)
        case 'xnor': return a === b
        case 'imp': return !a || b
        case 'iff': return a === b
      }
    }
  }
}

/** Row m: variable i (0 = first, most significant) is bit (n-1-i) of m. */
export function truthTable(ast: Node, vars: string[]): Uint8Array {
  const n = vars.length
  const out = new Uint8Array(1 << n)
  const env = new Map<string, boolean>()
  for (let m = 0; m < out.length; m++) {
    vars.forEach((v, i) => env.set(v, ((m >> (n - 1 - i)) & 1) === 1))
    out[m] = evalNode(ast, env) ? 1 : 0
  }
  return out
}

export const rowBits = (m: number, n: number) => Array.from({ length: n }, (_, i) => (m >> (n - 1 - i)) & 1)

// ---- printing
export type Dialect = 'sym' | 'verilog' | 'js'
const PREC: Record<string, number> = { iff: 1, imp: 2, or: 3, nor: 3, xor: 4, xnor: 4, and: 5, nand: 5 }

export function fmt(n: Node, dialect: Dialect = 'sym', clear = false): string {
  const wrap = (s: string) => `(${s})`
  const go = (x: Node, parent: Op | null, side: 'l' | 'r'): string => {
    if (x.t === 'const') return dialect === 'verilog' ? (x.v ? "1'b1" : "1'b0") : dialect === 'js' ? String(x.v) : x.v ? '1' : '0'
    if (x.t === 'var') return x.n
    if (x.t === 'not') return (dialect === 'sym' ? '!' : dialect === 'verilog' ? '~' : '!') + go(x.a, null, 'l')
    const { op } = x
    const l = go(x.a, op, 'l')
    const r = go(x.b, op, 'r')
    let s: string
    if (dialect === 'sym') {
      const sym = { and: '&', or: '|', xor: '^', imp: '->', iff: '<->', nand: 'NAND', nor: 'NOR', xnor: 'XNOR' }[op]
      s = `${l} ${sym} ${r}`
    } else if (dialect === 'verilog') {
      s = {
        and: `${l} & ${r}`, or: `${l} | ${r}`, xor: `${l} ^ ${r}`, nand: `~(${l} & ${r})`, nor: `~(${l} | ${r})`,
        xnor: `~(${l} ^ ${r})`, imp: `~${l} | ${r}`, iff: `~(${l} ^ ${r})`,
      }[op]
    } else {
      s = {
        and: `${l} && ${r}`, or: `${l} || ${r}`, xor: `${l} !== ${r}`, nand: `!(${l} && ${r})`, nor: `!(${l} || ${r})`,
        xnor: `${l} === ${r}`, imp: `!${l} || ${r}`, iff: `${l} === ${r}`,
      }[op]
    }
    if (parent === null) return s
    if (dialect !== 'sym') return wrap(s)
    const pp = PREC[parent]
    const cp = PREC[op]
    const assoc = op === parent && (op === 'and' || op === 'or' || op === 'xor')
    const rightImp = op === 'imp' && parent === 'imp' && side === 'r'
    if (clear ? !(assoc || rightImp) : cp < pp || (cp === pp && !assoc && !rightImp)) return wrap(s)
    return s
  }
  return go(n, null, 'l')
}

// ---- Quine-McCluskey
export interface Implicant { bits: number; mask: number } // mask bit 1 = "don't care" position
export const popcount = (x: number) => { let c = 0; for (; x; x &= x - 1) c++; return c }
export const covers = (im: Implicant, m: number) => ((m & ~im.mask) === im.bits)
export const literalCount = (im: Implicant, n: number) => n - popcount(im.mask)
export const implicantCells = (im: Implicant, n: number) => {
  const out: number[] = []
  for (let m = 0; m < 1 << n; m++) if (covers(im, m)) out.push(m)
  return out
}

export interface QmcResult {
  primes: Implicant[]
  cover: Implicant[]
  essential: Implicant[]
  method: 'constant' | 'essential primes only' | 'Petrick' | 'greedy'
}

export function qmc(n: number, ones: number[], dcs: number[] = []): QmcResult {
  if (ones.length === 0) return { primes: [], cover: [], essential: [], method: 'constant' }
  let cur = new Map<number, Implicant>()
  for (const m of [...ones, ...dcs]) cur.set(m, { bits: m, mask: 0 })
  const primes: Implicant[] = []
  while (cur.size) {
    const list = [...cur.values()]
    const used = new Set<number>()
    const next = new Map<number, Implicant>()
    const key = (i: Implicant) => i.mask * 64 + i.bits
    for (let a = 0; a < list.length; a++) {
      for (let b = a + 1; b < list.length; b++) {
        const x = list[a]
        const y = list[b]
        if (x.mask !== y.mask) continue
        const d = x.bits ^ y.bits
        if (d !== 0 && (d & (d - 1)) === 0) {
          const im = { bits: x.bits & ~d, mask: x.mask | d }
          next.set(key(im), im)
          used.add(key(x)); used.add(key(y))
        }
      }
    }
    for (const im of list) if (!used.has(key(im))) primes.push(im)
    cur = next
  }
  const onesSet = ones.slice()
  const table = onesSet.map((m) => primes.map((p, i) => (covers(p, m) ? i : -1)).filter((i) => i >= 0))
  const chosen = new Set<number>()
  table.forEach((row) => { if (row.length === 1) chosen.add(row[0]) })
  const essential = [...chosen].map((i) => primes[i])
  let left = onesSet.filter((m) => ![...chosen].some((i) => covers(primes[i], m)))
  let method: QmcResult['method'] = 'essential primes only'
  if (left.length) {
    const cand = primes.map((_, i) => i).filter((i) => !chosen.has(i) && left.some((m) => covers(primes[i], m)))
    const pick = petrick(left, cand, primes, n)
    if (pick) { pick.forEach((i) => chosen.add(i)); method = 'Petrick' }
    else {
      method = 'greedy'
      while (left.length) {
        let best = -1
        let bestScore = -1
        for (const i of cand) {
          if (chosen.has(i)) continue
          const gain = left.filter((m) => covers(primes[i], m)).length
          const score = gain * 100 - literalCount(primes[i], n)
          if (score > bestScore) { bestScore = score; best = i }
        }
        if (best < 0) break
        chosen.add(best)
        left = left.filter((m) => !covers(primes[best], m))
      }
    }
  }
  const cover = [...chosen].sort((a, b) => a - b).map((i) => primes[i])
  return { primes, cover, essential, method }
}

/** Petrick's method: expand the product of sums, keep the cheapest term. Returns null if it blows up. */
function petrick(left: number[], cand: number[], primes: Implicant[], n: number): number[] | null {
  const bit = (i: number) => BigInt(1) << BigInt(cand.indexOf(i))
  let prod: bigint[] = [BigInt(0)]
  for (const m of left) {
    const sum = cand.filter((i) => covers(primes[i], m)).map(bit)
    const next = new Set<bigint>()
    for (const t of prod) for (const s of sum) next.add(t | s)
    // absorption: drop supersets
    const arr = [...next].sort((a, b) => popBig(a) - popBig(b))
    const kept: bigint[] = []
    for (const t of arr) if (!kept.some((k) => (k & t) === k)) kept.push(t)
    if (kept.length > 3000) return null
    prod = kept
  }
  let best: bigint | null = null
  let bestKey = [Infinity, Infinity]
  for (const t of prod) {
    const idx = cand.filter((i) => (t & bit(i)) !== BigInt(0))
    const key = [idx.length, idx.reduce((s, i) => s + literalCount(primes[i], n), 0)]
    if (key[0] < bestKey[0] || (key[0] === bestKey[0] && key[1] < bestKey[1])) { best = t; bestKey = key }
  }
  if (best === null) return null
  const win: bigint = best
  return cand.filter((i) => (win & bit(i)) !== BigInt(0))
}
const popBig = (x: bigint) => { let c = 0; for (; x > BigInt(0); x >>= BigInt(1)) if (x & BigInt(1)) c++; return c }

// ---- expressions from covers and tables
const V = (n: string): Node => ({ t: 'var', n })
const Nt = (a: Node): Node => ({ t: 'not', a })
const fold = (op: 'and' | 'or', xs: Node[], empty: boolean): Node => (xs.length === 0 ? { t: 'const', v: empty } : xs.slice(1).reduce((l, r) => ({ t: 'bin', op, a: l, b: r }) as Node, xs[0]))

function lits(im: Implicant, vars: string[], positiveBit: 1 | 0): Node[] {
  const n = vars.length
  const out: Node[] = []
  vars.forEach((name, i) => {
    const b = n - 1 - i
    if ((im.mask >> b) & 1) return
    const isOne = ((im.bits >> b) & 1) === 1
    out.push(isOne === (positiveBit === 1) ? V(name) : Nt(V(name)))
  })
  return out
}

export const sopAst = (cover: Implicant[], vars: string[]): Node =>
  fold('or', cover.map((im) => fold('and', lits(im, vars, 1), true)), false)
/** cover is a cover of NOT f; each term becomes a sum of the opposite literals. */
export const posAst = (coverOfComplement: Implicant[], vars: string[]): Node =>
  fold('and', coverOfComplement.map((im) => fold('or', lits(im, vars, 0), false)), true)

export const mintermsOf = (t: ArrayLike<number>) => { const o: number[] = []; for (let i = 0; i < t.length; i++) if (t[i] === 1) o.push(i); return o }
export const maxtermsOf = (t: ArrayLike<number>) => { const o: number[] = []; for (let i = 0; i < t.length; i++) if (t[i] === 0) o.push(i); return o }
export const dontCaresOf = (t: ArrayLike<number>) => { const o: number[] = []; for (let i = 0; i < t.length; i++) if (t[i] === 2) o.push(i); return o }

export function canonicalSop(t: ArrayLike<number>, vars: string[]): Node {
  return sopAst(mintermsOf(t).map((m) => ({ bits: m, mask: 0 })), vars)
}
export function canonicalPos(t: ArrayLike<number>, vars: string[]): Node {
  return posAst(maxtermsOf(t).map((m) => ({ bits: m, mask: 0 })), vars)
}

export interface Minimised {
  sop: Node
  pos: Node
  sopQ: QmcResult
  posQ: QmcResult
}

/** Minimise a table whose entries are 0, 1 or 2 (don't care). */
export function minimise(t: ArrayLike<number>, vars: string[]): Minimised {
  const n = vars.length
  const sopQ = qmc(n, mintermsOf(t), dontCaresOf(t))
  const posQ = qmc(n, maxtermsOf(t), dontCaresOf(t))
  // all-dont-care covers: "1" when every row is 1/x, "0" when every row is 0/x
  const sop = sopQ.cover.length === 0 ? ({ t: 'const', v: false } as Node) : sopAst(sopQ.cover, vars)
  const pos = posQ.cover.length === 0 ? ({ t: 'const', v: true } as Node) : posAst(posQ.cover, vars)
  return { sop, pos, sopQ, posQ }
}

export function coverTable(cover: Implicant[], n: number): Uint8Array {
  const out = new Uint8Array(1 << n)
  for (let m = 0; m < out.length; m++) out[m] = cover.some((im) => covers(im, m)) ? 1 : 0
  return out
}

// ---- equivalence and verdict
export type Verdict = 'tautology' | 'contradiction' | 'satisfiable'
export function verdict(t: ArrayLike<number>): { verdict: Verdict; trueRows: number; total: number } {
  const total = t.length
  let ones = 0
  for (let i = 0; i < total; i++) if (t[i] === 1) ones++
  return { verdict: ones === total ? 'tautology' : ones === 0 ? 'contradiction' : 'satisfiable', trueRows: ones, total }
}

export function equivalent(a: Node, b: Node): { equal: boolean; vars: string[]; counter?: Record<string, boolean> } {
  const vars = collectVars(b, new Set(collectVars(a)))
  const ta = truthTable(a, vars)
  const tb = truthTable(b, vars)
  for (let m = 0; m < ta.length; m++) {
    if (ta[m] !== tb[m]) {
      const counter: Record<string, boolean> = {}
      vars.forEach((v, i) => { counter[v] = ((m >> (vars.length - 1 - i)) & 1) === 1 })
      return { equal: false, vars, counter }
    }
  }
  return { equal: true, vars }
}

// ---- Karnaugh map
export interface KLayout {
  n: number
  rows: number
  cols: number
  rowVars: string[]
  colVars: string[]
  rowCodes: number[]
  colCodes: number[]
  cell: (r: number, c: number) => number
}
const gray = (i: number) => i ^ (i >> 1)

export function kLayout(vars: string[]): KLayout | null {
  const n = vars.length
  if (n < 2 || n > 4) return null
  const rb = Math.floor(n / 2)
  const cb = n - rb
  const rowCodes = Array.from({ length: 1 << rb }, (_, i) => gray(i))
  const colCodes = Array.from({ length: 1 << cb }, (_, i) => gray(i))
  return {
    n, rows: 1 << rb, cols: 1 << cb, rowVars: vars.slice(0, rb), colVars: vars.slice(rb),
    rowCodes, colCodes, cell: (r, c) => (rowCodes[r] << cb) | colCodes[c],
  }
}

export interface KGroup { im: Implicant; cells: [number, number][]; size: number; text: string }

export function kGroups(cover: Implicant[], L: KLayout, vars: string[]): KGroup[] {
  return cover.map((im) => {
    const cells: [number, number][] = []
    for (let r = 0; r < L.rows; r++) for (let c = 0; c < L.cols; c++) if (covers(im, L.cell(r, c))) cells.push([r, c])
    const lit = lits(im, vars, 1)
    return { im, cells, size: cells.length, text: fmt(fold('and', lit, true), 'sym') }
  })
}

// ---- netlist and circuit drawing
export interface Circuit {
  width: number
  height: number
  lines: [number, number, number, number][]
  dots: [number, number][]
  gates: { kind: 'AND' | 'OR' | 'NOT'; x: number; y: number; w: number; h: number }[]
  labels: { x: number; y: number; text: string; anchor: 'start' | 'middle' | 'end' }[]
}

export function netlist(cover: Implicant[], vars: string[], out = 'F'): string {
  const n = vars.length
  if (cover.length === 0) return `${out} = CONST(0)`
  const L: string[] = []
  const inv = new Set<number>()
  cover.forEach((im) => vars.forEach((_, i) => { const b = n - 1 - i; if (!((im.mask >> b) & 1) && !((im.bits >> b) & 1)) inv.add(i) }))
  ;[...inv].sort((a, b) => a - b).forEach((i) => L.push(`n_${vars[i]} = NOT(${vars[i]})`))
  const wires = cover.map((im, k) => {
    const ins = lits(im, vars, 1).map((x) => (x.t === 'not' ? `n_${(x.a as { n: string }).n}` : (x as { n: string }).n))
    if (ins.length === 0) return 'CONST(1)'
    if (ins.length === 1) return ins[0]
    L.push(`t${k + 1} = AND(${ins.join(', ')})`)
    return `t${k + 1}`
  })
  if (wires.length === 1) L.push(`${out} = ${wires[0]}`)
  else L.push(`${out} = OR(${wires.join(', ')})`)
  return L.join('\n')
}

/** Simple PLA-style drawing: one vertical rail per literal, AND gates, one OR gate. */
export function circuit(cover: Implicant[], vars: string[], out = 'F'): Circuit {
  const n = vars.length
  const c: Circuit = { width: 0, height: 0, lines: [], dots: [], gates: [], labels: [] }
  const used = vars.map((_, i) => ({ pos: cover.some((im) => !((im.mask >> (n - 1 - i)) & 1) && ((im.bits >> (n - 1 - i)) & 1)), neg: cover.some((im) => !((im.mask >> (n - 1 - i)) & 1) && !((im.bits >> (n - 1 - i)) & 1)) }))
  const xTrue: number[] = []
  const xNeg: number[] = []
  let x = 40
  const railTop = 50
  const terms = cover.map((im) => lits(im, vars, 1))
  const rowH = 18
  const termH = terms.map((t) => Math.max(2, t.length) * rowH + 12)
  const gap = 16
  let y = railTop + 50
  const termY = terms.map((_, i) => { const t = y; y += termH[i] + gap; return t })
  const bottom = Math.max(y, railTop + 120)
  vars.forEach((v, i) => {
    if (!used[i].pos && !used[i].neg) return
    c.labels.push({ x: x + 12, y: 14, text: v, anchor: 'middle' })
    xTrue[i] = x
    if (used[i].neg) {
      xNeg[i] = x + 26
      c.lines.push([x, 20, x, 32], [x, 32, xNeg[i], 32])
      c.gates.push({ kind: 'NOT', x: xNeg[i] - 8, y: 32, w: 16, h: 16 })
      c.lines.push([xNeg[i], 48, xNeg[i], bottom])
      if (used[i].pos) c.lines.push([x, 32, x, bottom])
    } else c.lines.push([x, 20, x, bottom])
    x += used[i].neg ? 64 : 40
  })
  const gx = x + 20
  const aw = 56
  const outs: [number, number][] = []
  terms.forEach((t, k) => {
    const top = termY[k]
    const h = termH[k]
    if (t.length >= 2) c.gates.push({ kind: 'AND', x: gx, y: top, w: aw, h })
    t.forEach((l, j) => {
      const pinY = t.length >= 2 ? top + h * ((j + 1) / (t.length + 1)) : top + h / 2
      const nv = l.t === 'not'
      const name = (nv ? (l as { a: { n: string } }).a.n : (l as { n: string }).n)
      const i = vars.indexOf(name)
      const rx = nv ? xNeg[i] : xTrue[i]
      const tx = t.length >= 2 ? gx : gx + aw
      c.lines.push([rx, pinY, tx, pinY])
      c.dots.push([rx, pinY])
    })
    const oy = t.length >= 2 ? top + h / 2 : top + h * 0.5
    outs.push([gx + aw, oy])
  })
  const ox = gx + aw + 50
  if (terms.length === 0) {
    c.labels.push({ x: gx, y: railTop + 60, text: `${out} = 0`, anchor: 'start' })
    c.width = gx + 80
    c.height = bottom + 10
    return c
  }
  if (terms.length === 1) {
    c.lines.push([outs[0][0], outs[0][1], ox + 40, outs[0][1]])
    c.labels.push({ x: ox + 46, y: outs[0][1] + 4, text: out, anchor: 'start' })
    c.width = ox + 80
  } else {
    const top = outs[0][1] - 10
    const bot = outs[outs.length - 1][1] + 10
    const oh = Math.max(bot - top, 40)
    c.gates.push({ kind: 'OR', x: ox, y: top, w: 56, h: oh })
    outs.forEach(([sx, sy], k) => {
      const pin = top + oh * ((k + 1) / (outs.length + 1))
      const mx = sx + 14
      c.lines.push([sx, sy, mx, sy], [mx, sy, mx, pin], [mx, pin, ox, pin])
    })
    c.lines.push([ox + 56, top + oh / 2, ox + 96, top + oh / 2])
    c.labels.push({ x: ox + 102, y: top + oh / 2 + 4, text: out, anchor: 'start' })
    c.width = ox + 130
  }
  c.height = bottom + 10
  return c
}

export interface Preset { id: string; label: string; expr: string; note: string }
export const PRESETS: Preset[] = [
  { id: 'xor', label: 'XOR', expr: 'A ^ B', note: 'True when exactly one input is true.' },
  { id: 'hasum', label: 'Half adder sum', expr: 'A ^ B', note: 'Sum bit of A + B (same as XOR).' },
  { id: 'hacarry', label: 'Half adder carry', expr: 'A & B', note: 'Carry bit of A + B.' },
  { id: 'majority', label: 'Majority of 3', expr: 'A&B | A&C | B&C', note: 'True when at least two of three inputs are true.' },
  { id: 'cmp', label: '2-bit A > B', expr: 'A1 & !B1 | (A1 <-> B1) & A0 & !B0', note: 'Two-bit comparator, greater-than output.' },
  { id: 'demorgan', label: 'De Morgan', expr: '!(A & B) <-> (!A | !B)', note: 'Always true: NOT(A AND B) equals NOT A OR NOT B.' },
  { id: 'qmc', label: 'Minimise: 4 variables', expr: '!B&!C | C&!D | !A&B&D', note: 'Sum of minterms 0,1,2,5,6,7,8,9,10,14: 3 product terms is the minimum.' },
]
