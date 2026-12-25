// JSONPath subset: $, .key, ['key'], [n] (negative ok), [*], .*, ..key (deep), [?(@.a OP value)] with one comparison.
// Not supported: slices [a:b], unions [a,b], multiple filter clauses, functions. Pure; no DOM.

export type Seg =
  | { t: 'key'; key: string; deep: boolean }
  | { t: 'index'; n: number; deep: boolean }
  | { t: 'wild'; deep: boolean }
  | { t: 'filter'; test: Test; deep: boolean }

export interface Test {
  path: string[]
  op: '==' | '!=' | '<' | '<=' | '>' | '>=' | 'exists'
  value?: string | number | boolean | null
}

export interface Hit { path: (string | number)[]; value: unknown }
export type PathResult = { ok: true; hits: Hit[] } | { ok: false; error: string }

const IDENT = /^[A-Za-z_$][\w$]*$/

/** Render a path as JSONPath text: $.store.book[0]['a b']. */
export function formatPath(path: (string | number)[]): string {
  let out = '$'
  for (const p of path) {
    if (typeof p === 'number') out += `[${p}]`
    else if (IDENT.test(p)) out += `.${p}`
    else out += `[${JSON.stringify(p)}]`
  }
  return out
}

export function parsePath(src: string): { ok: true; segs: Seg[] } | { ok: false; error: string } {
  const s = src.trim()
  if (!s.startsWith('$')) return { ok: false, error: 'A path starts with $.' }
  const segs: Seg[] = []
  let i = 1
  while (i < s.length) {
    let deep = false
    if (s.startsWith('..', i)) { deep = true; i += 2 } else if (s[i] === '.') { i += 1 }
    else if (s[i] !== '[') return { ok: false, error: `Unexpected "${s[i]}" at position ${i + 1}.` }
    if (s[i] === '[') {
      const end = findClose(s, i)
      if (end < 0) return { ok: false, error: `Missing "]" for the bracket at position ${i + 1}.` }
      const body = s.slice(i + 1, end).trim()
      const seg = parseBracket(body, deep)
      if (!seg.ok) return seg
      segs.push(seg.seg)
      i = end + 1
      continue
    }
    let j = i
    while (j < s.length && s[j] !== '.' && s[j] !== '[') j++
    const name = s.slice(i, j)
    if (!name) return { ok: false, error: `Missing a name at position ${i + 1}.` }
    segs.push(name === '*' ? { t: 'wild', deep } : { t: 'key', key: name, deep })
    i = j
  }
  return { ok: true, segs }
}

function findClose(s: string, open: number): number {
  let quote = ''
  for (let k = open + 1; k < s.length; k++) {
    const c = s[k]
    if (quote) { if (c === '\\') k++; else if (c === quote) quote = ''; continue }
    if (c === '"' || c === "'") quote = c
    else if (c === ']') return k
  }
  return -1
}

function parseBracket(body: string, deep: boolean): { ok: true; seg: Seg } | { ok: false; error: string } {
  if (body === '*') return { ok: true, seg: { t: 'wild', deep } }
  if (/^-?\d+$/.test(body)) return { ok: true, seg: { t: 'index', n: Number(body), deep } }
  if (/^(['"]).*\1$/.test(body)) return { ok: true, seg: { t: 'key', key: body.slice(1, -1), deep } }
  if (body.startsWith('?')) {
    const m = /^\?\s*\(\s*@((?:\.[A-Za-z_$][\w$]*)*)\s*(?:(==|!=|<=|>=|<|>)\s*(.+?))?\s*\)$/.exec(body)
    if (!m) return { ok: false, error: 'Filter must look like [?(@.key == value)] with one comparison.' }
    const path = m[1] ? m[1].slice(1).split('.') : []
    if (!m[2]) return { ok: true, seg: { t: 'filter', test: { path, op: 'exists' }, deep } }
    const lit = parseLiteral(m[3])
    if (lit === undefined) return { ok: false, error: `Value ${m[3]} is not a number, string, true, false or null.` }
    return { ok: true, seg: { t: 'filter', test: { path, op: m[2] as Test['op'], value: lit }, deep } }
  }
  if (body.includes(':') || body.includes(',')) return { ok: false, error: 'Slices and unions are not supported in this subset.' }
  return { ok: false, error: `Cannot read bracket [${body}].` }
}

function parseLiteral(t: string): string | number | boolean | null | undefined {
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t)
  if (/^(['"]).*\1$/.test(t)) return t.slice(1, -1)
  if (t === 'true') return true
  if (t === 'false') return false
  if (t === 'null') return null
  return undefined
}

const isContainer = (v: unknown): v is Record<string, unknown> | unknown[] => typeof v === 'object' && v !== null

function children(h: Hit): Hit[] {
  if (!isContainer(h.value)) return []
  if (Array.isArray(h.value)) return h.value.map((v, i) => ({ path: [...h.path, i], value: v }))
  return Object.entries(h.value).map(([k, v]) => ({ path: [...h.path, k], value: v }))
}

function descend(hits: Hit[]): Hit[] {
  const out: Hit[] = []
  const stack = [...hits].reverse()
  while (stack.length) {
    const h = stack.pop()!
    out.push(h)
    const kids = children(h)
    for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i])
  }
  return out
}

function testHit(test: Test, value: unknown): boolean {
  let v: unknown = value
  for (const k of test.path) {
    if (!isContainer(v) || !Object.prototype.hasOwnProperty.call(v, k)) return false
    v = (v as Record<string, unknown>)[k]
  }
  if (test.op === 'exists') return true
  const lhs = v
  const rhs = test.value
  switch (test.op) {
    case '==': return lhs === rhs
    case '!=': return lhs !== rhs
    default:
      if (typeof lhs === 'number' && typeof rhs === 'number') return cmp(test.op, lhs, rhs)
      if (typeof lhs === 'string' && typeof rhs === 'string') return cmp(test.op, lhs, rhs)
      return false
  }
}

function cmp(op: string, a: number | string, b: number | string): boolean {
  if (op === '<') return a < b
  if (op === '<=') return a <= b
  if (op === '>') return a > b
  return a >= b
}

function applySeg(hits: Hit[], seg: Seg): Hit[] {
  const base = seg.deep ? descend(hits) : hits
  const out: Hit[] = []
  for (const h of base) {
    if (seg.t === 'key') {
      if (!isContainer(h.value) || Array.isArray(h.value)) continue
      if (Object.prototype.hasOwnProperty.call(h.value, seg.key)) out.push({ path: [...h.path, seg.key], value: h.value[seg.key] })
    } else if (seg.t === 'index') {
      if (!Array.isArray(h.value)) continue
      const i = seg.n < 0 ? h.value.length + seg.n : seg.n
      if (i >= 0 && i < h.value.length) out.push({ path: [...h.path, i], value: h.value[i] })
    } else if (seg.t === 'wild') {
      out.push(...children(h))
    } else {
      for (const c of children(h)) if (testHit(seg.test, c.value)) out.push(c)
    }
  }
  return out
}

/** Evaluate a path against a parsed JSON value. Duplicate paths are removed. */
export function query(doc: unknown, src: string): PathResult {
  const p = parsePath(src)
  if (!p.ok) return p
  let hits: Hit[] = [{ path: [], value: doc }]
  for (const seg of p.segs) hits = applySeg(hits, seg)
  const seen = new Set<string>()
  const unique = hits.filter((h) => {
    const id = JSON.stringify(h.path)
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })
  return { ok: true, hits: unique }
}
