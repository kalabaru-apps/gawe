'use client'

/** Invoice & Receipt Editor. Itemised invoices with tax, discount and a print-exact A4/Letter layout. */
import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Download, Plus, Printer, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextInput, TextArea, Select, Seg, Btn, IconBtn, Notice, Section } from '@/components/domain'
import { PrintSheet } from '@/components/tools/shared/PrintSheet'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBlob } from '@/lib/imaging'
import {
  CURRENCIES, computeTotals, formatMoney, parseNum, toMinor, suggestNumber, addDays, linesToCsv,
  type Line, type Discount, type Totals,
} from '@/lib/docs/invoice'

type Mode = 'invoice' | 'receipt'
type Terms = 'receipt' | '7' | '14' | '30' | 'custom'
type Paper = 'A4' | 'Letter'

interface Doc {
  mode: Mode
  bizName: string; bizAddr: string; bizEmail: string; bizPhone: string; bizTax: string
  clientName: string; clientAddr: string; clientEmail: string
  number: string; issue: string; terms: Terms; customDue: string
  currency: string
  lines: Line[]
  discount: Discount
  taxRate: string; shipping: string; paid: string
  payMethod: string; payDate: string
  notes: string; payTerms: string
  paper: Paper
}
interface Saved { name: string; doc: Doc }

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const sample = (): Doc => {
  const date = today()
  return {
    mode: 'invoice',
    bizName: 'Kalabaru Design Studio', bizAddr: '24 Harbour Street\nAuckland 1010', bizEmail: 'hello@kalabaru.example', bizPhone: '+64 9 555 0142', bizTax: 'Tax ID 123-456-789',
    clientName: 'Northwind Traders', clientAddr: '8 Market Lane\nWellington 6011', clientEmail: 'accounts@northwind.example',
    number: suggestNumber(date, 1), issue: date, terms: '14', customDue: '',
    currency: 'USD',
    lines: [
      { desc: 'Brand identity design', qty: '1', price: '1200.00', tax: '' },
      { desc: 'Website mockups (per page)', qty: '5', price: '150.00', tax: '' },
    ],
    discount: { type: 'percent', value: '5' },
    taxRate: '10', shipping: '0', paid: '0',
    payMethod: 'Bank transfer', payDate: date,
    notes: 'Thank you for your business.',
    payTerms: 'Pay by bank transfer.\nAccount name: Kalabaru Design Studio\nIBAN: 0000 0000 0000 0000',
    paper: 'A4',
  }
}

const str = (v: unknown, d: string) => (typeof v === 'string' ? v : d)

function hydrate(raw: unknown): Doc {
  const base = sample()
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Record<string, unknown>
  const out = { ...base }
  for (const k of Object.keys(base) as (keyof Doc)[]) {
    if (typeof base[k] === 'string') (out as Record<string, unknown>)[k] = str(r[k], base[k] as string)
  }
  if (r.mode === 'receipt') out.mode = 'receipt'
  if (['receipt', '7', '14', '30', 'custom'].includes(r.terms as string)) out.terms = r.terms as Terms
  if (r.paper === 'Letter') out.paper = 'Letter'
  if (!CURRENCIES.includes(out.currency)) out.currency = 'USD'
  if (Array.isArray(r.lines)) {
    out.lines = r.lines.slice(0, 200).map((l) => {
      const x = (l ?? {}) as Record<string, unknown>
      return { desc: str(x.desc, ''), qty: str(x.qty, '1'), price: str(x.price, ''), tax: str(x.tax, '') }
    })
  }
  const d = r.discount as Record<string, unknown> | undefined
  if (d) out.discount = { type: d.type === 'fixed' ? 'fixed' : 'percent', value: str(d.value, '') }
  return out
}

function dueText(d: Doc): string {
  if (d.terms === 'receipt') return 'Due on receipt'
  if (d.terms === 'custom') return d.customDue || '—'
  return addDays(d.issue, Number(d.terms)) || '—'
}

/** Downscale to max 240 px wide; keep only when the data URL is under 150 KB. */
async function loadLogo(file: File): Promise<string> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, 240 / bmp.width)
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(bmp.width * scale))
  c.height = Math.max(1, Math.round(bmp.height * scale))
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available in this browser.')
  ctx.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  let url = c.toDataURL('image/png')
  if (url.length * 0.75 > 150_000) {
    ctx.globalCompositeOperation = 'destination-over'
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, c.width, c.height)
    url = c.toDataURL('image/jpeg', 0.8)
  }
  if (url.length * 0.75 > 150_000) throw new Error('That logo is still over 150 KB after shrinking. Try a simpler image.')
  return url
}

function InvoiceDoc({ doc, totals, logo }: { doc: Doc; totals: Totals; logo: string }) {
  const rec = doc.mode === 'receipt'
  const m = (n: number) => formatMoney(n, doc.currency)
  const dash = (v: string) => v.trim() || '—'
  const showTax = doc.lines.some((l) => l.tax.trim() !== '') || (parseNum(doc.taxRate) ?? 0) > 0
  return (
    <div style={{ containerType: 'inline-size', width: '100%' }}>
      <div className="relative bg-white text-[#1a1f2e]" style={{ fontSize: '2.05cqw', lineHeight: 1.4, padding: '4cqw', minHeight: doc.paper === 'A4' ? '140cqw' : '129cqw', printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}>
        <header className="flex items-start justify-between gap-[3cqw]">
          <div className="min-w-0">
            {logo && <img src={logo} alt="" style={{ maxWidth: '24cqw', maxHeight: '12cqw', marginBottom: '1.5cqw' }} />}
            <p className="font-bold" style={{ fontSize: '2.6cqw' }}>{dash(doc.bizName)}</p>
            <p className="whitespace-pre-line">{doc.bizAddr}</p>
            <p>{doc.bizEmail}</p>
            <p>{doc.bizPhone}</p>
            <p>{doc.bizTax}</p>
          </div>
          <div className="text-right">
            <p className="font-bold tracking-wide" style={{ fontSize: '5cqw', color: '#2b4c9b' }}>{rec ? 'RECEIPT' : 'INVOICE'}</p>
            <p className="tabular-nums"><b>No.</b> {dash(doc.number)}</p>
            <p className="tabular-nums"><b>Issued</b> {dash(doc.issue)}</p>
            {rec ? <p className="tabular-nums"><b>Paid on</b> {dash(doc.payDate)}</p> : <p className="tabular-nums"><b>Due</b> {dueText(doc)}</p>}
            {rec && <p><b>Method</b> {dash(doc.payMethod)}</p>}
          </div>
        </header>

        <section style={{ marginTop: '3.5cqw' }}>
          <p className="font-bold uppercase" style={{ fontSize: '1.7cqw', color: '#5b6275' }}>{rec ? 'Received from' : 'Bill to'}</p>
          <p className="font-bold">{dash(doc.clientName)}</p>
          <p className="whitespace-pre-line">{doc.clientAddr}</p>
          <p>{doc.clientEmail}</p>
        </section>

        <table className="w-full border-collapse" style={{ marginTop: '3.5cqw' }}>
          <thead>
            <tr className="text-left" style={{ background: '#eef1f7' }}>
              <th style={{ padding: '1cqw' }}>Description</th>
              <th className="text-right" style={{ padding: '1cqw' }}>Qty</th>
              <th className="text-right" style={{ padding: '1cqw' }}>Unit price</th>
              {showTax && <th className="text-right" style={{ padding: '1cqw' }}>Tax</th>}
              <th className="text-right" style={{ padding: '1cqw' }}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {doc.lines.map((l, i) => (
              <tr key={i} style={{ borderBottom: '0.2cqw solid #d5dae6' }}>
                <td style={{ padding: '1cqw' }} className="whitespace-pre-line">{l.desc || '—'}</td>
                <td className="text-right tabular-nums" style={{ padding: '1cqw' }}>{l.qty}</td>
                <td className="text-right tabular-nums" style={{ padding: '1cqw' }}>{l.price}</td>
                {showTax && <td className="text-right tabular-nums" style={{ padding: '1cqw' }}>{(l.tax.trim() || doc.taxRate || '0') + '%'}</td>}
                <td className="text-right tabular-nums" style={{ padding: '1cqw' }}>{m(totals.lineTotals[i])}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="ml-auto" style={{ marginTop: '3cqw', width: '48cqw' }}>
          <Tot k="Subtotal" v={m(totals.subtotal)} />
          {totals.discount > 0 && <Tot k="Discount" v={'−' + m(totals.discount)} />}
          {totals.tax > 0 && <Tot k="Tax" v={m(totals.tax)} />}
          {totals.shipping > 0 && <Tot k="Shipping" v={m(totals.shipping)} />}
          <Tot k="Total" v={m(totals.total)} strong />
          {totals.paid > 0 && <Tot k="Amount paid" v={'−' + m(totals.paid)} />}
          <Tot k={rec ? 'Balance' : 'Balance due'} v={m(totals.balance)} strong />
        </dl>

        {(doc.notes.trim() || doc.payTerms.trim()) && (
          <footer className="grid grid-cols-2 gap-[3cqw]" style={{ marginTop: '5cqw' }}>
            {doc.notes.trim() && <div><p className="font-bold">Notes</p><p className="whitespace-pre-line">{doc.notes}</p></div>}
            {doc.payTerms.trim() && <div><p className="font-bold">Payment terms</p><p className="whitespace-pre-line">{doc.payTerms}</p></div>}
          </footer>
        )}

        {rec && (
          <div
            className="absolute font-bold"
            style={{ right: '8cqw', top: '30cqw', transform: 'rotate(-14deg)', border: '0.7cqw solid #1f8a4c', color: '#1f8a4c', padding: '0.5cqw 3cqw', fontSize: '7cqw', letterSpacing: '0.3cqw', opacity: 0.8 }}
            aria-label="Paid"
          >
            PAID
          </div>
        )}
      </div>
    </div>
  )
}

function Tot({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-[2cqw] tabular-nums ${strong ? 'font-bold' : ''}`} style={{ padding: '0.5cqw 0', borderTop: strong ? '0.3cqw solid #1a1f2e' : undefined }}>
      <dt>{k}</dt><dd>{v}</dd>
    </div>
  )
}

export default function InvoiceEditor({ onOutput, initialState }: ToolProps) {
  const [doc, setDoc] = useState<Doc>(() => hydrate(initialState?.doc))
  const [saved, setSaved] = useState<Saved[]>(() =>
    Array.isArray(initialState?.saved)
      ? (initialState!.saved as { name?: unknown; doc?: unknown }[]).slice(0, 20).map((s) => ({ name: str(s?.name, 'Saved'), doc: hydrate(s?.doc) }))
      : [],
  )
  const [logo, setLogo] = useState('')
  const [logoErr, setLogoErr] = useState('')
  const [view, setView] = useState<'edit' | 'preview'>('edit')

  const set = (p: Partial<Doc>) => setDoc((d) => ({ ...d, ...p }))
  const setLine = (i: number, p: Partial<Line>) => setDoc((d) => ({ ...d, lines: d.lines.map((l, j) => (j === i ? { ...l, ...p } : l)) }))
  const move = (i: number, by: -1 | 1) => setDoc((d) => {
    const j = i + by
    if (j < 0 || j >= d.lines.length) return d
    const lines = [...d.lines]
    ;[lines[i], lines[j]] = [lines[j], lines[i]]
    return { ...d, lines }
  })

  const totals = useMemo(() => computeTotals({ lines: doc.lines, currency: doc.currency, discount: doc.discount, taxRate: doc.taxRate, shipping: doc.shipping, paid: doc.paid }), [doc])

  const errors = useMemo(() => {
    const e: string[] = []
    doc.lines.forEach((l, i) => {
      if (l.qty.trim() !== '' && parseNum(l.qty) === null) e.push(`Line ${i + 1}: quantity must be a number such as 2 or 1.5.`)
      if (l.price.trim() !== '' && toMinor(l.price, doc.currency) === null) e.push(`Line ${i + 1}: unit price must be a number such as 49.90.`)
      if (l.tax.trim() !== '' && (parseNum(l.tax) === null || Number(l.tax) > 100)) e.push(`Line ${i + 1}: tax must be a percentage from 0 to 100.`)
    })
    if (doc.taxRate.trim() !== '' && (parseNum(doc.taxRate) === null || Number(doc.taxRate) > 100)) e.push('Default tax must be a percentage from 0 to 100.')
    if (doc.discount.value.trim() !== '' && parseNum(doc.discount.value) === null) e.push('Discount must be a number.')
    if (doc.discount.type === 'percent' && Number(doc.discount.value) > 100) e.push('A percentage discount cannot be over 100.')
    if (doc.discount.type === 'fixed' && toMinor(doc.discount.value, doc.currency) !== null && toMinor(doc.discount.value, doc.currency)! > totals.subtotal) e.push('The discount is larger than the subtotal, so it was capped.')
    if (doc.shipping.trim() !== '' && toMinor(doc.shipping, doc.currency) === null) e.push('Shipping must be a number.')
    if (doc.paid.trim() !== '' && toMinor(doc.paid, doc.currency) === null) e.push('Amount paid must be a number.')
    return e
  }, [doc, totals.subtotal])

  useEffect(() => {
    onOutput({ doc, saved }, { total: formatMoney(totals.total, doc.currency), balance: formatMoney(totals.balance, doc.currency) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, saved])

  const m = (n: number) => formatMoney(n, doc.currency)
  const id = (s: string) => `inv-${s}`

  const onLogo = async (files: File[]) => {
    setLogoErr('')
    try { setLogo(await loadLogo(files[0])) } catch (e) { setLogoErr(e instanceof Error ? e.message : 'Could not read that image.') }
  }

  const save = () => setSaved((s) => [{ name: `${doc.number} · ${doc.clientName || 'No client'}`, doc }, ...s].slice(0, 20))
  const fname = (ext: string) => `${(doc.number || 'invoice').replace(/[^\w.-]+/g, '_')}.${ext}`

  const preview = <InvoiceDoc doc={doc} totals={totals} logo={logo} />

  return (
    <>
      <Scroll className="print:hidden">
        <Column width="xl">
          <p className="text-sm text-d-muted">Fill in the form and the invoice or receipt updates beside it. It does not send email, take payments or keep your books. Saved only in this browser.</p>
          <Seg label="Show" value={view} onChange={setView} options={[{ value: 'edit', label: 'Edit' }, { value: 'preview', label: 'Preview' }]} className="self-start lg:hidden [&_button]:min-h-11" />

          <div className="grid items-start gap-6 lg:grid-cols-2">
            <div className={`flex flex-col gap-6 ${view === 'edit' ? '' : 'hidden lg:flex'}`}>
              <Page className="flex flex-col gap-4">
                <Section title="Document">
                  <Seg label="Document type" value={doc.mode} onChange={(mode) => set({ mode })} options={[{ value: 'invoice', label: 'Invoice' }, { value: 'receipt', label: 'Receipt' }]} className="self-start [&_button]:min-h-11" />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field id={id('num')} label={doc.mode === 'receipt' ? 'Receipt number' : 'Invoice number'}>
                      <TextInput id={id('num')} className="h-11" value={doc.number} onChange={(e) => set({ number: e.target.value })} />
                    </Field>
                    <Field id={id('cur')} label="Currency">
                      <Select id={id('cur')} className="h-11" value={doc.currency} onChange={(e) => set({ currency: e.target.value })}>
                        {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
                      </Select>
                    </Field>
                    <Field id={id('issue')} label="Issue date">
                      <TextInput id={id('issue')} type="date" className="h-11" value={doc.issue} onChange={(e) => set({ issue: e.target.value })} />
                    </Field>
                    {doc.mode === 'invoice' ? (
                      <Field id={id('terms')} label="Due date">
                        <Select id={id('terms')} className="h-11" value={doc.terms} onChange={(e) => set({ terms: e.target.value as Terms })}>
                          <option value="receipt">On receipt</option><option value="7">Net 7</option><option value="14">Net 14</option><option value="30">Net 30</option><option value="custom">Custom date</option>
                        </Select>
                      </Field>
                    ) : (
                      <Field id={id('paydate')} label="Payment date">
                        <TextInput id={id('paydate')} type="date" className="h-11" value={doc.payDate} onChange={(e) => set({ payDate: e.target.value })} />
                      </Field>
                    )}
                    {doc.mode === 'invoice' && doc.terms === 'custom' && (
                      <Field id={id('due')} label="Custom due date"><TextInput id={id('due')} type="date" className="h-11" value={doc.customDue} onChange={(e) => set({ customDue: e.target.value })} /></Field>
                    )}
                    {doc.mode === 'receipt' && (
                      <Field id={id('method')} label="Payment method"><TextInput id={id('method')} className="h-11" value={doc.payMethod} onChange={(e) => set({ payMethod: e.target.value })} /></Field>
                    )}
                  </div>
                  <button type="button" className="min-h-11 self-start text-left text-sm text-d-accent underline focus-visible:outline-2 focus-visible:outline-d-accent" onClick={() => set({ number: suggestNumber(doc.issue, saved.length + 1, doc.mode === 'receipt') })}>
                    Suggest a number from the date
                  </button>
                </Section>
              </Page>

              <Page className="flex flex-col gap-3">
                <Section title="Your business">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field id={id('bn')} label="Business name"><TextInput id={id('bn')} className="h-11" value={doc.bizName} onChange={(e) => set({ bizName: e.target.value })} /></Field>
                    <Field id={id('bt')} label="Tax ID"><TextInput id={id('bt')} className="h-11" value={doc.bizTax} onChange={(e) => set({ bizTax: e.target.value })} /></Field>
                    <Field id={id('be')} label="Email"><TextInput id={id('be')} type="email" className="h-11" value={doc.bizEmail} onChange={(e) => set({ bizEmail: e.target.value })} /></Field>
                    <Field id={id('bp')} label="Phone"><TextInput id={id('bp')} type="tel" className="h-11" value={doc.bizPhone} onChange={(e) => set({ bizPhone: e.target.value })} /></Field>
                  </div>
                  <Field id={id('ba')} label="Address (one line per row)"><TextArea id={id('ba')} rows={3} value={doc.bizAddr} onChange={(e) => set({ bizAddr: e.target.value })} /></Field>
                  <FilePicker accept="image/*" onFiles={onLogo} label={logo ? 'Replace logo' : 'Add a logo (optional)'} hint="Shrunk to 240 px wide on your device. The logo is not kept after a reload." />
                  {logo && <Btn size="lg" onClick={() => setLogo('')}>Remove logo</Btn>}
                  {logoErr && <Notice tone="error">{logoErr}</Notice>}
                </Section>
              </Page>

              <Page className="flex flex-col gap-3">
                <Section title={doc.mode === 'receipt' ? 'Received from' : 'Client'}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field id={id('cn')} label="Client name"><TextInput id={id('cn')} className="h-11" value={doc.clientName} onChange={(e) => set({ clientName: e.target.value })} /></Field>
                    <Field id={id('ce')} label="Client email"><TextInput id={id('ce')} type="email" className="h-11" value={doc.clientEmail} onChange={(e) => set({ clientEmail: e.target.value })} /></Field>
                  </div>
                  <Field id={id('ca')} label="Client address"><TextArea id={id('ca')} rows={3} value={doc.clientAddr} onChange={(e) => set({ clientAddr: e.target.value })} /></Field>
                </Section>
              </Page>

              <Page className="flex flex-col gap-3">
                <Section title="Line items" actions={<span className="text-xs text-d-muted">{doc.lines.length} {doc.lines.length === 1 ? 'item' : 'items'}</span>}>
                  <ol className="flex flex-col gap-3">
                    {doc.lines.map((l, i) => (
                      <li key={i} className="flex flex-col gap-2 rounded-d border border-d-border p-3">
                        <Field id={id(`d${i}`)} label={`Item ${i + 1} description`}>
                          <TextInput id={id(`d${i}`)} className="h-11" value={l.desc} onChange={(e) => setLine(i, { desc: e.target.value })} />
                        </Field>
                        <div className="grid grid-cols-3 gap-2">
                          <Field id={id(`q${i}`)} label="Quantity"><TextInput id={id(`q${i}`)} inputMode="decimal" className="h-11" value={l.qty} onChange={(e) => setLine(i, { qty: e.target.value })} /></Field>
                          <Field id={id(`p${i}`)} label="Unit price"><TextInput id={id(`p${i}`)} inputMode="decimal" className="h-11" value={l.price} onChange={(e) => setLine(i, { price: e.target.value })} /></Field>
                          <Field id={id(`t${i}`)} label="Tax % (optional)"><TextInput id={id(`t${i}`)} inputMode="decimal" className="h-11" placeholder={doc.taxRate || '0'} value={l.tax} onChange={(e) => setLine(i, { tax: e.target.value })} /></Field>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm tabular-nums">Line total <b>{m(totals.lineTotals[i])}</b></p>
                          <div className="flex gap-1">
                            <IconBtn label={`Move item ${i + 1} up`} className="h-11 w-11" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" aria-hidden /></IconBtn>
                            <IconBtn label={`Move item ${i + 1} down`} className="h-11 w-11" disabled={i === doc.lines.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" aria-hidden /></IconBtn>
                            <IconBtn label={`Remove item ${i + 1}`} className="h-11 w-11" disabled={doc.lines.length === 1} onClick={() => set({ lines: doc.lines.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                  <Btn size="lg" onClick={() => set({ lines: [...doc.lines, { desc: '', qty: '1', price: '', tax: '' }] })}><Plus className="h-4 w-4" aria-hidden /> Add item</Btn>
                </Section>
              </Page>

              <Page className="flex flex-col gap-3">
                <Section title="Totals">
                  <div className="flex flex-wrap items-end gap-3">
                    <Field id={id('dv')} label={doc.discount.type === 'percent' ? 'Discount (%)' : 'Discount (amount)'} className="w-32">
                      <TextInput id={id('dv')} inputMode="decimal" className="h-11" value={doc.discount.value} onChange={(e) => set({ discount: { ...doc.discount, value: e.target.value } })} />
                    </Field>
                    <Seg label="Discount type" value={doc.discount.type} onChange={(type) => set({ discount: { ...doc.discount, type } })} options={[{ value: 'percent', label: '%' }, { value: 'fixed', label: 'Fixed' }]} className="[&_button]:min-h-11" />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field id={id('tax')} label="Default tax (%)" hint="Used for items with no tax of their own."><TextInput id={id('tax')} inputMode="decimal" className="h-11" value={doc.taxRate} onChange={(e) => set({ taxRate: e.target.value })} /></Field>
                    <Field id={id('ship')} label="Shipping"><TextInput id={id('ship')} inputMode="decimal" className="h-11" value={doc.shipping} onChange={(e) => set({ shipping: e.target.value })} /></Field>
                    <Field id={id('paid')} label="Amount paid"><TextInput id={id('paid')} inputMode="decimal" className="h-11" value={doc.paid} onChange={(e) => set({ paid: e.target.value })} /></Field>
                  </div>
                  <p className="text-xs text-d-muted">Order: item totals, then discount (spread across items), then tax, then shipping. Rounded half up to the currency&apos;s smallest unit.</p>
                  <p className="text-sm tabular-nums">Total <b>{m(totals.total)}</b> · Balance <b>{m(totals.balance)}</b></p>
                  {errors.length > 0 && <Notice tone="error"><ul className="list-disc pl-4">{errors.map((e) => <li key={e}>{e}</li>)}</ul></Notice>}
                </Section>
              </Page>

              <Page className="flex flex-col gap-3">
                <Section title="Notes and payment terms">
                  <Field id={id('notes')} label="Notes"><TextArea id={id('notes')} rows={3} value={doc.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
                  <Field id={id('pt')} label="Payment terms and bank details"><TextArea id={id('pt')} rows={4} value={doc.payTerms} onChange={(e) => set({ payTerms: e.target.value })} /></Field>
                </Section>
              </Page>
            </div>

            <div className={`flex flex-col gap-4 lg:sticky lg:top-0 ${view === 'preview' ? '' : 'hidden lg:flex'}`}>
              <div className="overflow-hidden rounded-d border border-d-border shadow-sm" aria-label="Document preview">{preview}</div>
              <div className="flex flex-wrap items-center gap-2">
                <Seg label="Paper size" value={doc.paper} onChange={(paper) => set({ paper })} options={[{ value: 'A4', label: 'A4' }, { value: 'Letter', label: 'Letter' }]} className="[&_button]:min-h-11" />
                <Btn variant="primary" size="lg" onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden /> Print or save PDF</Btn>
              </div>
              <p className="text-xs text-d-muted">Choose Save as PDF in the print dialog.</p>
              <div className="flex flex-wrap gap-2">
                <Btn size="lg" onClick={() => downloadBlob(new Blob([linesToCsv(doc.lines, doc.currency)], { type: 'text/csv;charset=utf-8' }), fname('csv'))}><Download className="h-4 w-4" aria-hidden /> Line items CSV</Btn>
                <Btn size="lg" onClick={() => downloadBlob(new Blob([JSON.stringify({ ...doc, totals }, null, 2)], { type: 'application/json' }), fname('json'))}><Download className="h-4 w-4" aria-hidden /> JSON</Btn>
                <Btn size="lg" onClick={save}>Save to list</Btn>
              </div>

              <Page className="flex flex-col gap-2">
                <Section title="Saved documents" actions={<span className="text-xs text-d-muted">{saved.length} of 20</span>}>
                  {saved.length === 0 ? <p className="text-sm text-d-muted">Nothing saved yet. Saved only in this browser, last 20, without the logo.</p> : (
                    <ul className="flex flex-col gap-1">
                      {saved.map((s, i) => (
                        <li key={i} className="flex items-center gap-2">
                          <span className="min-w-0 flex-1 truncate text-sm">{s.name}</span>
                          <Btn size="lg" onClick={() => setDoc(s.doc)}>Load</Btn>
                          <IconBtn label={`Delete ${s.name}`} className="h-11 w-11" onClick={() => setSaved((x) => x.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                        </li>
                      ))}
                    </ul>
                  )}
                </Section>
              </Page>
            </div>
          </div>
        </Column>
      </Scroll>

      <PrintSheet size={doc.paper} orientation="portrait" margin="10mm">{preview}</PrintSheet>
    </>
  )
}
