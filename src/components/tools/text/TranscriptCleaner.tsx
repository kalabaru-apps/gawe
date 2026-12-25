'use client'

import { useEffect, useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextArea, Select, TextInput, Btn, CopyBtn, Notice, Section, Switch, Chip, Stat } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBlob } from '@/lib/image/util'
import { transcriptClean, bodyWords, DEFAULTS, type TranscriptOptions } from '@/lib/text/transcript.ts'

const SRT = `1
00:00:01,000 --> 00:00:03,500
Alice: Um, so the the plan is to

2
00:00:03,600 --> 00:00:06,000
launch next week, you know.

3
00:00:06,200 --> 00:00:08,000
[Music]

4
00:00:12,000 --> 00:00:14,000
Bob: yeah i think that works

5
00:00:14,100 --> 00:00:16,000
uh we should tell the the team today
`
const VTT_ID = `WEBVTT

00:00:00.000 --> 00:00:03.000
<v Rina>Eh, jadi anu, rapat hari ini kita mulai ya

00:00:03.100 --> 00:00:06.000
<v Rina>dengan laporan penjualan penjualan bulan lalu.

00:00:06.500 --> 00:00:09.000
<v Budi>Baik, saya jelaskan gitu singkat saja.
`
const ZOOM = `[Dana] 00:01:05
I think we agree on the budget.

[Eko] 00:01:12
Ya, setuju. Um, tapi jadwalnya masih anu.
`

function loadOpts(s?: Record<string, unknown>): TranscriptOptions {
  const o = { ...DEFAULTS }
  if (s) for (const k of Object.keys(DEFAULTS) as (keyof TranscriptOptions)[]) if (typeof s[k] === typeof DEFAULTS[k]) (o as Record<string, unknown>)[k] = s[k]
  return o
}

export default function TranscriptCleaner({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [raw, setRaw] = useState(SRT)
  const [o, setO] = useState<TranscriptOptions>(() => loadOpts(initialState))
  const [stamps, setStamps] = useState(initialState?.stamps === true)
  const [err, setErr] = useState('')
  const set = <K extends keyof TranscriptOptions>(k: K, v: TranscriptOptions[K]) => setO((p) => ({ ...p, [k]: v }))

  useEffect(() => { onOutput({ ...o, stamps }, {}) }, [o, stamps, onOutput])

  const plain = useMemo(() => transcriptClean(raw, o, { timestamps: stamps, markdown: false }), [raw, o, stamps])
  const mdText = useMemo(() => transcriptClean(raw, o, { timestamps: stamps, markdown: true }).text, [raw, o, stamps])
  const words = bodyWords(plain.paragraphs)

  const load = async (files: File[]) => {
    setErr('')
    const f = files[0]
    if (f.size > 5 * 1024 * 1024) { setErr(tx('File is over 5 MB.', 'Berkas lebih dari 5 MB.')); return }
    setRaw(await f.text())
  }

  return (
    <Scroll>
      <Column width="xl">
        <header className="space-y-1">
          <p className="text-sm text-d-ink">{tx('Turns SRT, VTT, YouTube, Zoom or Meet transcripts into clean readable paragraphs.', 'Mengubah transkrip SRT, VTT, YouTube, Zoom, atau Meet menjadi paragraf bersih yang enak dibaca.')}</p>
          <p className="text-xs text-d-muted">{tx('It does not transcribe audio or fix wrong words. Filler removal is a word-list guess: read the result. Text stays in your browser.', 'Tidak menranskripsi audio dan tidak memperbaiki kata yang salah. Penghapusan kata pengisi hanya tebakan daftar kata: baca hasilnya. Teks tetap di browser Anda.')}</p>
        </header>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-d-muted">{tx('Try an example', 'Coba contoh')}</span>
              <Chip on={raw === SRT} onClick={() => setRaw(SRT)}>SRT (EN)</Chip>
              <Chip on={raw === VTT_ID} onClick={() => setRaw(VTT_ID)}>VTT (ID)</Chip>
              <Chip on={raw === ZOOM} onClick={() => setRaw(ZOOM)}>Zoom</Chip>
            </div>
            <FilePicker accept=".srt,.vtt,.txt,.sbv" onFiles={load} label={tx('Load a transcript file', 'Muat berkas transkrip')} hint=".srt .vtt .txt" />
            {err && <Notice tone="error">{err}</Notice>}
            <Field id="tc-in" label={tx('Transcript', 'Transkrip')}>
              <TextArea id="tc-in" mono rows={14} value={raw} onChange={(e) => setRaw(e.target.value)} spellCheck={false} />
            </Field>
            <Section title={tx('Options', 'Opsi')}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="tc-fill" label={tx('Filler words', 'Kata pengisi')} hint={tx('Strong also drops "ya", "gitu", "I mean", which can be real words.', 'Kuat juga membuang "ya", "gitu", "I mean", yang bisa jadi kata sungguhan.')}>
                  <Select id="tc-fill" value={o.fillers} onChange={(e) => set('fillers', e.target.value as TranscriptOptions['fillers'])}>
                    <option value="off">{tx('Keep', 'Biarkan')}</option><option value="light">{tx('Light (um, uh, eh, anu, you know)', 'Ringan (um, uh, eh, anu, you know)')}</option><option value="strong">{tx('Strong', 'Kuat')}</option>
                  </Select>
                </Field>
                <Field id="tc-lang" label={tx('Filler language', 'Bahasa kata pengisi')}>
                  <Select id="tc-lang" value={o.fillerLang} onChange={(e) => set('fillerLang', e.target.value as TranscriptOptions['fillerLang'])}>
                    <option value="both">EN + ID</option><option value="en">English</option><option value="id">Indonesia</option>
                  </Select>
                </Field>
                <Field id="tc-spk" label={tx('Speakers', 'Pembicara')}>
                  <Select id="tc-spk" value={o.speakers} onChange={(e) => set('speakers', e.target.value as TranscriptOptions['speakers'])}>
                    <option value="keep">{tx('Keep names', 'Pertahankan nama')}</option><option value="number">{tx('Label Speaker 1, 2...', 'Beri label Speaker 1, 2...')}</option><option value="drop">{tx('Remove names', 'Hapus nama')}</option>
                  </Select>
                </Field>
                <Field id="tc-pause" label={tx('New paragraph after pause (s)', 'Paragraf baru setelah jeda (dtk)')}>
                  <TextInput id="tc-pause" type="number" min={0} step={0.5} value={o.pauseMs / 1000} onChange={(e) => set('pauseMs', Math.max(0, Number(e.target.value) || 0) * 1000)} />
                </Field>
                <Field id="tc-max" label={tx('Paragraph length (characters)', 'Panjang paragraf (karakter)')}>
                  <TextInput id="tc-max" type="number" min={100} step={50} value={o.maxChars} onChange={(e) => set('maxChars', Math.max(100, Number(e.target.value) || 600))} />
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Switch checked={o.repeats} onChange={(v) => set('repeats', v)} label={tx('Remove repeated words (the the)', 'Hapus kata berulang (the the)')} />
                <Switch checked={o.capitalize} onChange={(v) => set('capitalize', v)} label={tx('Fix capitals after sentence ends', 'Perbaiki huruf besar setelah akhir kalimat')} />
                <Switch checked={o.soundCues} onChange={(v) => set('soundCues', v)} label={tx('Drop [Music] style cues', 'Buang penanda [Music]')} />
                <Switch checked={stamps} onChange={setStamps} label={tx('Timestamp at paragraph start', 'Stempel waktu di awal paragraf')} />
              </div>
            </Section>
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <div className="grid grid-cols-3 gap-3">
              <Stat label={tx('Paragraphs', 'Paragraf')} value={plain.paragraphs.length} />
              <Stat label={tx('Fillers removed', 'Pengisi dihapus')} value={plain.removed.fillers} />
              <Stat label={tx('Repeats removed', 'Pengulangan dihapus')} value={plain.removed.repeats} />
            </div>
            {!plain.text && <Notice tone="info">{tx('Nothing to show yet. Paste a transcript or pick an example.', 'Belum ada yang ditampilkan. Tempel transkrip atau pilih contoh.')}</Notice>}
            <Section title={tx(`Clean text (${words} words)`, `Teks bersih (${words} kata)`)} actions={
              <div className="flex flex-wrap gap-2">
                <CopyBtn value={plain.text} label={tx('Copy', 'Salin')} />
                <Btn size="sm" className="max-sm:h-11" disabled={!plain.text} onClick={() => downloadBlob(new Blob([plain.text], { type: 'text/plain' }), 'transcript.txt')}><Download className="h-3.5 w-3.5" aria-hidden />.txt</Btn>
                <Btn size="sm" className="max-sm:h-11" disabled={!plain.text} onClick={() => downloadBlob(new Blob([mdText], { type: 'text/markdown' }), 'transcript.md')}><Download className="h-3.5 w-3.5" aria-hidden />.md</Btn>
              </div>}>
              <pre className="max-h-[28rem] overflow-auto whitespace-pre-wrap break-words rounded-d border border-d-border bg-d-raised p-3 text-sm" aria-label={tx('Cleaned transcript', 'Transkrip bersih')}>{plain.text}</pre>
            </Section>
            <p className="text-xs text-d-muted">{tx('The .md file puts speaker names in bold.', 'Berkas .md menebalkan nama pembicara.')}</p>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
