'use client'

/** Meeting minutes: agenda, attendees, decisions and action items -> DOCX, PDF or text. Nothing is stored or uploaded. */
import { useEffect, useMemo, useState } from 'react'
import { Download, FileText, Plus, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, TextArea, Select, Seg, Btn, IconBtn, CopyBtn, Notice, Section } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { blocksToDocx, blocksToPdf } from '@/lib/agreements/exporters'
import { toText } from '@/lib/agreements/engine'
import { minutesBlocks, minutesWarnings, fileSlug, STATUS_LABEL, type ActionItem, type ActionStatus, type DocLang, type Minutes } from '@/lib/documents/minutes'

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

// Fictional example so the screen is never empty.
const EXAMPLE: Minutes = {
  title: 'Rapat Mingguan Tim',
  date: '2026-12-22',
  place: 'Ruang rapat lantai 2',
  chair: 'Budi Santoso',
  attendees: 'Ani Lestari (Pemasaran)\nBudi Santoso (Ketua)\nSiti Rahma (Hukum)',
  agenda: 'Tinjau target kuartal I\nJadwal kampanye Januari',
  decisions: 'Anggaran kampanye disetujui\nKonten dipublikasikan tiap Selasa',
  actions: [
    { id: 'a1', task: 'Susun kalender konten', owner: 'Ani Lestari', due: '2027-01-05', status: 'open' },
    { id: 'a2', task: 'Tinjau kontrak vendor', owner: 'Siti Rahma', due: '2026-12-30', status: 'progress' },
  ],
}

const newId = () => Math.random().toString(36).slice(2, 10)

export default function MeetingMinutes({ onOutput }: ToolProps) {
  const tx = useInlineText()
  const [m, setM] = useState<Minutes>(EXAMPLE)
  const [outLang, setOutLang] = useState<DocLang>('id')
  const [busy, setBusy] = useState(false)

  // Only the output language is remembered. Names and actions are personal data and stay in the page.
  useEffect(() => {
    onOutput({ lang: outLang }, {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outLang])

  const set = (p: Partial<Minutes>) => setM((x) => ({ ...x, ...p }))
  const setAction = (id: string, p: Partial<ActionItem>) =>
    setM((x) => ({ ...x, actions: x.actions.map((a) => (a.id === id ? { ...a, ...p } : a)) }))
  const removeAction = (id: string) => setM((x) => ({ ...x, actions: x.actions.filter((a) => a.id !== id) }))
  const addAction = () => setM((x) => ({ ...x, actions: [...x.actions, { id: newId(), task: '', owner: '', due: '', status: 'open' }] }))

  const blocks = useMemo(() => minutesBlocks(m, outLang), [m, outLang])
  const text = useMemo(() => toText(blocks), [blocks])
  const warnings = useMemo(() => minutesWarnings(m, outLang), [m, outLang])
  const stem = fileSlug(m.title, 'notulen-rapat')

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
            'Write the agenda, decisions and action items, then export the minutes as DOCX or PDF. Nothing is uploaded or saved on a server.',
            'Tulis agenda, keputusan, dan tindak lanjut, lalu ekspor notulen ke DOCX atau PDF. Tidak ada yang diunggah atau disimpan di server.',
          )}
        </p>
        <p className="text-xs text-d-muted">
          {tx('It does not check facts or send the minutes to anyone. Review before circulating.', 'Tidak memeriksa fakta dan tidak mengirim notulen ke siapa pun. Periksa sebelum disebarkan.')}
        </p>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-6">
            <Section title={tx('Meeting', 'Rapat')}>
              <Field id="mm-title" label={tx('Title', 'Judul')}>
                <TextInput id="mm-title" value={m.title} onChange={(e) => set({ title: e.target.value })} />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="mm-date" label={tx('Date', 'Tanggal')}>
                  <TextInput id="mm-date" type="date" value={m.date} onChange={(e) => set({ date: e.target.value })} />
                </Field>
                <Field id="mm-place" label={tx('Place', 'Tempat')}>
                  <TextInput id="mm-place" value={m.place} onChange={(e) => set({ place: e.target.value })} />
                </Field>
              </div>
              <Field id="mm-chair" label={tx('Chaired by', 'Pimpinan rapat')}>
                <TextInput id="mm-chair" value={m.chair} onChange={(e) => set({ chair: e.target.value })} />
              </Field>
            </Section>

            <Section title={tx('Attendees and agenda', 'Peserta dan agenda')}>
              <Field id="mm-att" label={tx('Attendees, one per line', 'Peserta, satu per baris')}>
                <TextArea id="mm-att" rows={4} value={m.attendees} onChange={(e) => set({ attendees: e.target.value })} />
              </Field>
              <Field id="mm-agenda" label={tx('Agenda, one item per line', 'Agenda, satu item per baris')}>
                <TextArea id="mm-agenda" rows={4} value={m.agenda} onChange={(e) => set({ agenda: e.target.value })} />
              </Field>
            </Section>

            <Section title={tx('Decisions', 'Keputusan')}>
              <Field id="mm-dec" label={tx('One decision per line', 'Satu keputusan per baris')}>
                <TextArea id="mm-dec" rows={3} value={m.decisions} onChange={(e) => set({ decisions: e.target.value })} />
              </Field>
            </Section>

            <Section title={tx('Action items', 'Tindak lanjut')}>
              {m.actions.length === 0 && <p className="text-sm text-d-muted">{tx('No action items yet.', 'Belum ada tindak lanjut.')}</p>}
              {m.actions.map((a, i) => (
                <div key={a.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-d border border-d-border p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
                  <Field id={`mm-task-${a.id}`} label={`${tx('Task', 'Kegiatan')} ${i + 1}`} className="col-span-2 sm:col-span-1">
                    <TextInput id={`mm-task-${a.id}`} value={a.task} onChange={(e) => setAction(a.id, { task: e.target.value })} />
                  </Field>
                  <Field id={`mm-own-${a.id}`} label={tx('Owner', 'Penanggung jawab')}>
                    <TextInput id={`mm-own-${a.id}`} value={a.owner} onChange={(e) => setAction(a.id, { owner: e.target.value })} />
                  </Field>
                  <Field id={`mm-due-${a.id}`} label={tx('Due', 'Tenggat')}>
                    <TextInput id={`mm-due-${a.id}`} type="date" value={a.due} onChange={(e) => setAction(a.id, { due: e.target.value })} />
                  </Field>
                  <Field id={`mm-st-${a.id}`} label={tx('Status', 'Status')} className="col-span-2 sm:col-span-1">
                    <Select id={`mm-st-${a.id}`} value={a.status} onChange={(e) => setAction(a.id, { status: e.target.value as ActionStatus })}>
                      {(Object.keys(STATUS_LABEL) as ActionStatus[]).map((s) => (
                        <option key={s} value={s}>{tx(STATUS_LABEL[s].en, STATUS_LABEL[s].id)}</option>
                      ))}
                    </Select>
                  </Field>
                  <IconBtn label={tx(`Remove action ${i + 1}`, `Hapus tindak lanjut ${i + 1}`)} onClick={() => removeAction(a.id)} className="h-11 w-11 sm:h-8 sm:w-8">
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </IconBtn>
                </div>
              ))}
              <Btn className="min-h-11 self-start sm:min-h-9" onClick={addAction}>
                <Plus className="h-4 w-4" aria-hidden />
                {tx('Add action item', 'Tambah tindak lanjut')}
              </Btn>
            </Section>
          </div>

          <div className="mt-6 flex flex-col gap-4 lg:mt-0">
            <Section title={tx('Output', 'Keluaran')}>
              <Seg<DocLang>
                label={tx('Document language', 'Bahasa dokumen')}
                value={outLang}
                onChange={setOutLang}
                options={[{ value: 'id', label: 'Bahasa Indonesia' }, { value: 'en', label: 'English' }]}
              />
              {warnings.map((w) => <Notice key={w} tone="info">{w}</Notice>)}
              <div className="flex flex-wrap gap-2">
                <Btn variant="primary" className="min-h-11 sm:min-h-9" disabled={busy} onClick={() => exportAs('docx')}>
                  <Download className="h-4 w-4" aria-hidden />DOCX
                </Btn>
                <Btn className="min-h-11 sm:min-h-9" disabled={busy} onClick={() => exportAs('pdf')}>
                  <FileText className="h-4 w-4" aria-hidden />PDF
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
