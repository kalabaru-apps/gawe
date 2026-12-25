'use client'

/** Weekly timesheet and expense report. Overtime = worked time above the daily limit. Export CSV or PDF. */
import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2, Download, FileDown } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Select, Btn, IconBtn, Notice, Section, Stat } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import {
  type TimeEntry, type ExpenseCat, EXPENSE_CATS, summarize, fmtHM, overtimeMinutes,
  parseRupiah, formatRupiah, expenseTotals, timesheetCsv, type Expense,
} from '@/lib/documents/timesheet'

/** Expense line as typed: amountText keeps the user's formatting, amount is derived. */
interface ExpenseRow { id: string; date: string; description: string; amountText: string; category: ExpenseCat }

const uid = () => `r${Math.random().toString(36).slice(2, 8)}`
const CAT_LABEL: Record<ExpenseCat, [string, string]> = {
  transport: ['Transport', 'Transportasi'], meals: ['Meals', 'Makan'], lodging: ['Lodging', 'Penginapan'], supplies: ['Supplies', 'Perlengkapan'], other: ['Other', 'Lainnya'],
}

const ENTRIES: TimeEntry[] = [
  { id: 'e1', date: '2026-12-21', project: 'Contract review', start: '08:30', end: '17:30', breakMin: 60 },
  { id: 'e2', date: '2026-12-22', project: 'Client call', start: '09:00', end: '12:00', breakMin: 0 },
  { id: 'e3', date: '2026-12-22', project: 'Drafting', start: '13:00', end: '19:15', breakMin: 45 },
]
const EXPENSES: ExpenseRow[] = [
  { id: 'x1', date: '2026-12-22', description: 'Taxi to client', amountText: '85.000', category: 'transport' },
]

export default function Timesheet({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [name, setName] = useState('')
  const [period, setPeriod] = useState('')
  const [limitH, setLimitH] = useState(typeof initialState?.limitH === 'number' ? initialState.limitH : 8)
  const [entries, setEntries] = useState<TimeEntry[]>(ENTRIES)
  const [expenses, setExpenses] = useState<ExpenseRow[]>(EXPENSES)
  const [error, setError] = useState('')

  // Settings only. Names, times and amounts are never stored.
  useEffect(() => { onOutput({ limitH }, {}) }, [limitH]) // eslint-disable-line react-hooks/exhaustive-deps

  const limit = Number.isFinite(limitH) && limitH > 0 && limitH <= 24 ? limitH : 8
  const sum = useMemo(() => summarize(entries, limit), [entries, limit])
  const expLines: Expense[] = useMemo(() => expenses.map((x) => ({ id: x.id, date: x.date, description: x.description, category: x.category, amount: parseRupiah(x.amountText) })), [expenses])
  const totals = useMemo(() => expenseTotals(expLines), [expLines])

  const setEntry = (id: string, patch: Partial<TimeEntry>) => setEntries((list) => list.map((e) => (e.id === id ? { ...e, ...patch } : e)))
  const setExp = (id: string, patch: Partial<ExpenseRow>) => setExpenses((list) => list.map((e) => (e.id === id ? { ...e, ...patch } : e)))
  const addEntry = () => setEntries((l) => [...l, { id: uid(), date: '', project: '', start: '09:00', end: '17:00', breakMin: 60 }])
  const addExp = () => setExpenses((l) => [...l, { id: uid(), date: '', description: '', amountText: '', category: 'other' }])

  const csvNow = () => '\uFEFF' + timesheetCsv(entries, expLines, limit)
  const pdf = async () => {
    setError('')
    try {
      const { timesheetPdf } = await import('@/lib/documents/timesheet-pdf')
      const bytes = await timesheetPdf({ name, period }, entries, expLines, limit)
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), 'timesheet.pdf')
    } catch {
      setError(tx('Could not create the PDF.', 'Tidak dapat membuat PDF.'))
    }
  }
  const badExp = expenses.filter((x) => x.amountText.trim() !== '' && parseRupiah(x.amountText) === null).length

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Adds up one week of time and expenses. Overtime is time above your daily limit. It is not a payroll calculation and not tax advice.',
            'Menjumlahkan waktu kerja dan biaya satu minggu. Lembur adalah waktu di atas batas harian Anda. Bukan perhitungan gaji dan bukan nasihat pajak.')}
        </p>

        <Section title={tx('Header and rule', 'Judul dan aturan')}>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field id="ts-name" label={tx('Name', 'Nama')}><TextInput id="ts-name" value={name} placeholder={tx('Your name', 'Nama Anda')} onChange={(e) => setName(e.target.value)} /></Field>
            <Field id="ts-period" label={tx('Week', 'Minggu')}><TextInput id="ts-period" value={period} placeholder="21-27 Dec 2026" onChange={(e) => setPeriod(e.target.value)} /></Field>
            <Field id="ts-limit" label={tx('Overtime after (hours a day)', 'Lembur setelah (jam per hari)')} error={Number.isFinite(limitH) && (limitH <= 0 || limitH > 24) ? tx('Use 0.5 to 24', 'Gunakan 0,5 sampai 24') : undefined}>
              <TextInput id="ts-limit" type="number" min={0.5} max={24} step={0.5} value={limitH} onChange={(e) => setLimitH(Number(e.target.value))} />
            </Field>
          </div>
        </Section>

        <Section title={tx('Time entries', 'Catatan waktu')} actions={<Btn size="sm" onClick={addEntry}><Plus className="h-3.5 w-3.5" aria-hidden />{tx('Add row', 'Tambah baris')}</Btn>}>
          <ul className="flex flex-col gap-3">
            {entries.map((e, i) => {
              const row = sum.rows[i]
              return (
                <li key={e.id} className="grid gap-2 rounded-d border border-d-border bg-d-raised p-3 sm:grid-cols-6">
                  <Field id={`ts-d-${e.id}`} label={tx('Date', 'Tanggal')} className="sm:col-span-2"><TextInput id={`ts-d-${e.id}`} type="date" value={e.date} onChange={(ev) => setEntry(e.id, { date: ev.target.value })} /></Field>
                  <Field id={`ts-p-${e.id}`} label={tx('Project', 'Proyek')} className="sm:col-span-4"><TextInput id={`ts-p-${e.id}`} value={e.project} onChange={(ev) => setEntry(e.id, { project: ev.target.value })} /></Field>
                  <Field id={`ts-s-${e.id}`} label={tx('Start', 'Mulai')}><TextInput id={`ts-s-${e.id}`} type="time" value={e.start} onChange={(ev) => setEntry(e.id, { start: ev.target.value })} /></Field>
                  <Field id={`ts-e-${e.id}`} label={tx('End', 'Selesai')}><TextInput id={`ts-e-${e.id}`} type="time" value={e.end} onChange={(ev) => setEntry(e.id, { end: ev.target.value })} /></Field>
                  <Field id={`ts-b-${e.id}`} label={tx('Break (min)', 'Istirahat (menit)')}><TextInput id={`ts-b-${e.id}`} type="number" min={0} step={5} value={e.breakMin} onChange={(ev) => setEntry(e.id, { breakMin: Number(ev.target.value) })} /></Field>
                  <div className="flex items-end justify-end">
                    <IconBtn label={tx('Remove row', 'Hapus baris')} onClick={() => setEntries((l) => l.filter((x) => x.id !== e.id))} className="h-11 w-11 sm:h-9 sm:w-9"><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                  </div>
                  <p className="text-xs text-d-muted sm:col-span-6" aria-live="polite">
                    {row.worked === null
                      ? tx('Check start, end and break. This row is not counted.', 'Periksa mulai, selesai, dan istirahat. Baris ini tidak dihitung.')
                      : `${e.start} to ${e.end}, ${e.breakMin} min break = ${fmtHM(row.worked)} ${tx('worked', 'kerja')}, ${fmtHM(overtimeMinutes(row.worked, limit * 60))} ${tx('overtime', 'lembur')}`}
                  </p>
                </li>
              )
            })}
          </ul>
          {sum.invalid > 0 && <Notice tone="error">{tx(`${sum.invalid} time row(s) need a fix.`, `${sum.invalid} baris waktu perlu diperbaiki.`)}</Notice>}
        </Section>

        <Section title={tx('Expenses', 'Biaya')} actions={<Btn size="sm" onClick={addExp}><Plus className="h-3.5 w-3.5" aria-hidden />{tx('Add expense', 'Tambah biaya')}</Btn>}>
          <ul className="flex flex-col gap-3">
            {expenses.map((x) => (
              <li key={x.id} className="grid gap-2 rounded-d border border-d-border bg-d-raised p-3 sm:grid-cols-6">
                <Field id={`ex-d-${x.id}`} label={tx('Date', 'Tanggal')} className="sm:col-span-2"><TextInput id={`ex-d-${x.id}`} type="date" value={x.date} onChange={(ev) => setExp(x.id, { date: ev.target.value })} /></Field>
                <Field id={`ex-t-${x.id}`} label={tx('Description', 'Keterangan')} className="sm:col-span-4"><TextInput id={`ex-t-${x.id}`} value={x.description} onChange={(ev) => setExp(x.id, { description: ev.target.value })} /></Field>
                <Field id={`ex-a-${x.id}`} label={tx('Amount (Rp)', 'Jumlah (Rp)')} className="sm:col-span-3" error={x.amountText.trim() !== '' && parseRupiah(x.amountText) === null ? tx('Digits only, dots allowed', 'Hanya angka, titik boleh') : undefined}>
                  <TextInput id={`ex-a-${x.id}`} inputMode="numeric" placeholder="150.000" value={x.amountText} onChange={(ev) => setExp(x.id, { amountText: ev.target.value })} />
                </Field>
                <Field id={`ex-c-${x.id}`} label={tx('Category', 'Kategori')} className="sm:col-span-2">
                  <Select id={`ex-c-${x.id}`} value={x.category} onChange={(ev) => setExp(x.id, { category: ev.target.value as ExpenseCat })}>
                    {EXPENSE_CATS.map((c) => <option key={c} value={c}>{tx(CAT_LABEL[c][0], CAT_LABEL[c][1])}</option>)}
                  </Select>
                </Field>
                <div className="flex items-end justify-end">
                  <IconBtn label={tx('Remove expense', 'Hapus biaya')} onClick={() => setExpenses((l) => l.filter((y) => y.id !== x.id))} className="h-11 w-11 sm:h-9 sm:w-9"><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                </div>
              </li>
            ))}
          </ul>
          {badExp > 0 && <Notice tone="error">{tx(`${badExp} amount(s) are not numbers. They are not counted.`, `${badExp} jumlah bukan angka. Tidak dihitung.`)}</Notice>}
        </Section>

        <Section title={tx('Totals', 'Total')}>
          <div className="grid grid-cols-2 gap-4 rounded-d border border-d-border bg-d-raised p-4 sm:grid-cols-4">
            <Stat label={tx('Worked', 'Kerja')} value={fmtHM(sum.totalWorked)} note={tx('hours:min', 'jam:menit')} tone="mono" />
            <Stat label={tx('Overtime', 'Lembur')} value={fmtHM(sum.totalOvertime)} note={tx(`above ${limit} h a day`, `di atas ${limit} jam sehari`)} tone="mono" />
            <Stat label={tx('Expenses', 'Biaya')} value={formatRupiah(totals.total)} note={tx(`${totals.missing} without amount`, `${totals.missing} tanpa jumlah`)} tone="mono" />
            <Stat label={tx('Expense lines', 'Baris biaya')} value={expLines.length} note={EXPENSE_CATS.map((c) => `${tx(CAT_LABEL[c][0], CAT_LABEL[c][1])} ${formatRupiah(totals.byCat[c])}`).join(' · ')} />
          </div>
          <p className="text-xs text-d-muted">
            {tx(`Working: total worked = sum of (end - start - break) for each valid row. Overtime = sum of max(0, worked - ${limit} h).`,
              `Perhitungan: total kerja = jumlah (selesai - mulai - istirahat) tiap baris valid. Lembur = jumlah max(0, kerja - ${limit} jam).`)}
          </p>
          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex flex-wrap gap-2">
            <Btn variant="primary" onClick={() => downloadBlob(new Blob([csvNow()], { type: 'text/csv;charset=utf-8' }), 'timesheet.csv')}><Download className="h-4 w-4" aria-hidden />CSV</Btn>
            <Btn variant="primary" onClick={pdf}><FileDown className="h-4 w-4" aria-hidden />PDF</Btn>
          </div>
        </Section>
      </Column>
    </Scroll>
  )
}
