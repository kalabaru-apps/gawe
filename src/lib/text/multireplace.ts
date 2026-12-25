export interface Rule {
  find: string
  replace: string
  regex: boolean
  caseSensitive: boolean
  wholeWord: boolean
  enabled: boolean
}

export const MAX_INPUT = 1_000_000
export const MAX_PATTERN = 200
export const MAX_CHANGES = 50

export const newRule = (p: Partial<Rule> = {}): Rule => ({ find: '', replace: '', regex: false, caseSensitive: false, wholeWord: false, enabled: true, ...p })

export interface Change { rule: number; index: number; before: string; after: string; context: string }
export interface RuleResult { count: number; error?: string }
export interface ApplyResult { output: string; results: RuleResult[]; changes: Change[]; error?: string }

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// Nested quantifier such as (a+)+ or (a*)* is the classic catastrophic shape.
const NESTED = /\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)[+*{]/

export function compile(rule: Rule): RegExp | string {
  if (rule.find.length > MAX_PATTERN) return `Pattern longer than ${MAX_PATTERN} characters`
  if (rule.regex && NESTED.test(rule.find)) return 'Pattern has nested repeats (like (a+)+) that can hang the page'
  const src = rule.regex ? rule.find : escapeRe(rule.find)
  const body = rule.wholeWord ? `(?<![\\p{L}\\p{N}_])(?:${src})(?![\\p{L}\\p{N}_])` : src
  const ci = rule.caseSensitive ? '' : 'i'
  try {
    return new RegExp(body, `gm${ci}u`)
  } catch (e) {
    if (!rule.wholeWord) {
      try { return new RegExp(body, `gm${ci}`) } catch { /* fall through */ }
    }
    return (e as Error).message.replace(/^Invalid regular expression: /, 'Invalid pattern: ')
  }
}

/** Expand $1, $&, $$, $<name> in a replacement. */
export function expand(tpl: string, m: RegExpMatchArray): string {
  return tpl.replace(/\$(\$|&|\d{1,2}|<[^>]+>)/g, (all, k: string) => {
    if (k === '$') return '$'
    if (k === '&') return m[0]
    if (k[0] === '<') return m.groups?.[k.slice(1, -1)] ?? ''
    const n = Number(k)
    return n >= 1 && n < m.length ? (m[n] ?? '') : all
  })
}

const flat = (s: string) => s.replace(/\n/g, ' ')
const snip = (t: string, i: number, len: number) =>
  (i > 20 ? '\u2026' : '') + flat(t.slice(Math.max(0, i - 20), i)) + '[' + flat(t.slice(i, i + len)) + ']' + flat(t.slice(i + len, i + len + 20))

export function applyRules(text: string, rules: Rule[], maxChanges = MAX_CHANGES): ApplyResult {
  if (text.length > MAX_INPUT) {
    return { output: text, results: rules.map(() => ({ count: 0 })), changes: [], error: `Input is over ${MAX_INPUT.toLocaleString('en-US')} characters` }
  }
  // $ must match before CRLF: work on \n text, restore the original line-ending style after
  const crlf = text.includes('\r\n')
  const style = crlf && !/(^|[^\r])\n/.test(text) ? '\r\n' : '\n'
  let cur = crlf ? text.replace(/\r\n/g, '\n') : text
  const results: RuleResult[] = []
  const changes: Change[] = []
  rules.forEach((r, ri) => {
    if (!r.enabled || !r.find) { results.push({ count: 0 }); return }
    const re = compile(r)
    if (typeof re === 'string') { results.push({ count: 0, error: re }); return }
    let out = ''
    let last = 0
    let count = 0
    for (const m of cur.matchAll(re)) {
      const idx = m.index ?? 0
      // Literal find: replacement is literal text. Regex find: $1, $& etc. expand.
      const rep = r.regex ? expand(r.replace, m) : r.replace
      out += cur.slice(last, idx) + rep
      last = idx + m[0].length
      count++
      if (changes.length < maxChanges) changes.push({ rule: ri, index: idx, before: m[0], after: rep, context: snip(cur, idx, m[0].length) })
    }
    out += cur.slice(last)
    cur = out
    results.push({ count })
  })
  return { output: style === '\r\n' ? cur.replace(/\n/g, '\r\n') : cur, results, changes }
}

export function serializeRules(rules: Rule[]): string {
  return JSON.stringify({ app: 'gawe-multi-replace', version: 1, rules }, null, 2)
}

export function parseRules(json: string): { rules: Rule[]; error?: string } {
  try {
    const d = JSON.parse(json)
    const arr = Array.isArray(d) ? d : d?.rules
    if (!Array.isArray(arr)) return { rules: [], error: 'No rules array found' }
    return {
      rules: arr.map((x) => newRule({
        find: String(x?.find ?? ''), replace: String(x?.replace ?? ''),
        regex: !!x?.regex, caseSensitive: !!x?.caseSensitive, wholeWord: !!x?.wholeWord, enabled: x?.enabled !== false,
      })),
    }
  } catch {
    return { rules: [], error: 'Not valid JSON' }
  }
}
