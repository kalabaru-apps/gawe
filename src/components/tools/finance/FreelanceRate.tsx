'use client'

import { useState } from 'react'
import { Trash2, Plus } from 'lucide-react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, Switch, Section, Stat, Notice, Btn, IconBtn, CopyBtn } from '@/components/domain/kit'
import { downloadBlob } from '@/lib/image/util'
import { parseNum, fmtRp, fmtN } from '@/lib/finance/format'
import { hourlyRate, quoteTotals } from '@/lib/finance/freelance'

interface Line { id: number; desc: string; qty: string; price: string }

const START: Line[] = [
  { id: 1, desc: 'Desain logo, 3 konsep', qty: '1', price: '2500000' },
  { id: 2, desc: 'Revisi tambahan', qty: '2', price: '500000' },
]

export default function FreelanceRate() {
  const tx = useInlineText()
  const [target, setTarget] = useState('10000000')
  const [overhead, setOverhead] = useState('2000000')
  const [buffer, setBuffer] = useState('10')
  const [hours, setHours] = useState('100')
  const [lines, setLines] = useState<Line[]>(START)
  const [nextId, setNextId] = useState(3)
  const [ppnOn, setPpnOn] = useState(true)
  const [ppnRate, setPpnRate] = useState('11')
  const [client, setClient] = useState('')

  const rate = hourlyRate({
    targetMonthly: parseNum(target) ?? 0,
    overheadMonthly: parseNum(overhead) ?? 0,
    taxBufferPct: parseNum(buffer) ?? 0,
    billableHours: parseNum(hours) ?? 0,
  })

  const items = lines.map((l) => ({ desc: l.desc, qty: parseNum(l.qty) ?? 0, unitPrice: parseNum(l.price) ?? 0 }))
  const totals = quoteTotals(items, ppnOn ? (parseNum(ppnRate) ?? 0) / 100 : 0)

  function setLine(id: number, patch: Partial<Line>) {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)))
  }

  function quoteText() {
    const head = [tx('Quote', 'Penawaran'), client && `${tx('Client', 'Klien')}: ${client}`].filter(Boolean).join('\n')
    const body = items.map((it, i) => `${i + 1}. ${it.desc}: ${fmtN(it.qty, 2)} x ${fmtN(it.unitPrice, 0)} = ${fmtN(it.qty * it.unitPrice, 0)}`)
    return [head, ...body, '', `${tx('Subtotal', 'Subtotal')}: ${fmtN(totals.subtotal, 0)}`, ppnOn ? `PPN: ${fmtN(totals.ppn, 0)}` : '', `${tx('Total', 'Total')}: ${fmtN(totals.total, 0)}`].filter((x) => x !== '').join('\n')
  }

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-1">
          <p className="text-sm">
            {tx('Work out your hourly rate from target income and costs, then build a quote with line items, PPN and a TXT export.', 'Hitung tarif per jam dari target penghasilan dan biaya, lalu susun penawaran dengan rincian item, PPN, dan ekspor TXT.')}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Does not calculate your income tax. Set the tax buffer yourself. Nothing is saved after you close the page.', 'Tidak menghitung pajak penghasilan. Isi cadangan pajak sendiri. Tidak ada yang disimpan setelah halaman ditutup.')}
          </p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <Section title={tx('Rate', 'Tarif')} className="gap-4">
            <Field id="fl-target" label={tx('Target take-home per month (Rp)', 'Target penghasilan bersih per bulan (Rp)')}>
              <TextInput id="fl-target" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
            </Field>
            <Field id="fl-overhead" label={tx('Overhead per month (Rp)', 'Biaya operasional per bulan (Rp)')} hint={tx('Software, internet, equipment, rent', 'Software, internet, peralatan, sewa')}>
              <TextInput id="fl-overhead" inputMode="decimal" value={overhead} onChange={(e) => setOverhead(e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field id="fl-buffer" label={tx('Tax buffer (%)', 'Cadangan pajak (%)')}>
                <TextInput id="fl-buffer" inputMode="decimal" value={buffer} onChange={(e) => setBuffer(e.target.value)} />
              </Field>
              <Field id="fl-hours" label={tx('Billable hours per month', 'Jam yang bisa ditagih per bulan')}>
                <TextInput id="fl-hours" inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} />
              </Field>
            </div>
            {rate === null && <Notice tone="error">{tx('Billable hours must be above 0.', 'Jam tagih harus lebih dari 0.')}</Notice>}
            {rate !== null && <Stat label={tx('Hourly rate', 'Tarif per jam')} value={fmtRp(rate)} note={tx('(target + overhead) x (1 + buffer) / hours', '(target + overhead) x (1 + cadangan) / jam')} />}
          </Section>

          <Section title={tx('Quote', 'Penawaran')} className="mt-6 gap-4 lg:mt-0">
            <Field id="fl-client" label={tx('Client (optional)', 'Klien (opsional)')}>
              <TextInput id="fl-client" value={client} onChange={(e) => setClient(e.target.value)} />
            </Field>
            <ul className="flex flex-col gap-3">
              {lines.map((l, i) => (
                <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-d border border-d-border p-3">
                  <Field id={`fl-desc-${l.id}`} label={`${tx('Item', 'Item')} ${i + 1}`}>
                    <TextInput id={`fl-desc-${l.id}`} value={l.desc} onChange={(e) => setLine(l.id, { desc: e.target.value })} />
                  </Field>
                  <IconBtn label={tx('Remove item', 'Hapus item')} className="mt-6 h-11 w-11 sm:h-8 sm:w-8" onClick={() => setLines((p) => p.filter((x) => x.id !== l.id))}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </IconBtn>
                  <Field id={`fl-qty-${l.id}`} label={tx('Qty', 'Jumlah')}>
                    <TextInput id={`fl-qty-${l.id}`} inputMode="decimal" value={l.qty} onChange={(e) => setLine(l.id, { qty: e.target.value })} />
                  </Field>
                  <Field id={`fl-price-${l.id}`} label={tx('Unit price (Rp)', 'Harga satuan (Rp)')}>
                    <TextInput id={`fl-price-${l.id}`} inputMode="decimal" value={l.price} onChange={(e) => setLine(l.id, { price: e.target.value })} />
                  </Field>
                </li>
              ))}
            </ul>
            <Btn size="md" onClick={() => { setLines((p) => [...p, { id: nextId, desc: '', qty: '1', price: '0' }]); setNextId((n) => n + 1) }}>
              <Plus className="h-4 w-4" aria-hidden /> {tx('Add item', 'Tambah item')}
            </Btn>
            <Switch checked={ppnOn} onChange={setPpnOn} label={tx('Add PPN', 'Tambahkan PPN')} />
            {ppnOn && (
              <Field id="fl-ppn" label={tx('PPN rate (%)', 'Tarif PPN (%)')} hint={tx('11% under UU HPP; check the current rate', '11% menurut UU HPP; cek tarif terkini')}>
                <TextInput id="fl-ppn" inputMode="decimal" value={ppnRate} onChange={(e) => setPpnRate(e.target.value)} />
              </Field>
            )}
            <dl className="rounded-d border border-d-border p-3 text-sm">
              <div className="flex justify-between py-1"><dt>{tx('Subtotal', 'Subtotal')}</dt><dd className="tabular-nums">{fmtRp(totals.subtotal)}</dd></div>
              {ppnOn && <div className="flex justify-between py-1"><dt>PPN</dt><dd className="tabular-nums">{fmtRp(totals.ppn)}</dd></div>}
              <div className="flex justify-between py-1 font-semibold"><dt>{tx('Total', 'Total')}</dt><dd className="tabular-nums">{fmtRp(totals.total)}</dd></div>
            </dl>
            <div className="flex flex-wrap gap-2">
              <CopyBtn value={quoteText()} label={tx('Copy quote', 'Salin penawaran')} size="md" />
              <Btn size="md" onClick={() => downloadBlob(new Blob([quoteText()], { type: 'text/plain' }), 'penawaran.txt')}>
                {tx('Download TXT', 'Unduh TXT')}
              </Btn>
            </div>
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
