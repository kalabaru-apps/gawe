/** Conventional Commits parser, linter, composer, changelog and semver bump. Pure. */

export const TYPES = ['feat', 'fix', 'docs', 'style', 'refactor', 'perf', 'test', 'build', 'ci', 'chore', 'revert'] as const

export const SECTION_TITLE: Record<string, string> = {
  feat: 'Features', fix: 'Bug Fixes', perf: 'Performance Improvements', revert: 'Reverts', docs: 'Documentation',
  refactor: 'Code Refactoring', test: 'Tests', build: 'Build System', ci: 'Continuous Integration', style: 'Styles', chore: 'Chores',
}
const SECTION_ORDER = ['feat', 'fix', 'perf', 'revert', 'docs', 'refactor', 'test', 'build', 'ci', 'style', 'chore']

export interface Footer { token: string; value: string }
export interface Commit {
  raw: string
  valid: boolean
  type: string
  scope: string
  bang: boolean
  subject: string
  body: string
  footers: Footer[]
  breaking: boolean
  breakingNote: string
}

const HEADER = /^([A-Za-z]+)(?:\(([^)]*)\))?(!)?: ?(.*)$/
const FOOTER = /^(BREAKING[ -]CHANGE|[A-Za-z][A-Za-z-]*)(?:: | #)(.*)$/

export function parseCommit(raw: string): Commit {
  const text = raw.replace(/\r\n?/g, '\n').replace(/^\n+|\s+$/g, '')
  const lines = text.split('\n')
  const header = lines[0] ?? ''
  const m = HEADER.exec(header)
  const paras = lines.slice(1).join('\n').split(/\n{2,}/).map((p) => p.replace(/^\n+|\n+$/g, '')).filter((p) => p !== '')
  const footers: Footer[] = []
  // last paragraph is a footer block when its first line looks like a footer
  let bodyParas = paras
  if (paras.length) {
    const last = paras[paras.length - 1].split('\n')
    if (FOOTER.test(last[0])) {
      for (const l of last) {
        const fm = FOOTER.exec(l)
        if (fm) footers.push({ token: /^breaking[ -]change$/i.test(fm[1]) ? 'BREAKING CHANGE' : fm[1], value: fm[2] })
        else if (footers.length) footers[footers.length - 1].value += '\n' + l
      }
      bodyParas = paras.slice(0, -1)
    }
  }
  const bc = footers.find((f) => f.token === 'BREAKING CHANGE')
  const bang = !!m?.[3]
  return {
    raw: text,
    valid: !!m,
    type: m?.[1] ?? '',
    scope: m?.[2] ?? '',
    bang,
    subject: m ? m[4] : header,
    body: bodyParas.join('\n\n'),
    footers,
    breaking: bang || !!bc,
    breakingNote: bc?.value ?? '',
  }
}

export interface LintIssue { level: 'error' | 'warn'; rule: string; message: string }

const NOT_VERBS = new Set(['bypass', 'access', 'process', 'address', 'express', 'pass', 'miss', 'press', 'focus', 'bonus', 'status', 'always', 'nothing', 'something', 'string', 'bring', 'ring', 'swing', 'spring', 'thing', 'during', 'need', 'embed', 'speed', 'feed', 'proceed', 'succeed', 'exceed', 'seed', 'bundle'])

/** Heuristic only: flags a first word that looks like past tense (-ed), gerund (-ing) or third person (-s). */
export function looksNonImperative(subject: string): string | null {
  const w = (subject.trim().split(/\s+/)[0] ?? '').toLowerCase().replace(/[^a-z]/g, '')
  if (w.length < 4 || NOT_VERBS.has(w)) return null
  if (/(ed)$/.test(w)) return w
  if (/(ing)$/.test(w)) return w
  if (/s$/.test(w) && !/(ss|us|is)$/.test(w)) return w
  return null
}

export function lintCommit(raw: string, o: { types?: readonly string[]; maxHeader?: number; maxBodyLine?: number } = {}): LintIssue[] {
  const types = o.types ?? TYPES
  const maxHeader = o.maxHeader ?? 72
  const maxBody = o.maxBodyLine ?? 100
  const out: LintIssue[] = []
  const add = (level: LintIssue['level'], rule: string, message: string) => out.push({ level, rule, message })
  const c = parseCommit(raw)
  const lines = c.raw.split('\n')
  if (!c.raw) { add('error', 'empty', 'Message is empty'); return out }
  if (lines[0].length > maxHeader) add('error', 'header-max-length', `Header is ${lines[0].length} characters; keep it at ${maxHeader} or fewer`)
  if (!c.valid) {
    add('error', 'header-format', 'Header must look like type(scope): subject, with a colon and a space')
    return out
  }
  if (!types.includes(c.type)) add('error', 'type-enum', `Type "${c.type}" is not in: ${types.join(', ')}`)
  else if (c.type !== c.type.toLowerCase()) add('error', 'type-case', 'Type must be lowercase')
  if (types.includes(c.type.toLowerCase()) && c.type !== c.type.toLowerCase()) { /* reported above via enum */ }
  if (/^[^(]*\(\)/.test(lines[0])) add('error', 'scope-empty', 'Scope is empty: remove the parentheses or add a scope')
  else if (c.scope && c.scope !== c.scope.toLowerCase()) add('warn', 'scope-case', 'Scope is usually lowercase')
  if (!c.subject.trim()) add('error', 'subject-empty', 'Subject is empty')
  else {
    if (/[.]$/.test(c.subject.trim())) add('error', 'subject-full-stop', 'Subject should not end with a period')
    if (/^[A-Z]/.test(c.subject.trim())) add('warn', 'subject-case', 'Subject usually starts in lowercase')
    const bad = looksNonImperative(c.subject)
    if (bad) add('warn', 'subject-imperative', `"${bad}" may not be imperative mood (heuristic): write "add", not "added" or "adds"`)
  }
  if (lines.length > 1 && lines[1].trim() !== '') add('error', 'body-leading-blank', 'Leave one blank line between header and body')
  const over = lines.slice(1).filter((l) => l.length > maxBody).length
  if (over) add('warn', 'body-max-line-length', `${over} body line(s) longer than ${maxBody} characters`)
  if (c.footers.length && c.body === '' && lines.length > 1 && lines[1].trim() !== '') add('error', 'footer-leading-blank', 'Leave a blank line before the footer')
  if (c.bang && !c.footers.some((f) => f.token === 'BREAKING CHANGE')) add('warn', 'breaking-note', 'Marked "!" without a "BREAKING CHANGE:" footer explaining what breaks')
  if (/^breaking[ -]change:/im.test(c.raw) && !c.footers.some((f) => f.token === 'BREAKING CHANGE')) add('warn', 'footer-format', 'BREAKING CHANGE must be uppercase and in the footer block after a blank line')
  return out
}

/** Split pasted text into commit messages. */
export function splitLog(text: string): string[] {
  const t = text.replace(/\r\n?/g, '\n').trim()
  if (!t) return []
  if (/^---\s*$|^--- /m.test(t)) return t.split(/^---(?:[ \t].*)?$/m).map((s) => s.trim()).filter(Boolean)
  if (/^commit [0-9a-f]{7,40}/m.test(t)) {
    return t.split(/^commit [0-9a-f]{7,40}.*$/m).map((blk) => blk.split('\n')
      .filter((l) => !/^(Author|Date|Merge|AuthorDate|Commit|CommitDate):/.test(l))
      .map((l) => l.replace(/^ {4}/, '')).join('\n').trim()).filter(Boolean)
  }
  if (!/\n\s*\n/.test(t)) return t.split('\n').map((l) => l.trim()).filter(Boolean)
  const out: string[] = []
  for (const chunk of t.split(/\n\s*\n/)) {
    const cl = chunk.split('\n').map((l) => l.trim()).filter(Boolean)
    const knownHeader = (l: string) => { const x = HEADER.exec(l); return !!x && (TYPES as readonly string[]).includes(x[1].toLowerCase()) }
    if (cl.length > 1 && cl.every(knownHeader)) { out.push(...cl); continue }
    const first = chunk.split('\n')[0]
    const hm = HEADER.exec(first)
    const looksHeader = !!hm && ((TYPES as readonly string[]).includes(hm[1].toLowerCase()) || !!hm[2] || !!hm[3])
    if (looksHeader || !out.length) out.push(chunk.trim())
    else out[out.length - 1] += '\n\n' + chunk.trim()
  }
  return out
}

export interface ComposeIn { type: string; scope?: string; bang?: boolean; subject: string; body?: string; breakingNote?: string; footers?: string }
export function compose(i: ComposeIn): string {
  const scope = i.scope?.trim()
  let s = `${i.type}${scope ? `(${scope})` : ''}${i.bang ? '!' : ''}: ${i.subject.trim()}`
  if (i.body?.trim()) s += `\n\n${i.body.trim()}`
  const foot: string[] = []
  if (i.breakingNote?.trim()) foot.push(`BREAKING CHANGE: ${i.breakingNote.trim()}`)
  if (i.footers?.trim()) foot.push(i.footers.trim())
  if (foot.length) s += `\n\n${foot.join('\n')}`
  return s
}

export type Bump = 'major' | 'minor' | 'patch' | 'none'
export function bump(commits: Commit[]): Bump {
  const ok = commits.filter((c) => c.valid)
  if (ok.some((c) => c.breaking)) return 'major'
  if (ok.some((c) => c.type === 'feat')) return 'minor'
  if (ok.some((c) => c.type === 'fix' || c.type === 'perf')) return 'patch'
  return 'none'
}

export function bumpVersion(v: string, b: Bump): string | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v.trim())
  if (!m || b === 'none') return null
  const [a, mi, p] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const next = b === 'major' ? [a + 1, 0, 0] : b === 'minor' ? [a, mi + 1, 0] : [a, mi, p + 1]
  return (v.trim().startsWith('v') ? 'v' : '') + next.join('.')
}

export function changelog(commits: Commit[], o: { title?: string } = {}): string {
  const ok = commits.filter((c) => c.valid)
  const lines: string[] = []
  if (o.title) lines.push(`## ${o.title}`, '')
  const entry = (c: Commit) => `- ${c.scope ? `**${c.scope}:** ` : ''}${c.subject.trim()}`
  const breaking = ok.filter((c) => c.breaking)
  if (breaking.length) {
    lines.push('### BREAKING CHANGES', '')
    for (const c of breaking) lines.push(`- ${c.scope ? `**${c.scope}:** ` : ''}${(c.breakingNote || c.subject).split('\n')[0].trim()}`)
    lines.push('')
  }
  const types = [...SECTION_ORDER, ...Array.from(new Set(ok.map((c) => c.type))).filter((t) => !SECTION_ORDER.includes(t))]
  for (const t of types) {
    const group = ok.filter((c) => c.type === t)
    if (!group.length) continue
    lines.push(`### ${SECTION_TITLE[t] ?? 'Other'}`, '')
    for (const c of group) lines.push(entry(c))
    lines.push('')
  }
  return lines.join('\n').trimEnd() + '\n'
}
