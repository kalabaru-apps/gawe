'use client'

import { useMemo, useState } from 'react'
import { Plus, Trash2, ArrowUp, ArrowDown } from 'lucide-react'
import { Scroll, Column, Section, Btn, IconBtn, Notice, Field, TextInput, TextArea, CopyBtn, Chip } from '@/components/domain'
import { useInlineText } from '@/lib/i18n/inline'
import { parseChapters, chaptersToText, validateChapters, formatStamp, parseStamp, MIN_CHAPTERS, MIN_LENGTH, type Chapter, type ChapterIssue } from '@/lib/media/chapters'

const EXAMPLE = '0:00 Intro\n1:30 Setting up\n10:05 Common mistakes\n15:40 Outro'

function issueText(i: ChapterIssue, tx: (en: string, id: string) => string): string {
  const n = (i.index ?? 0) + 1
  switch (i.code) {
    case 'first-not-zero': return tx('The first chapter must start at 0:00.', 'Bab pertama harus mulai di 0:00.')
    case 'too-few': return tx(`YouTube needs at least ${MIN_CHAPTERS} chapters.`, `YouTube butuh minimal ${MIN_CHAPTERS} bab.`)
    case 'too-short': return tx(`Chapter ${n} is shorter than ${MIN_LENGTH} seconds.`, `Bab ${n} lebih pendek dari ${MIN_LENGTH} detik.`)
    case 'not-ascending': return tx(`Chapter ${n} must start after the one before it.`, `Bab ${n} harus mulai setelah bab sebelumnya.`)
    default: return tx(`Chapter ${n} has no title.`, `Bab ${n} belum berjudul.`)
  }
}

export default function ChapterEditor() {
  const tx = useInlineText()
  const [chapters, setChapters] = useState<Chapter[]>(() => parseChapters(EXAMPLE))
  const [paste, setPaste] = useState('')
  const [total, setTotal] = useState('')
  const [pasteMsg, setPasteMsg] = useState<string | null>(null)

  const totalSec = total.trim() ? parseStamp(total) : null
  const issues = useMemo(() => validateChapters(chapters, totalSec ?? undefined), [chapters, totalSec])
  const text = chaptersToText(chapters)
  const patch = (i: number, p: Partial<Chapter>) => setChapters((cs) => cs.map((c, k) => (k === i ? { ...c, ...p } : c)))
  const move = (i: number, d: -1 | 1) => setChapters((cs) => {
    const j = i + d
    if (j < 0 || j >= cs.length) return cs
    const n = [...cs]; [n[i], n[j]] = [n[j], n[i]]
    return n
  })

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx('Build and check YouTube chapter timestamps for a video description. It does not read your video or upload anything.', 'Susun dan periksa stempel waktu bab YouTube untuk deskripsi video. Tidak membaca video Anda atau mengunggah apa pun.')}
        </p>
        <Notice>
          {tx(`Rules checked (YouTube chapters): first chapter at 0:00, at least ${MIN_CHAPTERS} chapters, each at least ${MIN_LENGTH} seconds long, timestamps ascending. YouTube may change them.`,
            `Aturan yang diperiksa (bab YouTube): bab pertama di 0:00, minimal ${MIN_CHAPTERS} bab, tiap bab minimal ${MIN_LENGTH} detik, stempel waktu berurutan naik. YouTube dapat mengubahnya.`)}
        </Notice>

        <Section title={tx('Import from description', 'Impor dari deskripsi')}>
          <Field id="ce-paste" label={tx('Paste description text', 'Tempel teks deskripsi')} hint={tx('Lines starting with a timestamp (0:00, 12:30, 1:02:03) become chapters.', 'Baris yang diawali stempel waktu (0:00, 12:30, 1:02:03) menjadi bab.')}>
            <TextArea id="ce-paste" mono rows={4} value={paste} onChange={(e) => setPaste(e.target.value)} />
          </Field>
          <div className="flex flex-wrap items-center gap-2">
            <Btn onClick={() => { const r = parseChapters(paste); if (r.length) { setChapters(r); setPasteMsg(null) } else setPasteMsg(tx('No timestamp lines found.', 'Tidak ada baris dengan stempel waktu.')) }} disabled={!paste.trim()}>{tx('Parse chapters', 'Proses bab')}</Btn>
            <Chip on={false} onClick={() => setPaste(EXAMPLE)}>{tx('Try an example', 'Coba contoh')}</Chip>
          </div>
          {pasteMsg && <Notice tone="error">{pasteMsg}</Notice>}
        </Section>

        <Section title={tx(`Chapters (${chapters.length})`, `Bab (${chapters.length})`)}
          actions={<Btn size="sm" onClick={() => setChapters([...chapters, { time: (chapters.at(-1)?.time ?? -60) + 60, title: '' }])}><Plus className="h-3.5 w-3.5" aria-hidden />{tx('Add', 'Tambah')}</Btn>}>
          <ul className="flex flex-col gap-2">
            {chapters.map((c, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2 rounded-d border border-d-border bg-d-raised p-2">
                <TextInput
                  mono key={c.time} className="w-28" aria-label={tx(`Timestamp of chapter ${i + 1}`, `Stempel waktu bab ${i + 1}`)} defaultValue={formatStamp(c.time)}
                  onBlur={(e) => { const v = parseStamp(e.currentTarget.value); if (v === null) e.currentTarget.value = formatStamp(c.time); else if (v !== c.time) patch(i, { time: v }) }}
                />
                <TextInput className="min-w-0 flex-1" aria-label={tx(`Title of chapter ${i + 1}`, `Judul bab ${i + 1}`)} value={c.title} onChange={(e) => patch(i, { title: e.target.value })} />
                <div className="flex gap-1">
                  <IconBtn label={tx('Move up', 'Naikkan')} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" aria-hidden /></IconBtn>
                  <IconBtn label={tx('Move down', 'Turunkan')} disabled={i === chapters.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" aria-hidden /></IconBtn>
                  <IconBtn label={tx('Remove chapter', 'Hapus bab')} onClick={() => setChapters(chapters.filter((_, k) => k !== i))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                </div>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-end gap-2">
            <Btn size="sm" onClick={() => setChapters([...chapters].sort((a, b) => a.time - b.time))}>{tx('Sort by time', 'Urutkan menurut waktu')}</Btn>
            <Field id="ce-total" label={tx('Video length (optional)', 'Durasi video (opsional)')} error={total.trim() && totalSec === null ? tx('Use m:ss or h:mm:ss.', 'Pakai m:dd atau j:mm:dd.') : undefined}>
              <TextInput id="ce-total" mono className="w-32" placeholder="12:34" value={total} onChange={(e) => setTotal(e.target.value)} />
            </Field>
          </div>
        </Section>

        <Section title={tx('Checks', 'Pemeriksaan')}>
          {issues.length === 0
            ? <Notice tone="ok">{tx('All checked rules pass.', 'Semua aturan yang diperiksa terpenuhi.')}</Notice>
            : <ul className="flex flex-col gap-1">{issues.map((s, k) => <li key={k}><Notice tone="error">{issueText(s, tx)}</Notice></li>)}</ul>}
        </Section>

        <Section title={tx('Description text', 'Teks deskripsi')}>
          <TextArea mono rows={Math.min(12, Math.max(4, chapters.length + 1))} readOnly aria-label={tx('Chapter text', 'Teks bab')} value={text} />
          <div><CopyBtn value={text} label={tx('Copy', 'Salin')} size="md" /></div>
        </Section>
      </Column>
    </Scroll>
  )
}
