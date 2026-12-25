/**
 * Schema.org JSON-LD builder. Pure logic, no DOM, no React.
 * Types and required properties come from src/data/schema-types.ts.
 */
import { data } from '../../data/schema-types.ts'
import type { SchemaField, SchemaTypeDef } from '../../data/schema-types.ts'

export interface Msg { en: string; id: string }
export type Values = Record<string, string>

export const SCHEMA_TYPES: SchemaTypeDef[] = data.values.types

export function schemaTypeDef(type: string): SchemaTypeDef | undefined {
  return SCHEMA_TYPES.find((t) => t.type === type)
}

const OFFER_KEYS = new Set(['price', 'priceCurrency'])

export function isHttpUrl(s: string): boolean {
  try {
    const u = new URL(s)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

/** yyyy-mm-dd that is a real calendar day (rejects 2024-02-30). */
export function isIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

const lines = (raw: string) => raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)

/** "Left | Right" per line. Returns the pairs, or the 1-based line numbers that are malformed. */
function pairs(raw: string): { pairs: [string, string][]; bad: number[] } {
  const out: [string, string][] = []
  const bad: number[] = []
  lines(raw).forEach((line, i) => {
    const at = line.indexOf('|')
    const left = at < 0 ? '' : line.slice(0, at).trim()
    const right = at < 0 ? '' : line.slice(at + 1).trim()
    if (left && right) out.push([left, right])
    else bad.push(i + 1)
  })
  return { pairs: out, bad }
}

function convert(f: SchemaField, raw: string): { value?: unknown; error?: Msg } {
  const bad = (en: string, id: string) => ({ error: { en: `${f.label}: ${en}`, id: `${f.labelId}: ${id}` } })
  switch (f.kind) {
    case 'text':
      return { value: raw }
    case 'url':
      return isHttpUrl(raw) ? { value: raw } : bad('must be a full http or https URL', 'harus URL http atau https lengkap')
    case 'urls': {
      const list = lines(raw)
      const badLine = list.find((u) => !isHttpUrl(u))
      return badLine ? bad(`not a full URL: ${badLine}`, `bukan URL lengkap: ${badLine}`) : { value: list }
    }
    case 'date':
      return isIsoDate(raw) ? { value: raw } : bad('use yyyy-mm-dd', 'gunakan yyyy-mm-dd')
    case 'person':
      return { value: { '@type': 'Person', name: raw } }
    case 'brand':
      return { value: { '@type': 'Brand', name: raw } }
    case 'address':
      return { value: { '@type': 'PostalAddress', streetAddress: raw } }
    case 'place':
      return { value: { '@type': 'Place', name: raw } }
    case 'faq': {
      const { pairs: p, bad: lines_ } = pairs(raw)
      if (lines_.length) return bad(`line ${lines_.join(', ')} needs "Question | Answer"`, `baris ${lines_.join(', ')} harus "Pertanyaan | Jawaban"`)
      return {
        value: p.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
      }
    }
    case 'crumbs': {
      const { pairs: p, bad: lines_ } = pairs(raw)
      if (lines_.length) return bad(`line ${lines_.join(', ')} needs "Name | URL"`, `baris ${lines_.join(', ')} harus "Nama | URL"`)
      const notUrl = p.find(([, u]) => !isHttpUrl(u))
      if (notUrl) return bad(`not a full URL: ${notUrl[1]}`, `bukan URL lengkap: ${notUrl[1]}`)
      return {
        value: p.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
      }
    }
  }
}

export interface JsonLdResult {
  ok: boolean
  object: Record<string, unknown> | null
  /** Pretty JSON of the object (without the script tag). */
  json: string
  /** <script type="application/ld+json"> block, safe to paste into HTML head or body. */
  script: string
  errors: Msg[]
}

/** Build the object for one type. Missing required values and bad formats are listed in errors. */
export function buildJsonLd(type: string, values: Values): JsonLdResult {
  const def = schemaTypeDef(type)
  if (!def) {
    return { ok: false, object: null, json: '', script: '', errors: [{ en: 'Unknown type', id: 'Tipe tidak dikenal' }] }
  }
  const errors: Msg[] = []
  const obj: Record<string, unknown> = { '@context': 'https://schema.org', '@type': def.type }

  for (const f of def.fields) {
    if (def.type === 'Product' && OFFER_KEYS.has(f.key)) continue
    const raw = (values[f.key] ?? '').trim()
    if (!raw) {
      if (def.required.includes(f.key)) errors.push({ en: `Missing required: ${f.label}`, id: `Wajib diisi: ${f.labelId}` })
      continue
    }
    const r = convert(f, raw)
    if (r.error) errors.push(r.error)
    else obj[f.prop ?? f.key] = r.value
  }

  // Product price goes in an Offer; currency is required with it.
  if (def.type === 'Product' && values.price?.trim()) {
    const cur = values.priceCurrency?.trim() ?? ''
    if (!cur) errors.push({ en: 'Price needs a currency code (for example IDR)', id: 'Harga perlu kode mata uang (misalnya IDR)' })
    obj.offers = { '@type': 'Offer', price: values.price.trim(), priceCurrency: cur }
  }

  const ok = errors.length === 0
  const json = JSON.stringify(obj, null, 2)
  return {
    ok,
    object: obj,
    json,
    // "<" escaped so a value like "</script>" cannot close the tag early.
    script: `<script type="application/ld+json">\n${json.replace(/</g, '\\u003c')}\n</script>`,
    errors,
  }
}

/** Example values per type, used by the "Try an example" chips. */
export const EXAMPLES: Record<string, Values> = {
  Organization: { name: 'Toko Kopi Kalabaru', url: 'https://example.com', logo: 'https://example.com/logo.png', description: 'Kopi sangrai lokal untuk rumah.', sameAs: 'https://instagram.com/example' },
  Article: { headline: 'Cara merawat mesin espresso', author: 'Dewi Lestari', datePublished: '2026-01-15', url: 'https://example.com/blog/merawat-espresso' },
  FAQPage: { faq: 'Apakah ada ongkir?| Gratis untuk pembelian di atas Rp150.000.\nBerapa lama pengiriman? | Dua sampai tiga hari kerja.' },
}
