'use client'

/**
 * Usability Session Notes. A pausable timer, timestamped observations with tags, a quote bank filter,
 * and Markdown or CSV export for one participant. Does not record audio or video, and does not keep
 * notes after the page closes: nothing is written to browser storage.
 */

import { useEffect, useMemo, useState } from 'react'
import { Timer as TimerIcon, Play, Pause, RotateCcw, Quote, NotebookPen, Download, Plus, Trash2 } from 'lucide-react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Section, Field, TextInput, Select, Btn, Notice, CopyBtn, IconBtn, Empty, Seg } from '@/components/domain/kit'
import { downloadBlob } from '@/lib/image/util'
import {
  TAGS, IDLE, elapsed, startTimer, pauseTimer, stamp, filterNotes, isParticipantCode, notesCsv, notesMarkdown,
  type Note, type Tag, type Timer,
} from '@/lib/uiux/notes'

export default function SessionNotes() {
  const tx = useInlineText()
  const [participant, setParticipant] = useState('P01')
  const [timer, setTimer] = useState<Timer>(IDLE)
  const [now, setNow] = useState(0)
  const [notes, setNotes] = useState<Note[]>([])
  const [text, setText] = useState('')
  const [tag, setTag] = useState<Tag>('struggle')
  const [filter, setFilter] = useState<Tag | 'all'>('all')
  const [query, setQuery] = useState('')

  const running = timer.startedAt !== null
  // Tick the display only while running. The clock is read in the handler or the interval, not during render.
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setNow(performance.now()), 500)
    return () => clearInterval(id)
  }, [running])

  const tagName: Record<Tag | 'all', string> = {
    all: tx('All', 'Semua'),
    struggle: tx('Struggle', 'Kesulitan'),
    quote: tx('Quote', 'Kutipan'),
    success: tx('Success', 'Berhasil'),
    error: tx('Error', 'Galat'),
    idea: tx('Idea', 'Ide'),
  }
  const shown = useMemo(() => filterNotes(notes, filter, query), [notes, filter, query])
  const clock = stamp(elapsed(timer, now))
  const codeOk = isParticipantCode(participant)
  const markdown = notesMarkdown(participant.trim() || 'P00', notes)

  const toggle = () => {
    const t = performance.now()
    setNow(t)
    setTimer((cur) => (cur.startedAt === null ? startTimer(cur, t) : pauseTimer(cur, t)))
  }

  const reset = () => setTimer(IDLE)

  const add = () => {
    const body = text.trim()
    if (!body) return
    const at = elapsed(timer, performance.now())
    setNotes((ns) => [...ns, { id: `n${Date.now()}${ns.length}`, at, tag, text: body }])
    setText('')
  }

  const sample = () => setNotes([
    { id: 's1', at: 14000, tag: 'struggle', text: 'Looked for Save in the top bar, then scrolled down' },
    { id: 's2', at: 41000, tag: 'quote', text: 'I thought this was already saved' },
    { id: 's3', at: 73000, tag: 'success', text: 'Found export on the second try' },
  ])

  const exportMd = () => downloadBlob(new Blob([markdown], { type: 'text/markdown' }), `session-${participant.trim() || 'P00'}.md`)
  const exportCsv = () => downloadBlob(new Blob([notesCsv(participant.trim() || 'P00', notes)], { type: 'text/csv' }), `session-${participant.trim() || 'P00'}.csv`)

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-xl font-semibold">{tx('Usability Session Notes', 'Catatan Sesi Usability')}</h1>
          <p className="text-sm text-d-muted">
            {tx('Time and tag what you see during a test. ', 'Catat waktu dan beri tag pada yang Anda lihat saat tes. ')}
            {tx('It does not record audio or video, and notes are gone when you close the page.', 'Tidak merekam audio atau video, dan catatan hilang saat halaman ditutup.')}
          </p>
        </header>

        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-start">
          <div className="flex min-w-0 flex-col gap-6">
            <Section title={tx('1. Session', '1. Sesi')}>
              <Field id="pid" label={tx('Participant code', 'Kode peserta')} hint={tx('Use a code such as P01. Do not type names.', 'Pakai kode seperti P01. Jangan ketik nama.')} error={participant && !codeOk ? tx('Letters, digits, - or _ only, up to 20 characters.', 'Hanya huruf, angka, - atau _, maksimal 20 karakter.') : undefined}>
                <TextInput id="pid" value={participant} onChange={(e) => setParticipant(e.target.value)} className="max-w-48" />
              </Field>
              <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-raised p-4">
                <p className="flex items-center gap-2 text-xs text-d-muted"><TimerIcon className="h-4 w-4" aria-hidden />{tx('Elapsed', 'Berjalan')}</p>
                <p aria-live="off" className="font-mono text-4xl tabular-nums">{clock}</p>
                <div className="flex flex-wrap gap-2">
                  <Btn variant="primary" onClick={toggle}>{running ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}{running ? tx('Pause', 'Jeda') : tx('Start', 'Mulai')}</Btn>
                  <Btn onClick={reset} disabled={!running && timer.banked === 0}><RotateCcw className="h-4 w-4" aria-hidden />{tx('Reset clock', 'Atur ulang jam')}</Btn>
                </div>
              </div>
            </Section>

            <Section title={tx('2. Observation', '2. Pengamatan')}>
              <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-raised p-4">
                <Field id="note" label={tx('What happened', 'Apa yang terjadi')} hint={tx('Press Enter to add. Stamp is the current clock.', 'Tekan Enter untuk menambah. Stempel waktu mengikuti jam saat ini.')}>
                  <TextInput
                    id="note"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') add() }}
                    placeholder={tx('e.g. Looked for Save in the top bar', 'mis. Mencari tombol Simpan di bar atas')}
                  />
                </Field>
                <div className="flex flex-col gap-2">
                  <span className="text-sm font-medium">{tx('Tag', 'Tag')}</span>
                  <Seg label={tx('Tag', 'Tag')} value={tag} onChange={(v) => setTag(v)} options={TAGS.map((t) => ({ value: t, label: tagName[t] }))} className="flex-wrap" />
                </div>
                <Btn variant="primary" onClick={add} disabled={!text.trim()}><Plus className="h-4 w-4" aria-hidden />{tx('Add note', 'Tambah catatan')}</Btn>
              </div>
            </Section>
          </div>

          <div className="flex min-w-0 flex-col gap-6">
            <Section title={tx('3. Notes', '3. Catatan')} actions={<span className="text-xs text-d-muted">{tx(`${notes.length} total`, `${notes.length} total`)}</span>}>
              <div className="flex flex-wrap items-end gap-2">
                <Field id="q" label={tx('Search text', 'Cari teks')} className="min-w-0 flex-1">
                  <TextInput id="q" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tx('Find a word', 'Cari kata')} />
                </Field>
                <Field id="f" label={tx('Tag filter', 'Filter tag')}>
                  <Select id="f" value={filter} onChange={(e) => setFilter(e.target.value as Tag | 'all')}>
                    {(['all', ...TAGS] as const).map((t) => <option key={t} value={t}>{tagName[t]}</option>)}
                  </Select>
                </Field>
                <Btn onClick={() => setFilter('quote')} aria-pressed={filter === 'quote'}><Quote className="h-4 w-4" aria-hidden />{tx('Quote bank', 'Bank kutipan')}</Btn>
              </div>

              {shown.length === 0 ? (
                <Empty title={tx('No notes yet', 'Belum ada catatan')} action={<Btn size="sm" onClick={sample}>{tx('Try an example', 'Coba contoh')}</Btn>}>{tx('Start the clock and add an observation.', 'Mulai jam dan tambahkan pengamatan.')}</Empty>
              ) : (
                <ol className="flex flex-col divide-y divide-d-border rounded-d border border-d-border bg-d-raised">
                  {shown.map((n) => (
                    <li key={n.id} className="flex items-start gap-3 p-3">
                      <span className="w-14 shrink-0 font-mono text-xs tabular-nums text-d-muted">{stamp(n.at)}</span>
                      <span className="shrink-0 rounded-d border border-d-border px-1.5 py-0.5 text-xs">{tagName[n.tag]}</span>
                      <p className="min-w-0 flex-1 break-words text-sm">{n.tag === 'quote' ? `"${n.text}"` : n.text}</p>
                      <IconBtn label={tx('Delete note', 'Hapus catatan')} onClick={() => setNotes((ns) => ns.filter((x) => x.id !== n.id))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                    </li>
                  ))}
                </ol>
              )}
            </Section>

            <Section title={tx('4. Export', '4. Ekspor')}>
              {!codeOk && <Notice tone="error">{tx('Fix the participant code before exporting.', 'Perbaiki kode peserta sebelum ekspor.')}</Notice>}
              <div className="flex flex-wrap gap-2">
                <Btn onClick={exportMd} disabled={notes.length === 0 || !codeOk}><Download className="h-4 w-4" aria-hidden />Markdown</Btn>
                <Btn onClick={exportCsv} disabled={notes.length === 0 || !codeOk}><Download className="h-4 w-4" aria-hidden />CSV</Btn>
                <CopyBtn value={notes.length ? markdown : ''} label={tx('Copy Markdown', 'Salin Markdown')} size="md" />
              </div>
              <p className="flex items-center gap-2 text-xs text-d-muted"><NotebookPen className="h-3.5 w-3.5" aria-hidden />{tx('Export contains the participant code only, no names.', 'Ekspor hanya berisi kode peserta, tanpa nama.')}</p>
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
