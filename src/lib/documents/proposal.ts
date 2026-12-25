/** Quote / proposal: totals with discount and PPN, plus document blocks. Pure. Rupiah, whole numbers. */
import type { Block } from '../agreements/engine.ts'
import { formatDate, groupDigits } from '../letters/engine.ts'
import { rupiahWords } from '../letters/terbilang.ts'
import type { DocLang } from './minutes.ts'

export interface QuoteItem { desc: string; qty: number; unit: number }
export interface Quote {
  lang: DocLang
  number: string
  date: string
  validTo: string
  from: string
  client: string
  project: string
  items: QuoteItem[]
  discountMode: 'pct' | 'amt'
  discount: number
  ppnOn: boolean
  /** Confirm the current rate before issuing. Default comes from src/data/ppn-id.ts */
  ppnPct: number
  /** One term per line */
  terms: string
}

export interface QuoteTotals {
  lines: number[]
  subtotal: number
  discount: number
  base: number
  ppn: number
  total: number
}

// ponytail: whole rupiah per line, no decimals or other currencies. Add a currency field when needed.
/** Each line rounded to whole rupiah. Discount clamped to 0..subtotal. PPN on the discounted base. */
export function quoteTotals(q: Quote): QuoteTotals {
  const lines = q.items.map((i) => Math.round((Number(i.qty) || 0) * (Number(i.unit) || 0)))
  const subtotal = lines.reduce((a, b) => a + b, 0)
  const raw = q.discountMode === 'pct' ? Math.round((subtotal * (Number(q.discount) || 0)) / 100) : Math.round(Number(q.discount) || 0)
  const discount = Math.min(Math.max(raw, 0), subtotal)
  const base = subtotal - discount
  const ppn = q.ppnOn ? Math.round((base * (Number(q.ppnPct) || 0)) / 100) : 0
  return { lines, subtotal, discount, base, ppn, total: base + ppn }
}

/** Problems that would make the quote wrong. Shown above the preview. */
export function quoteWarnings(q: Quote): string[] {
  const w: string[] = []
  if (!q.items.some((i) => i.desc.trim())) w.push(q.lang === 'id' ? 'Belum ada item penawaran.' : 'No items yet.')
  q.items.forEach((i, n) => {
    if (i.desc.trim() && (!(i.qty > 0) || !Number.isFinite(i.qty))) w.push(q.lang === 'id' ? `Item ${n + 1}: jumlah harus lebih dari 0.` : `Item ${n + 1}: quantity must be above 0.`)
    if (!(i.unit >= 0) || !Number.isFinite(i.unit)) w.push(q.lang === 'id' ? `Item ${n + 1}: harga tidak valid.` : `Item ${n + 1}: price is not valid.`)
  })
  if (q.discountMode === 'pct' && (q.discount < 0 || q.discount > 100)) w.push(q.lang === 'id' ? 'Diskon persen harus 0 sampai 100.' : 'Discount percent must be 0 to 100.')
  if (q.discountMode === 'amt' && q.discount < 0) w.push(q.lang === 'id' ? 'Diskon tidak boleh negatif.' : 'Discount cannot be negative.')
  if (q.ppnOn && (q.ppnPct < 0 || q.ppnPct > 100)) w.push(q.lang === 'id' ? 'Tarif PPN di luar 0 sampai 100.' : 'VAT rate outside 0 to 100.')
  if (q.validTo && q.date && q.validTo < q.date) w.push(q.lang === 'id' ? 'Berlaku sampai lebih awal dari tanggal penawaran.' : 'Valid-until date is before the quote date.')
  return w
}

const rp = (n: number) => `Rp ${groupDigits(n)}`
const dt = (v: string, lang: DocLang) => formatDate(v, lang) || v

export function quoteBlocks(q: Quote, t: QuoteTotals): Block[] {
  const id = q.lang === 'id'
  const label = id
    ? { title: 'Penawaran Harga', no: 'Nomor', date: 'Tanggal', valid: 'Berlaku sampai', to: 'Kepada', project: 'Proyek', items: 'Rincian', idx: 'No', desc: 'Deskripsi', qty: 'Jumlah', unit: 'Harga satuan', amount: 'Jumlah (Rp)', summary: 'Ringkasan', sub: 'Subtotal', disc: 'Diskon', dpp: 'Dasar pengenaan pajak', ppn: 'PPN', total: 'Total', words: 'Terbilang', terms: 'Syarat dan ketentuan', regards: 'Hormat kami' }
    : { title: 'Quotation', no: 'No.', date: 'Date', valid: 'Valid until', to: 'To', project: 'Project', items: 'Items', idx: 'No', desc: 'Description', qty: 'Qty', unit: 'Unit price', amount: 'Amount (IDR)', summary: 'Summary', sub: 'Subtotal', disc: 'Discount', dpp: 'Taxable base', ppn: 'VAT', total: 'Total', words: 'In words', terms: 'Terms', regards: 'Regards' }
  const out: Block[] = [{ kind: 'title', text: label.title }]
  const head: string[] = []
  if (q.number.trim()) head.push(`${label.no}: ${q.number.trim()}`)
  if (q.date) head.push(`${label.date}: ${dt(q.date, q.lang)}`)
  if (q.validTo) head.push(`${label.valid}: ${dt(q.validTo, q.lang)}`)
  if (head.length) out.push({ kind: 'p', text: head.join('\n') })
  if (q.client.trim()) out.push({ kind: 'p', text: `${label.to}:\n${q.client.trim()}` })
  if (q.project.trim()) out.push({ kind: 'p', text: `${label.project}: ${q.project.trim()}` })

  const items = q.items.filter((i) => i.desc.trim())
  out.push({
    kind: 'table',
    title: label.items,
    headers: [label.idx, label.desc, label.qty, label.unit, label.amount],
    rows: items.map((i, n) => {
      const k = q.items.indexOf(i)
      return [String(n + 1), i.desc.trim(), String(Number(i.qty) || 0), groupDigits(Number(i.unit) || 0), groupDigits(t.lines[k])]
    }),
  })

  const discLabel = q.discountMode === 'pct' ? `${label.disc} (${q.discount}%)` : label.disc
  const sum: string[][] = [[label.sub, rp(t.subtotal)]]
  if (t.discount > 0) sum.push([discLabel, `-${rp(t.discount)}`], [label.dpp, rp(t.base)])
  if (q.ppnOn) sum.push([`${label.ppn} (${q.ppnPct}%)`, rp(t.ppn)])
  out.push({ kind: 'table', title: label.summary, headers: [label.summary, label.amount], rows: sum, totals: [label.total, rp(t.total)] })
  if (id && t.total >= 0) out.push({ kind: 'p', text: `${label.words}: ${rupiahWords(t.total)}` })

  const terms = q.terms.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
  if (terms.length) out.push({ kind: 'heading', text: label.terms }, { kind: 'p', text: terms.map((s, n) => `${n + 1}. ${s}`).join('\n') })
  if (q.from.trim()) out.push({ kind: 'p', text: `${label.regards},\n\n${q.from.trim()}` })
  return out
}
