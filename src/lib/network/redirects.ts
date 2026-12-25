/**
 * Bulk redirect parser, validator and rule generators. Pure logic, no DOM, no React.
 */

export interface Msg { en: string; id: string }
export interface Redirect { from: string; to: string; status: 301 | 302; line: number }
export interface Issue { level: 'error' | 'warn'; msg: Msg }

/** One CSV line with double-quote support. */
export function splitCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++ }
      else if (c === '"') quoted = false
      else cur += c
    } else if (c === '"') quoted = true
    else if (c === ',') { out.push(cur.trim()); cur = '' }
    else cur += c
  }
  out.push(cur.trim())
  return out
}

const isPathOrUrl = (s: string) => s.startsWith('/') || /^https?:\/\//i.test(s)

/** Remove one trailing slash, except for the root path, so /a and /a/ compare equal. */
export const normalizePath = (s: string) => (s.length > 1 ? s.replace(/\/+$/, '') : s)

export function parseRedirects(csv: string): { rows: Redirect[]; issues: Issue[] } {
  const issues: Issue[] = []
  const rows: Redirect[] = []
  const raw = csv.split(/\r?\n/)
  let headerSkipped = false
  raw.forEach((line, idx) => {
    const text = line.trim()
    if (!text || text.startsWith('#')) return
    const f = splitCsvLine(text)
    if (!headerSkipped) {
      headerSkipped = true
      if (f[0].toLowerCase() === 'from') return
    }
    const [from = '', to = '', st = ''] = f
    const lineNo = idx + 1
    const status = st === '' ? 301 : Number(st)
    if (status !== 301 && status !== 302) {
      issues.push({ level: 'error', msg: { en: `Line ${lineNo}: status must be 301 or 302, got "${st}"`, id: `Baris ${lineNo}: status harus 301 atau 302, dapat "${st}"` } })
      return
    }
    if (!isPathOrUrl(from) || !isPathOrUrl(to)) {
      issues.push({ level: 'error', msg: { en: `Line ${lineNo}: from and to must start with / or http(s)://`, id: `Baris ${lineNo}: from dan to harus diawali / atau http(s)://` } })
      return
    }
    rows.push({ from, to, status: status as 301 | 302, line: lineNo })
  })

  // duplicate sources
  const seen = new Map<string, number>()
  for (const r of rows) {
    const key = normalizePath(r.from)
    const first = seen.get(key)
    if (first !== undefined) issues.push({ level: 'error', msg: { en: `Duplicate source ${r.from} (lines ${first} and ${r.line})`, id: `Sumber ganda ${r.from} (baris ${first} dan ${r.line})` } })
    else seen.set(key, r.line)
  }

  // loops and chains
  const map = new Map(rows.map((r) => [normalizePath(r.from), r]))
  for (const r of rows) {
    const to = normalizePath(r.to)
    if (to === normalizePath(r.from)) {
      issues.push({ level: 'error', msg: { en: `Line ${r.line}: redirects ${r.from} to itself`, id: `Baris ${r.line}: mengalihkan ${r.from} ke dirinya sendiri` } })
      continue
    }
    const chain = [normalizePath(r.from)]
    let cur = to
    while (map.has(cur) && chain.length <= rows.length) {
      chain.push(cur)
      cur = normalizePath(map.get(cur)!.to)
      if (chain.includes(cur)) {
        issues.push({ level: 'error', msg: { en: `Loop: ${[...chain, cur].join(' → ')}`, id: `Perulangan: ${[...chain, cur].join(' → ')}` } })
        break
      }
    }
    if (chain.length > 1 && !issues.some((i) => i.level === 'error' && i.msg.en.startsWith('Loop'))) {
      if (map.has(to)) issues.push({ level: 'warn', msg: { en: `Chain from ${r.from}: point it straight to the final target`, id: `Rantai dari ${r.from}: arahkan langsung ke tujuan akhir` } })
    }
  }
  return { rows, issues }
}

const pathOf = (s: string) => (/^https?:\/\//i.test(s) ? new URL(s).pathname : s)
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** nginx: put inside a server block. Absolute sources are skipped (nginx matches the path). */
export function toNginx(rows: Redirect[]): string {
  return rows.map((r) => {
    if (/^https?:\/\//i.test(r.from)) return `# skipped: absolute source ${r.from}, add a server block for that host`
    const flag = r.status === 301 ? 'permanent' : 'redirect'
    return `rewrite ^${esc(r.from)}$ ${r.to} ${flag};`
  }).join('\n')
}

/** Apache mod_alias, in .htaccess or the vhost. */
export function toApache(rows: Redirect[]): string {
  const q = (s: string) => (/\s/.test(s) ? `"${s}"` : s)
  return rows.map((r) => `Redirect ${r.status} ${q(pathOf(r.from))} ${q(r.to)}`).join('\n')
}

/** Netlify docs: special characters in paths must be url-encoded. Encodes spaces, non-ASCII and controls only. */
const urlEnc = (s: string) => [...s].map((c) => (/[\x21-\x7e]/.test(c) ? c : encodeURIComponent(c))).join('')

/** Netlify _redirects file: one rule per line, "from to status", fields separated by spaces, # lines are comments. */
export function toNetlify(rows: Redirect[]): string {
  return rows.map((r) => `${urlEnc(r.from)} ${urlEnc(r.to)} ${r.status}`).join('\n')
}

/** vercel.json "redirects" array. statusCode keeps 301 and 302 exact. */
export function toVercel(rows: Redirect[]): string {
  return JSON.stringify({ redirects: rows.map((r) => ({ source: r.from, destination: r.to, statusCode: r.status })) }, null, 2)
}

const csvField = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)

/**
 * Cloudflare Bulk Redirects CSV (positional, no header row). source_url is host + path with no scheme and no query string;
 * target_url is a full URL. Paths need the site origin so the host can be filled in.
 */
export function toCloudflare(rows: Redirect[], origin: string): { csv: string; errors: Msg[] } {
  const errors: Msg[] = []
  const base = origin.trim().replace(/\/+$/, '')
  const hasPath = rows.some((r) => !/^https?:\/\//i.test(r.from) || !/^https?:\/\//i.test(r.to))
  if (hasPath && !/^https?:\/\/[^/\s]+$/i.test(base)) {
    errors.push({ en: 'Cloudflare needs full URLs. Enter the site origin, e.g. https://example.com', id: 'Cloudflare butuh URL lengkap. Isi origin situs, misalnya https://example.com' })
    return { csv: '', errors }
  }
  const full = (s: string) => (/^https?:\/\//i.test(s) ? s : `${base}${s}`)
  const source = (s: string) => full(s).replace(/^https?:\/\//i, '')
  if (rows.some((r) => source(r.from).includes('?'))) {
    errors.push({ en: 'Cloudflare source URLs cannot include a query string. Remove the ? part.', id: 'URL sumber Cloudflare tidak boleh memuat query string. Hapus bagian ?.' })
    return { csv: '', errors }
  }
  const lines = rows.map((r) => [csvField(source(r.from)), csvField(full(r.to)), String(r.status)].join(','))
  return { csv: lines.join('\n'), errors }
}
