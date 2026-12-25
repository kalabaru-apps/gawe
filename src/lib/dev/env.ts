/** .env parsing (export prefix, comments, quotes, multiline quotes), duplicate and empty checks, secret masking, key diff. Pure. Values are never stored. */

export interface EnvEntry { key: string; value: string; line: number; quote: '' | '"' | "'" }
export interface EnvReport {
  entries: EnvEntry[]
  errors: { line: number; message: string }[]
  duplicates: string[]
  empty: string[]
}

export const SECRET_KEY = /(KEY|SECRET|TOKEN|PASSWORD|PASSWD|PRIVATE|CREDENTIAL)/i
export const MASK = '********'

export function parseEnv(text: string): EnvReport {
  const lines = text.split(/\r?\n/)
  const entries: EnvEntry[] = []
  const errors: EnvReport['errors'] = []
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim()
    if (!raw || raw.startsWith('#')) continue
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_.-]*)\s*=\s*(.*)$/.exec(raw)
    if (!m) { errors.push({ line: i + 1, message: 'Not KEY=value. Line skipped.' }); continue }
    const key = m[1]
    const start = i + 1
    let rest = m[2]
    const q = rest[0] === '"' || rest[0] === "'" ? (rest[0] as '"' | "'") : ''
    if (q) {
      let body = rest.slice(1)
      let end = body.indexOf(q)
      // multiline: keep reading lines until the closing quote
      while (end < 0 && i + 1 < lines.length) {
        body += '\n' + lines[++i]
        end = body.indexOf(q)
      }
      if (end < 0) { errors.push({ line: start, message: `${key}: quote is not closed.` }); break }
      rest = body.slice(0, end)
      if (q === '"') rest = rest.replace(/\\n/g, '\n').replace(/\\"/g, '"')
      entries.push({ key, value: rest, line: start, quote: q })
    } else {
      const hash = rest.search(/\s#/)
      const value = (hash >= 0 ? rest.slice(0, hash) : rest).trim()
      entries.push({ key, value, line: start, quote: '' })
    }
  }
  const seen = new Map<string, number>()
  for (const e of entries) seen.set(e.key, (seen.get(e.key) ?? 0) + 1)
  return {
    entries,
    errors,
    duplicates: [...seen].filter(([, n]) => n > 1).map(([k]) => k),
    empty: entries.filter((e) => e.value === '').map((e) => e.key),
  }
}

export const isSecretKey = (key: string) => SECRET_KEY.test(key)

/** Masked display value. Empty values stay empty so the user can still see they are unset. */
export const maskValue = (key: string, value: string) => (isSecretKey(key) && value !== '' ? MASK : value)

/** Rewrite as KEY=value lines in the original order, masking secrets. Comments are not kept. ponytail: comments dropped, keep them when users ask. */
export function exportMasked(entries: EnvEntry[]): string {
  return entries.map((e) => {
    const v = maskValue(e.key, e.value)
    const needsQuote = /[\s#"'=]/.test(v) || v.includes('\n')
    return `${e.key}=${needsQuote ? JSON.stringify(v) : v}`
  }).join('\n') + '\n'
}

/** Compare two env files by key. Only the status is returned; values are not. */
export function diffEnv(a: EnvEntry[], b: EnvEntry[]): { key: string; status: 'same' | 'changed' | 'removed' | 'added' }[] {
  const A = new Map(a.map((e) => [e.key, e.value]))
  const B = new Map(b.map((e) => [e.key, e.value]))
  const keys = [...new Set([...A.keys(), ...B.keys()])].sort()
  return keys.map((key) => {
    const status: 'same' | 'changed' | 'removed' | 'added' =
      !B.has(key) ? 'removed' : !A.has(key) ? 'added' : A.get(key) === B.get(key) ? 'same' : 'changed'
    return { key, status }
  })
}
