// ICU MessageFormat: parser with error positions, formatter (plural, select, simple args), and i18n key comparison. Pure; no DOM.
// ponytail: subset of ICU. Supports simple {x}, {x, number|date|time[, style]}, select, plural (offset, =N, zero..many), selectordinal. No nested tags, no skeletons.

export type IcuNode =
  | { t: 'text'; v: string }
  | { t: 'hash' }
  | { t: 'arg'; name: string }
  | { t: 'fmt'; name: string; type: 'number' | 'date' | 'time'; style: string }
  | { t: 'select'; name: string; options: Record<string, IcuNode[]> }
  | { t: 'plural'; name: string; ordinal: boolean; offset: number; options: Record<string, IcuNode[]> }

export interface IcuError { pos: number; message: string }
export type IcuParse = { ok: true; ast: IcuNode[] } | { ok: false; errors: IcuError[] }

const CATEGORIES = ['zero', 'one', 'two', 'few', 'many', 'other']
const TYPES = ['number', 'date', 'time', 'select', 'plural', 'selectordinal']

class Fail extends Error {
  pos: number
  constructor(pos: number, msg: string) {
    super(msg)
    this.pos = pos
  }
}

export function parseIcu(src: string): IcuParse {
  let i = 0
  const ws = () => { while (i < src.length && /\s/.test(src[i])) i++ }
  const expect = (c: string, what: string) => {
    ws()
    if (src[i] !== c) throw new Fail(i, `Expected ${what} at position ${i + 1}.`)
    i++
  }

  function message(inPlural: boolean, openPos: number | null): IcuNode[] {
    const out: IcuNode[] = []
    let text = ''
    const flush = () => { if (text) { out.push({ t: 'text', v: text }); text = '' } }
    while (i < src.length) {
      const c = src[i]
      if (c === "'") {
        const nx = src[i + 1]
        if (nx === "'") { text += "'"; i += 2; continue }
        if (nx === '{' || nx === '}' || (inPlural && nx === '#')) {
          const end = src.indexOf("'", i + 1)
          const stop = end < 0 ? src.length : end
          text += src.slice(i + 1, stop)
          i = end < 0 ? src.length : end + 1
          continue
        }
        text += "'"; i++; continue
      }
      if (c === '}') {
        if (openPos === null) throw new Fail(i, `Unexpected "}" at position ${i + 1} with no matching "{".`)
        flush()
        return out
      }
      if (c === '{') {
        flush()
        out.push(argument())
        continue
      }
      if (c === '#' && inPlural) { flush(); out.push({ t: 'hash' }); i++; continue }
      text += c
      i++
    }
    if (openPos !== null) throw new Fail(openPos, `Unclosed "{" opened at position ${openPos + 1}.`)
    flush()
    return out
  }

  function argument(): IcuNode {
    const open = i
    try {
      return argumentBody(open)
    } catch (e) {
      // Running out of input inside an argument means it was never closed.
      if (e instanceof Fail && e.pos >= src.length) throw new Fail(open, `Unclosed "{" opened at position ${open + 1}.`)
      throw e
    }
  }

  function argumentBody(open: number): IcuNode {
    i++
    ws()
    const m = /^[A-Za-z_][\w.-]*/.exec(src.slice(i))
    if (!m) throw new Fail(i, `Missing argument name after "{" at position ${open + 1}.`)
    const name = m[0]
    i += name.length
    ws()
    if (src[i] === '}') { i++; return { t: 'arg', name } }
    expect(',', `"," or "}" after ${name}`)
    ws()
    const tm = /^[A-Za-z]+/.exec(src.slice(i))
    const type = tm ? tm[0] : ''
    if (!type || !TYPES.includes(type)) {
      throw new Fail(i, `Unknown argument type "${type || src[i] || ''}" for {${name}} at position ${i + 1}. Use number, date, time, select, plural or selectordinal.`)
    }
    i += type.length
    ws()
    if (type === 'number' || type === 'date' || type === 'time') {
      if (src[i] === '}') { i++; return { t: 'fmt', name, type, style: '' } }
      expect(',', `"," or "}" in {${name}, ${type}}`)
      const end = src.indexOf('}', i)
      if (end < 0) throw new Fail(open, `Unclosed "{" opened at position ${open + 1}.`)
      const style = src.slice(i, end).trim()
      i = end + 1
      return { t: 'fmt', name, type, style }
    }
    expect(',', `"," after ${type}`)
    ws()
    let offset = 0
    if (type === 'plural' || type === 'selectordinal') {
      const om = /^offset:\s*(\d+)\s*/.exec(src.slice(i))
      if (om) { offset = Number(om[1]); i += om[0].length }
    }
    const options: Record<string, IcuNode[]> = {}
    for (;;) {
      ws()
      if (i >= src.length) throw new Fail(open, `Unclosed "{" opened at position ${open + 1}.`)
      if (src[i] === '}') { i++; break }
      const sel = /^(=\d+|[^\s{}]+)/.exec(src.slice(i))
      if (!sel) throw new Fail(i, `Expected an option name in {${name}, ${type}} at position ${i + 1}.`)
      const key = sel[0]
      if (type !== 'select' && !key.startsWith('=') && !CATEGORIES.includes(key)) {
        throw new Fail(i, `"${key}" is not a plural category. Use =N, zero, one, two, few, many or other.`)
      }
      if (options[key]) throw new Fail(i, `Duplicate option "${key}" in {${name}, ${type}}.`)
      i += key.length
      ws()
      if (src[i] !== '{') throw new Fail(i, `Expected "{" after option "${key}" at position ${i + 1}.`)
      const bodyOpen = i
      i++
      options[key] = message(type !== 'select', bodyOpen)
      i++ // consume closing "}" of the option
    }
    if (!options.other) throw new Fail(open, `Missing "other" option in {${name}, ${type}} at position ${open + 1}.`)
    return type === 'select'
      ? { t: 'select', name, options }
      : { t: 'plural', name, ordinal: type === 'selectordinal', offset, options }
  }

  try {
    const ast = message(false, null)
    return { ok: true, ast }
  } catch (e) {
    if (e instanceof Fail) return { ok: false, errors: [{ pos: e.pos, message: e.message }] }
    throw e
  }
}

/** Format a parsed message. Plural uses Intl.PluralRules for the locale; =N matches exactly. */
export function formatIcu(ast: IcuNode[], values: Record<string, string | number>, locale = 'en', hash?: number): string {
  return ast.map((n) => {
    switch (n.t) {
      case 'text': return n.v
      case 'hash': return (hash ?? 0).toLocaleString(locale)
      case 'arg': return values[n.name] === undefined ? `{${n.name}}` : String(values[n.name])
      case 'fmt': {
        const raw = values[n.name]
        if (raw === undefined) return `{${n.name}}`
        if (n.type === 'number' && Number.isFinite(Number(raw))) return Number(raw).toLocaleString(locale)
        return String(raw)
      }
      case 'select': {
        const key = String(values[n.name] ?? '')
        return formatIcu(n.options[key] ?? n.options.other, values, locale, hash)
      }
      case 'plural': {
        const raw = Number(values[n.name])
        const exact = n.options[`=${raw}`]
        if (exact) return formatIcu(exact, values, locale, raw)
        const v = raw - n.offset
        const cat = new Intl.PluralRules(locale, { type: n.ordinal ? 'ordinal' : 'cardinal' }).select(v)
        return formatIcu(n.options[cat] ?? n.options.other, values, locale, v)
      }
    }
  }).join('')
}

// ---------- i18n key files ----------

/** Flatten nested JSON to dotted keys. Leaves become strings; arrays are kept as JSON text. */
export function flatten(obj: unknown, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) flatten(v, prefix ? `${prefix}.${k}` : k, out)
  } else {
    out[prefix] = typeof obj === 'string' ? obj : JSON.stringify(obj) ?? ''
  }
  return out
}

/** Rebuild nested JSON from dotted keys. */
export function unflatten(flat: Record<string, string>): Record<string, unknown> {
  const root: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(flat)) {
    const parts = key.split('.')
    let cur = root
    parts.slice(0, -1).forEach((p) => {
      if (typeof cur[p] !== 'object' || cur[p] === null) cur[p] = {}
      cur = cur[p] as Record<string, unknown>
    })
    cur[parts[parts.length - 1]] = value
  }
  return root
}

/** Compare locales against the union of keys. First locale is the reference for ordering. */
export function compareLocales(locales: { name: string; flat: Record<string, string> }[]) {
  const keys: string[] = []
  const seen = new Set<string>()
  for (const l of locales) for (const k of Object.keys(l.flat)) if (!seen.has(k)) { seen.add(k); keys.push(k) }
  const report = locales.map((l) => ({
    name: l.name,
    missing: keys.filter((k) => !(k in l.flat)),
    empty: Object.keys(l.flat).filter((k) => l.flat[k] === ''),
  }))
  return { keys, report }
}
