/** docker run <-> docker-compose conversion and a Dockerfile linter. Pure. */
import * as yaml from 'js-yaml'

/** Shell-like split: quotes, backslash escapes, and backslash-newline continuations. Throws on an unclosed quote. */
export function shellSplit(input: string): string[] {
  const s = input.replace(/\\\r?\n/g, ' ')
  const out: string[] = []
  let cur = ''
  let has = false
  let quote: '"' | "'" | null = null
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quote) {
      if (c === quote) quote = null
      else if (c === '\\' && quote === '"' && i + 1 < s.length) cur += s[++i]
      else cur += c
      continue
    }
    if (c === '"' || c === "'") { quote = c; has = true; continue }
    if (c === '\\' && i + 1 < s.length) { cur += s[++i]; has = true; continue }
    if (/\s/.test(c)) { if (has) out.push(cur); cur = ''; has = false; continue }
    cur += c
    has = true
  }
  if (quote) throw new Error('A quote is not closed. Check the command for a missing " or \'.')
  if (has) out.push(cur)
  return out
}

/** Quote one argument for a POSIX shell only when needed. */
export function shellQuote(s: string): string {
  return /^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`
}

export interface RunParts {
  image: string
  name: string
  ports: string[]
  env: string[]
  volumes: string[]
  network: string
  restart: string
  workdir: string
  user: string
  entrypoint: string
  labels: string[]
  command: string[]
  ignored: string[]
}

const VALUE_FLAGS: Record<string, keyof Omit<RunParts, 'image' | 'command' | 'ignored'>> = {
  '-p': 'ports', '--publish': 'ports', '-e': 'env', '--env': 'env', '-v': 'volumes', '--volume': 'volumes',
  '--name': 'name', '--network': 'network', '--net': 'network', '--restart': 'restart',
  '-w': 'workdir', '--workdir': 'workdir', '-u': 'user', '--user': 'user', '--entrypoint': 'entrypoint',
  '-l': 'labels', '--label': 'labels',
}
const LIST_KEYS = new Set<keyof RunParts>(['ports', 'env', 'volumes', 'labels'])
// ponytail: flags that take a value but are not mapped to compose (e.g. --platform, --memory) are listed as ignored. Add them when needed.
// Flags that do not change the compose file (compose runs detached and in the foreground by choice of command).
const SILENT_FLAGS = new Set(['-d', '--detach', '-i', '--interactive', '-t', '--tty', '-it', '-ti', '--rm'])
const OTHER_VALUE_FLAGS = new Set(['--platform', '--memory', '-m', '--cpus', '--shm-size', '--mount', '--add-host', '--env-file', '-h', '--hostname'])

export function parseRun(cmd: string): RunParts {
  const tokens = shellSplit(cmd)
  if (tokens[0] === 'docker') tokens.shift()
  if (tokens[0] === 'run') tokens.shift()
  const p: RunParts = { image: '', name: '', ports: [], env: [], volumes: [], network: '', restart: '', workdir: '', user: '', entrypoint: '', labels: [], command: [], ignored: [] }
  let i = 0
  while (i < tokens.length) {
    const t = tokens[i]
    if (!t.startsWith('-') || t === '-') break
    if (t === '--') { i++; break }
    const eq = t.startsWith('--') && t.includes('=') ? t.indexOf('=') : -1
    const flag = eq > 0 ? t.slice(0, eq) : t
    if (VALUE_FLAGS[flag] || OTHER_VALUE_FLAGS.has(flag)) {
      let value: string
      if (eq > 0) value = t.slice(eq + 1)
      else { value = tokens[i + 1] ?? ''; i++ }
      const key = VALUE_FLAGS[flag]
      if (key && LIST_KEYS.has(key)) (p[key] as string[]).push(value)
      else if (key) (p as unknown as Record<string, string>)[key] = value
      else p.ignored.push(flag)
    } else if (!SILENT_FLAGS.has(flag)) p.ignored.push(flag)
    i++
  }
  if (i >= tokens.length) throw new Error('No image name found. Expected: docker run [options] IMAGE [command]')
  p.image = tokens[i]
  p.command = tokens.slice(i + 1)
  return p
}

/** docker run options to compose YAML. Every scalar is written as a double-quoted YAML string. */
export function toCompose(p: RunParts, service = p.name || 'app'): string {
  const q = (s: string) => JSON.stringify(s)
  const lines = ['services:', `  ${service}:`, `    image: ${q(p.image)}`]
  if (p.name) lines.push(`    container_name: ${q(p.name)}`)
  const list = (key: string, items: string[]) => { if (items.length) lines.push(`    ${key}:`, ...items.map((x) => `      - ${q(x)}`)) }
  list('ports', p.ports)
  list('environment', p.env)
  list('volumes', p.volumes)
  if (p.labels.length) list('labels', p.labels)
  if (p.network) lines.push(`    networks:`, `      - ${q(p.network)}`)
  if (p.restart) lines.push(`    restart: ${q(p.restart)}`)
  if (p.workdir) lines.push(`    working_dir: ${q(p.workdir)}`)
  if (p.user) lines.push(`    user: ${q(p.user)}`)
  if (p.entrypoint) lines.push(`    entrypoint: ${q(p.entrypoint)}`)
  if (p.command.length) lines.push(`    command: ${JSON.stringify(p.command)}`)
  return lines.join('\n') + '\n'
}

export function runToCompose(cmd: string): { yaml: string; ignored: string[] } {
  const p = parseRun(cmd)
  return { yaml: toCompose(p), ignored: p.ignored }
}

/** Compose YAML (first service) back to a docker run command. Reports keys it cannot map. */
export function composeToRun(text: string): { command: string; ignored: string[] } {
  const doc = yaml.load(text) as { services?: Record<string, Record<string, unknown>> } | null
  const services = doc?.services
  if (!services || typeof services !== 'object') throw new Error('No services section found in the YAML.')
  const [name, svc] = Object.entries(services)[0] ?? []
  if (!svc || typeof svc.image !== 'string') throw new Error('The first service needs an image: key.')
  const ignored = Object.keys(svc).filter((k) => !['image', 'container_name', 'ports', 'environment', 'volumes', 'networks', 'restart', 'working_dir', 'user', 'entrypoint', 'command', 'labels'].includes(k))
  const args: string[] = ['docker', 'run']
  const containerName = typeof svc.container_name === 'string' ? svc.container_name : name
  if (containerName) args.push('--name', containerName)
  const items = (v: unknown): string[] => Array.isArray(v) ? v.map(String) : v && typeof v === 'object' ? Object.entries(v as Record<string, unknown>).map(([k, x]) => `${k}=${x ?? ''}`) : []
  for (const x of items(svc.ports)) args.push('-p', x)
  for (const x of items(svc.environment)) args.push('-e', x)
  for (const x of items(svc.volumes)) args.push('-v', x)
  for (const x of items(svc.labels)) args.push('-l', x)
  const net = Array.isArray(svc.networks) ? svc.networks[0] : svc.networks && typeof svc.networks === 'object' ? Object.keys(svc.networks)[0] : undefined
  if (net) args.push('--network', String(net))
  if (svc.restart) args.push('--restart', String(svc.restart))
  if (svc.working_dir) args.push('-w', String(svc.working_dir))
  if (svc.user) args.push('-u', String(svc.user))
  if (svc.entrypoint) args.push('--entrypoint', Array.isArray(svc.entrypoint) ? String(svc.entrypoint[0]) : String(svc.entrypoint))
  args.push(String(svc.image))
  if (svc.command) args.push(...(Array.isArray(svc.command) ? svc.command.map(String) : shellSplit(String(svc.command))))
  return { command: args.map(shellQuote).join(' '), ignored }
}

export interface LintHit { line: number; level: 'error' | 'warn' | 'info'; rule: string; message: string }

const SECRET_KEY = /(PASSWORD|PASSWD|SECRET|TOKEN|API_KEY|PRIVATE_KEY)/i

/** Lint a Dockerfile. Continuation lines are joined; reported line numbers are where each instruction starts. */
export function lintDockerfile(text: string): LintHit[] {
  const instructions: { line: number; op: string; args: string }[] = []
  let pending: { line: number; text: string } | null = null
  text.split(/\r?\n/).forEach((raw, idx) => {
    const trimmed = raw.trim()
    if (!pending && (!trimmed || trimmed.startsWith('#'))) return
    if (!pending) pending = { line: idx + 1, text: '' }
    if (trimmed.endsWith('\\')) { pending.text += trimmed.slice(0, -1) + ' '; return }
    pending.text += trimmed
    const m = /^(\S+)\s*(.*)$/.exec(pending.text.trim())
    if (m) instructions.push({ line: pending.line, op: m[1].toUpperCase(), args: m[2] })
    pending = null
  })

  const hits: LintHit[] = []
  const add = (line: number, level: LintHit['level'], rule: string, message: string) => hits.push({ line, level, rule, message })
  const froms = instructions.filter((i) => i.op === 'FROM')
  const users = instructions.filter((i) => i.op === 'USER')

  for (const f of froms) {
    const image = f.args.trim().split(/\s+/)[0] ?? ''
    if (!image || image === 'scratch' || image.includes('@') || image.includes('$')) continue
    const last = image.split('/').pop() ?? ''
    const tag = last.includes(':') ? last.split(':')[1] : ''
    if (!tag || tag === 'latest') add(f.line, 'warn', 'from-latest', `FROM ${image} has no fixed tag. Pin a version, or a digest with @sha256.`)
  }
  if (froms.length && !users.length) add(froms[0].line, 'warn', 'no-user', 'No USER instruction. The container runs as root.')
  if (users.length && /^(root|0)(:|$)/.test(users[users.length - 1].args.trim())) add(users[users.length - 1].line, 'warn', 'root-user', 'The last USER is root.')

  for (const i of instructions) {
    if (i.op === 'ADD') {
      const src = i.args.trim().split(/\s+/)[0] ?? ''
      if (!/^https?:\/\//i.test(src) && !/\.(tar|tgz|tar\.gz|tar\.bz2|tar\.xz|zip)$/i.test(src)) add(i.line, 'warn', 'add-over-copy', 'Use COPY instead of ADD for plain files. ADD has extra behaviour (archives, URLs).')
    }
    if (i.op === 'RUN' && /apt-get\s+(-\S+\s+)*install/.test(i.args)) {
      if (!/--no-install-recommends/.test(i.args)) add(i.line, 'warn', 'apt-recommends', 'apt-get install without --no-install-recommends pulls extra packages.')
      if (!/rm\s+-rf\s+\/var\/lib\/apt\/lists/.test(i.args)) add(i.line, 'warn', 'apt-lists', 'Remove /var/lib/apt/lists in the same RUN to keep the layer small.')
    }
    if (i.op === 'ENV') {
      for (const pair of i.args.match(/[A-Za-z_][A-Za-z0-9_]*=\S*|[A-Za-z_][A-Za-z0-9_]*\s+\S+/g) ?? []) {
        const key = pair.split(/[=\s]/)[0]
        if (SECRET_KEY.test(key)) add(i.line, 'error', 'secret-env', `ENV ${key} looks like a secret. It is stored in the image. Use a build secret or runtime env.`)
      }
    }
  }
  if (froms.length && !instructions.some((i) => i.op === 'HEALTHCHECK')) add(froms[0].line, 'info', 'no-healthcheck', 'No HEALTHCHECK. Consider one so the runtime can see an unhealthy container.')
  return hits
}
