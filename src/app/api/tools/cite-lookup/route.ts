import { NextRequest, NextResponse } from 'next/server'
import dns from 'node:dns/promises'
import net from 'node:net'
import { isPrivateIp } from '@/lib/docs/netguard'
import { arxivToRef, pageMetaToRef } from '@/lib/docs/lookup'

/**
 * Looks up citation metadata for web pages and arXiv IDs. Browsers cannot read other sites' pages (CORS), so this
 * route fetches the page for the user and returns only the extracted metadata. It refuses anything that is not a
 * public website (no localhost, private or link-local addresses, odd ports or credentials), re-checks every redirect,
 * and limits time and size.
 * ponytail: DNS is resolved once for the check and again by fetch (a rebinding window); pin the address with a custom
 * undici dispatcher if this route ever serves untrusted traffic at scale. Rate limiting is per process memory only.
 */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_BYTES = 1_500_000
const TIMEOUT_MS = 8000
const MAX_REDIRECTS = 4
const LIMIT = 30 // requests per IP per minute

class LookupError extends Error {}

const hits = new Map<string, number[]>()
function limited(ip: string): boolean {
  const now = Date.now()
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000)
  recent.push(now)
  hits.set(ip, recent)
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < 60_000)) hits.delete(k)
  return recent.length > LIMIT
}

async function assertPublic(u: URL) {
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new LookupError('Only http and https addresses can be looked up.')
  if (u.username || u.password) throw new LookupError('Addresses with a username or password are not supported.')
  if (u.port && u.port !== '80' && u.port !== '443') throw new LookupError('Only standard web ports are supported.')
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) throw new LookupError('That address is not a public website.')
  let addrs: { address: string }[]
  try {
    addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true })
  } catch {
    throw new LookupError('That website address could not be found.')
  }
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) throw new LookupError('That address is not a public website.')
}

async function fetchText(start: string, accept = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'): Promise<{ text: string; finalUrl: string }> {
  let url = new URL(start)
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublic(url)
    const res = await fetch(url, {
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; GaweCiteBot/1.0)', Accept: accept },
    })
    const loc = res.headers.get('location')
    if (res.status >= 300 && res.status < 400 && loc) { url = new URL(loc, url); continue }
    if (!res.ok) throw new LookupError(`The website answered with status ${res.status}.`)
    const type = res.headers.get('content-type') ?? ''
    if (!/html|xml/i.test(type)) throw new LookupError(`That address is not a web page (it returned ${type.split(';')[0] || 'unknown data'}).`)
    const reader = res.body?.getReader()
    if (!reader) throw new LookupError('The website sent an empty answer.')
    const chunks: Uint8Array[] = []
    let total = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.length
      chunks.push(value)
      if (total > MAX_BYTES) { await reader.cancel(); break } // metadata lives in the head, so a cut page is fine
    }
    const bytes = new Uint8Array(total)
    let o = 0
    for (const c of chunks) { bytes.set(c, o); o += c.length }
    const label = /charset=([\w-]+)/i.exec(type)?.[1] ?? 'utf-8'
    let text: string
    try { text = new TextDecoder(label).decode(bytes) } catch { text = new TextDecoder('utf-8').decode(bytes) }
    return { text, finalUrl: url.toString() }
  }
  throw new LookupError('The website redirected too many times.')
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local'
  if (limited(ip)) return NextResponse.json({ error: 'Too many lookups. Wait a minute and try again.' }, { status: 429 })
  try {
    const body = (await req.json()) as { url?: unknown; arxiv?: unknown }
    if (typeof body.arxiv === 'string') {
      const id = body.arxiv.trim()
      if (!/^(\d{4}\.\d{4,5}|[a-z-]+(\.[A-Z]{2})?\/\d{7})(v\d+)?$/.test(id)) throw new LookupError('That does not look like an arXiv ID.')
      const { text } = await fetchText(`https://export.arxiv.org/api/query?id_list=${encodeURIComponent(id)}`, 'application/atom+xml,application/xml,text/xml')
      const ref = arxivToRef(text, id)
      if (!ref) throw new LookupError('arXiv has no paper with that ID.')
      return NextResponse.json({ ref, source: 'arXiv' })
    }
    if (typeof body.url === 'string' && body.url.length <= 2000) {
      let u: URL
      try { u = new URL(body.url) } catch { throw new LookupError('That is not a valid web address.') }
      const { text, finalUrl } = await fetchText(u.toString())
      const { ref, doi } = pageMetaToRef(text, finalUrl)
      if (!ref.title) throw new LookupError('That page has no title or citation details to read.')
      return NextResponse.json({ ref, doi, source: 'the web page' })
    }
    return NextResponse.json({ error: 'Send a url or an arxiv ID.' }, { status: 400 })
  } catch (e) {
    if (e instanceof LookupError) return NextResponse.json({ error: e.message }, { status: 422 })
    const timedOut = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')
    return NextResponse.json({ error: timedOut ? 'The website took too long to answer.' : 'Could not load that page.' }, { status: 502 })
  }
}
