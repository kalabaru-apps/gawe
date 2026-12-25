'use client'

import { useEffect, useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextArea, TextInput, Select, Btn, CopyBtn, Notice, Section, Switch, Chip, Stat } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBlob } from '@/lib/image/util'
import { zipBlobs } from '@/lib/zip'
import { chunkText, toJson, toJsonl, fileName, estimateTokens, type Unit, type Boundary } from '@/lib/text/chunker.ts'

const SAMPLE = `# Employee handbook

## Working hours

Core hours are 09:00 to 15:00. Staff may start between 07:00 and 10:00 as long as the core hours are covered.

Remote work needs manager approval. Please agree the days in advance and keep your calendar up to date.

## Leave

### Annual leave

Every employee receives twelve days of annual leave after one year of service. Requests should be filed two weeks ahead. Unused days do not roll over.

### Sick leave

Tell your manager as early as you can. A doctor's note is needed after two days.

## Expenses

Keep receipts for all claims. Claims are paid in the next payroll run when submitted before the 20th.
`
const SAMPLE_ID = `Rapat evaluasi bulanan membahas tiga hal. Pertama, capaian penjualan yang naik delapan persen dibanding bulan lalu. Kedua, keluhan pelanggan soal keterlambatan pengiriman.

Ketiga, rencana promosi akhir tahun. Tim pemasaran mengusulkan diskon bertahap selama dua minggu, disertai kampanye di media sosial.

Keputusan: diskon disetujui dengan batas anggaran yang akan dihitung ulang oleh tim keuangan.`

const num = (v: unknown, d: number) => (typeof v === 'number' && v > 0 ? v : d)
const ONE = (n: number) => String(n)

export default function TextChunker({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [text, setText] = useState(SAMPLE)
  const [unit, setUnit] = useState<Unit>(initialState?.unit === 'chars' || initialState?.unit === 'words' ? initialState.unit : 'tokens')
  const [size, setSize] = useState(num(initialState?.size, 120))
  const [overlap, setOverlap] = useState(typeof initialState?.overlap === 'number' ? initialState.overlap : 20)
  const [boundary, setBoundary] = useState<Boundary>(['paragraph', 'sentence', 'line', 'none'].includes(initialState?.boundary as string) ? (initialState!.boundary as Boundary) : 'paragraph')
  const [markdown, setMarkdown] = useState(initialState?.markdown !== false)
  const [busy, setBusy] = useState(false)

  useEffect(() => { onOutput({ unit, size, overlap, boundary, markdown }, {}) }, [unit, size, overlap, boundary, markdown, onOutput])

  const tooBig = text.length > 2_000_000
  const chunks = useMemo(() => (tooBig ? [] : chunkText(text, { unit, size, overlap, boundary, markdown })), [text, unit, size, overlap, boundary, markdown, tooBig])
  const json = useMemo(() => toJson(chunks), [chunks])
  const unitLabel = { tokens: tx('tokens (about 4 characters each)', 'token (sekitar 4 karakter)'), chars: tx('characters', 'karakter'), words: tx('words', 'kata') }[unit]
  const sizes = chunks.map((c) => c.text.length)
  const avg = sizes.length ? Math.round(sizes.reduce((a, b) => a + b, 0) / sizes.length) : 0
  const clampedOv = Math.min(overlap, Math.max(0, size - 1))
  const shown = chunks.slice(0, 200)

  const zip = async () => {
    setBusy(true)
    try {
      const blob = await zipBlobs([
        ...chunks.map((c) => ({ name: fileName(c, chunks.length), blob: new Blob([c.text], { type: 'text/plain' }) })),
        { name: 'chunks.json', blob: new Blob([json], { type: 'application/json' }) },
      ])
      downloadBlob(blob, 'chunks.zip')
    } finally { setBusy(false) }
  }

  return (
    <Scroll>
      <Column width="xl">
        <header className="space-y-1">
          <p className="text-sm text-d-ink">{tx('Splits long text into overlapping chunks for search indexes and LLM retrieval (RAG), with the heading path for Markdown.', 'Memecah teks panjang menjadi potongan yang saling tumpang tindih untuk indeks pencarian dan retrieval LLM (RAG), lengkap dengan jalur judul untuk Markdown.')}</p>
          <p className="text-xs text-d-muted">{tx('Token counts are an estimate (4 characters per token); real tokenizers differ by model. It does not create embeddings. Text stays in your browser.', 'Jumlah token hanya perkiraan (4 karakter per token); tokenizer asli berbeda tiap model. Tidak membuat embedding. Teks tetap di browser Anda.')}</p>
        </header>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-d-muted">{tx('Try an example', 'Coba contoh')}</span>
              <Chip on={text === SAMPLE} onClick={() => { setText(SAMPLE); setMarkdown(true) }}>{tx('Handbook (Markdown)', 'Handbook (Markdown)')}</Chip>
              <Chip on={text === SAMPLE_ID} onClick={() => { setText(SAMPLE_ID); setMarkdown(false) }}>{tx('Meeting notes (ID)', 'Notulen rapat (ID)')}</Chip>
            </div>
            <FilePicker accept=".txt,.md,.markdown,text/plain" onFiles={async (f) => setText(await f[0].text())} label={tx('Load a text file', 'Muat berkas teks')} hint=".txt .md" />
            <Field id="tk-in" label={tx('Text', 'Teks')}>
              <TextArea id="tk-in" rows={12} value={text} onChange={(e) => setText(e.target.value)} />
            </Field>
            <Section title={tx('Chunking', 'Pemotongan')}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="tk-unit" label={tx('Measure size in', 'Ukur ukuran dalam')}>
                  <Select id="tk-unit" value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
                    <option value="tokens">{tx('Tokens (estimate)', 'Token (perkiraan)')}</option><option value="chars">{tx('Characters', 'Karakter')}</option><option value="words">{tx('Words', 'Kata')}</option>
                  </Select>
                </Field>
                <Field id="tk-b" label={tx('Prefer to cut at', 'Utamakan memotong di')}>
                  <Select id="tk-b" value={boundary} onChange={(e) => setBoundary(e.target.value as Boundary)}>
                    <option value="paragraph">{tx('Paragraph', 'Paragraf')}</option><option value="sentence">{tx('Sentence', 'Kalimat')}</option><option value="line">{tx('Line', 'Baris')}</option><option value="none">{tx('Exact size (anywhere)', 'Ukuran persis (di mana saja)')}</option>
                  </Select>
                </Field>
                <Field id="tk-size" label={tx(`Chunk size (${unitLabel})`, `Ukuran potongan (${unitLabel})`)}>
                  <TextInput id="tk-size" type="number" min={1} value={size} onChange={(e) => setSize(Math.max(1, Math.floor(Number(e.target.value)) || 1))} />
                </Field>
                <Field id="tk-ov" label={tx('Overlap', 'Tumpang tindih')} hint={clampedOv !== overlap ? tx(`Limited to ${clampedOv}: must be smaller than the size.`, `Dibatasi ke ${clampedOv}: harus lebih kecil dari ukuran.`) : undefined}>
                  <TextInput id="tk-ov" type="number" min={0} value={overlap} onChange={(e) => setOverlap(Math.max(0, Math.floor(Number(e.target.value)) || 0))} />
                </Field>
              </div>
              <Switch checked={markdown} onChange={setMarkdown} label={tx('Markdown-aware: split at headings, add heading path', 'Sadar Markdown: pecah di judul, tambahkan jalur judul')} />
            </Section>
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            {tooBig && <Notice tone="error">{tx('Text is over 2 million characters. Split the file first.', 'Teks lebih dari 2 juta karakter. Pecah berkas dulu.')}</Notice>}
            <div className="grid grid-cols-3 gap-3">
              <Stat label={tx('Chunks', 'Potongan')} value={chunks.length} />
              <Stat label={tx('Average size', 'Ukuran rata-rata')} value={tx(`${avg} chars`, `${avg} karakter`)} note={tx(`about ${estimateTokens('x'.repeat(avg))} tokens`, `sekitar ${estimateTokens('x'.repeat(avg))} token`)} />
              <Stat label={tx('Largest', 'Terbesar')} value={tx(`${Math.max(0, ...sizes)} chars`, `${Math.max(0, ...sizes)} karakter`)} />
            </div>
            <div className="flex flex-wrap gap-2">
              <CopyBtn value={json} label="JSON" />
              <CopyBtn value={toJsonl(chunks)} label="JSONL" />
              <Btn size="sm" className="max-sm:h-11" disabled={!chunks.length} onClick={() => downloadBlob(new Blob([json], { type: 'application/json' }), 'chunks.json')}><Download className="h-3.5 w-3.5" aria-hidden />.json</Btn>
              <Btn size="sm" className="max-sm:h-11" disabled={!chunks.length} onClick={() => downloadBlob(new Blob([toJsonl(chunks)], { type: 'application/x-ndjson' }), 'chunks.jsonl')}><Download className="h-3.5 w-3.5" aria-hidden />.jsonl</Btn>
              <Btn size="sm" className="max-sm:h-11" disabled={!chunks.length || busy} onClick={zip}><Download className="h-3.5 w-3.5" aria-hidden />{tx('.zip of text files', '.zip berkas teks')}</Btn>
            </div>
            {!chunks.length && !tooBig && <Notice tone="info">{tx('No chunks yet. Paste some text.', 'Belum ada potongan. Tempel teks.')}</Notice>}
            <ol className="flex max-h-[34rem] flex-col gap-3 overflow-auto" aria-label={tx('Chunks', 'Potongan')}>
              {shown.map((c, i) => {
                const ov = i > 0 ? Math.max(0, Math.min(chunks[i - 1].end, c.end) - c.start) : 0
                return (
                  <li key={c.id} className="rounded-d border border-d-border bg-d-raised p-3">
                    <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-d-muted">
                      <span className="font-mono text-d-ink">#{c.id}</span>
                      <span>{tx(`${c.text.length} chars, ~${c.tokens_est} tokens`, `${c.text.length} karakter, ~${c.tokens_est} token`)}</span>
                      <span className="font-mono">{c.start}-{c.end}</span>
                      {ov > 0 && <span>{tx(`${ov} shared with previous`, `${ov} sama dengan sebelumnya`)}</span>}
                      {c.heading_path.length > 0 && <span className="min-w-0 truncate">{c.heading_path.join(' > ')}</span>}
                    </div>
                    <p className="whitespace-pre-wrap break-words text-sm">
                      {ov > 0 && <mark className="bg-amber-400/40 text-inherit">{c.text.slice(0, ov)}</mark>}{c.text.slice(ov)}
                    </p>
                  </li>
                )
              })}
            </ol>
            {chunks.length > shown.length && <p className="text-xs text-d-muted">{tx(`Showing the first ${ONE(shown.length)} of ${chunks.length}. Exports include all.`, `Menampilkan ${ONE(shown.length)} pertama dari ${chunks.length}. Ekspor mencakup semua.`)}</p>}
            <p className="text-xs text-d-muted">{tx('Shaded text is repeated from the previous chunk. Exported fields: id, text, start, end, tokens_est, heading_path.', 'Teks berlatar adalah ulangan dari potongan sebelumnya. Bidang ekspor: id, text, start, end, tokens_est, heading_path.')}</p>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
