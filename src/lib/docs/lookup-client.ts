/**
 * Browser-side reference lookup. DOIs go straight from the browser to Crossref (then the DOI registry), ISBNs to Open Library
 * (then Google Books); web pages and arXiv IDs go through this app's own server route because other sites block browser reads.
 * Only the identifier the user pasted is sent.
 */
import { cslToRef, openLibraryToRef, openLibrarySearchToRef, googleBooksToRef, looksSpammy, fillEmpty, type Detected, type RefData } from './lookup'
import { blankRef } from './citations'

export class LookupError extends Error {}
export interface LookupResult { ref: RefData; source: string; /** Things the person should double-check about this result. */ notes?: string[] }

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function withTimeout(signal: AbortSignal | undefined, ms = 10000): AbortSignal {
  const t = AbortSignal.timeout(ms)
  return signal ? AbortSignal.any([signal, t]) : t
}

async function getJson(url: string, who: string, init: RequestInit, signal?: AbortSignal): Promise<{ status: number; json: unknown }> {
  try {
    const res = await fetch(url, { ...init, signal: withTimeout(signal) })
    if (!res.ok) return { status: res.status, json: null }
    return { status: res.status, json: await res.json() }
  } catch (e) {
    if (signal?.aborted) throw e
    if (e instanceof DOMException && e.name === 'TimeoutError') throw new LookupError(`${who} took too long to answer. Try again in a moment.`)
    throw new LookupError(`Could not reach ${who}. Check your connection.`)
  }
}

const encDoi = (doi: string) => doi.split('/').map(encodeURIComponent).join('/')

async function viaServer(body: Record<string, string>, signal?: AbortSignal): Promise<{ ref: RefData; doi?: string; source: string }> {
  let res: Response
  try {
    res = await fetch('/api/tools/cite-lookup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: withTimeout(signal, 20000) })
  } catch (e) {
    if (signal?.aborted) throw e
    throw new LookupError('Could not reach the lookup service. Check your connection.')
  }
  const j = (await res.json().catch(() => ({}))) as { error?: string; ref?: RefData; doi?: string; source?: string }
  if (!res.ok || !j.ref) throw new LookupError(j.error ?? 'Could not look that up.')
  return { ref: j.ref, doi: j.doi, source: j.source ?? 'the web page' }
}

async function lookupDoi(doi: string, signal?: AbortSignal): Promise<LookupResult> {
  if (/^10\.48550\/arxiv\./i.test(doi)) return lookupOne({ kind: 'arxiv', value: doi.replace(/^10\.48550\/arxiv\./i, ''), raw: doi }, signal)
  const cr = await getJson(`https://api.crossref.org/works/${encDoi(doi)}`, 'Crossref', {}, signal)
  const msg = (cr.json as { message?: Record<string, unknown> } | null)?.message
  if (msg) return { ref: cslToRef(msg), source: 'Crossref' }
  // Not a Crossref DOI (for example DataCite): ask the DOI registry for CSL JSON.
  try {
    const reg = await getJson(`https://doi.org/${encDoi(doi)}`, 'the DOI registry', { headers: { Accept: 'application/vnd.citationstyles.csl+json' } }, signal)
    if (reg.json && typeof reg.json === 'object') return { ref: cslToRef(reg.json as Record<string, unknown>), source: 'the DOI registry' }
  } catch (e) { if (signal?.aborted) throw e }
  throw new LookupError('No record was found for this DOI. Check it for typos.')
}

/** Try the sources in order of how well they match this exact edition, rejecting junk records along the way. */
async function lookupIsbn(isbn: string, signal?: AbortSignal): Promise<LookupResult> {
  const quiet = async <T,>(p: Promise<T>): Promise<T | null> => { try { return await p } catch (e) { if (signal?.aborted) throw e; return null } }
  // 1. Open Library edition record: matches this edition's year and publisher.
  const ol = await quiet(getJson(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`, 'Open Library', {}, signal))
  const rec = (ol?.json as Record<string, Record<string, unknown>> | null)?.[`ISBN:${isbn}`]
  if (rec?.title) {
    const ref = openLibraryToRef(rec, isbn)
    if (!looksSpammy(ref)) return { ref, source: 'Open Library' }
  }
  // 2. Google Books: good data, but its anonymous daily quota is shared and often used up.
  const gb = await quiet(getJson(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}&maxResults=1`, 'Google Books', {}, signal))
  const gref = gb?.json ? googleBooksToRef(gb.json as Record<string, unknown>, isbn) : null
  if (gref && !looksSpammy(gref)) return { ref: gref, source: 'Google Books' }
  // 3. Open Library work record: curated title and authors, but the year is the first publication year.
  const ws = await quiet(getJson(`https://openlibrary.org/search.json?isbn=${isbn}&fields=title,author_name,first_publish_year,publisher&limit=1`, 'Open Library', {}, signal))
  const doc = (ws?.json as { docs?: Record<string, unknown>[] } | null)?.docs?.[0]
  const wref = doc ? openLibrarySearchToRef(doc, isbn) : null
  if (wref && !looksSpammy(wref)) return { ref: wref, source: 'Open Library (work record)', notes: ['The year is when the work was first published. Check it against your edition.'] }
  throw new LookupError('No reliable record was found for this ISBN. Add it by hand, or paste the DOI if the book has one.')
}

export async function lookupOne(d: Detected, signal?: AbortSignal): Promise<LookupResult> {
  if (d.kind === 'doi') return lookupDoi(d.value, signal)
  if (d.kind === 'isbn') return lookupIsbn(d.value, signal)
  if (d.kind === 'arxiv') {
    const r = await viaServer({ arxiv: d.value }, signal)
    return { ref: r.ref, source: r.source }
  }
  const r = await viaServer({ url: d.value }, signal)
  if (r.doi) {
    // A scholarly page: prefer the publisher's own record from Crossref, fall back to what the page said.
    try {
      const better = await lookupDoi(r.doi, signal)
      return { ref: { ...r.ref, ...Object.fromEntries(Object.entries(better.ref).filter(([, v]) => v)) } as RefData, source: 'Crossref (found through the page)' }
    } catch (e) { if (signal?.aborted) throw e }
  }
  return { ref: { ...r.ref, accessed: r.ref.type === 'website' ? today() : '' }, source: r.source }
}

/** A new library entry from lookup data. Websites get today's date as the accessed date. */
export function refFromLookup(data: RefData) {
  return { ...blankRef(data.type), ...data, accessed: data.accessed || (data.type === 'website' ? today() : '') }
}

/** Fill empty fields of an existing reference from lookup data without overwriting anything typed. */
export const mergeLookup = fillEmpty
