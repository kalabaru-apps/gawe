/**
 * HTTP security header grader. Input is text copied by the user from devtools. Nothing is fetched.
 * Pure logic, no DOM, no React.
 */

export interface Msg { en: string; id: string }
export interface Header { name: string; value: string }
export type Status = 'pass' | 'warn' | 'fail'

export interface Check {
  key: string
  label: Msg
  status: Status
  max: number
  points: number
  note: Msg
}

export interface Grade {
  checks: Check[]
  earned: number
  total: number
  percent: number
  letter: 'A' | 'B' | 'C' | 'D' | 'F'
}

/** "Name: value" per line. Status lines and other noise are counted as ignored. */
export function parseHeaderText(text: string): { headers: Header[]; ignored: number } {
  const headers: Header[] = []
  let ignored = 0
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const i = line.indexOf(':')
    if (i <= 0) {
      ignored++
      continue
    }
    headers.push({ name: line.slice(0, i).trim().toLowerCase(), value: line.slice(i + 1).trim() })
  }
  return { headers, ignored }
}

const all = (hs: Header[], name: string) => hs.filter((h) => h.name === name).map((h) => h.value)
const one = (hs: Header[], name: string) => all(hs, name).pop() ?? null

const pick = (status: Status, max: number) => (status === 'pass' ? max : status === 'warn' ? Math.floor(max / 2) : 0)

/** Policy tokens of a CSP value: directive name -> source list. */
function cspDirectives(csp: string): Map<string, string[]> {
  const m = new Map<string, string[]>()
  for (const part of csp.split(';')) {
    const [name, ...srcs] = part.trim().split(/\s+/)
    if (name && !m.has(name.toLowerCase())) m.set(name.toLowerCase(), srcs)
  }
  return m
}

export function gradeHeaders(headers: Header[]): Grade {
  const checks: Check[] = []
  const add = (key: string, label: Msg, status: Status, max: number, note: Msg) =>
    checks.push({ key, label, status, max, points: pick(status, max), note })

  // HSTS
  const hsts = one(headers, 'strict-transport-security')
  const age = hsts ? Number(/max-age\s*=\s*(\d+)/i.exec(hsts)?.[1] ?? -1) : -1
  if (age >= 31536000) add('hsts', { en: 'HSTS', id: 'HSTS' }, 'pass', 15, { en: `max-age ${age} (one year or more)`, id: `max-age ${age} (satu tahun atau lebih)` })
  else if (age > 0) add('hsts', { en: 'HSTS', id: 'HSTS' }, 'warn', 15, { en: `max-age ${age} is under one year (31536000)`, id: `max-age ${age} kurang dari satu tahun (31536000)` })
  else add('hsts', { en: 'HSTS', id: 'HSTS' }, 'fail', 15, { en: 'Strict-Transport-Security missing or max-age 0', id: 'Strict-Transport-Security tidak ada atau max-age 0' })

  // CSP
  const csp = one(headers, 'content-security-policy')
  if (!csp) {
    add('csp', { en: 'Content-Security-Policy', id: 'Content-Security-Policy' }, 'fail', 20, { en: 'No CSP header', id: 'Tidak ada header CSP' })
  } else {
    const d = cspDirectives(csp)
    const script = d.get('script-src') ?? d.get('default-src')
    if (!script) add('csp', { en: 'Content-Security-Policy', id: 'Content-Security-Policy' }, 'warn', 20, { en: 'No script-src or default-src', id: 'Tidak ada script-src atau default-src' })
    else if (script.includes("'unsafe-inline'") || script.includes("'unsafe-eval'")) add('csp', { en: 'Content-Security-Policy', id: 'Content-Security-Policy' }, 'warn', 20, { en: 'Script sources include unsafe-inline or unsafe-eval', id: 'Sumber skrip memuat unsafe-inline atau unsafe-eval' })
    else add('csp', { en: 'Content-Security-Policy', id: 'Content-Security-Policy' }, 'pass', 20, { en: 'Present, no unsafe script sources', id: 'Ada, tanpa sumber skrip yang tidak aman' })
  }

  // X-Content-Type-Options
  const xcto = one(headers, 'x-content-type-options')
  if (xcto?.toLowerCase() === 'nosniff') add('xcto', { en: 'X-Content-Type-Options', id: 'X-Content-Type-Options' }, 'pass', 10, { en: 'nosniff', id: 'nosniff' })
  else if (xcto) add('xcto', { en: 'X-Content-Type-Options', id: 'X-Content-Type-Options' }, 'warn', 10, { en: `Value "${xcto}" should be nosniff`, id: `Nilai "${xcto}" seharusnya nosniff` })
  else add('xcto', { en: 'X-Content-Type-Options', id: 'X-Content-Type-Options' }, 'fail', 10, { en: 'Missing. Set nosniff', id: 'Tidak ada. Isi nosniff' })

  // Framing: CSP frame-ancestors wins, X-Frame-Options is the fallback
  const fa = csp ? cspDirectives(csp).get('frame-ancestors') : undefined
  const xfo = one(headers, 'x-frame-options')?.toUpperCase()
  const frameMsg = { en: 'Clickjacking protection', id: 'Perlindungan clickjacking' }
  if (fa) add('frame', frameMsg, 'pass', 10, { en: 'frame-ancestors in CSP', id: 'frame-ancestors di CSP' })
  else if (xfo === 'DENY' || xfo === 'SAMEORIGIN') add('frame', frameMsg, 'pass', 10, { en: `X-Frame-Options ${xfo}`, id: `X-Frame-Options ${xfo}` })
  else if (xfo) add('frame', frameMsg, 'warn', 10, { en: `X-Frame-Options "${xfo}" is obsolete. Use DENY or frame-ancestors`, id: `X-Frame-Options "${xfo}" sudah usang. Gunakan DENY atau frame-ancestors` })
  else add('frame', frameMsg, 'fail', 10, { en: 'No frame protection. Set frame-ancestors or X-Frame-Options', id: 'Tidak ada proteksi frame. Isi frame-ancestors atau X-Frame-Options' })

  // Referrer-Policy
  const rp = one(headers, 'referrer-policy')?.toLowerCase()
  const rpMsg = { en: 'Referrer-Policy', id: 'Referrer-Policy' }
  const rpStrong = ['no-referrer', 'same-origin', 'strict-origin', 'strict-origin-when-cross-origin', 'origin']
  if (rp && rpStrong.includes(rp)) add('referrer', rpMsg, 'pass', 10, { en: rp, id: rp })
  else if (rp === 'unsafe-url') add('referrer', rpMsg, 'fail', 10, { en: 'unsafe-url sends full URLs to other sites', id: 'unsafe-url mengirim URL lengkap ke situs lain' })
  else if (rp) add('referrer', rpMsg, 'warn', 10, { en: `${rp} leaks more than needed`, id: `${rp} membocorkan lebih banyak dari perlu` })
  else add('referrer', rpMsg, 'warn', 10, { en: 'Not set. The browser default applies', id: 'Tidak diisi. Berlaku default browser' })

  // Permissions-Policy
  add('permissions', { en: 'Permissions-Policy', id: 'Permissions-Policy' },
    one(headers, 'permissions-policy') ? 'pass' : 'warn', 5,
    one(headers, 'permissions-policy') ? { en: 'Present', id: 'Ada' } : { en: 'Not set. Recommended for camera, mic, geolocation', id: 'Tidak diisi. Disarankan untuk kamera, mikrofon, lokasi' })

  // Cross-origin isolation headers
  const coop = one(headers, 'cross-origin-opener-policy')?.toLowerCase()
  add('coop', { en: 'Cross-Origin-Opener-Policy', id: 'Cross-Origin-Opener-Policy' },
    coop === 'same-origin' || coop === 'same-origin-allow-popups' ? 'pass' : 'warn', 5,
    coop ? { en: coop, id: coop } : { en: 'Not set', id: 'Tidak diisi' })
  const corp = one(headers, 'cross-origin-resource-policy')?.toLowerCase()
  add('corp', { en: 'Cross-Origin-Resource-Policy', id: 'Cross-Origin-Resource-Policy' },
    corp === 'same-origin' || corp === 'same-site' ? 'pass' : 'warn', 5,
    corp ? { en: corp, id: corp } : { en: 'Not set', id: 'Tidak diisi' })
  const coep = one(headers, 'cross-origin-embedder-policy')?.toLowerCase()
  add('coep', { en: 'Cross-Origin-Embedder-Policy', id: 'Cross-Origin-Embedder-Policy' },
    coep === 'require-corp' || coep === 'credentialless' ? 'pass' : 'warn', 5,
    coep ? { en: coep, id: coep } : { en: 'Not set. Needed only for cross-origin isolation', id: 'Tidak diisi. Hanya perlu untuk isolasi lintas-origin' })

  // Cookies: names only, values are never shown
  const cookies = all(headers, 'set-cookie')
  if (cookies.length) {
    const rated = cookies.map((c) => {
      const attrs = c.split(';').slice(1).map((a) => a.trim().toLowerCase())
      const name = c.split(';')[0].split('=')[0].trim()
      const sameSite = attrs.find((a) => a.startsWith('samesite='))?.slice(9)
      const secure = attrs.includes('secure')
      const httpOnly = attrs.includes('httponly')
      const problems: Msg[] = []
      let status: Status = 'pass'
      if (!secure) { status = 'fail'; problems.push({ en: 'no Secure', id: 'tanpa Secure' }) }
      if (sameSite === 'none' && !secure) { status = 'fail'; problems.push({ en: 'SameSite=None without Secure', id: 'SameSite=None tanpa Secure' }) }
      if (!httpOnly) { if (status === 'pass') status = 'warn'; problems.push({ en: 'no HttpOnly', id: 'tanpa HttpOnly' }) }
      if (!sameSite) { if (status === 'pass') status = 'warn'; problems.push({ en: 'no SameSite', id: 'tanpa SameSite' }) }
      return { name, status, problems }
    })
    const worst: Status = rated.some((r) => r.status === 'fail') ? 'fail' : rated.some((r) => r.status === 'warn') ? 'warn' : 'pass'
    const bad = rated.filter((r) => r.status !== 'pass')
    const note: Msg = bad.length === 0
      ? { en: `${rated.length} cookie(s) ok`, id: `${rated.length} cookie baik` }
      : { en: bad.map((r) => `${r.name}: ${r.problems.map((p) => p.en).join(', ')}`).join('; '), id: bad.map((r) => `${r.name}: ${r.problems.map((p) => p.id).join(', ')}`).join('; ') }
    add('cookies', { en: 'Cookie flags', id: 'Flag cookie' }, worst, 15, note)
  }

  const earned = checks.reduce((s, c) => s + c.points, 0)
  const total = checks.reduce((s, c) => s + c.max, 0)
  const percent = total ? Math.round((earned / total) * 100) : 0
  const letter = percent >= 90 ? 'A' : percent >= 80 ? 'B' : percent >= 70 ? 'C' : percent >= 60 ? 'D' : 'F'
  return { checks, earned, total, percent, letter }
}
