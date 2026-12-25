'use client'

import { useMemo, useState } from 'react'
import { Plus, Trash2, Split, Merge } from 'lucide-react'
import { Scroll, Column, Section, Seg, Btn, IconBtn, Notice, Field, TextInput, TextArea, CopyBtn, Chip } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import {
  parseSubtitles, serialize, shiftCues, scaleCues, scaleFactor, mergeCues, splitCue, replaceAll, validateCues, formatTime, parseTime,
  type Cue, type SubFormat, type SubIssue,
} from '@/lib/media/subtitles'

const EXAMPLE = `1
00:00:01,000 --> 00:00:03,500
Welcome to the channel.
Selamat datang.

2
00:00:03,200 --> 00:00:06,000
Today we cover subtitles.

3
00:00:07,000 --> 00:00:09,000
Thanks for watching!
`

function issueText(i: SubIssue, tx: (en: string, id: string) => string): string {
  const n = i.index + 1
  switch (i.code) {
    case 'overlap': return tx(`Cue ${n} starts ${i.detail} ms before the previous one ends.`, `Subtitel ${n} mulai ${i.detail} ms sebelum sebelumnya selesai.`)
    case 'end-before-start': return tx(`Cue ${n} ends before it starts.`, `Subtitel ${n} berakhir sebelum mulai.`)
    case 'too-long': return tx(`Cue ${n} stays ${(i.detail! / 1000).toFixed(1)} s, over 7 s.`, `Subtitel ${n} tampil ${(i.detail! / 1000).toFixed(1)} detik, lebih dari 7 detik.`)
    case 'line-too-long': return tx(`Cue ${n} has a line of ${i.detail} characters, over 42.`, `Subtitel ${n} punya baris ${i.detail} karakter, lebih dari 42.`)
    default: return tx(`Cue ${n} has ${i.detail} lines, over 2.`, `Subtitel ${n} punya ${i.detail} baris, lebih dari 2.`)
  }
}

function TimeCell({ ms, label, onCommit }: { ms: number; label: string; onCommit: (ms: number) => void }) {
  return (
    <TextInput
      mono
      aria-label={label}
      key={ms}
      defaultValue={formatTime(ms)}
      className="min-w-[8.5rem]"
      onBlur={(e) => {
        const v = parseTime(e.currentTarget.value)
        if (v === null) e.currentTarget.value = formatTime(ms)
        else if (v !== ms) onCommit(v)
      }}
    />
  )
}

export default function SubtitleStudio() {
  const tx = useInlineText()
  const [raw, setRaw] = useState('')
  const [cues, setCues] = useState<Cue[]>([])
  const [format, setFormat] = useState<SubFormat>('srt')
  const [shiftMs, setShiftMs] = useState('500')
  const [fromFps, setFromFps] = useState('23.976')
  const [toFps, setToFps] = useState('25')
  const [find, setFind] = useState('')
  const [repl, setRepl] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const issues = useMemo(() => validateCues(cues), [cues])
  const out = useMemo(() => serialize(cues, format), [cues, format])

  const load = (text: string) => {
    const r = parseSubtitles(text)
    setError(r.cues.length ? null : tx('No cues found. Check the file is SRT, WebVTT or LRC.', 'Tidak ada subtitel ditemukan. Pastikan file berformat SRT, WebVTT, atau LRC.'))
    setNote(null)
    if (r.cues.length) { setCues(r.cues); setFormat(r.format) }
  }
  const patch = (i: number, p: Partial<Cue>) => setCues((cs) => cs.map((c, k) => (k === i ? { ...c, ...p } : c)))
  const ms = Number(shiftMs)

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Edit, shift, retime and convert SRT, WebVTT and LRC subtitles. It does not transcribe audio or burn subtitles into video.', 'Sunting, geser, ubah waktu, dan konversi subtitel SRT, WebVTT, dan LRC. Tidak mentranskripsi audio atau menempelkan subtitel ke video.')}
        </p>

        <Section title={tx('Load', 'Muat')}>
          <FilePicker accept=".srt,.vtt,.lrc,.txt,text/*" label={tx('Choose a subtitle file', 'Pilih file subtitel')} hint={tx('Or paste below. Stays on your device.', 'Atau tempel di bawah. Tetap di perangkat Anda.')}
            onFiles={async (fs) => { if (fs[0]) { const t = await fs[0].text(); setRaw(t); load(t) } }} />
          <Field id="ss-raw" label={tx('Paste subtitle text', 'Tempel teks subtitel')}>
            <TextArea id="ss-raw" mono rows={5} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="00:00:01,000 --> 00:00:03,000" />
          </Field>
          <div className="flex flex-wrap items-center gap-2">
            <Btn variant="primary" onClick={() => load(raw)} disabled={!raw.trim()}>{tx('Parse', 'Proses')}</Btn>
            <Chip on={false} onClick={() => { setRaw(EXAMPLE); load(EXAMPLE) }}>{tx('Try an example', 'Coba contoh')}</Chip>
          </div>
          {error && <Notice tone="error">{error}</Notice>}
        </Section>

        {cues.length > 0 && (
          <>
            <Section title={tx('Retime', 'Ubah waktu')}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Field id="ss-shift" label={tx('Shift all cues (milliseconds, negative = earlier)', 'Geser semua (milidetik, negatif = lebih awal)')}>
                    <TextInput id="ss-shift" inputMode="numeric" value={shiftMs} onChange={(e) => setShiftMs(e.target.value)} />
                  </Field>
                  <div className="flex gap-2">
                    <Btn disabled={!Number.isFinite(ms)} onClick={() => setCues(shiftCues(cues, ms))}>+ {tx('Shift', 'Geser')}</Btn>
                    <Btn disabled={!Number.isFinite(ms)} onClick={() => setCues(shiftCues(cues, -ms))}>- {tx('Shift', 'Geser')}</Btn>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <div className="grid grid-cols-2 gap-2">
                    <Field id="ss-from" label={tx('Subtitle fps', 'fps subtitel')}><TextInput id="ss-from" inputMode="decimal" value={fromFps} onChange={(e) => setFromFps(e.target.value)} /></Field>
                    <Field id="ss-to" label={tx('Video fps', 'fps video')}><TextInput id="ss-to" inputMode="decimal" value={toFps} onChange={(e) => setToFps(e.target.value)} /></Field>
                  </div>
                  <Btn disabled={!(Number(fromFps) > 0 && Number(toFps) > 0)} onClick={() => setCues(scaleCues(cues, scaleFactor(Number(fromFps), Number(toFps))))}>
                    {tx('Convert frame rate', 'Ubah frame rate')}
                  </Btn>
                </div>
              </div>
              <div className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <Field id="ss-find" label={tx('Find', 'Cari')}><TextInput id="ss-find" value={find} onChange={(e) => setFind(e.target.value)} /></Field>
                <Field id="ss-repl" label={tx('Replace with', 'Ganti dengan')}><TextInput id="ss-repl" value={repl} onChange={(e) => setRepl(e.target.value)} /></Field>
                <Btn disabled={!find} onClick={() => { const r = replaceAll(cues, find, repl); setCues(r.cues); setNote(tx(`Replaced ${r.count}.`, `${r.count} diganti.`)) }}>{tx('Replace all', 'Ganti semua')}</Btn>
              </div>
              {note && <Notice tone="ok">{note}</Notice>}
            </Section>

            <Section title={tx(`Cues (${cues.length})`, `Subtitel (${cues.length})`)}
              actions={<Btn size="sm" onClick={() => setCues([...cues, { start: cues.at(-1)?.end ?? 0, end: (cues.at(-1)?.end ?? 0) + 2000, text: '' }])}><Plus className="h-3.5 w-3.5" aria-hidden />{tx('Add cue', 'Tambah')}</Btn>}>
              <ul className="flex flex-col gap-2">
                {cues.map((c, i) => (
                  <li key={i} className="grid gap-2 rounded-d border border-d-border bg-d-raised p-2 lg:grid-cols-[2rem_auto_auto_1fr_auto] lg:items-start">
                    <span className="pt-2 text-xs text-d-muted tabular-nums">{i + 1}</span>
                    <TimeCell ms={c.start} label={tx(`Start of cue ${i + 1}`, `Mulai subtitel ${i + 1}`)} onCommit={(v) => patch(i, { start: v })} />
                    <TimeCell ms={c.end} label={tx(`End of cue ${i + 1}`, `Selesai subtitel ${i + 1}`)} onCommit={(v) => patch(i, { end: v })} />
                    <TextArea rows={2} aria-label={tx(`Text of cue ${i + 1}`, `Teks subtitel ${i + 1}`)} value={c.text} onChange={(e) => patch(i, { text: e.target.value })} />
                    <div className="flex gap-1">
                      <IconBtn label={tx('Split in two', 'Pecah jadi dua')} onClick={() => setCues(splitCue(cues, i))}><Split className="h-4 w-4" aria-hidden /></IconBtn>
                      <IconBtn label={tx('Merge with next', 'Gabung dengan berikutnya')} disabled={i === cues.length - 1} onClick={() => setCues(mergeCues(cues, i))}><Merge className="h-4 w-4" aria-hidden /></IconBtn>
                      <IconBtn label={tx('Delete cue', 'Hapus subtitel')} onClick={() => setCues(cues.filter((_, k) => k !== i))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                    </div>
                  </li>
                ))}
              </ul>
            </Section>

            <Section title={tx('Checks', 'Pemeriksaan')}>
              {issues.length === 0
                ? <Notice tone="ok">{tx('No overlaps, no cue over 7 s, no line over 42 characters, no cue over 2 lines.', 'Tidak ada tumpang tindih, subtitel di atas 7 detik, baris di atas 42 karakter, atau lebih dari 2 baris.')}</Notice>
                : <ul className="flex flex-col gap-1 text-sm">{issues.map((s, k) => <li key={k}><Notice tone="error">{issueText(s, tx)}</Notice></li>)}</ul>}
            </Section>

            <Section title={tx('Export', 'Ekspor')}>
              <Seg label={tx('Format', 'Format')} value={format} onChange={setFormat} options={[{ value: 'srt', label: 'SRT' }, { value: 'vtt', label: 'WebVTT' }, { value: 'lrc', label: 'LRC' }]} />
              {format === 'lrc' && <Notice>{tx('LRC keeps one timestamp per line (start only). End times and multi-line layout are lost.', 'LRC hanya menyimpan satu stempel waktu per baris (waktu mulai). Waktu selesai dan susunan multi-baris hilang.')}</Notice>}
              <TextArea mono rows={8} readOnly aria-label={tx('Output', 'Hasil')} value={out} />
              <div className="flex gap-2">
                <Btn variant="primary" onClick={() => downloadBlob(new Blob([out], { type: 'text/plain;charset=utf-8' }), `subtitles.${format}`)}>{tx('Download', 'Unduh')} .{format}</Btn>
                <CopyBtn value={out} label={tx('Copy', 'Salin')} size="md" />
              </div>
            </Section>
          </>
        )}
      </Column>
    </Scroll>
  )
}
