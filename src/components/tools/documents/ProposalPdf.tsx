'use client'

/** Proposal and quote maker: items, discount, PPN toggle, terms -> PDF or DOCX. Nothing is stored or uploaded. */
import { useEffect, useMemo, useState } from 'react'
import { Download, FileText, Plus, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, TextArea, Seg, Btn, IconBtn, CopyBtn, Notice, Section, Switch, Stat } from '@/components/domain/kit'
import { DataStamp } from '@/components/domain/DataStamp'
import { data as ppnData } from '@/data/ppn-id'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { blocksToDocx, blocksToPdf } from '@/lib/agreements/exporters'
import { toText } from '@/lib/agreements/engine'
import { fileSlug, type DocLang } from '@/lib/documents/minutes'
import { quoteBlocks, quoteTotals, quoteWarnings, type Quote } from '@/lib/documents/proposal'
import { groupDigits } from '@/lib/letters/engine'

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

interface Row { id: string; desc: string; qty: string; unit: string }
interface Form {
  lang: DocLang
  number: string
  date: string
  validTo: string
  from: string
  client: string
  project: string
  rows: Row[]
  discountMode: 'pct' | 'amt'
  discount: string
  ppnOn: boolean
  ppnPct: string
  terms: string
}

const EXAMPLE: Form = {
  lang: 'id',
  number: 'PNW/2026/001',
  date: '2026-12-25',
  validTo: '2027-01-25',
  from: 'PT Contoh Kreatif (fiktif)',
  client: 'Klien Contoh',
  project: 'Pembuatan situs web',
  rows: [
    { id: 'r1', desc: 'Desain antarmuka', qty: '3', unit: '1000000' },
    { id: 'r2', desc: 'Hosting satu tahun', qty: '1', unit: '500000' },
  ],
  discountMode: 'pct',
  discount: '10',
  ppnOn: true,
  ppnPct: String(ppnData.values.ratePct),
  terms: 'Pembayaran 50% di muka, 50% setelah serah terima\nHarga belum termasuk biaya domain',
}

const newId = () => Math.random().toString(36).slice(2, 10)
const rp = (n: number) => `Rp ${groupDigits(n)}`

export default function ProposalPdf({ onOutput }: ToolProps) {
  const tx = useInlineText()
  const [f, setF] = useState<Form>(EXAMPLE)
  const [busy, setBusy] = useState(false)

  // Only the language is remembered. Client and price details stay in the page.
  useEffect(() => {
    onOutput({ lang: f.lang }, {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.lang])

  const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }))
  const setRow = (id: string, p: Partial<Row>) => setF((x) => ({ ...x, rows: x.rows.map((r) => (r.id === id ? { ...r, ...p } : r)) }))
  const removeRow = (id: string) => setF((x) => ({ ...x, rows: x.rows.filter((r) => r.id !== id) }))
  const addRow = () => setF((x) => ({ ...x, rows: [...x.rows, { id: newId(), desc: '', qty: '1', unit: '' }] }))

  const quote: Quote = useMemo(() => ({
    lang: f.lang,
    number: f.number,
    date: f.date,
    validTo: f.validTo,
    from: f.from,
    client: f.client,
    project: f.project,
    items: f.rows.map((r) => ({ desc: r.desc, qty: Number(r.qty) || 0, unit: Number(r.unit) || 0 })),
    discountMode: f.discountMode,
    discount: Number(f.discount) || 0,
    ppnOn: f.ppnOn,
    ppnPct: Number(f.ppnPct) || 0,
    terms: f.terms,
  }), [f])
  const totals = useMemo(() => quoteTotals(quote), [quote])
  const warnings = useMemo(() => quoteWarnings(quote), [quote])
  const blocks = useMemo(() => quoteBlocks(quote, totals), [quote, totals])
  const text = useMemo(() => toText(blocks), [blocks])
  const stem = fileSlug(f.number || f.project, 'penawaran')

  const exportAs = async (kind: 'docx' | 'pdf') => {
    setBusy(true)
    try {
      if (kind === 'docx') downloadBlob(new Blob([blocksToDocx(blocks) as Uint8Array<ArrayBuffer>], { type: DOCX }), `${stem}.docx`)
      else downloadBlob(new Blob([(await blocksToPdf(blocks)) as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }), `${stem}.pdf`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx(
            'Builds a quote or proposal with line items, discount, optional PPN and terms, then exports PDF or DOCX.',
            'Membuat penawaran atau proposal dengan item, diskon, PPN opsional, dan syarat, lalu ekspor ke PDF atau DOCX.',
          )}
        </p>
        <p className="text-xs text-d-muted">
          {tx('It does not check tax rules or prices, and does not send the quote. Verify figures before issuing.', 'Tidak memeriksa aturan pajak atau harga, dan tidak mengirim penawaran. Periksa angka sebelum menerbitkan.')}
        </p>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-6">
            <Section title={tx('Quote', 'Penawaran')}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="pp-no" label={tx('Quote number', 'Nomor penawaran')}>
                  <TextInput id="pp-no" value={f.number} onChange={(e) => set({ number: e.target.value })} />
                </Field>
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-d-ink">{tx('Document language', 'Bahasa dokumen')}</span>
                  <Seg<DocLang>
                    label={tx('Document language', 'Bahasa dokumen')}
                    value={f.lang}
                    onChange={(v) => set({ lang: v })}
                    options={[{ value: 'id', label: 'Indonesia' }, { value: 'en', label: 'English' }]}
                  />
                </div>
                <Field id="pp-date" label={tx('Date', 'Tanggal')}>
                  <TextInput id="pp-date" type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} />
                </Field>
                <Field id="pp-valid" label={tx('Valid until', 'Berlaku sampai')}>
                  <TextInput id="pp-valid" type="date" value={f.validTo} onChange={(e) => set({ validTo: e.target.value })} />
                </Field>
              </div>
              <Field id="pp-from" label={tx('From (your company and contact)', 'Dari (perusahaan dan kontak Anda)')}>
                <TextArea id="pp-from" rows={2} value={f.from} onChange={(e) => set({ from: e.target.value })} />
              </Field>
              <Field id="pp-client" label={tx('Client', 'Klien')}>
                <TextArea id="pp-client" rows={2} value={f.client} onChange={(e) => set({ client: e.target.value })} />
              </Field>
              <Field id="pp-project" label={tx('Project', 'Proyek')}>
                <TextInput id="pp-project" value={f.project} onChange={(e) => set({ project: e.target.value })} />
              </Field>
            </Section>

            <Section title={tx('Items', 'Item')}>
              {f.rows.map((r, i) => (
                <div key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-d border border-d-border p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,0.6fr)_minmax(0,1fr)_auto] sm:items-end">
                  <Field id={`pp-d-${r.id}`} label={`${tx('Description', 'Deskripsi')} ${i + 1}`} className="col-span-2 sm:col-span-1">
                    <TextInput id={`pp-d-${r.id}`} value={r.desc} onChange={(e) => setRow(r.id, { desc: e.target.value })} />
                  </Field>
                  <Field id={`pp-q-${r.id}`} label={tx('Qty', 'Jumlah')}>
                    <TextInput id={`pp-q-${r.id}`} type="number" inputMode="decimal" min={0} step="any" value={r.qty} onChange={(e) => setRow(r.id, { qty: e.target.value })} />
                  </Field>
                  <Field id={`pp-u-${r.id}`} label={tx('Unit price (Rp)', 'Harga satuan (Rp)')}>
                    <TextInput id={`pp-u-${r.id}`} type="number" inputMode="numeric" min={0} value={r.unit} onChange={(e) => setRow(r.id, { unit: e.target.value })} />
                  </Field>
                  <IconBtn label={tx(`Remove item ${i + 1}`, `Hapus item ${i + 1}`)} onClick={() => removeRow(r.id)} className="h-11 w-11 sm:h-8 sm:w-8">
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </IconBtn>
                  <p className="col-span-2 text-xs text-d-muted sm:col-span-4">
                    {tx('Amount', 'Jumlah')}: {rp(totals.lines[i] ?? 0)}
                  </p>
                </div>
              ))}
              <Btn className="min-h-11 self-start sm:min-h-9" onClick={addRow}>
                <Plus className="h-4 w-4" aria-hidden />
                {tx('Add item', 'Tambah item')}
              </Btn>
            </Section>

            <Section title={tx('Discount and tax', 'Diskon dan pajak')}>
              <Seg<'pct' | 'amt'>
                label={tx('Discount type', 'Jenis diskon')}
                value={f.discountMode}
                onChange={(v) => set({ discountMode: v })}
                options={[{ value: 'pct', label: tx('Percent', 'Persen') }, { value: 'amt', label: tx('Amount', 'Nominal') }]}
                className="self-start"
              />
              <Field id="pp-disc" label={f.discountMode === 'pct' ? tx('Discount (%)', 'Diskon (%)') : tx('Discount (Rp)', 'Diskon (Rp)')}>
                <TextInput id="pp-disc" type="number" inputMode="decimal" min={0} value={f.discount} onChange={(e) => set({ discount: e.target.value })} />
              </Field>
              <Switch checked={f.ppnOn} onChange={(v) => set({ ppnOn: v })} label={tx('Add PPN (VAT)', 'Tambahkan PPN')} />
              {f.ppnOn && (
                <Field
                  id="pp-ppn"
                  label={tx('PPN rate (%), confirm current rate', 'Tarif PPN (%), konfirmasi tarif terkini')}
                  hint={tx('PPN is charged on the amount after discount.', 'PPN dihitung dari jumlah setelah diskon.')}
                >
                  <TextInput id="pp-ppn" type="number" inputMode="decimal" min={0} max={100} value={f.ppnPct} onChange={(e) => set({ ppnPct: e.target.value })} />
                </Field>
              )}
              <DataStamp data={ppnData} />
            </Section>

            <Section title={tx('Terms', 'Syarat')}>
              <Field id="pp-terms" label={tx('One term per line', 'Satu syarat per baris')}>
                <TextArea id="pp-terms" rows={4} value={f.terms} onChange={(e) => set({ terms: e.target.value })} />
              </Field>
            </Section>
          </div>

          <div className="mt-6 flex flex-col gap-4 lg:mt-0">
            <Section title={tx('Totals', 'Total')}>
              <div className="grid grid-cols-2 gap-4">
                <Stat label={tx('Subtotal', 'Subtotal')} value={rp(totals.subtotal)} tone="display" />
                <Stat label={tx('Total', 'Total')} value={rp(totals.total)} tone="display" />
              </div>
              {warnings.map((w) => <Notice key={w} tone="error">{w}</Notice>)}
              <div className="flex flex-wrap gap-2">
                <Btn variant="primary" className="min-h-11 sm:min-h-9" disabled={busy} onClick={() => exportAs('pdf')}>
                  <FileText className="h-4 w-4" aria-hidden />PDF
                </Btn>
                <Btn className="min-h-11 sm:min-h-9" disabled={busy} onClick={() => exportAs('docx')}>
                  <Download className="h-4 w-4" aria-hidden />DOCX
                </Btn>
                <CopyBtn value={text} label={tx('Copy text', 'Salin teks')} size="md" className="min-h-11 sm:min-h-9" />
              </div>
            </Section>
            <Section title={tx('Preview', 'Pratinjau')}>
              <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-words rounded-d border border-d-border bg-d-raised p-4 font-mono text-[13px] leading-relaxed text-d-ink">{text}</pre>
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
