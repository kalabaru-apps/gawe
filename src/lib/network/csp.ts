/**
 * Content-Security-Policy builder and auditor. Pure logic, no DOM, no React.
 */

export interface Msg { en: string; id: string }
export interface Directive { name: string; sources: string[] }
export interface Finding { level: 'error' | 'warn'; msg: Msg }

export const DIRECTIVE_NAMES = [
  'default-src', 'script-src', 'style-src', 'img-src', 'font-src', 'connect-src', 'media-src',
  'frame-src', 'object-src', 'worker-src', 'manifest-src', 'base-uri', 'form-action', 'frame-ancestors',
] as const

const KEYWORDS = new Set([
  "'self'", "'none'", "'strict-dynamic'", "'unsafe-inline'", "'unsafe-eval'", "'unsafe-hashes'",
  "'report-sample'", "'wasm-unsafe-eval'", "'inline-speculation-rules'",
])

/** Directives the <meta> form ignores (browsers accept them only in the HTTP header). */
const HEADER_ONLY = ['frame-ancestors', 'report-uri', 'report-to', 'sandbox']

// Strict default. Everything denied unless listed. No inline script or style.
export const STRICT_PRESET: Directive[] = [
  { name: 'default-src', sources: ["'none'"] },
  { name: 'script-src', sources: ["'self'"] },
  { name: 'style-src', sources: ["'self'"] },
  { name: 'img-src', sources: ["'self'"] },
  { name: 'font-src', sources: ["'self'"] },
  { name: 'connect-src', sources: ["'self'"] },
  { name: 'object-src', sources: ["'none'"] },
  { name: 'base-uri', sources: ["'none'"] },
  { name: 'form-action', sources: ["'self'"] },
  { name: 'frame-ancestors', sources: ["'none'"] },
]

/** Returns null when valid, otherwise why the token is wrong. */
export function checkSource(token: string): Msg | null {
  const t = token.trim()
  if (!t) return { en: 'Empty source', id: 'Sumber kosong' }
  if (KEYWORDS.has(t)) return null
  if (/^'nonce-[A-Za-z0-9+/_=-]{8,}'$/.test(t)) return null
  if (/^'sha(256|384|512)-[A-Za-z0-9+/]+=*'$/.test(t)) return null
  if (/^(self|none|unsafe-inline|unsafe-eval|strict-dynamic)$/.test(t)) {
    return { en: `Keyword must be quoted: '${t}'`, id: `Kata kunci harus pakai tanda kutip: '${t}'` }
  }
  if (t === '*') return null
  if (/^[a-z][a-z0-9+.-]*:$/i.test(t)) return null // scheme source, e.g. https: data:
  if (/^https?:\/\/[^\s/]+(\/\S*)?$/i.test(t)) return null // URL source, e.g. https://cdn.example.com/app.js
  if (/^(\*\.)?([a-z0-9-]+\.)*[a-z0-9-]+(:(\d{1,5}|\*))?$/i.test(t)) return null
  return { en: `Not a valid source: ${t}`, id: `Sumber tidak valid: ${t}` }
}

/** Directive list to policy string. Empty directives are dropped; repeated names keep the first. */
export function buildPolicy(directives: Directive[]): string {
  const seen = new Set<string>()
  const parts: string[] = []
  for (const d of directives) {
    const name = d.name.trim()
    const sources = [...new Set(d.sources.map((s) => s.trim()).filter(Boolean))]
    if (!name || sources.length === 0 || seen.has(name)) continue
    seen.add(name)
    parts.push(`${name} ${sources.join(' ')}`)
  }
  return parts.join('; ')
}

/** The policy as an HTTP header line and as a meta tag, plus notes on what the meta form drops. */
export function policyForms(policy: string) {
  const esc = policy.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return {
    header: `Content-Security-Policy: ${policy}`,
    meta: `<meta http-equiv="Content-Security-Policy" content="${esc}">`,
  }
}

export function metaWarnings(directives: Directive[]): Msg[] {
  return directives
    .filter((d) => HEADER_ONLY.includes(d.name.trim()) && d.sources.length)
    .map((d) => ({
      en: `${d.name} is ignored in a meta tag. Use the HTTP header form.`,
      id: `${d.name} diabaikan di tag meta. Gunakan bentuk header HTTP.`,
    }))
}

/** Audit a policy. Flags risky sources and missing fallbacks. Empty list means nothing flagged. */
export function auditPolicy(directives: Directive[]): Finding[] {
  const find = (n: string) => directives.find((d) => d.name === n && d.sources.length)?.sources ?? null
  const out: Finding[] = []
  const def = find('default-src')
  // Script and style fall back to default-src when they are not set.
  const script = find('script-src') ?? def ?? []
  const style = find('style-src') ?? def ?? []
  const scriptFromDefault = !find('script-src') && !!def

  if (!def) out.push({ level: 'warn', msg: { en: 'Missing default-src: types you do not list are allowed from anywhere', id: 'default-src tidak ada: jenis yang tidak Anda tulis bisa dimuat dari mana saja' } })
  if (!find('object-src')) out.push({ level: 'warn', msg: { en: 'Missing object-src: plugin content (object, embed) is not restricted', id: 'object-src tidak ada: konten plugin (object, embed) tidak dibatasi' } })

  if (script.includes("'unsafe-inline'")) {
    out.push({ level: 'error', msg: { en: `'unsafe-inline' in ${scriptFromDefault ? 'default-src (used by scripts)' : 'script-src'}: inline scripts can run, so XSS is not blocked. Use nonces or hashes.`, id: `'unsafe-inline' di ${scriptFromDefault ? 'default-src (dipakai skrip)' : 'script-src'}: skrip inline bisa jalan, jadi XSS tidak diblokir. Gunakan nonce atau hash.` } })
  }
  if (script.includes("'unsafe-eval'")) {
    out.push({ level: 'error', msg: { en: "'unsafe-eval' allows eval() and string timers", id: "'unsafe-eval' mengizinkan eval() dan timer berbasis string" } })
  }
  if (style.includes("'unsafe-inline'")) {
    out.push({ level: 'warn', msg: { en: "'unsafe-inline' in style: inline styles allowed", id: "'unsafe-inline' di style: gaya inline diizinkan" } })
  }
  if (script.includes('strict-dynamic') && !script.some((s) => s.startsWith("'nonce-") || s.startsWith("'sha"))) {
    out.push({ level: 'warn', msg: { en: "'strict-dynamic' without a nonce or hash does nothing useful", id: "'strict-dynamic' tanpa nonce atau hash tidak berguna" } })
  }

  for (const d of directives) {
    for (const s of d.sources) {
      if (s.trim() === '*') {
        out.push({ level: 'error', msg: { en: `Wildcard * in ${d.name}: any host allowed`, id: `Wildcard * di ${d.name}: host mana pun diizinkan` } })
      } else if (/^\*\./.test(s.trim())) {
        out.push({ level: 'warn', msg: { en: `${s.trim()} in ${d.name}: every subdomain allowed`, id: `${s.trim()} di ${d.name}: semua subdomain diizinkan` } })
      }
    }
  }
  return out
}
