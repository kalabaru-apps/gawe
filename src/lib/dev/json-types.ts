// JSON sample -> type IR -> TypeScript, Zod, Go, Rust, Python, Kotlin. Pure; no DOM.
// Objects that appear in arrays are merged: keys missing from some elements become optional.

export type Prim = { k: 'str' | 'int' | 'float' | 'bool' | 'null' }
export type Field = { key: string; node: Node; optional: boolean }
export type Obj = { k: 'obj'; name: string; fields: Field[] }
export type Arr = { k: 'arr'; item: Node }
export type Union = { k: 'union'; items: Node[] }
export type Any = { k: 'any' }
export type Node = Prim | Obj | Arr | Union | Any
export type Lang = 'ts' | 'zod' | 'go' | 'rust' | 'python' | 'kotlin'

const STR: Node = { k: 'str' }

export function infer(value: unknown, name = 'Root'): Node {
  if (value === null) return { k: 'null' }
  if (typeof value === 'string') return STR
  if (typeof value === 'boolean') return { k: 'bool' }
  if (typeof value === 'number') return { k: Number.isInteger(value) ? 'int' : 'float' }
  if (Array.isArray(value)) {
    if (value.length === 0) return { k: 'arr', item: { k: 'any' } }
    let item: Node | null = null
    for (const el of value) {
      const n = infer(el, singular(name))
      item = item ? mergeNodes(item, n) : n
    }
    return { k: 'arr', item: item as Node }
  }
  const fields: Field[] = Object.entries(value as Record<string, unknown>).map(([key, v]) => ({
    key,
    node: infer(v, key),
    optional: false,
  }))
  return { k: 'obj', name: pascal(name), fields }
}

/** Unify two nodes seen at the same position. Numbers widen to float; objects merge; arrays merge. */
export function mergeNodes(a: Node, b: Node): Node {
  if (a.k === 'any') return b
  if (b.k === 'any') return a
  const items: Node[] = flat(a)
  for (const n of flat(b)) {
    const i = items.findIndex((x) => sameKind(x, n))
    if (i >= 0) items[i] = mergeSingle(items[i], n)
    else items.push(n)
  }
  return items.length === 1 ? items[0] : { k: 'union', items }
}

function flat(n: Node): Node[] {
  return n.k === 'union' ? [...n.items] : [n]
}

function sameKind(a: Node, b: Node): boolean {
  const num = (x: Node) => x.k === 'int' || x.k === 'float'
  if (num(a) && num(b)) return true
  return a.k === b.k
}

function mergeSingle(a: Node, b: Node): Node {
  if (a.k === 'int' || a.k === 'float') return { k: a.k === 'float' || b.k === 'float' ? 'float' : 'int' }
  if (a.k === 'arr' && b.k === 'arr') return { k: 'arr', item: mergeNodes(a.item, b.item) }
  if (a.k === 'obj' && b.k === 'obj') {
    const fields: Field[] = a.fields.map((fa) => {
      const fb = b.fields.find((x) => x.key === fa.key)
      return fb
        ? { key: fa.key, node: mergeNodes(fa.node, fb.node), optional: fa.optional || fb.optional }
        : { key: fa.key, node: fa.node, optional: true }
    })
    for (const fb of b.fields) {
      if (!a.fields.some((x) => x.key === fb.key)) fields.push({ ...fb, optional: true })
    }
    return { k: 'obj', name: a.name, fields }
  }
  return a
}

/** Named object nodes in post-order (children first), each once, with unique type names. */
export function collectObjects(root: Node): { objs: Obj[]; names: Map<Obj, string> } {
  const seen = new Set<Obj>()
  const objs: Obj[] = []
  const walk = (n: Node) => {
    if (n.k === 'arr') walk(n.item)
    else if (n.k === 'union') n.items.forEach(walk)
    else if (n.k === 'obj') {
      if (seen.has(n)) return
      seen.add(n)
      n.fields.forEach((f) => walk(f.node))
      objs.push(n)
    }
  }
  walk(root)
  const names = new Map<Obj, string>()
  const used = new Set<string>()
  if (root.k === 'obj') { names.set(root, root.name); used.add(root.name) }
  for (const o of objs) {
    if (names.has(o)) continue
    const base = o.name || 'Item'
    let name = base
    for (let i = 2; used.has(name); i++) name = `${base}${i}`
    used.add(name)
    names.set(o, name)
  }
  return { objs, names }
}

export function emit(root: Node, lang: Lang, rootName = 'Root'): string {
  const { objs, names } = collectObjects(root)
  const rootLabel = root.k === 'obj' ? names.get(root)! : pascal(rootName)
  const body = objs.map((o) => EMIT[lang](o, names))
  const alias = root.k === 'obj' ? '' : ALIAS[lang](rootLabel, root, names)
  return [PREAMBLE[lang], ...body, alias].filter(Boolean).join('\n\n') + '\n'
}

// ---------- names ----------

export function pascal(s: string): string {
  const out = s.split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('')
  if (!out) return 'Item'
  return /^[0-9]/.test(out) ? `T${out}` : out
}

export function snake(s: string): string {
  const out = s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase()
  if (!out) return 'field'
  return /^[0-9]/.test(out) ? `f_${out}` : out
}

function camel(s: string): string {
  const p = pascal(s)
  return p.charAt(0).toLowerCase() + p.slice(1)
}

/** Naive singular for array item names: users -> user, categories -> category, status -> status. */
export function singular(s: string): string {
  if (/ies$/i.test(s)) return s.replace(/ies$/i, 'y')
  if (/ss$|us$|is$/i.test(s)) return s
  if (/s$/i.test(s) && s.length > 3) return s.slice(0, -1)
  return s
}

// ---------- TypeScript ----------

const TS_ID = /^[A-Za-z_$][\w$]*$/

function tsRef(n: Node, names: Map<Obj, string>): string {
  switch (n.k) {
    case 'str': return 'string'
    case 'int': case 'float': return 'number'
    case 'bool': return 'boolean'
    case 'null': return 'null'
    case 'any': return 'unknown'
    case 'obj': return names.get(n)!
    case 'arr': return `${n.item.k === 'union' ? `(${tsRef(n.item, names)})` : tsRef(n.item, names)}[]`
    case 'union': return n.items.map((x) => tsRef(x, names)).join(' | ')
  }
}

function emitTs(o: Obj, names: Map<Obj, string>): string {
  const lines = o.fields.map((f) => {
    const key = TS_ID.test(f.key) ? f.key : JSON.stringify(f.key)
    return `  ${key}${f.optional ? '?' : ''}: ${tsRef(f.node, names)};`
  })
  return `export interface ${names.get(o)} {\n${lines.join('\n')}\n}`.replace('{\n\n}', '{}')
}

// ---------- Zod ----------

function zodRef(n: Node, names: Map<Obj, string>): string {
  switch (n.k) {
    case 'str': return 'z.string()'
    case 'int': return 'z.number().int()'
    case 'float': return 'z.number()'
    case 'bool': return 'z.boolean()'
    case 'null': return 'z.null()'
    case 'any': return 'z.unknown()'
    case 'obj': return `${names.get(n)}Schema`
    case 'arr': return `z.array(${zodRef(n.item, names)})`
    case 'union': {
      const hasNull = n.items.some((x) => x.k === 'null')
      const parts = n.items.filter((x) => x.k !== 'null').map((x) => zodRef(x, names))
      if (parts.length === 0) return 'z.null()'
      const base = parts.length === 1 ? parts[0] : `z.union([${parts.join(', ')}])`
      return hasNull ? `${base}.nullable()` : base
    }
  }
}

function emitZod(o: Obj, names: Map<Obj, string>): string {
  const name = names.get(o)!
  const lines = o.fields.map((f) => {
    const key = TS_ID.test(f.key) ? f.key : JSON.stringify(f.key)
    return `  ${key}: ${zodRef(f.node, names)}${f.optional ? '.optional()' : ''},`
  })
  return `export const ${name}Schema = z.object({\n${lines.join('\n')}\n})\nexport type ${name} = z.infer<typeof ${name}Schema>`
}

// ---------- Go ----------

function goRef(n: Node, names: Map<Obj, string>): string {
  switch (n.k) {
    case 'str': return 'string'
    case 'int': return 'int64'
    case 'float': return 'float64'
    case 'bool': return 'bool'
    case 'null': case 'any': return 'any'
    case 'obj': return names.get(n)!
    case 'arr': return `[]${goRef(n.item, names)}`
    case 'union': {
      const nonNull = n.items.filter((x) => x.k !== 'null')
      if (nonNull.length === 0) return 'any'
      if (nonNull.length > 1) return 'any'
      const hasNull = nonNull.length !== n.items.length
      const inner = nonNull[0]
      return hasNull && inner.k !== 'arr' ? `*${goRef(inner, names)}` : goRef(inner, names)
    }
  }
}

const GO_IDS: Record<string, string> = { id: 'ID', url: 'URL', api: 'API', http: 'HTTP', json: 'JSON', uuid: 'UUID' }

function emitGo(o: Obj, names: Map<Obj, string>): string {
  const lines = o.fields.map((f) => {
    const field = GO_IDS[f.key.toLowerCase()] ?? (pascal(f.key).replace(/Id$/, 'ID').replace(/Id(?=[A-Z])/g, 'ID') || 'Field')
    const typ = goRef(f.node, names)
    const ptr = f.optional && f.node.k !== 'arr' && !typ.startsWith('*') && typ !== 'any' ? '*' : ''
    const omit = f.optional ? ',omitempty' : ''
    return `\t${field} ${ptr}${typ} \`json:"${f.key}${omit}"\``
  })
  return `type ${names.get(o)} struct {\n${lines.join('\n')}\n}`.replace('{\n\n}', '{}')
}

// ---------- Rust ----------

const RUST_KW = new Set(['type', 'match', 'ref', 'loop', 'fn', 'struct', 'enum', 'impl', 'let', 'mod', 'use', 'where', 'move', 'in', 'do', 'async', 'await', 'dyn', 'try', 'mut', 'const', 'static', 'trait', 'true', 'false', 'return', 'break', 'continue', 'else', 'if', 'for', 'while', 'as', 'extern', 'pub', 'unsafe', 'yield', 'macro', 'box', 'virtual', 'abstract', 'final', 'override', 'priv', 'typeof', 'unsized', 'gen'])
const RUST_NO_RAW = new Set(['self', 'super', 'crate', 'Self'])

function rustRef(n: Node, names: Map<Obj, string>): string {
  switch (n.k) {
    case 'str': return 'String'
    case 'int': return 'i64'
    case 'float': return 'f64'
    case 'bool': return 'bool'
    case 'null': case 'any': return 'serde_json::Value'
    case 'obj': return names.get(n)!
    case 'arr': return `Vec<${rustRef(n.item, names)}>`
    case 'union': {
      const nonNull = n.items.filter((x) => x.k !== 'null')
      if (nonNull.length !== 1) return 'serde_json::Value'
      const inner = rustRef(nonNull[0], names)
      return nonNull.length !== n.items.length ? `Option<${inner}>` : inner
    }
  }
}

function rustField(key: string): string {
  const s = snake(key)
  if (RUST_NO_RAW.has(s)) return `${s}_`
  return RUST_KW.has(s) ? `r#${s}` : s
}

function emitRust(o: Obj, names: Map<Obj, string>): string {
  const lines = o.fields.map((f) => {
    let typ = rustRef(f.node, names)
    const isOpt = typ.startsWith('Option<')
    if (f.optional && !isOpt) typ = `Option<${typ}>`
    const optional = f.optional || isOpt
    const attrs: string[] = []
    const name = rustField(f.key)
    const plain = name.replace(/^r#/, '')
    if (plain !== f.key) attrs.push(`    #[serde(rename = ${JSON.stringify(f.key)})]`)
    if (optional) attrs.push('    #[serde(default, skip_serializing_if = "Option::is_none")]')
    return [...attrs, `    pub ${name}: ${typ},`].join('\n')
  })
  return `#[derive(Debug, Clone, Serialize, Deserialize)]\npub struct ${names.get(o)} {\n${lines.join('\n')}\n}`.replace('{\n\n}', '{}')
}

// ---------- Python ----------

const PY_KW = new Set(['False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield'])

function pyRef(n: Node, names: Map<Obj, string>): string {
  switch (n.k) {
    case 'str': return 'str'
    case 'int': return 'int'
    case 'float': return 'float'
    case 'bool': return 'bool'
    case 'null': return 'None'
    case 'any': return 'Any'
    case 'obj': return names.get(n)!
    case 'arr': return `list[${pyRef(n.item, names)}]`
    case 'union': {
      const nonNull = n.items.filter((x) => x.k !== 'null')
      const hasNull = nonNull.length !== n.items.length
      const parts = nonNull.map((x) => pyRef(x, names))
      const base = parts.length === 1 ? parts[0] : parts.length === 0 ? 'None' : `Union[${parts.join(', ')}]`
      return hasNull && parts.length ? `Optional[${base}]` : base
    }
  }
}

function emitPy(o: Obj, names: Map<Obj, string>): string {
  // Dataclasses need required fields before defaulted ones.
  const ordered = [...o.fields.filter((f) => !f.optional), ...o.fields.filter((f) => f.optional)]
  const lines = ordered.map((f) => {
    let name = snake(f.key)
    if (PY_KW.has(name)) name = `${name}_`
    const typ = pyRef(f.node, names)
    const typed = f.optional ? `Optional[${typ}]` : typ
    const dflt = f.optional ? ' = None' : ''
    const note = name !== f.key ? `  # json key: ${JSON.stringify(f.key)}` : ''
    return `    ${name}: ${typed}${dflt}${note}`
  })
  return `@dataclass\nclass ${names.get(o)}:\n${lines.length ? lines.join('\n') : '    pass'}`
}

// ---------- Kotlin ----------

const KT_KW = new Set(['as', 'break', 'class', 'continue', 'do', 'else', 'false', 'for', 'fun', 'if', 'in', 'interface', 'is', 'null', 'object', 'package', 'return', 'super', 'this', 'throw', 'true', 'try', 'typealias', 'typeof', 'val', 'var', 'when', 'while'])

function ktRef(n: Node, names: Map<Obj, string>): string {
  switch (n.k) {
    case 'str': return 'String'
    case 'int': return 'Long'
    case 'float': return 'Double'
    case 'bool': return 'Boolean'
    case 'null': return 'Any?'
    case 'any': return 'Any'
    case 'obj': return names.get(n)!
    case 'arr': return `List<${ktRef(n.item, names)}>`
    case 'union': {
      const nonNull = n.items.filter((x) => x.k !== 'null')
      if (nonNull.length !== 1) return nonNull.length === 0 ? 'Any?' : 'Any'
      const inner = ktRef(nonNull[0], names)
      return nonNull.length !== n.items.length ? `${inner}?` : inner
    }
  }
}

function emitKt(o: Obj, names: Map<Obj, string>): string {
  if (o.fields.length === 0) return `class ${names.get(o)}`
  const lines = o.fields.map((f) => {
    const bare = camel(f.key) || 'field'
    const name = KT_KW.has(bare) ? `\`${bare}\`` : bare
    let typ = ktRef(f.node, names)
    const nullable = typ.endsWith('?')
    if (f.optional && !nullable) typ = `${typ}?`
    const dflt = f.optional ? ' = null' : ''
    const ann = bare !== f.key ? `@SerialName(${JSON.stringify(f.key)}) ` : ''
    return `    ${ann}val ${name}: ${typ}${dflt},`
  })
  return `data class ${names.get(o)}(\n${lines.join('\n')}\n)`
}

// ---------- per-language wiring ----------

const PREAMBLE: Record<Lang, string> = {
  ts: '',
  zod: "import { z } from 'zod'",
  go: '// Go structs. Put in one file, package models.',
  rust: '// Rust serde structs. Needs serde (derive) and serde_json in Cargo.toml.\nuse serde::{Deserialize, Serialize};',
  python: 'from dataclasses import dataclass\nfrom typing import Any, Optional, Union',
  kotlin: '// Kotlin data classes. @SerialName needs kotlinx.serialization.',
}

const EMIT: Record<Lang, (o: Obj, names: Map<Obj, string>) => string> = {
  ts: emitTs,
  zod: emitZod,
  go: emitGo,
  rust: emitRust,
  python: emitPy,
  kotlin: emitKt,
}

const ALIAS: Record<Lang, (name: string, root: Node, names: Map<Obj, string>) => string> = {
  ts: (name, r, n) => `export type ${name} = ${tsRef(r, n)}`,
  zod: (name, r, n) => `export const ${name}Schema = ${zodRef(r, n)}\nexport type ${name} = z.infer<typeof ${name}Schema>`,
  go: (name, r, n) => `type ${name} ${goRef(r, n)}`,
  rust: (name, r, n) => `pub type ${name} = ${rustRef(r, n)};`,
  python: (name, r, n) => `${name} = ${pyRef(r, n)}`,
  kotlin: (name, r, n) => `typealias ${name} = ${ktRef(r, n)}`,
}

export const LANGS: { id: Lang; label: string }[] = [
  { id: 'ts', label: 'TypeScript' },
  { id: 'zod', label: 'Zod' },
  { id: 'go', label: 'Go' },
  { id: 'rust', label: 'Rust (serde)' },
  { id: 'python', label: 'Python' },
  { id: 'kotlin', label: 'Kotlin' },
]

/** Parse text and return the IR, or throw a readable message. */
export function parseSample(text: string): unknown {
  if (!text.trim()) throw new Error('Paste a JSON sample first.')
  try {
    return JSON.parse(text)
  } catch (e) {
    throw new Error(`Not valid JSON: ${(e as Error).message}`)
  }
}
