// OAuth 2.0 / PKCE helpers (RFC 6749, RFC 7636). Pure; uses globalThis.crypto only. Nothing is sent anywhere.

const UNRESERVED = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~'

export function base64url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** code_verifier of `length` (43..128) characters from the RFC 7636 unreserved set, rejection-sampled so no character is favoured. */
export function generateVerifier(length = 64): string {
  const n = Math.min(128, Math.max(43, Math.floor(length) || 64))
  let out = ''
  const limit = 256 - (256 % UNRESERVED.length)
  while (out.length < n) {
    const buf = globalThis.crypto.getRandomValues(new Uint8Array(n * 2))
    for (const b of buf) {
      if (b < limit && out.length < n) out += UNRESERVED[b % UNRESERVED.length]
    }
  }
  return out
}

/** Random URL-safe token for state or nonce. `bytes` of entropy (default 16). */
export function randomToken(bytes = 16): string {
  return base64url(globalThis.crypto.getRandomValues(new Uint8Array(bytes)))
}

export async function challengeS256(verifier: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64url(new Uint8Array(digest))
}

export function verifierProblem(v: string): string | null {
  if (v.length < 43) return 'short'
  if (v.length > 128) return 'long'
  if (/[^A-Za-z0-9\-._~]/.test(v)) return 'chars'
  return null
}

export interface AuthParams {
  endpoint: string
  clientId: string
  redirectUri: string
  scope: string
  responseType: string
  state: string
  nonce: string
  challenge: string
  method: 'S256' | 'plain' | 'none'
  /** Extra "key=value" lines. */
  extra: string
}

/** Parse "k=v" lines (or &-separated) into pairs. Lines without = are ignored. */
export function parsePairs(text: string): [string, string][] {
  const out: [string, string][] = []
  for (const part of text.split(/[\r\n&]+/)) {
    const t = part.trim()
    const i = t.indexOf('=')
    if (i > 0) out.push([t.slice(0, i).trim(), t.slice(i + 1).trim()])
  }
  return out
}

/** Authorization URL. Existing query on the endpoint is kept. Returns null when the endpoint is not an absolute URL. */
export function buildAuthUrl(p: AuthParams): string | null {
  let u: URL
  try { u = new URL(p.endpoint.trim()) } catch { return null }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  const add = (k: string, v: string) => { if (v.trim() !== '') u.searchParams.set(k, v.trim()) }
  add('response_type', p.responseType)
  add('client_id', p.clientId)
  add('redirect_uri', p.redirectUri)
  add('scope', p.scope)
  add('state', p.state)
  add('nonce', p.nonce)
  if (p.method !== 'none') { add('code_challenge', p.challenge); add('code_challenge_method', p.method) }
  for (const [k, v] of parsePairs(p.extra)) u.searchParams.set(k, v)
  return u.toString()
}

export interface Callback {
  where: 'query' | 'fragment' | 'none'
  code?: string
  state?: string
  error?: string
  errorDescription?: string
  accessToken: boolean
  idToken: boolean
  other: [string, string][]
}

/** Read a pasted redirect URL. Parameters may be in the query or the fragment (implicit flow puts tokens in the fragment). */
export function parseCallback(raw: string): Callback | null {
  let u: URL
  try { u = new URL(raw.trim()) } catch { return null }
  const frag = u.hash.replace(/^#/, '')
  const fromFrag = frag.includes('=') ? new URLSearchParams(frag) : null
  const q = u.searchParams
  const where: Callback['where'] = fromFrag && [...fromFrag.keys()].length ? (q.size ? 'query' : 'fragment') : q.size ? 'query' : 'none'
  const get = (k: string) => q.get(k) ?? fromFrag?.get(k) ?? undefined
  const known = new Set(['code', 'state', 'error', 'error_description'])
  const other: [string, string][] = []
  for (const src of [q, fromFrag]) src?.forEach((v, k) => { if (!known.has(k)) other.push([k, v]) })
  return {
    where,
    code: get('code'), state: get('state'), error: get('error'), errorDescription: get('error_description'),
    accessToken: fromFrag?.has('access_token') ?? q.has('access_token'),
    idToken: fromFrag?.has('id_token') ?? q.has('id_token'),
    other,
  }
}

export interface TokenReq { tokenEndpoint: string; clientId: string; clientSecret: string; redirectUri: string; code: string; verifier: string }

export function tokenBody(r: TokenReq): string {
  const p = new URLSearchParams()
  p.set('grant_type', 'authorization_code')
  p.set('code', r.code)
  p.set('redirect_uri', r.redirectUri)
  p.set('client_id', r.clientId)
  if (r.verifier) p.set('code_verifier', r.verifier)
  if (r.clientSecret) p.set('client_secret', r.clientSecret)
  return p.toString()
}

export function tokenCurl(r: TokenReq): string {
  const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`
  const p = new URLSearchParams()
  p.set('grant_type', 'authorization_code')
  const lines = [`curl -X POST ${q(r.tokenEndpoint)}`, `  -H 'Content-Type: application/x-www-form-urlencoded'`]
  const add = (k: string, v: string) => lines.push(`  --data-urlencode ${q(`${k}=${v}`)}`)
  add('grant_type', 'authorization_code')
  add('code', r.code)
  add('redirect_uri', r.redirectUri)
  add('client_id', r.clientId)
  if (r.verifier) add('code_verifier', r.verifier)
  if (r.clientSecret) add('client_secret', r.clientSecret)
  return lines.join(' \\\n')
}

export type Level = 'ok' | 'warn' | 'bad'
export interface Check { key: string; level: Level }

/** Checklist keys; the component supplies wording. */
export function checklist(p: AuthParams, state: { sentState: string; cbState?: string }): Check[] {
  const out: Check[] = []
  const rt = p.responseType.trim()
  out.push({ key: rt === 'code' ? 'flowCode' : rt === '' ? 'flowMissing' : 'flowImplicit', level: rt === 'code' ? 'ok' : rt === '' ? 'warn' : 'bad' })
  out.push({ key: p.method === 'S256' ? 'pkceS256' : p.method === 'plain' ? 'pkcePlain' : 'pkceNone', level: p.method === 'S256' ? 'ok' : p.method === 'plain' ? 'warn' : 'bad' })
  const r = p.redirectUri.trim()
  let redirect: Level = 'ok'
  let rKey = 'redirectOk'
  if (r === '') { redirect = 'warn'; rKey = 'redirectMissing' }
  else {
    try {
      const ru = new URL(r)
      if (ru.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(ru.hostname)) { redirect = 'bad'; rKey = 'redirectHttp' }
      else if (r.includes('*')) { redirect = 'bad'; rKey = 'redirectWildcard' }
      else if (ru.hash) { redirect = 'bad'; rKey = 'redirectFragment' }
    } catch { redirect = 'bad'; rKey = 'redirectRelative' }
  }
  out.push({ key: rKey, level: redirect })
  out.push({ key: p.state.trim() ? 'stateSet' : 'stateMissing', level: p.state.trim() ? 'ok' : 'bad' })
  if (state.cbState !== undefined) {
    const match = state.cbState !== '' && state.cbState === state.sentState
    out.push({ key: match ? 'stateMatch' : 'stateMismatch', level: match ? 'ok' : 'bad' })
  }
  if (/\bopenid\b/.test(p.scope)) out.push({ key: p.nonce.trim() ? 'nonceSet' : 'nonceMissing', level: p.nonce.trim() ? 'ok' : 'warn' })
  return out
}
