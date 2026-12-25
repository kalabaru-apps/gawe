/** package.json static audit and a small semver range engine (no network, no packages). Pure. */

// ---------------------------------------------------------------- semver

export interface Ver { major: number; minor: number; patch: number; pre: (string | number)[] }
const VER = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/

export function parseVer(s: string): Ver | null {
  const m = VER.exec(s.trim())
  if (!m) return null
  return { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ? m[4].split('.').map((x) => (/^\d+$/.test(x) ? Number(x) : x)) : [] }
}

export function cmpVer(a: Ver, b: Ver): number {
  for (const k of ['major', 'minor', 'patch'] as const) if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1
  if (!a.pre.length && !b.pre.length) return 0
  if (!a.pre.length) return 1
  if (!b.pre.length) return -1
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    const x = a.pre[i], y = b.pre[i]
    if (x === undefined) return -1
    if (y === undefined) return 1
    if (x === y) continue
    if (typeof x === 'number' && typeof y === 'number') return x < y ? -1 : 1
    if (typeof x === 'number') return -1
    if (typeof y === 'number') return 1
    return x < y ? -1 : 1
  }
  return 0
}

type Op = '>' | '>=' | '<' | '<=' | '='
interface Comp { op: Op; v: Ver }
const V = (major: number, minor: number, patch: number, zeroPre = false): Ver => ({ major, minor, patch, pre: zeroPre ? [0] : [] })

interface Partial_ { major: number | null; minor: number | null; patch: number | null; pre: (string | number)[] }
const isX = (s: string | undefined) => s === undefined || s === '' || s === 'x' || s === 'X' || s === '*'

function parsePartial(s: string): Partial_ | null {
  const m = /^v?(\d+|[xX*])(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(s.trim())
  if (!m) return null
  const n = (x: string | undefined) => (isX(x) ? null : Number(x))
  const major = n(m[1]), minor = major === null ? null : n(m[2]), patch = minor === null ? null : n(m[3])
  return { major, minor, patch, pre: m[4] && patch !== null ? m[4].split('.').map((x) => (/^\d+$/.test(x) ? Number(x) : x)) : [] }
}

const lower = (p: Partial_): Ver => ({ major: p.major ?? 0, minor: p.minor ?? 0, patch: p.patch ?? 0, pre: p.pre })
/** Exclusive upper bound that covers every version matching the partial. */
function upper(p: Partial_): Ver | null {
  if (p.major === null) return null
  if (p.minor === null) return V(p.major + 1, 0, 0, true)
  if (p.patch === null) return V(p.major, p.minor + 1, 0, true)
  return null
}

function desugar(token: string): Comp[] | null {
  const m = /^(\^|~>?|>=|<=|>|<|=)?\s*(.*)$/.exec(token)!
  const op = m[1] ?? ''
  const p = parsePartial(m[2])
  if (!p) return null
  const lo = lower(p)
  const out: Comp[] = []
  if (p.major === null) {
    if (op === '<' || op === '>') return [{ op: '<', v: V(0, 0, 0, true) }] // < * and > * match nothing
    return [{ op: '>=', v: V(0, 0, 0) }]
  }
  switch (op) {
    case '^': {
      out.push({ op: '>=', v: lo })
      let hi: Ver
      if (p.major > 0 || p.minor === null) hi = V(p.major + 1, 0, 0, true)
      else if (p.minor > 0 || p.patch === null) hi = V(0, p.minor + 1, 0, true)
      else hi = V(0, 0, p.patch + 1, true)
      out.push({ op: '<', v: hi })
      return out
    }
    case '~': case '~>': {
      out.push({ op: '>=', v: lo })
      out.push({ op: '<', v: p.minor === null ? V(p.major + 1, 0, 0, true) : V(p.major, p.minor + 1, 0, true) })
      return out
    }
    case '>=': return [{ op: '>=', v: lo }]
    case '>': { const u = upper(p); return u ? [{ op: '>=', v: V(u.major, u.minor, u.patch) }] : [{ op: '>', v: lo }] }
    case '<': return [{ op: '<', v: upper(p) ? lo.pre.length ? lo : { ...lo, pre: [0] } : lo }]
    case '<=': { const u = upper(p); return u ? [{ op: '<', v: u }] : [{ op: '<=', v: lo }] }
    default: {
      const u = upper(p)
      if (!u) return [{ op: '=', v: lo }]
      return [{ op: '>=', v: lo }, { op: '<', v: u }]
    }
  }
}

function parseSet(s: string): Comp[] | null {
  s = s.trim()
  const h = /^(\S+)\s+-\s+(\S+)$/.exec(s)
  if (h) {
    const a = parsePartial(h[1]), b = parsePartial(h[2])
    if (!a || !b) return null
    const out: Comp[] = [{ op: '>=', v: lower(a) }]
    const u = upper(b)
    out.push(u ? { op: '<', v: u } : { op: '<=', v: lower(b) })
    return out
  }
  if (s === '') return [{ op: '>=', v: V(0, 0, 0) }]
  // glue "op version" pairs written with a space: ">= 1.2.3"
  const toks = s.replace(/(\^|~>?|>=|<=|>|<|=)\s+/g, '$1').split(/\s+/)
  const out: Comp[] = []
  for (const t of toks) {
    const d = desugar(t)
    if (!d) return null
    out.push(...d)
  }
  return out
}

function test(c: Comp, v: Ver): boolean {
  const r = cmpVer(v, c.v)
  return c.op === '>' ? r > 0 : c.op === '>=' ? r >= 0 : c.op === '<' ? r < 0 : c.op === '<=' ? r <= 0 : r === 0
}

/** null when the range or version cannot be parsed. Pre-release versions match only a set that names the same major.minor.patch with a pre-release. */
export function satisfies(version: string, range: string): boolean | null {
  const v = parseVer(version)
  if (!v) return null
  const sets = range.split('||').map(parseSet)
  if (sets.some((s) => s === null)) return null
  return (sets as Comp[][]).some((set) => {
    if (!set.every((c) => test(c, v))) return false
    if (v.pre.length) return set.some((c) => c.v.pre.length && c.v.major === v.major && c.v.minor === v.minor && c.v.patch === v.patch)
    return true
  })
}

export function validRange(range: string): boolean { return range.split('||').every((s) => parseSet(s) !== null) }

/** Plain-words explanation of the lowest and highest version a simple range allows. */
export function explainRange(range: string): string[] {
  const out: string[] = []
  const sets = range.split('||').map((s) => ({ raw: s.trim(), set: parseSet(s) }))
  for (const { raw, set } of sets) {
    if (!set) { out.push(`"${raw}" is not a valid range`); continue }
    const parts = set.map((c) => {
      const s = `${c.v.major}.${c.v.minor}.${c.v.patch}${c.v.pre.length ? '-' + (c.v.pre.join('.') === '0' ? '0' : c.v.pre.join('.')) : ''}`
      return `${c.op} ${s}`
    })
    out.push(`"${raw || '*'}" means ${parts.join(' and ')}`)
  }
  return out
}

// ---------------------------------------------------------------- range kinds

export type RangeKind = 'exact' | 'caret' | 'tilde' | 'star' | 'latest' | 'git' | 'file' | 'url' | 'alias' | 'comparator'
export function classifyRange(r: string): RangeKind {
  const s = r.trim()
  if (s === '' || s === '*' || s === 'x' || s === 'X') return 'star'
  if (/^(latest|next|beta|alpha|canary|rc|dev|stable)$/i.test(s)) return 'latest'
  if (/^(git\+|git:|github:|gitlab:|bitbucket:|gist:)/.test(s) || /^[\w.-]+\/[\w.-]+(#.*)?$/.test(s) && !/^\d/.test(s)) return 'git'
  if (/^(file:|link:|workspace:|portal:|\.{1,2}\/|\/|~\/)/.test(s)) return 'file'
  if (/^https?:\/\//.test(s)) return 'url'
  if (s.startsWith('npm:')) return 'alias'
  if (s.startsWith('^')) return 'caret'
  if (s.startsWith('~')) return 'tilde'
  if (parseVer(s)) return 'exact'
  return 'comparator'
}

// ---------------------------------------------------------------- licence

export const SPDX_COMMON = ['MIT', 'ISC', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'GPL-2.0-only', 'GPL-2.0-or-later', 'GPL-3.0-only', 'GPL-3.0-or-later', 'LGPL-2.1-only', 'LGPL-2.1-or-later', 'LGPL-3.0-only', 'LGPL-3.0-or-later', 'AGPL-3.0-only', 'AGPL-3.0-or-later', 'MPL-2.0', 'EPL-2.0', 'Unlicense', 'CC0-1.0', 'CC-BY-4.0', 'Zlib', 'BSL-1.0']
const SPDX_DEPRECATED: Record<string, string> = { 'GPL-2.0': 'GPL-2.0-only', 'GPL-3.0': 'GPL-3.0-only', 'LGPL-2.1': 'LGPL-2.1-only', 'LGPL-3.0': 'LGPL-3.0-only', 'AGPL-3.0': 'AGPL-3.0-only', 'GPL-2.0+': 'GPL-2.0-or-later', 'GPL-3.0+': 'GPL-3.0-or-later' }

export interface LicenceCheck { ok: boolean; unknown: string[]; deprecated: { id: string; use: string }[]; note?: string }
export function checkLicence(expr: string): LicenceCheck {
  const e = expr.trim()
  if (e === 'UNLICENSED') return { ok: true, unknown: [], deprecated: [], note: 'UNLICENSED: no one may use it unless you grant rights (normal for private packages)' }
  if (/^SEE LICENSE IN /i.test(e)) return { ok: true, unknown: [], deprecated: [], note: 'Custom licence file; SPDX tools cannot read it' }
  const ids = e.replace(/[()]/g, ' ').split(/\s+(?:AND|OR|WITH)\s+|\s+/i).map((x) => x.trim()).filter((x) => x && !/^(AND|OR|WITH)$/i.test(x))
  const unknown: string[] = [], deprecated: { id: string; use: string }[] = []
  for (const id of ids) {
    if (SPDX_DEPRECATED[id]) deprecated.push({ id, use: SPDX_DEPRECATED[id] })
    else {
      const bare = id.replace(/\+$/, '')
      if (!SPDX_COMMON.includes(id) && !SPDX_COMMON.includes(bare)) unknown.push(id)
    }
  }
  const tk = e.replace(/[()]/g, ' ').split(/\s+/).filter(Boolean)
  const isOp = (t: string) => /^(AND|OR|WITH)$/i.test(t)
  if (tk.length && (isOp(tk[0]) || isOp(tk[tk.length - 1]) || tk.some((t, i) => i > 0 && isOp(t) && isOp(tk[i - 1])))) unknown.push('(incomplete expression)')
  return { ok: !!e && !unknown.length && !deprecated.length, unknown, deprecated, note: unknown.length ? 'Not in the short list of common ids here; it may still be a valid SPDX id' : undefined }
}

// ---------------------------------------------------------------- audit

export type Level = 'error' | 'warn' | 'info'
export interface AuditIssue { level: Level; code: string; message: string }
export const DEP_SECTIONS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'] as const
const LIFECYCLE = new Set(['preinstall', 'install', 'postinstall', 'prepare', 'prepublish', 'prepublishOnly', 'preuninstall', 'postuninstall'])

const SUSPECT: { re: RegExp; why: string }[] = [
  { re: /\b(curl|wget)\b[^|;&]*\|\s*(sudo\s+)?(ba|z|da)?sh\b/i, why: 'downloads and pipes straight into a shell' },
  { re: /\b(curl|wget)\b[^|;&]*\|\s*(node|python3?|perl|ruby)\b/i, why: 'downloads and pipes into an interpreter' },
  { re: /\brm\s+-[a-z]*r[a-z]*f?[a-z]*\s+(\/(\s|$)|~|\$HOME|\/\*|\*)/i, why: 'recursive delete of a root, home or wildcard path' },
  { re: /\brm\s+-rf\b/i, why: 'rm -rf (check the path is what you expect)' },
  { re: /\bbase64\s+(-d|--decode)\b.*\|\s*(ba|z)?sh\b/i, why: 'decodes base64 into a shell' },
  { re: /\beval\b/i, why: 'uses eval' },
  { re: /\b(powershell|pwsh)\b.*-(enc|encodedcommand)\b/i, why: 'runs an encoded PowerShell command' },
  { re: /\bsudo\b/i, why: 'uses sudo' },
  { re: /\bchmod\s+(-R\s+)?7{3}\b/i, why: 'chmod 777' },
  { re: /\b(nc|ncat|netcat)\b.*\s-e\b/i, why: 'netcat with -e (remote shell pattern)' },
]

export interface Audit {
  counts: Record<string, number>
  kinds: Record<RangeKind, number>
  issues: AuditIssue[]
  duplicates: { name: string; sections: string[] }[]
  licence?: LicenceCheck
}

export function parsePackage(text: string): { pkg?: Record<string, any>; error?: string } { // eslint-disable-line @typescript-eslint/no-explicit-any
  try {
    const j = JSON.parse(text)
    if (!j || typeof j !== 'object' || Array.isArray(j)) return { error: 'package.json must be a JSON object.' }
    return { pkg: j }
  } catch (e) { return { error: 'Not valid JSON: ' + (e instanceof Error ? e.message : '') } }
}

export function auditPackage(pkg: Record<string, any>): Audit { // eslint-disable-line @typescript-eslint/no-explicit-any
  const issues: AuditIssue[] = []
  const add = (level: Level, code: string, message: string) => issues.push({ level, code, message })
  const counts: Record<string, number> = {}
  const kinds: Record<RangeKind, number> = { exact: 0, caret: 0, tilde: 0, star: 0, latest: 0, git: 0, file: 0, url: 0, alias: 0, comparator: 0 }
  const seen = new Map<string, string[]>()
  for (const sec of DEP_SECTIONS) {
    const d = pkg[sec]
    if (d === undefined) { counts[sec] = 0; continue }
    if (!d || typeof d !== 'object' || Array.isArray(d)) { add('error', 'section-type', `${sec} must be an object of name: range`); counts[sec] = 0; continue }
    counts[sec] = Object.keys(d).length
    for (const [name, range] of Object.entries(d)) {
      const r = String(range)
      const k = classifyRange(r)
      kinds[k]++
      if (!seen.has(name)) seen.set(name, [])
      seen.get(name)!.push(sec)
      if (sec !== 'peerDependencies') {
        if (k === 'star') add('warn', 'unpinned', `${sec}.${name} is "${r}": any version, including breaking ones`)
        else if (k === 'latest') add('warn', 'unpinned', `${sec}.${name} is "${r}": a moving tag, builds are not reproducible`)
        else if (k === 'comparator' && /^>=?\s*[\d.]+\s*$/.test(r)) add('warn', 'open-range', `${sec}.${name} is "${r}": no upper bound`)
        else if (k === 'comparator' && !validRange(r)) add('error', 'bad-range', `${sec}.${name} has an unreadable range "${r}"`)
        if (k === 'git') add('info', 'git-dep', `${sec}.${name} comes from git ("${r}"): not from the registry`)
        if (k === 'url') add('info', 'url-dep', `${sec}.${name} comes from a URL: integrity depends on that server`)
        if (k === 'file') add('info', 'local-dep', `${sec}.${name} is a local path ("${r}"): breaks when published`)
      }
    }
  }
  const duplicates = [...seen].filter(([, s]) => s.length > 1).map(([name, sections]) => ({ name, sections }))
  for (const d of duplicates) add(d.sections.includes('dependencies') && d.sections.includes('devDependencies') ? 'warn' : 'info', 'duplicate', `${d.name} is listed in ${d.sections.join(' and ')}`)

  const scripts = pkg.scripts && typeof pkg.scripts === 'object' ? (pkg.scripts as Record<string, unknown>) : {}
  counts.scripts = Object.keys(scripts).length
  for (const [n, cmd] of Object.entries(scripts)) {
    const c = String(cmd)
    const life = LIFECYCLE.has(n)
    for (const s of SUSPECT) if (s.re.test(c)) {
      add(life ? 'error' : 'warn', 'script', `scripts.${n} ${s.why}${life ? ' and runs automatically on install or publish' : ''}`)
      break
    }
    if (life && (n === 'preinstall' || n === 'install' || n === 'postinstall')) add('info', 'lifecycle', `scripts.${n} runs when people install this package`)
  }

  const isPrivate = pkg.private === true
  const need: [string, string][] = [['license', 'warn'], ['engines', 'info'], ['repository', 'info'], ['description', 'info']]
  if (!isPrivate) { need.unshift(['name', 'error'], ['version', 'error']) }
  else { if (!pkg.name) add('info', 'missing', 'name is missing (optional for a private package)') }
  for (const [f, lvl] of need) if (pkg[f] === undefined || pkg[f] === '' ) add(lvl as Level, 'missing', `${f} is missing`)
  let licence: LicenceCheck | undefined
  if (pkg.license !== undefined) {
    if (typeof pkg.license !== 'string') add('warn', 'licence', 'license should be an SPDX string (the object form is deprecated)')
    else {
      licence = checkLicence(pkg.license)
      for (const d of licence.deprecated) add('warn', 'licence', `License id "${d.id}" is deprecated in SPDX; use "${d.use}"`)
      for (const u of licence.unknown) add('info', 'licence', `License id "${u}" is not in the common SPDX list used here`)
    }
  }
  if (pkg.version !== undefined && !parseVer(String(pkg.version))) add('error', 'version', `version "${pkg.version}" is not a valid semver`)
  if (pkg.engines?.node && !validRange(String(pkg.engines.node))) add('warn', 'engines', `engines.node "${pkg.engines.node}" is not a readable range`)
  return { counts, kinds, issues, duplicates, licence }
}
