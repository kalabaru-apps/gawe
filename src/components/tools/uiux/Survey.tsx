'use client'

/**
 * Survey Builder & Analyzer. Write questions, preview the form as a respondent, import a response CSV
 * with a column mapping, then read bars, SUS and NPS. Does not send surveys or collect answers online:
 * everything stays in this page.
 */

import { useMemo, useState } from 'react'
import { ClipboardList, ChartColumn, Upload, Download, Plus, Trash2, Star } from 'lucide-react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Section, Field, TextInput, TextArea, Select, Btn, Notice, Stat, IconBtn } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBlob } from '@/lib/image/util'
import {
  SAMPLE_QUESTIONS, susQuestions, autoMap, parseGrid, responsesFromGrid, summarize, susSummary, npsBreakdown, npsValues, summaryCsv,
  type Question, type QType, type Response, type QSummary, type Mapping,
} from '@/lib/uiux/survey'

const TYPES: QType[] = ['single', 'multi', 'likert', 'rating', 'nps', 'text']
const SAMPLE_RESPONSES: Response[] = [
  { q1: 'Designer', q2: 'Figma; Miro', q3: '5', q4: '5', q5: '10', q6: 'Bigger fonts' },
  { q1: 'Developer', q2: 'Notion', q3: '4', q4: '4', q5: '9', q6: '' },
  { q1: 'Designer', q2: 'Figma', q3: '4', q4: '', q5: '9', q6: 'Faster search' },
  { q1: 'Other', q2: 'Sketch', q3: '2', q4: '3', q5: '8', q6: 'Cleaner nav' },
  { q1: 'Researcher', q2: 'Miro', q3: '3', q4: '3', q5: '3', q6: '' },
]
const newId = () => `q${Math.random().toString(36).slice(2, 8)}`

export default function Survey() {
  const tx = useInlineText()
  const [questions, setQuestions] = useState<Question[]>(SAMPLE_QUESTIONS)
  const [added, setAdded] = useState<Response[]>([])
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [csv, setCsv] = useState<{ headers: string[]; rows: string[][] } | null>(null)
  const [overrides, setOverrides] = useState<Record<string, number>>({})
  const [csvError, setCsvError] = useState('')
  const [newType, setNewType] = useState<QType>('likert')

  const likert = [
    tx('Strongly disagree', 'Sangat tidak setuju'), tx('Disagree', 'Tidak setuju'), tx('Neutral', 'Netral'),
    tx('Agree', 'Setuju'), tx('Strongly agree', 'Sangat setuju'),
  ]

  // Derived, not stored: auto mapping by header text, overridden by hand.
  const mapping: Mapping = useMemo(() => {
    const auto: Mapping = csv ? autoMap(csv.headers, questions) : {}
    return Object.fromEntries(questions.map((q) => [q.id, overrides[q.id] ?? auto[q.id] ?? -1]))
  }, [csv, questions, overrides])
  const base = useMemo(() => (csv ? responsesFromGrid(csv.rows, mapping) : SAMPLE_RESPONSES), [csv, mapping])
  const responses = useMemo(() => [...base, ...added], [base, added])
  const summaries: QSummary[] = useMemo(() => summarize(questions, responses), [questions, responses])
  const sus = useMemo(() => susSummary(questions, responses), [questions, responses])
  const nps = questions.filter((q) => q.type === 'nps').map((q) => ({ title: q.title, b: npsBreakdown(npsValues(q, responses)) }))
  const unmapped = questions.filter((q) => (mapping[q.id] ?? -1) === -1).length

  const patch = (id: string, p: Partial<Question>) => setQuestions((qs) => qs.map((q) => (q.id === id ? { ...q, ...p } : q)))
  const addQuestion = () => setQuestions((qs) => [...qs, { id: newId(), title: tx('New question', 'Pertanyaan baru'), type: newType, options: newType === 'single' || newType === 'multi' ? [tx('Option A', 'Pilihan A'), tx('Option B', 'Pilihan B')] : undefined }])
  const addSus = () => setQuestions((qs) => [...qs, ...susQuestions(Date.now())])

  const submit = () => {
    const row: Response = {}
    for (const q of questions) row[q.id] = (draft[q.id] ?? '').trim()
    setAdded((a) => [...a, row])
    setDraft({})
  }

  const importCsv = async (files: File[]) => {
    const grid = parseGrid(await files[0].text())
    if (grid.length < 2) { setCsvError(tx('The file needs a header row and at least one response.', 'File perlu baris header dan minimal satu respons.')); return }
    setCsvError('')
    setCsv({ headers: grid[0], rows: grid.slice(1) })
    setOverrides({})
  }

  const exportSummary = () => {
    const text = summaryCsv(summaries, sus, nps)
    downloadBlob(new Blob([text], { type: 'text/csv' }), 'survey-summary.csv')
  }

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-xl font-semibold">{tx('Survey Builder & Analyzer', 'Pembuat & Penganalisis Survei')}</h1>
          <p className="text-sm text-d-muted">
            {tx('Build a survey, preview it, then analyse responses from a CSV file. ', 'Susun survei, pratinjau, lalu analisis respons dari file CSV. ')}
            {tx('It does not send the survey or collect answers online.', 'Tidak mengirim survei atau mengumpulkan jawaban secara online.')}
          </p>
        </header>

        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
          <div className="flex min-w-0 flex-col gap-6">
            <Section title={tx('1. Questions', '1. Pertanyaan')} actions={<Btn size="sm" variant="quiet" onClick={addSus}><Star className="h-3.5 w-3.5" aria-hidden />{tx('Add SUS block', 'Tambah blok SUS')}</Btn>}>
              {questions.map((q, i) => (
                <div key={q.id} className="flex flex-col gap-2 rounded-d border border-d-border bg-d-raised p-3">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <Field id={`t-${q.id}`} label={tx(`Question ${i + 1}`, `Pertanyaan ${i + 1}`)}>
                        <TextInput id={`t-${q.id}`} value={q.title} onChange={(e) => patch(q.id, { title: e.target.value })} />
                      </Field>
                    </div>
                    <IconBtn label={tx(`Remove question ${i + 1}`, `Hapus pertanyaan ${i + 1}`)} onClick={() => setQuestions((qs) => qs.filter((x) => x.id !== q.id))} className="mt-6"><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                  </div>
                  <Field id={`ty-${q.id}`} label={tx('Type', 'Jenis')} hint={q.sus ? tx('SUS item: scored in the SUS summary.', 'Item SUS: dihitung di ringkasan SUS.') : undefined}>
                    <Select id={`ty-${q.id}`} value={q.type} onChange={(e) => patch(q.id, { type: e.target.value as QType })}>
                      {TYPES.map((t) => <option key={t} value={t}>{typeLabel(t, tx)}</option>)}
                    </Select>
                  </Field>
                  {(q.type === 'single' || q.type === 'multi') && (
                    <Field id={`o-${q.id}`} label={tx('Options, one per line', 'Pilihan, satu per baris')}>
                      <TextArea id={`o-${q.id}`} rows={3} value={(q.options ?? []).join('\n')} onChange={(e) => patch(q.id, { options: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean) })} />
                    </Field>
                  )}
                </div>
              ))}
              <div className="flex flex-wrap items-end gap-2">
                <Field id="new-type" label={tx('New question type', 'Jenis pertanyaan baru')}>
                  <Select id="new-type" value={newType} onChange={(e) => setNewType(e.target.value as QType)}>
                    {TYPES.map((t) => <option key={t} value={t}>{typeLabel(t, tx)}</option>)}
                  </Select>
                </Field>
                <Btn onClick={addQuestion}><Plus className="h-4 w-4" aria-hidden />{tx('Add question', 'Tambah pertanyaan')}</Btn>
              </div>
            </Section>

            <Section title={tx('2. Preview as respondent', '2. Pratinjau sebagai responden')}>
              <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4">
                {questions.map((q, i) => (
                  <fieldset key={q.id} className="flex flex-col gap-2">
                    <legend className="text-sm font-medium">{i + 1}. {q.title}</legend>
                    <AnswerInput q={q} value={draft[q.id] ?? ''} likert={likert} onChange={(v) => setDraft((d) => ({ ...d, [q.id]: v }))} tx={tx} />
                  </fieldset>
                ))}
                <Btn variant="primary" onClick={submit}><ClipboardList className="h-4 w-4" aria-hidden />{tx('Add as response', 'Tambahkan sebagai respons')}</Btn>
                <p className="text-xs text-d-muted">{tx(`${added.length} responses typed here. Blank answers count as skipped.`, `${added.length} respons diisi di sini. Jawaban kosong dihitung sebagai dilewati.`)}</p>
              </div>
            </Section>
          </div>

          <div className="flex min-w-0 flex-col gap-6">
            <Section title={tx('3. Import responses (CSV)', '3. Impor respons (CSV)')}>
              <FilePicker accept=".csv,text/csv" onFiles={importCsv} label={tx('Import response CSV', 'Impor CSV respons')} hint={tx('First row is the header. Stays on your device.', 'Baris pertama adalah header. Tetap di perangkat Anda.')} />
              {csvError && <Notice tone="error">{csvError}</Notice>}
              {csv && (
                <>
                  <Notice tone={unmapped ? 'info' : 'ok'}>
                    {tx(`${csv.rows.length} rows loaded. ${unmapped} question(s) not mapped to a column.`, `${csv.rows.length} baris dimuat. ${unmapped} pertanyaan belum dipetakan ke kolom.`)}
                  </Notice>
                  <div className="flex flex-col gap-2">
                    {questions.map((q) => (
                      <Field key={q.id} id={`map-${q.id}`} label={q.title}>
                        <Select id={`map-${q.id}`} value={String(mapping[q.id] ?? -1)} onChange={(e) => setOverrides((o) => ({ ...o, [q.id]: Number(e.target.value) }))}>
                          <option value="-1">{tx('(not mapped)', '(tidak dipetakan)')}</option>
                          {csv.headers.map((h, idx) => <option key={`${h}-${idx}`} value={idx}>{h || `column ${idx + 1}`}</option>)}
                        </Select>
                      </Field>
                    ))}
                  </div>
                </>
              )}
              {!csv && <p className="text-xs text-d-muted">{tx('Showing sample responses. Import your own file to replace them.', 'Menampilkan respons contoh. Impor file Anda untuk menggantinya.')}</p>}
            </Section>

            <Section title={tx('4. Results', '4. Hasil')} actions={<Btn size="sm" onClick={exportSummary}><Download className="h-3.5 w-3.5" aria-hidden />{tx('Summary CSV', 'CSV ringkasan')}</Btn>}>
              <p className="flex items-center gap-2 text-sm text-d-muted"><ChartColumn className="h-4 w-4" aria-hidden />{tx(`${responses.length} responses`, `${responses.length} respons`)}</p>
              <div className="grid grid-cols-2 gap-4">
                <Stat label="SUS" value={sus.mean === null ? '-' : sus.mean.toFixed(1)} note={sus.mean === null ? tx(`Needs 10 SUS items (have ${sus.items})`, `Perlu 10 item SUS (ada ${sus.items})`) : tx(`mean of ${sus.n} full answers`, `rata-rata dari ${sus.n} jawaban lengkap`)} />
                {nps.map((n) => (
                  <Stat key={n.title} label="NPS" value={n.b.nps === null ? '-' : n.b.nps.toFixed(0)} note={tx(`${n.b.promoters} promoters, ${n.b.detractors} detractors of ${n.b.n}`, `${n.b.promoters} promotor, ${n.b.detractors} detraktor dari ${n.b.n}`)} />
                ))}
              </div>
              {nps.length === 0 && <p className="text-xs text-d-muted">{tx('Add an NPS question (0 to 10) to see NPS.', 'Tambah pertanyaan NPS (0 sampai 10) untuk melihat NPS.')}</p>}
              {summaries.map((s) => <SummaryBlock key={s.question.id} s={s} tx={tx} />)}
            </Section>
          </div>
        </div>
        <p className="flex items-center gap-2 text-xs text-d-muted"><Upload className="h-3.5 w-3.5" aria-hidden />{tx('Blank cells are skipped. Values that do not fit the question type are counted as invalid.', 'Sel kosong dilewati. Nilai yang tidak sesuai jenis pertanyaan dihitung sebagai tidak valid.')}</p>
      </Column>
    </Scroll>
  )
}

type Tx = (en: string, id: string) => string

function typeLabel(t: QType, tx: Tx): string {
  return {
    single: tx('Single choice', 'Pilihan tunggal'),
    multi: tx('Multiple choice', 'Pilihan ganda'),
    likert: tx('Likert 1 to 5', 'Likert 1 sampai 5'),
    rating: tx('Rating 1 to 5', 'Penilaian 1 sampai 5'),
    nps: tx('NPS 0 to 10', 'NPS 0 sampai 10'),
    text: tx('Short text', 'Teks singkat'),
  }[t]
}

function AnswerInput({ q, value, likert, onChange, tx }: { q: Question; value: string; likert: string[]; onChange: (v: string) => void; tx: Tx }) {
  if (q.type === 'text') return <TextInput aria-label={q.title} value={value} onChange={(e) => onChange(e.target.value)} />
  if (q.type === 'multi') {
    const picked = value ? value.split('; ') : []
    return (
      <div className="flex flex-col gap-2">
        {(q.options ?? []).map((o) => (
          <label key={o} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm sm:min-h-0">
            <input
              type="checkbox"
              checked={picked.includes(o)}
              onChange={(e) => {
                const next = e.target.checked ? [...picked, o] : picked.filter((x) => x !== o)
                onChange(next.join('; '))
              }}
            />
            {o}
          </label>
        ))}
      </div>
    )
  }
  if (q.type === 'single') {
    return (
      <Select aria-label={q.title} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{tx('Choose', 'Pilih')}</option>
        {(q.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
      </Select>
    )
  }
  const range = q.type === 'nps' ? Array.from({ length: 11 }, (_, i) => i) : [1, 2, 3, 4, 5]
  return (
    <Select aria-label={q.title} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{tx('Choose', 'Pilih')}</option>
      {range.map((n) => <option key={n} value={String(n)}>{q.type === 'likert' ? `${n} - ${likert[n - 1]}` : String(n)}</option>)}
    </Select>
  )
}

function SummaryBlock({ s, tx }: { s: QSummary; tx: Tx }) {
  return (
    <div className="flex flex-col gap-2 border-t border-d-border pt-3">
      <h3 className="text-sm font-semibold">{s.question.title}</h3>
      <p className="text-xs text-d-muted">
        {tx(`${s.answered} answered, ${s.skipped} skipped, ${s.invalid} invalid`, `${s.answered} dijawab, ${s.skipped} dilewati, ${s.invalid} tidak valid`)}
        {s.mean !== null && tx(` · mean ${s.mean.toFixed(2)}`, ` · rata-rata ${s.mean.toFixed(2)}`)}
      </p>
      {s.question.type === 'text' ? (
        <ul className="list-disc pl-5 text-sm">{s.texts.map((t, i) => <li key={`${i}-${t}`}>{t}</li>)}</ul>
      ) : (
        <ul className="flex flex-col gap-2">
          {s.counts.map((c) => {
            const share = s.answered ? Math.min(100, (c.count / s.answered) * 100) : 0
            return (
              <li key={c.label} className="flex flex-col gap-1">
                <div className="flex justify-between gap-2 text-xs">
                  <span className="min-w-0 break-words">{c.label}</span>
                  <span className="tabular-nums">{c.count} ({share.toFixed(0)}%)</span>
                </div>
                <svg viewBox="0 0 100 6" preserveAspectRatio="none" className="h-2 w-full" role="img" aria-label={`${c.label}: ${c.count}`}>
                  <rect x="0" y="0" width="100" height="6" className="fill-d-border/50" />
                  <rect x="0" y="0" width={share} height="6" className="fill-d-accent" />
                </svg>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
