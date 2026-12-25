'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextArea, Select, Btn, Notice, Section, Chip, Stat } from '@/components/domain/kit'
import { compare, charSimilarity, MAX_CHARS, type Range } from '@/lib/text/similarity.ts'

const EX1: [string, string] = [
  'Climate change is driven mainly by greenhouse gas emissions from burning fossil fuels. Governments must cut emissions quickly to avoid the worst effects.',
  'Many scientists agree that climate change is driven mainly by greenhouse gas emissions from burning fossil fuels, and that action is needed now.',
]
const EX2: [string, string] = [
  'Kami menyediakan layanan pengiriman barang ke seluruh Indonesia dengan harga terjangkau dan waktu tiba yang cepat.',
  'Perusahaan kami melayani pengiriman paket ke seluruh Indonesia dengan tarif terjangkau serta waktu tiba yang cepat.',
]
const EX3: [string, string] = ['The quick brown fox jumps over the lazy dog.', 'A completely different sentence about quarterly budgets.']
const SMALL = 3000

function Marked({ text, ranges }: { text: string; ranges: Range[] }) {
  const out: React.ReactNode[] = []
  let at = 0
  ranges.forEach((r, i) => {
    if (r.start > at) out.push(<span key={`t${i}`}>{text.slice(at, r.start)}</span>)
    out.push(<mark key={`m${i}`} className="rounded-sm bg-amber-400/40 text-inherit">{text.slice(r.start, r.end)}</mark>)
    at = r.end
  })
  if (at < text.length) out.push(<span key="end">{text.slice(at)}</span>)
  return <p className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-d border border-d-border bg-d-raised p-3 text-sm">{out.length ? out : <span className="text-d-muted">-</span>}</p>
}

const pct = (n: number) => `${(n * 100).toFixed(1)}%`

export default function TextSimilarity({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [a, setA] = useState(EX1[0])
  const [b, setB] = useState(EX1[1])
  const [n, setN] = useState(typeof initialState?.n === 'number' && initialState.n >= 1 && initialState.n <= 5 ? initialState.n : 2)
  const [charSim, setCharSim] = useState<{ a: string; b: string; v: number } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { onOutput({ n }, {}) }, [n, onOutput])

  const r = useMemo(() => compare(a, b, n), [a, b, n])
  const small = a.length <= SMALL && b.length <= SMALL
  const autoChar = useMemo(() => (small ? charSimilarity(a, b) : null), [a, b, small])
  const manual = charSim && charSim.a === a && charSim.b === b ? charSim.v : null
  const chars = autoChar ?? manual
  const capped = a.length > MAX_CHARS || b.length > MAX_CHARS
  const empty = !a.trim() || !b.trim()
  const run = () => {
    setBusy(true)
    setTimeout(() => { setCharSim({ a, b, v: charSimilarity(a, b) }); setBusy(false) }, 20)
  }
  const verdictText = {
    low: tx('Low overlap', 'Tumpang tindih rendah'),
    medium: tx('Medium overlap', 'Tumpang tindih sedang'),
    high: tx('High overlap', 'Tumpang tindih tinggi'),
  }[r.verdict]
  const tone = r.verdict === 'high' ? 'error' : r.verdict === 'medium' ? 'info' : 'ok'

  return (
    <Scroll>
      <Column width="xl">
        <header className="space-y-1">
          <p className="text-sm text-d-ink">{tx('Compares two texts and shows how much wording they share, with the shared passages highlighted.', 'Membandingkan dua teks dan menunjukkan seberapa banyak kata yang sama, dengan bagian yang sama ditandai.')}</p>
          <p className="text-xs text-d-muted">{tx('It only compares the two texts you paste. It is not a plagiarism database search and cannot tell who wrote what.', 'Hanya membandingkan dua teks yang Anda tempel. Bukan pencarian basis data plagiarisme dan tidak bisa menentukan siapa penulisnya.')}</p>
        </header>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-d-muted">{tx('Try an example', 'Coba contoh')}</span>
          <Chip on={a === EX1[0]} onClick={() => { setA(EX1[0]); setB(EX1[1]) }}>{tx('Paraphrase (EN)', 'Parafrasa (EN)')}</Chip>
          <Chip on={a === EX2[0]} onClick={() => { setA(EX2[0]); setB(EX2[1]) }}>{tx('Rewording (ID)', 'Penulisan ulang (ID)')}</Chip>
          <Chip on={a === EX3[0]} onClick={() => { setA(EX3[0]); setB(EX3[1]) }}>{tx('Unrelated', 'Tidak terkait')}</Chip>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Field id="ts-a" label={tx('Text A', 'Teks A')}><TextArea id="ts-a" rows={8} value={a} onChange={(e) => setA(e.target.value)} /></Field>
          <Field id="ts-b" label={tx('Text B', 'Teks B')}><TextArea id="ts-b" rows={8} value={b} onChange={(e) => setB(e.target.value)} /></Field>
        </div>
        <div className="max-w-xs">
          <Field id="ts-n" label={tx('Words per phrase (n)', 'Kata per frasa (n)')} hint={tx('1 compares single words, higher values need longer exact runs.', '1 membandingkan kata tunggal, nilai lebih tinggi butuh rangkaian persis yang lebih panjang.')}>
            <Select id="ts-n" value={n} onChange={(e) => setN(Number(e.target.value))}>{[1, 2, 3, 4, 5].map((v) => <option key={v} value={v}>{v}</option>)}</Select>
          </Field>
        </div>
        {empty
          ? <Notice tone="info">{tx('Fill in both boxes to compare.', 'Isi kedua kotak untuk membandingkan.')}</Notice>
          : (
            <>
              <Notice tone={tone}>
                <strong>{verdictText}</strong>: {pct(r.overlap)} {tx(`of the shorter text's ${n}-word phrases appear in the other. Bands: under 20% low, under 50% medium, otherwise high (rule of thumb).`, `frasa ${n} kata dari teks yang lebih pendek muncul di teks lain. Pita: di bawah 20% rendah, di bawah 50% sedang, selebihnya tinggi (patokan kasar).`)}
              </Notice>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                <Stat label={tx(`Jaccard (n=${n})`, `Jaccard (n=${n})`)} value={pct(r.jaccard)} note={tx('shared / all distinct phrases', 'sama / semua frasa unik')} />
                <Stat label={tx('Overlap', 'Tumpang tindih')} value={pct(r.overlap)} note={tx('shared / shorter text', 'sama / teks lebih pendek')} />
                <Stat label={tx('Cosine (word counts)', 'Cosine (hitung kata)')} value={pct(r.cosine)} note={tx('word frequency angle', 'sudut frekuensi kata')} />
                <Stat label={tx('Longest shared run', 'Rangkaian sama terpanjang')} value={tx(`${r.longestRun} words`, `${r.longestRun} kata`)} />
                <Stat label={tx('Character match', 'Kemiripan karakter')} value={chars === null ? '-' : pct(chars)} note={tx('edit-distance based', 'berbasis jarak edit')} />
              </div>
              {chars === null && (
                <div className="flex flex-wrap items-center gap-3">
                  <Btn onClick={run} disabled={busy} className="max-sm:h-11">{busy ? tx('Working...', 'Memproses...') : tx('Compute character match', 'Hitung kemiripan karakter')}</Btn>
                  <span className="text-xs text-d-muted">{tx('Long texts take a moment, so this is on demand.', 'Teks panjang butuh waktu, jadi dihitung atas permintaan.')}</span>
                </div>
              )}
              {capped && <Notice tone="info">{tx(`Character match uses only the first ${MAX_CHARS.toLocaleString()} characters of each text.`, `Kemiripan karakter hanya memakai ${MAX_CHARS.toLocaleString('id-ID')} karakter pertama tiap teks.`)}</Notice>}
              <div className="grid gap-4 md:grid-cols-2">
                <Section title={tx(`Text A, ${pct(r.shared.coveredA)} covered`, `Teks A, ${pct(r.shared.coveredA)} tercakup`)}><Marked text={a} ranges={r.shared.ranges[0]} /></Section>
                <Section title={tx(`Text B, ${pct(r.shared.coveredB)} covered`, `Teks B, ${pct(r.shared.coveredB)} tercakup`)}><Marked text={b} ranges={r.shared.ranges[1]} /></Section>
              </div>
              <Section title={tx(`Longest shared passages (${n}+ words)`, `Bagian sama terpanjang (${n}+ kata)`)}>
                {r.shared.passages.length === 0
                  ? <p className="text-sm text-d-muted">{tx('No shared run that long. Try a smaller n.', 'Tidak ada rangkaian sama sepanjang itu. Coba n lebih kecil.')}</p>
                  : <ul className="space-y-1 text-sm">{r.shared.passages.map((p, i) => <li key={i}><span className="mr-2 font-mono text-xs text-d-muted">{p.words}</span>{p.text}</li>)}</ul>}
              </Section>
              <p className="text-xs text-d-muted">{tx('Matching ignores case and punctuation. Highlights are exact word runs, so a reworded sentence may score high on words but show little highlighted.', 'Pencocokan mengabaikan huruf besar dan tanda baca. Sorotan berupa rangkaian kata persis, jadi kalimat yang ditulis ulang bisa berskor tinggi pada kata tetapi sedikit tersorot.')}</p>
            </>
          )}
      </Column>
    </Scroll>
  )
}
