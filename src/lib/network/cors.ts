/**
 * CORS and Cache-Control header builder. Pure logic: no DOM, no React.
 * User-visible messages are {en, id} objects (type Bi); the component picks one with tx().
 */
import type { Bi } from '../security/strength.ts'

export interface CorsOptions {
  origins: string[] // exact origins like https://app.example.id, or ['*']
  methods: string[]
  headers: string[] // request headers the browser may send
  exposeHeaders: string[]
  credentials: boolean
  maxAge: number // preflight cache in seconds, 0 = omit
  cachePolicy: string // Cache-Control value, '' = omit
}

export interface CorsResult {
  errors: Bi[]
  warnings: Bi[]
  allowOrigin: string // one fixed origin or '*'; '' when dynamic or invalid
  allowList: string[] // dynamic: echo the request Origin only when it is in this list
  headers: Array<[string, string]> // every header except Access-Control-Allow-Origin
}

export const ORIGIN_RE = /^https?:\/\/[^\s/?#]+$/i
const METHOD_RE = /^[A-Z]+$/
const TOKEN_RE = /^[A-Za-z0-9-]+$/
export const CHROME_MAX_AGE = 7200

export const CACHE_PRESETS: ReadonlyArray<{ id: string; label: Bi; value: string }> = [
  { id: 'static', label: { en: 'Static asset (hashed file name)', id: 'Aset statis (nama file ber-hash)' }, value: 'public, max-age=31536000, immutable' },
  { id: 'html', label: { en: 'HTML page (always revalidate)', id: 'Halaman HTML (selalu validasi ulang)' }, value: 'no-cache' },
  { id: 'api', label: { en: 'Private API response', id: 'Respons API privat' }, value: 'private, no-store' },
]

const uniq = (list: string[]) => [...new Set(list.map((s) => s.trim()).filter(Boolean))]

/** Build the header set. Any error means no headers are produced. */
export function buildCors(o: CorsOptions): CorsResult {
  const errors: Bi[] = []
  const warnings: Bi[] = []
  const origins = uniq(o.origins)
  const wildcard = origins.includes('*')
  const methods = uniq(o.methods.map((m) => m.toUpperCase()))
  const reqHeaders = uniq(o.headers)
  const exposed = uniq(o.exposeHeaders)

  if (origins.length === 0) errors.push({ en: 'Add at least one origin, or use * for any origin.', id: 'Tambahkan minimal satu origin, atau pakai * untuk origin mana pun.' })
  if (wildcard && origins.length > 1) errors.push({ en: '* cannot be mixed with exact origins. Use one or the other.', id: '* tidak bisa dicampur dengan origin tertentu. Pilih salah satu.' })
  for (const x of origins) {
    if (x !== '*' && !ORIGIN_RE.test(x)) {
      errors.push({
        en: `"${x}" is not an origin. Use scheme and host only, for example https://app.example.id`,
        id: `"${x}" bukan origin. Pakai skema dan host saja, contoh https://app.example.id`,
      })
    }
  }
  if (wildcard && o.credentials) errors.push({ en: 'Credentials with * is invalid: browsers refuse it. List exact origins instead.', id: 'Kredensial dengan * tidak valid: browser menolaknya. Tulis origin yang tepat.' })
  if (methods.length === 0) errors.push({ en: 'Pick at least one method.', id: 'Pilih minimal satu metode.' })
  if (methods.some((m) => !METHOD_RE.test(m))) errors.push({ en: 'Method names are letters only, like GET or PATCH.', id: 'Nama metode hanya huruf, misalnya GET atau PATCH.' })
  if ([...reqHeaders, ...exposed].some((h) => !TOKEN_RE.test(h))) errors.push({ en: 'Header names use letters, digits and hyphens only.', id: 'Nama header hanya huruf, angka, dan tanda hubung.' })
  if (!Number.isInteger(o.maxAge) || o.maxAge < 0) errors.push({ en: 'Max-age must be a whole number of seconds, 0 or more.', id: 'Max-age harus bilangan bulat dalam detik, 0 atau lebih.' })
  else if (o.maxAge > CHROME_MAX_AGE) warnings.push({ en: 'Chrome caps the preflight cache at 7200 seconds; a larger value is lowered by the browser.', id: 'Chrome membatasi cache preflight 7200 detik; nilai lebih besar akan diturunkan browser.' })
  if (errors.length) return { errors, warnings, allowOrigin: '', allowList: [], headers: [] }

  const dynamic = !wildcard && origins.length > 1
  const headers: Array<[string, string]> = []
  if (!wildcard) headers.push(['Vary', 'Origin'])
  headers.push(['Access-Control-Allow-Methods', methods.join(', ')])
  if (reqHeaders.length) headers.push(['Access-Control-Allow-Headers', reqHeaders.join(', ')])
  if (exposed.length) headers.push(['Access-Control-Expose-Headers', exposed.join(', ')])
  if (o.credentials) headers.push(['Access-Control-Allow-Credentials', 'true'])
  if (o.maxAge > 0) headers.push(['Access-Control-Max-Age', String(o.maxAge)])
  if (o.cachePolicy.trim()) headers.push(['Cache-Control', o.cachePolicy.trim()])

  return {
    errors,
    warnings,
    allowOrigin: wildcard ? '*' : dynamic ? '' : origins[0],
    allowList: dynamic ? origins : [],
    headers,
  }
}

const q = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`

/** Plain HTTP header lines. */
export function formatRaw(r: CorsResult): string {
  const lines: string[] = []
  if (r.allowOrigin) lines.push(`Access-Control-Allow-Origin: ${r.allowOrigin}`)
  if (r.allowList.length) lines.push(`Access-Control-Allow-Origin: (copy the request Origin only if it is one of: ${r.allowList.join(', ')})`)
  for (const [k, v] of r.headers) lines.push(`${k}: ${v}`)
  return lines.join('\n')
}

/** nginx: map goes in the http block, add_header lines go in the location block. */
export function formatNginx(r: CorsResult): string {
  const out: string[] = []
  if (r.allowList.length) {
    out.push('# http { } block', 'map $http_origin $cors_origin {', '    default "";')
    for (const o of r.allowList) out.push(`    ${q(o)} $http_origin;`)
    out.push('}', '', '# location { } block')
    out.push('add_header Access-Control-Allow-Origin $cors_origin always;')
  } else if (r.allowOrigin) {
    out.push(`add_header Access-Control-Allow-Origin ${q(r.allowOrigin)} always;`)
  }
  for (const [k, v] of r.headers) out.push(`add_header ${k} ${q(v)} always;`)
  return out.join('\n')
}

/** Express middleware as text only. Not run, not executed in the page. */
export function formatExpress(r: CorsResult): string {
  const out: string[] = []
  if (r.allowList.length) out.push(`const ALLOWED = ${JSON.stringify(r.allowList)}`, '')
  out.push('app.use((req, res, next) => {')
  if (r.allowList.length) {
    out.push('  const origin = req.headers.origin')
    out.push("  if (origin && ALLOWED.includes(origin)) res.setHeader('Access-Control-Allow-Origin', origin)")
  } else if (r.allowOrigin) {
    out.push(`  res.setHeader('Access-Control-Allow-Origin', ${JSON.stringify(r.allowOrigin)})`)
  }
  for (const [k, v] of r.headers) out.push(`  res.setHeader(${JSON.stringify(k)}, ${JSON.stringify(v)})`)
  out.push("  if (req.method === 'OPTIONS') return res.sendStatus(204)", '  next()', '})')
  return out.join('\n')
}
