'use client'

import { useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Scroll, Column, Field, TextInput, Btn, IconBtn, Chip, Notice, Stat, Section, Switch, CopyBtn } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { computeInvoice, invoiceCsv, invoiceText, validHours, type TimeEntry } from '@/lib/legal/billable'
import { data as ppnData } from '@/data/ppn-id'
import { DataStamp } from '@/components/domain/DataStamp'

type Row = TimeEntry & { id: string; hoursText: string }

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
const rp = (n: number) => `Rp ${n.toLocaleString('id-ID')}`
const EXAMPLE_DATE = '2026-12-01'

const EXAMPLE: Row[] = [
  { id: 'b1', date: EXAMPLE_DATE, description: 'Review kontrak', hours: 2.5, hoursText: '2.5' },
  { id: 'b2', date: '2026-12-02', description: 'Rapat dengan klien', hours: 1, hoursText: '1' },
  { id: 'b3', date: '2026-12-03', description: 'Penyusunan somasi', hours: 1.5, hoursText: '1.5' },
]

export default function BillableHours() {
  const tx = useInlineText()
  const [rows, setRows] = useState<Row[]>(EXAMPLE)
  const [rate, setRate] = useState('1500000')
  const [ppnOn, setPpnOn] = useState(true)
  const ppnPct = ppnData.values.ratePct

  const parsedEntries = useMemo(
    () => rows.map((r) => ({ date: r.date, description: r.description, hours: Number(r.hoursText.replace(',', '.')) })),
    [rows],
  )
  const res = useMemo(
    () => computeInvoice(parsedEntries, Number(rate.replace(/\D/g, '') || 'NaN'), ppnOn, ppnPct),
    [parsedEntries, rate, ppnOn, ppnPct],
  )

  const patch = (id: string, p: Partial<Row>) => setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...p } : r)))

  const errorText: Record<string, string> = {
    rate: tx('Enter an hourly rate in whole rupiah.', 'Masukkan tarif per jam dalam rupiah bulat.'),
    hours: tx('Each entry needs hours from 0.1 to 24, in steps of 0.1.', 'Setiap entri perlu jam antara 0,1 sampai 24, kelipatan 0,1.'),
    empty: tx('Add at least one time entry.', 'Tambahkan minimal satu entri waktu.'),
    pct: tx('PPN rate must be between 0 and 100.', 'Tarif PPN harus antara 0 dan 100.'),
    date: tx('Each entry needs a date.', 'Setiap entri perlu tanggal.'),
  }

  return (
    <Scroll>
      <Column width="lg">
        <div className="space-y-1">
          <p className="text-sm text-d-ink">
            {tx('Totals time entries at an hourly rate, adds PPN if you turn it on, and exports the invoice lines.', 'Menjumlahkan entri waktu dikali tarif per jam, menambahkan PPN jika diaktifkan, dan mengekspor baris tagihan.')}
          </p>
          <p className="text-sm text-d-muted">
            {tx('It does not issue a tax invoice (faktur pajak). Use your e-Faktur process for that.', 'Tidak menerbitkan faktur pajak. Gunakan proses e-Faktur untuk itu.')}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Chip on={false} onClick={() => { setRows(EXAMPLE); setRate('1500000') }}>{tx('Load example', 'Muat contoh')}</Chip>
          <Chip on={false} onClick={() => setRows([])}>{tx('Clear entries', 'Kosongkan entri')}</Chip>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <div className="space-y-4">
            <Field id="bh-rate" label={tx('Hourly rate (Rp)', 'Tarif per jam (Rp)')}>
              <TextInput id="bh-rate" inputMode="numeric" value={rate} onChange={(e) => setRate(e.target.value)} />
            </Field>
            <Section title={tx('Time entries', 'Entri waktu')} actions={
              <Btn size="sm" onClick={() => setRows((prev) => [...prev, { id: uid(), date: EXAMPLE_DATE, description: '', hours: 0, hoursText: '' }])}>
                <Plus className="h-4 w-4" aria-hidden />{tx('Add entry', 'Tambah entri')}
              </Btn>
            }>
              {rows.map((r, i) => {
                const h = Number(r.hoursText.replace(',', '.'))
                const bad = r.hoursText.trim() !== '' && !validHours(h)
                return (
                  <div key={r.id} className="grid gap-3 rounded-d border border-d-border bg-d-raised p-3 sm:grid-cols-[9rem_minmax(0,1fr)_6rem_auto] sm:items-end">
                    <Field id={`bh-date-${r.id}`} label={tx(`Date ${i + 1}`, `Tanggal ${i + 1}`)}>
                      <TextInput id={`bh-date-${r.id}`} type="date" value={r.date} onChange={(e) => patch(r.id, { date: e.target.value })} />
                    </Field>
                    <Field id={`bh-desc-${r.id}`} label={tx('Work done', 'Pekerjaan')}>
                      <TextInput id={`bh-desc-${r.id}`} value={r.description} onChange={(e) => patch(r.id, { description: e.target.value })} />
                    </Field>
                    <Field id={`bh-hours-${r.id}`} label={tx('Hours', 'Jam')} error={bad ? tx('0.1 to 24', '0,1 sampai 24') : undefined}>
                      <TextInput id={`bh-hours-${r.id}`} inputMode="decimal" value={r.hoursText} onChange={(e) => patch(r.id, { hoursText: e.target.value, hours: Number(e.target.value.replace(',', '.')) })} />
                    </Field>
                    <IconBtn label={tx(`Remove entry ${i + 1}`, `Hapus entri ${i + 1}`)} onClick={() => setRows((prev) => prev.filter((x) => x.id !== r.id))}>
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </IconBtn>
                  </div>
                )
              })}
            </Section>
            <Switch checked={ppnOn} onChange={setPpnOn} label={tx(`Add PPN ${ppnPct}%`, `Tambah PPN ${ppnPct}%`)} />
          </div>

          <div className="mt-6 space-y-4 lg:mt-0">
            <Section title={tx('Invoice', 'Tagihan')} actions={
              res.ok ? (
                <div className="flex gap-2">
                  <CopyBtn value={invoiceText(res, ppnPct, ppnOn)} label={tx('Copy text', 'Salin teks')} />
                  <Btn size="sm" onClick={() => downloadBlob(new Blob([invoiceCsv(res.lines)], { type: 'text/csv' }), 'billable-hours.csv')}>CSV</Btn>
                  <Btn size="sm" onClick={() => downloadBlob(new Blob([invoiceText(res, ppnPct, ppnOn)], { type: 'text/plain' }), 'invoice.txt')}>TXT</Btn>
                </div>
              ) : null
            }>
              {!res.ok ? (
                <Notice tone="error">{errorText[res.error]}</Notice>
              ) : (
                <div className="space-y-3">
                  <Stat label={tx('Total hours', 'Total jam')} value={`${res.hours.toFixed(1)} h`} tone="mono" />
                  <dl className="space-y-1 text-sm">
                    <div className="flex justify-between"><dt className="text-d-muted">Subtotal</dt><dd className="font-mono">{rp(res.subtotal)}</dd></div>
                    {ppnOn && <div className="flex justify-between"><dt className="text-d-muted">PPN {ppnPct}%</dt><dd className="font-mono">{rp(res.ppn)}</dd></div>}
                    <div className="flex justify-between border-t border-d-border pt-2 font-medium"><dt>Total</dt><dd className="font-mono">{rp(res.total)}</dd></div>
                  </dl>
                  <p className="text-xs text-d-muted">{tx(`Working: ${res.hours.toFixed(1)} h × ${rp(Number(rate.replace(/\D/g, '')))}/h = ${rp(res.subtotal)}${ppnOn ? `; PPN ${ppnPct}% of subtotal` : ''}.`, `Perhitungan: ${res.hours.toFixed(1)} jam × ${rp(Number(rate.replace(/\D/g, '')))}/jam = ${rp(res.subtotal)}${ppnOn ? `; PPN ${ppnPct}% dari subtotal` : ''}.`)}</p>
                </div>
              )}
            </Section>
            <DataStamp data={ppnData} />
            <Notice tone="info">{tx('Guide, not tax advice. Confirm PPN status of your firm before charging it.', 'Panduan, bukan nasihat pajak. Pastikan status PKP firma Anda sebelum memungut PPN.')}</Notice>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
