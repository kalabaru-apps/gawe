'use client'

import { useMemo, useState } from 'react'
import { Plus, Printer, Trash2 } from 'lucide-react'
import { Scroll, Column, Field, TextInput, Btn, IconBtn, Chip, Notice, Section } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { buildChronology, chronologyCsv, type ChronoEvent } from '@/lib/legal/chronology'

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

const EXAMPLE: ChronoEvent[] = [
  { id: 'e1', date: '2026-01-10', title: 'Perjanjian ditandatangani', source: 'Dokumen A, hal. 3', note: '' },
  { id: 'e2', date: '2026-03-02', title: 'Pembayaran pertama diterima', source: 'Bukti transfer', note: 'Jumlah belum lunas' },
  { id: 'e3', date: '2026-05-20', title: 'Somasi pertama dikirim', source: 'Surat somasi', note: '' },
]

export default function Chronology() {
  const tx = useInlineText()
  const [events, setEvents] = useState<ChronoEvent[]>(EXAMPLE)
  const { rows, invalid } = useMemo(() => buildChronology(events), [events])

  const patch = (id: string, p: Partial<ChronoEvent>) =>
    setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, ...p } : e)))

  return (
    <Scroll>
      <Column width="lg">
        <div className="space-y-1 print:hidden">
          <p className="text-sm text-d-ink">
            {tx('Builds a dated timeline of facts with their source, sorted by date, with the gap in days between events.', 'Menyusun linimasa fakta bertanggal dengan sumbernya, diurutkan menurut tanggal, beserta selisih hari antar peristiwa.')}
          </p>
          <p className="text-sm text-d-muted">
            {tx('It does not check whether facts are true or admissible. Every row needs a source.', 'Tidak memeriksa apakah fakta benar atau dapat diterima. Setiap baris perlu sumber.')}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 print:hidden">
          <Chip on={false} onClick={() => setEvents(EXAMPLE)}>{tx('Load example timeline', 'Muat contoh linimasa')}</Chip>
          <Chip on={false} onClick={() => setEvents([])}>{tx('Clear all', 'Kosongkan semua')}</Chip>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <div className="space-y-4 print:hidden">
            <Section title={tx('Events', 'Peristiwa')} actions={
              <Btn size="sm" onClick={() => setEvents((prev) => [...prev, { id: uid(), date: '', title: '', source: '', note: '' }])}>
                <Plus className="h-4 w-4" aria-hidden />{tx('Add event', 'Tambah peristiwa')}
              </Btn>
            }>
              {events.length === 0 && <Notice>{tx('No events yet. Add one or load the example.', 'Belum ada peristiwa. Tambahkan atau muat contoh.')}</Notice>}
              {events.map((e, i) => (
                <div key={e.id} className="space-y-3 rounded-d border border-d-border bg-d-raised p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-d-ink">{tx('Event', 'Peristiwa')} {i + 1}</span>
                    <IconBtn label={tx(`Remove event ${i + 1}`, `Hapus peristiwa ${i + 1}`)} onClick={() => setEvents((prev) => prev.filter((x) => x.id !== e.id))}>
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </IconBtn>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field id={`ch-date-${e.id}`} label={tx('Date', 'Tanggal')} error={e.date && !/^\d{4}-\d{2}-\d{2}$/.test(e.date) ? tx('Use the date picker.', 'Gunakan pemilih tanggal.') : undefined}>
                      <TextInput id={`ch-date-${e.id}`} type="date" value={e.date} onChange={(ev) => patch(e.id, { date: ev.target.value })} />
                    </Field>
                    <Field id={`ch-title-${e.id}`} label={tx('What happened', 'Apa yang terjadi')}>
                      <TextInput id={`ch-title-${e.id}`} value={e.title} onChange={(ev) => patch(e.id, { title: ev.target.value })} />
                    </Field>
                    <Field id={`ch-src-${e.id}`} label={tx('Source', 'Sumber')}>
                      <TextInput id={`ch-src-${e.id}`} value={e.source} onChange={(ev) => patch(e.id, { source: ev.target.value })} />
                    </Field>
                    <Field id={`ch-note-${e.id}`} label={tx('Note', 'Catatan')}>
                      <TextInput id={`ch-note-${e.id}`} value={e.note} onChange={(ev) => patch(e.id, { note: ev.target.value })} />
                    </Field>
                  </div>
                </div>
              ))}
            </Section>
            {invalid.length > 0 && <Notice tone="error">{tx(`${invalid.length} event(s) without a valid date are left out of the timeline.`, `${invalid.length} peristiwa tanpa tanggal valid tidak masuk linimasa.`)}</Notice>}
          </div>

          <div className="space-y-4">
            <Section title={tx('Timeline', 'Linimasa')} actions={
              <div className="flex gap-2 print:hidden">
                <Btn size="sm" onClick={() => downloadBlob(new Blob([chronologyCsv(rows)], { type: 'text/csv' }), 'chronology.csv')} disabled={rows.length === 0}>CSV</Btn>
                <Btn size="sm" onClick={() => window.print()} disabled={rows.length === 0}><Printer className="h-4 w-4" aria-hidden />{tx('Print', 'Cetak')}</Btn>
              </div>
            }>
              {rows.length === 0 ? (
                <Notice>{tx('Add dated events to see the timeline.', 'Tambahkan peristiwa bertanggal untuk melihat linimasa.')}</Notice>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[28rem] text-left text-sm">
                    <thead className="text-xs text-d-muted">
                      <tr><th className="py-2 pr-3 font-medium">{tx('Date', 'Tanggal')}</th><th className="py-2 pr-3 font-medium">{tx('Event', 'Peristiwa')}</th><th className="py-2 pr-3 font-medium">{tx('Gap', 'Selisih')}</th><th className="py-2 font-medium">{tx('Source', 'Sumber')}</th></tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.id} className="border-t border-d-border align-top">
                          <td className="py-2 pr-3 font-mono text-[13px]">{r.date}</td>
                          <td className="py-2 pr-3">{r.title || '-'}{r.note && <div className="text-xs text-d-muted">{r.note}</div>}</td>
                          <td className="py-2 pr-3 font-mono text-[13px] text-d-muted">{r.gap === null ? '-' : `+${r.gap}`}</td>
                          <td className="py-2">{r.source || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>
            <p className="text-xs text-d-muted">{tx('Gap = calendar days since the previous event in this timeline.', 'Selisih = jumlah hari kalender sejak peristiwa sebelumnya dalam linimasa ini.')}</p>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
