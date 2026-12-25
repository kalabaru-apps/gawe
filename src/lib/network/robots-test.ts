// Robots.txt rule matcher following RFC 9309 (longest match wins, Allow wins a tie).
// Pure logic: no fetch, no DOM.

export type RuleType = 'allow' | 'disallow'

export interface Rule {
  type: RuleType
  path: string
  line: number
}

export interface Group {
  agents: string[]
  rules: Rule[]
  crawlDelay?: number
  line: number
}

export interface ParsedRobots {
  groups: Group[]
  sitemaps: string[]
  unknown: { line: number; text: string }[]
}

export interface MatchedRule extends Rule {
  length: number
  decisive: boolean
}

export interface TestResult {
  allowed: boolean
  path: string
  agent: string
  groupAgents: string[]
  matched: MatchedRule[]
  crawlDelay?: number
  crawlDelayIgnored: boolean
  reason: string
}

export function parseRobots(text: string): ParsedRobots {
  const groups: Group[] = []
  const sitemaps: string[] = []
  const unknown: { line: number; text: string }[] = []
  let current: Group | null = null
  let lastWasAgent = false

  text.split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1
    const noComment = raw.replace(/#.*$/, '').trim()
    if (!noComment) return
    const m = noComment.match(/^([A-Za-z-]+)\s*:\s*(.*)$/)
    if (!m) {
      unknown.push({ line, text: raw.trim() })
      return
    }
    const key = m[1].toLowerCase()
    const value = m[2].trim()

    if (key === 'sitemap') {
      sitemaps.push(value)
      return
    }
    if (key === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [], line }
        groups.push(current)
      }
      current.agents.push(value.toLowerCase())
      lastWasAgent = true
      return
    }
    lastWasAgent = false
    if (!current) {
      unknown.push({ line, text: raw.trim() })
      return
    }
    if (key === 'allow' || key === 'disallow') {
      current.rules.push({ type: key, path: value, line })
    } else if (key === 'crawl-delay') {
      const n = Number(value)
      if (Number.isFinite(n) && n >= 0) current.crawlDelay = n
      else unknown.push({ line, text: raw.trim() })
    } else {
      unknown.push({ line, text: raw.trim() })
    }
  })
  return { groups, sitemaps, unknown }
}

/** Groups for a crawler token: merged groups naming it, else the '*' groups. */
export function selectGroups(parsed: ParsedRobots, agent: string): Group[] {
  const token = agent.toLowerCase()
  const named = parsed.groups.filter((g) => g.agents.includes(token))
  if (named.length) return named
  return parsed.groups.filter((g) => g.agents.includes('*'))
}

/** Pattern (with * and optional trailing $) to a regex anchored at the path start. */
export function patternToRegex(pattern: string): RegExp {
  const endAnchor = pattern.endsWith('$')
  const body = endAnchor ? pattern.slice(0, -1) : pattern
  const src = body
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*')
  return new RegExp('^' + src + (endAnchor ? '$' : ''))
}

/** Turns user input (path, path+query, or full URL) into the path RFC 9309 matches against. */
export function normalisePath(input: string): string {
  const s = input.trim()
  if (/^https?:\/\//i.test(s)) {
    const u = new URL(s)
    return u.pathname + u.search
  }
  return s.startsWith('/') ? s : '/' + s
}

export function testRobots(text: string, pathInput: string, agent: string): TestResult {
  const parsed = parseRobots(text)
  const path = normalisePath(pathInput)
  const groups = selectGroups(parsed, agent)
  const groupAgents = [...new Set(groups.flatMap((g) => g.agents))]
  const rules = groups.flatMap((g) => g.rules).filter((r) => r.path !== '')
  const crawlDelay = groups.find((g) => g.crawlDelay !== undefined)?.crawlDelay

  const matched: MatchedRule[] = rules
    .filter((r) => patternToRegex(r.path).test(path))
    .map((r) => ({ ...r, length: r.path.length, decisive: false }))

  let best: MatchedRule | null = null
  for (const r of matched) {
    if (!best || r.length > best.length || (r.length === best.length && r.type === 'allow' && best.type === 'disallow')) {
      best = r
    }
  }
  if (best) best.decisive = true

  const allowed = !best || best.type === 'allow'
  const reason = !groups.length
    ? 'No group for this agent: everything is allowed.'
    : !best
      ? 'No rule matches: allowed by default.'
      : `${best.type === 'allow' ? 'Allow' : 'Disallow'}: ${best.path} (line ${best.line}, length ${best.length}).`

  return {
    allowed,
    path,
    agent,
    groupAgents,
    matched,
    crawlDelay,
    crawlDelayIgnored: crawlDelay !== undefined && agent.toLowerCase() === 'googlebot',
    reason,
  }
}

// ponytail: no percent-encoding normalisation of the path, add it when paths with %xx differ from their decoded form.
