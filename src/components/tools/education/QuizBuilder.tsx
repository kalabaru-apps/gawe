'use client'

import { useCallback, useEffect, useState } from 'react'
import { openDB } from 'idb'
import { ArrowDown, ArrowUp, Download, Plus, Trash2, Play, RotateCcw } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, TextArea, Select, Seg, Btn, IconBtn, CopyBtn, Switch, Notice, Stat, Empty } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import * as Z from '@/lib/education/quiz.ts'

type Tx = (en: string, id: string) => string
type Mode = 'build' | 'import' | 'export' | 'run'

// ---------- storage (IndexedDB; quizzes are the user's own, small) ----------
const dbp = () => openDB('gawe-quizzes', 1, { upgrade(db) { db.createObjectStore('quizzes', { keyPath: 'id' }) } })
const loadAll = async () => ((await (await dbp()).getAll('quizzes')) as unknown[]).map(Z.normalizeQuiz).filter((q): q is Z.Quiz => !!q)
const saveQuiz = async (q: Z.Quiz) => { await (await dbp()).put('quizzes', q) }
const removeQuiz = async (id: string) => { await (await dbp()).delete('quizzes', id) }
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
const slug = (s: string) => s.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'quiz'

function sample(tx: Tx): Z.Quiz {
  const q = (p: Partial<Z.Question>): Z.Question => ({ ...Z.newQuestion(p.type), ...p })
  return {
    id: uid(), title: tx('Sample: general knowledge', 'Contoh: pengetahuan umum'),
    questions: [
      q({ type: 'single', text: tx('Which planet is closest to the Sun?', 'Planet mana yang paling dekat dengan Matahari?'), options: [tx('Venus', 'Venus'), tx('Mercury', 'Merkurius'), tx('Mars', 'Mars')], correct: [1], explanation: tx('Mercury orbits closest, at about 0.39 AU.', 'Merkurius mengorbit paling dekat, sekitar 0,39 AU.') }),
      q({ type: 'multi', text: tx('Which of these are prime numbers?', 'Manakah yang merupakan bilangan prima?'), options: ['2', '9', '11', '15'], correct: [0, 2] }),
      q({ type: 'tf', text: tx('Water boils at 100 C at sea level.', 'Air mendidih pada 100 C di permukaan laut.'), tf: true }),
      q({ type: 'short', text: tx('Capital city of Indonesia (as of 2024 law, formal name)?', 'Ibu kota Indonesia saat ini?'), answers: ['Jakarta'] }),
      q({ type: 'numeric', text: tx('Pi to two decimals?', 'Nilai pi sampai dua desimal?'), num: 3.14, tol: 0.005, points: 2 }),
    ],
  }
}

const TYPE_LABEL: Record<Z.QType, [string, string]> = {
  single: ['Multiple choice (one answer)', 'Pilihan ganda (satu jawaban)'], multi: ['Multiple choice (several answers)', 'Pilihan ganda (beberapa jawaban)'],
  tf: ['True / false', 'Benar / salah'], short: ['Short answer', 'Jawaban singkat'], numeric: ['Numeric with tolerance', 'Angka dengan toleransi'],
}
const ERR: Record<string, [string, string]> = {
  'empty-text': ['The question text is empty.', 'Teks pertanyaan kosong.'], 'few-options': ['Needs at least 2 filled options.', 'Perlu minimal 2 pilihan yang terisi.'],
  'blank-correct': ['A correct option is blank.', 'Ada pilihan benar yang kosong.'], 'need-one-correct': ['Mark exactly one correct option.', 'Tandai tepat satu pilihan benar.'],
  'need-correct': ['Mark at least one correct option.', 'Tandai minimal satu pilihan benar.'], 'no-answers': ['Add at least one accepted answer.', 'Tambahkan minimal satu jawaban yang diterima.'],
  'bad-number': ['Enter a valid number and a tolerance of 0 or more.', 'Isi angka yang valid dan toleransi 0 atau lebih.'], 'bad-points': ['Points must be above 0.', 'Poin harus lebih dari 0.'],
}

export default function QuizBuilder({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [quizzes, setQuizzes] = useState<Z.Quiz[] | null>(null)
  const [storageErr, setStorageErr] = useState(false)
  const [quizId, setQuizId] = useState(typeof initialState?.quizId === 'string' ? initialState.quizId : '')
  const [mode, setMode] = useState<Mode>('build')
  const [note, setNote] = useState<{ tone: 'ok' | 'error' | 'info'; text: string } | null>(null)
  const [confirmDel, setConfirmDel] = useState(false)

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        let all = await loadAll()
        if (all.length === 0) { const d = sample(tx); await saveQuiz(d); all = [d] }
        if (alive) setQuizzes(all)
      } catch { if (alive) { setStorageErr(true); setQuizzes([sample(tx)]) } }
    })()
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const quiz = quizzes?.find((q) => q.id === quizId) ?? quizzes?.[0] ?? null
  useEffect(() => {
    if (!quiz) return
    const t = setTimeout(() => onOutput({ quizId: quiz.id }, { questions: quiz.questions.length }), 800)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quiz?.id])

  const commit = useCallback((q: Z.Quiz) => {
    setQuizzes((prev) => (prev ? prev.map((x) => (x.id === q.id ? q : x)) : prev))
    saveQuiz(q).catch(() => setStorageErr(true))
  }, [])
  const add = (q: Z.Quiz) => { setQuizzes((p) => [...(p ?? []), q]); setQuizId(q.id); saveQuiz(q).catch(() => setStorageErr(true)) }

  if (!quizzes || !quiz) return <Scroll><Column width="lg"><Empty title={tx('Loading your quizzes', 'Memuat kuis Anda')}>{tx('Reading from browser storage.', 'Membaca dari penyimpanan browser.')}</Empty></Column></Scroll>

  const onDelete = () => {
    const rest = quizzes.filter((q) => q.id !== quiz.id)
    removeQuiz(quiz.id).catch(() => setStorageErr(true))
    if (rest.length === 0) { const n = sample(tx); saveQuiz(n).catch(() => {}); setQuizzes([n]); setQuizId(n.id) } else { setQuizzes(rest); setQuizId(rest[0].id) }
    setConfirmDel(false)
  }

  return (
    <Scroll>
      <Column width="xl">
        <div className="max-w-3xl">
          <p className="text-sm">{tx('Build a quiz, take it on screen with scoring, or export it as a JSON file or a single HTML page that works offline.', 'Buat kuis, kerjakan di layar dengan penilaian, atau ekspor sebagai berkas JSON atau satu halaman HTML yang bisa dibuka tanpa internet.')}</p>
          <p className="text-xs text-d-muted">{tx('Quizzes are stored only in this browser (IndexedDB), so clearing site data deletes them: export a JSON backup. This is not a secure exam tool: answers in the exported HTML file can be read by anyone who opens it.', 'Kuis hanya disimpan di browser ini (IndexedDB), jadi menghapus data situs akan menghapusnya: ekspor cadangan JSON. Ini bukan alat ujian yang aman: jawaban di berkas HTML ekspor bisa dibaca siapa saja yang membukanya.')}</p>
        </div>
        {storageErr && <Notice tone="error">{tx('Browser storage is unavailable, so changes stay in memory only. Export a JSON file before leaving.', 'Penyimpanan browser tidak tersedia, jadi perubahan hanya ada di memori. Ekspor berkas JSON sebelum pergi.')}</Notice>}
        {note && <Notice tone={note.tone}>{note.text}</Notice>}

        <div className="flex flex-wrap items-end gap-3">
          <Field id="qz-pick" label={tx('Quiz', 'Kuis')} className="min-w-48 flex-1 sm:max-w-xs">
            <Select id="qz-pick" value={quiz.id} onChange={(e) => { setQuizId(e.target.value); setConfirmDel(false) }}>
              {quizzes.map((q) => <option key={q.id} value={q.id}>{q.title} ({q.questions.length})</option>)}
            </Select>
          </Field>
          <Btn onClick={() => add({ id: uid(), title: tx('New quiz', 'Kuis baru'), questions: [Z.newQuestion('single')] })}><Plus className="h-4 w-4" aria-hidden />{tx('New quiz', 'Kuis baru')}</Btn>
          {confirmDel
            ? <><Btn variant="danger" onClick={onDelete}>{tx('Yes, delete quiz', 'Ya, hapus kuis')}</Btn><Btn variant="quiet" onClick={() => setConfirmDel(false)}>{tx('Keep', 'Batal')}</Btn></>
            : <Btn variant="danger" onClick={() => setConfirmDel(true)}><Trash2 className="h-4 w-4" aria-hidden />{tx('Delete quiz', 'Hapus kuis')}</Btn>}
        </div>

        <Seg label={tx('Mode', 'Mode')} value={mode} onChange={setMode} options={[
          { value: 'build', label: tx('Build', 'Susun') }, { value: 'import', label: tx('Import', 'Impor') },
          { value: 'export', label: tx('Export', 'Ekspor') }, { value: 'run', label: tx('Take quiz', 'Kerjakan') }]} />

        {mode === 'build' && <BuildPane quiz={quiz} commit={commit} tx={tx} />}
        {mode === 'import' && <ImportPane quiz={quiz} commit={commit} add={add} setNote={setNote} tx={tx} />}
        {mode === 'export' && <ExportPane quiz={quiz} tx={tx} />}
        {mode === 'run' && <RunPane quiz={quiz} tx={tx} />}
      </Column>
    </Scroll>
  )
}

// ---------- build ----------
function BuildPane({ quiz, commit, tx }: { quiz: Z.Quiz; commit: (q: Z.Quiz) => void; tx: Tx }) {
  const setQ = (i: number, patch: Partial<Z.Question>) => commit({ ...quiz, questions: quiz.questions.map((q, k) => (k === i ? { ...q, ...patch } : q)) })
  const move = (i: number, d: number) => {
    const qs = [...quiz.questions]; const j = i + d
    if (j < 0 || j >= qs.length) return
    ;[qs[i], qs[j]] = [qs[j], qs[i]]; commit({ ...quiz, questions: qs })
  }
  const total = quiz.questions.reduce((a, q) => a + q.points, 0)
  return (
    <div className="flex flex-col gap-4">
      <Field id="qz-title" label={tx('Quiz title', 'Judul kuis')}><TextInput id="qz-title" value={quiz.title} onChange={(e) => commit({ ...quiz, title: e.target.value })} /></Field>
      <p className="text-sm text-d-muted">{quiz.questions.length} {tx('questions', 'pertanyaan')}, {total} {tx('points', 'poin')}</p>
      {quiz.questions.length === 0 && <Empty title={tx('No questions yet', 'Belum ada pertanyaan')}>{tx('Add one below or import from text or CSV.', 'Tambahkan di bawah atau impor dari teks atau CSV.')}</Empty>}
      {quiz.questions.map((q, i) => {
        const err = Z.validateQuestion(q)
        const id = `qz-${i}`
        return (
          <fieldset key={i} className="flex flex-col gap-3 rounded-d border border-d-border bg-d-surface p-4">
            <legend className="px-1 text-sm font-semibold">{tx('Question', 'Pertanyaan')} {i + 1}</legend>
            <div className="flex flex-wrap items-end gap-3">
              <Field id={`${id}-type`} label={tx('Type', 'Jenis')} className="min-w-52 flex-1">
                <Select id={`${id}-type`} value={q.type} onChange={(e) => {
                  const type = e.target.value as Z.QType
                  const choice = type === 'single' || type === 'multi'
                  setQ(i, { type, options: choice ? (q.options.length >= 2 ? q.options : ['', '']) : q.options, correct: choice ? (type === 'single' ? q.correct.slice(0, 1) : q.correct) : q.correct })
                }}>
                  {Z.QTYPES.map((t) => <option key={t} value={t}>{tx(...TYPE_LABEL[t])}</option>)}
                </Select>
              </Field>
              <Field id={`${id}-pts`} label={tx('Points', 'Poin')} className="w-24"><TextInput id={`${id}-pts`} inputMode="decimal" defaultValue={q.points} key={q.points} onBlur={(e) => { const v = Z.parseNum(e.target.value); setQ(i, { points: v > 0 ? v : 1 }) }} /></Field>
              <div className="flex gap-1">
                <IconBtn label={tx('Move up', 'Naikkan')} disabled={i === 0} onClick={() => move(i, -1)} className="h-10 w-10"><ArrowUp className="h-4 w-4" aria-hidden /></IconBtn>
                <IconBtn label={tx('Move down', 'Turunkan')} disabled={i === quiz.questions.length - 1} onClick={() => move(i, 1)} className="h-10 w-10"><ArrowDown className="h-4 w-4" aria-hidden /></IconBtn>
                <IconBtn label={tx('Delete question', 'Hapus pertanyaan')} onClick={() => commit({ ...quiz, questions: quiz.questions.filter((_, k) => k !== i) })} className="h-10 w-10"><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
              </div>
            </div>
            <Field id={`${id}-text`} label={tx('Question text', 'Teks pertanyaan')}><TextArea id={`${id}-text`} rows={2} value={q.text} onChange={(e) => setQ(i, { text: e.target.value })} /></Field>

            {(q.type === 'single' || q.type === 'multi') && (
              <div className="flex flex-col gap-2" role="group" aria-label={tx('Options', 'Pilihan')}>
                {q.options.map((o, j) => (
                  <div key={j} className="flex items-center gap-2">
                    <input type={q.type === 'single' ? 'radio' : 'checkbox'} name={`${id}-c`} className="h-5 w-5 shrink-0 accent-[var(--d-accent)]" aria-label={`${tx('Correct', 'Benar')}: ${String.fromCharCode(65 + j)}`}
                      checked={q.correct.includes(j)} onChange={(e) => setQ(i, { correct: q.type === 'single' ? [j] : e.target.checked ? [...q.correct, j].sort((a, b) => a - b) : q.correct.filter((c) => c !== j) })} />
                    <span className="w-5 text-sm text-d-muted" aria-hidden>{String.fromCharCode(65 + j)}</span>
                    <TextInput aria-label={`${tx('Option', 'Pilihan')} ${String.fromCharCode(65 + j)}`} value={o} onChange={(e) => setQ(i, { options: q.options.map((x, k) => (k === j ? e.target.value : x)) })} />
                    <IconBtn label={tx('Remove option', 'Hapus pilihan')} disabled={q.options.length <= 2} className="h-10 w-10 shrink-0"
                      onClick={() => setQ(i, { options: q.options.filter((_, k) => k !== j), correct: q.correct.filter((c) => c !== j).map((c) => (c > j ? c - 1 : c)) })}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                  </div>
                ))}
                <div className="flex items-center gap-3">
                  <Btn size="sm" disabled={q.options.length >= 10} onClick={() => setQ(i, { options: [...q.options, ''] })}><Plus className="h-3.5 w-3.5" aria-hidden />{tx('Add option', 'Tambah pilihan')}</Btn>
                  <span className="text-xs text-d-muted">{q.type === 'single' ? tx('Select the one correct option.', 'Pilih satu jawaban benar.') : tx('Tick every correct option; all must be chosen to score.', 'Centang semua jawaban benar; semuanya harus dipilih agar dapat poin.')}</span>
                </div>
              </div>
            )}
            {q.type === 'tf' && <Seg label={tx('Correct answer', 'Jawaban benar')} value={q.tf ? 'true' : 'false'} onChange={(v) => setQ(i, { tf: v === 'true' })} options={[{ value: 'true', label: tx('True', 'Benar') }, { value: 'false', label: tx('False', 'Salah') }]} />}
            {q.type === 'short' && (
              <Field id={`${id}-ans`} label={tx('Accepted answers, one per line', 'Jawaban yang diterima, satu per baris')} hint={tx('Ignores capital letters and extra spaces.', 'Huruf besar dan spasi berlebih diabaikan.')}>
                <TextArea id={`${id}-ans`} rows={3} value={q.answers.join('\n')} onChange={(e) => setQ(i, { answers: e.target.value.split('\n') })} />
              </Field>
            )}
            {q.type === 'numeric' && (
              <div className="flex flex-wrap gap-3">
                <Field id={`${id}-num`} label={tx('Correct number', 'Angka yang benar')} className="w-40"><TextInput id={`${id}-num`} inputMode="decimal" defaultValue={q.num} key={`n${q.num}`} onBlur={(e) => { const v = Z.parseNum(e.target.value); setQ(i, { num: Number.isNaN(v) ? NaN : v }) }} /></Field>
                <Field id={`${id}-tol`} label={tx('Tolerance (plus or minus)', 'Toleransi (plus minus)')} className="w-48"><TextInput id={`${id}-tol`} inputMode="decimal" defaultValue={q.tol} key={`t${q.tol}`} onBlur={(e) => { const v = Z.parseNum(e.target.value); setQ(i, { tol: Number.isNaN(v) ? NaN : v }) }} /></Field>
              </div>
            )}
            <Field id={`${id}-exp`} label={tx('Explanation (optional)', 'Penjelasan (opsional)')}><TextArea id={`${id}-exp`} rows={2} value={q.explanation} onChange={(e) => setQ(i, { explanation: e.target.value })} /></Field>
            {err && <Notice tone="error">{tx(...ERR[err])}</Notice>}
          </fieldset>
        )
      })}
      <div><Btn variant="primary" onClick={() => commit({ ...quiz, questions: [...quiz.questions, Z.newQuestion('single')] })}><Plus className="h-4 w-4" aria-hidden />{tx('Add question', 'Tambah pertanyaan')}</Btn></div>
    </div>
  )
}

// ---------- import ----------
const EXAMPLE_TEXT = `Q: Which planet is closest to the Sun?
A) Venus
*B) Mercury
C) Mars
EXP: Mercury orbits closest.

Q: The sun is a star
ANS: true

Q: Capital of Indonesia?
ANS: Jakarta | DKI Jakarta

Q: Pi to two decimals
NUM: 3.14 +- 0.01
PTS: 2`

function ImportPane({ quiz, commit, add, setNote, tx }: { quiz: Z.Quiz; commit: (q: Z.Quiz) => void; add: (q: Z.Quiz) => void; setNote: (n: { tone: 'ok' | 'error' | 'info'; text: string } | null) => void; tx: Tx }) {
  const [fmt, setFmt] = useState<'text' | 'csv'>('text')
  const [src, setSrc] = useState('')
  const r = src.trim() ? (fmt === 'text' ? Z.parseText(src) : Z.parseCsv(src)) : { questions: [], errors: [] }
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-3">
        <Seg label={tx('Format', 'Format')} value={fmt} onChange={setFmt} options={[{ value: 'text', label: tx('Simple text', 'Teks sederhana') }, { value: 'csv', label: 'CSV' }]} />
        <FilePicker accept=".txt,.csv,text/plain,text/csv" label={tx('Choose a file', 'Pilih berkas')} hint=".txt, .csv" onFiles={async (fs) => { const f = fs[0]; setFmt(f.name.toLowerCase().endsWith('.csv') ? 'csv' : 'text'); setSrc(await f.text()) }} />
        <Field id="qz-src" label={tx('Paste questions', 'Tempel pertanyaan')} hint={fmt === 'text' ? tx('Q: question, A) option, *B) correct option (several * = multiple answers), ANS: true or ANS: a | b, NUM: 3.14 +- 0.01, EXP: explanation, PTS: points.', 'Q: pertanyaan, A) pilihan, *B) pilihan benar (beberapa * = banyak jawaban), ANS: true atau ANS: a | b, NUM: 3.14 +- 0.01, EXP: penjelasan, PTS: poin.') : tx('Columns: question, type (single, multi, tf, short, numeric), options (A|B|C), correct (B or A|C, true, x|y, 3.14+-0.01), explanation, points.', 'Kolom: question, type (single, multi, tf, short, numeric), options (A|B|C), correct (B atau A|C, true, x|y, 3.14+-0.01), explanation, points.')}>
          <TextArea id="qz-src" mono rows={12} value={src} onChange={(e) => setSrc(e.target.value)} />
        </Field>
        {fmt === 'text' && <div><Btn size="sm" onClick={() => setSrc(EXAMPLE_TEXT)}>{tx('Try an example', 'Coba contoh')}</Btn></div>}
      </div>
      <div className="flex flex-col gap-3">
        <p className="text-sm">{r.questions.length} {tx('valid questions found', 'pertanyaan valid ditemukan')}</p>
        {r.errors.length > 0 && <Notice tone="error"><ul className="list-disc pl-4">{r.errors.slice(0, 8).map((e, i) => <li key={i}>{e}</li>)}</ul></Notice>}
        <ol className="list-decimal pl-5 text-sm">{r.questions.slice(0, 8).map((q, i) => <li key={i}>{q.text.slice(0, 80)} <span className="text-d-muted">({q.type})</span></li>)}</ol>
        <div className="flex flex-wrap gap-2">
          <Btn variant="primary" disabled={r.questions.length === 0} onClick={() => { commit({ ...quiz, questions: [...quiz.questions, ...r.questions] }); setNote({ tone: 'ok', text: tx(`Added ${r.questions.length} questions.`, `${r.questions.length} pertanyaan ditambahkan.`) }); setSrc('') }}>{tx('Add to this quiz', 'Tambahkan ke kuis ini')}</Btn>
        </div>
        <div className="border-t border-d-border pt-3">
          <FilePicker accept=".json,application/json" label={tx('Open a quiz JSON file', 'Buka berkas JSON kuis')} hint={tx('Adds it as a new quiz', 'Ditambahkan sebagai kuis baru')} onFiles={async (fs) => {
            let q: Z.Quiz | null = null
            try { q = Z.normalizeQuiz(JSON.parse(await fs[0].text())) } catch { /* handled below */ }
            if (!q) setNote({ tone: 'error', text: tx('That file is not a quiz JSON file.', 'Berkas itu bukan JSON kuis.') })
            else { add({ ...q, id: Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4) }); setNote({ tone: 'ok', text: tx('Quiz opened.', 'Kuis dibuka.') }) }
          }} />
        </div>
      </div>
    </div>
  )
}

// ---------- export ----------
function ExportPane({ quiz, tx }: { quiz: Z.Quiz; tx: Tx }) {
  const [lang, setLang] = useState<'en' | 'id'>('en')
  const [key, setKey] = useState(true)
  const bad = quiz.questions.some((q) => Z.validateQuestion(q))
  const printable = Z.printableText(quiz, key)
  const name = slug(quiz.title)
  return (
    <div className="flex flex-col gap-4">
      {bad && <Notice tone="error">{tx('Some questions are incomplete, so they will not grade correctly. Fix them in Build first.', 'Beberapa pertanyaan belum lengkap sehingga tidak akan dinilai dengan benar. Perbaiki dulu di Susun.')}</Notice>}
      <div className="flex flex-wrap items-center gap-2">
        <Btn onClick={() => downloadBlob(new Blob([JSON.stringify(quiz, null, 2)], { type: 'application/json' }), `${name}.json`)}><Download className="h-4 w-4" aria-hidden />{tx('Quiz JSON file', 'Berkas JSON kuis')}</Btn>
      </div>
      <div className="flex flex-col gap-2 rounded-d border border-d-border bg-d-surface p-4">
        <p className="text-sm font-medium">{tx('Standalone HTML quiz', 'Kuis HTML mandiri')}</p>
        <p className="text-xs text-d-muted">{tx('One file with scoring and a results summary. No network requests; it works offline. Answers are inside the file.', 'Satu berkas dengan penilaian dan ringkasan hasil. Tanpa permintaan jaringan; bisa dipakai offline. Jawaban ada di dalam berkas.')}</p>
        <div className="flex flex-wrap items-center gap-3">
          <Seg label={tx('Quiz language', 'Bahasa kuis')} value={lang} onChange={setLang} options={[{ value: 'en', label: 'English' }, { value: 'id', label: 'Indonesia' }]} />
          <Btn disabled={quiz.questions.length === 0} onClick={() => downloadBlob(new Blob([Z.buildStandaloneHtml(quiz, lang)], { type: 'text/html' }), `${name}.html`)}><Download className="h-4 w-4" aria-hidden />{tx('Download HTML', 'Unduh HTML')}</Btn>
        </div>
      </div>
      <div className="flex flex-col gap-2 rounded-d border border-d-border bg-d-surface p-4">
        <p className="text-sm font-medium">{tx('Printable text', 'Teks siap cetak')}</p>
        <Switch checked={key} onChange={setKey} label={tx('Include answer key', 'Sertakan kunci jawaban')} />
        <TextArea aria-label={tx('Printable text', 'Teks siap cetak')} readOnly mono rows={10} value={printable} />
        {/* Print: show only this text (the textarea above is clipped to 10 rows and the app sidebar would print too). */}
        <style>{'@media print { body * { visibility: hidden !important } #qz-print, #qz-print * { visibility: visible !important } #qz-print { position: absolute; left: 0; top: 0; width: 100% } }'}</style>
        <pre id="qz-print" aria-hidden className="hidden whitespace-pre-wrap font-mono text-sm print:block">{printable}</pre>
        <div className="flex flex-wrap gap-2">
          <CopyBtn value={printable} label={tx('Copy', 'Salin')} size="md" />
          <Btn onClick={() => downloadBlob(new Blob([printable], { type: 'text/plain' }), `${name}.txt`)}><Download className="h-4 w-4" aria-hidden />TXT</Btn>
          <Btn onClick={() => window.print()}>{tx('Print page', 'Cetak halaman')}</Btn>
        </div>
      </div>
    </div>
  )
}

// ---------- run ----------
interface Run { quiz: Z.Quiz; i: number; resp: Z.Response[]; checked: boolean; done: boolean; left: number | null; feedback: boolean }
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

function yours(q: Z.Question, r: Z.Response, tx: Tx): string {
  if (q.type === 'short' || q.type === 'numeric') return r.text?.trim() || tx('(no answer)', '(tanpa jawaban)')
  const sel = r.sel ?? []
  if (sel.length === 0) return tx('(no answer)', '(tanpa jawaban)')
  if (q.type === 'tf') return sel[0] === 0 ? tx('True', 'Benar') : tx('False', 'Salah')
  return sel.map((i) => `${String.fromCharCode(65 + i)}) ${q.options[i] ?? ''}`).join('; ')
}

function RunPane({ quiz, tx }: { quiz: Z.Quiz; tx: Tx }) {
  const [shuffleQ, setShuffleQ] = useState(false)
  const [shuffleO, setShuffleO] = useState(false)
  const [feedback, setFeedback] = useState(true)
  const [minutes, setMinutes] = useState('0')
  const [run, setRun] = useState<Run | null>(null)
  const active = !!run && !run.done && run.left !== null

  useEffect(() => {
    if (!active) return
    const t = setInterval(() => setRun((r) => (r && !r.done && r.left !== null ? (r.left <= 1 ? { ...r, left: 0, done: true } : { ...r, left: r.left - 1 }) : r)), 1000)
    return () => clearInterval(t)
  }, [active])

  const valid = quiz.questions.filter((q) => !Z.validateQuestion(q))
  const begin = (qs: Z.Question[], doShuffle: boolean) => {
    const base: Z.Quiz = { ...quiz, questions: qs }
    const m = Math.max(0, Math.floor(Number(minutes)) || 0)
    setRun({ quiz: doShuffle ? Z.shuffleQuiz(base, { questions: shuffleQ, options: shuffleO }) : base, i: 0, resp: qs.map(() => ({})), checked: false, done: false, left: m > 0 ? m * 60 : null, feedback })
  }

  if (!run) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-d border border-d-border bg-d-surface p-5">
        <div className="flex flex-wrap items-center gap-4">
          <Switch checked={shuffleQ} onChange={setShuffleQ} label={tx('Shuffle questions', 'Acak pertanyaan')} />
          <Switch checked={shuffleO} onChange={setShuffleO} label={tx('Shuffle options', 'Acak pilihan')} />
          <Switch checked={feedback} onChange={setFeedback} label={tx('Immediate feedback', 'Umpan balik langsung')} />
          <Field id="qz-min" label={tx('Timer (minutes, 0 = off)', 'Timer (menit, 0 = mati)')} className="w-44"><TextInput id="qz-min" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} /></Field>
        </div>
        {valid.length < quiz.questions.length && <Notice tone="info">{tx(`${quiz.questions.length - valid.length} incomplete question(s) are skipped.`, `${quiz.questions.length - valid.length} pertanyaan belum lengkap dilewati.`)}</Notice>}
        <Btn variant="primary" size="lg" disabled={valid.length === 0} onClick={() => begin(valid, true)}><Play className="h-4 w-4" aria-hidden />{tx('Start quiz', 'Mulai kuis')}</Btn>
      </div>
    )
  }

  if (run.done) {
    const sc = Z.scoreQuiz(run.quiz, run.resp)
    const wrong = run.quiz.questions.filter((_, i) => !sc.per[i].ok)
    return (
      <div className="flex flex-col gap-4" role="status">
        <div className="flex flex-wrap items-end gap-8 rounded-d border border-d-border bg-d-surface p-5">
          <Stat label={tx('Score', 'Skor')} value={`${sc.earned} / ${sc.total}`} note={`${Math.round(sc.percent)}%`} />
          <Stat label={tx('Correct', 'Benar')} value={`${sc.per.filter((p) => p.ok).length} / ${sc.per.length}`} />
          <div className="flex flex-wrap gap-2">
            <Btn variant="primary" disabled={wrong.length === 0} onClick={() => begin(wrong, true)}><RotateCcw className="h-4 w-4" aria-hidden />{tx('Retry wrong ones', 'Ulangi yang salah')}</Btn>
            <Btn onClick={() => setRun(null)}>{tx('Back', 'Kembali')}</Btn>
          </div>
        </div>
        <ol className="flex flex-col gap-3">
          {run.quiz.questions.map((q, i) => (
            <li key={i} className="rounded-d border border-d-border bg-d-surface p-4 text-sm">
              <p className="font-medium">{i + 1}. {q.text}</p>
              <p className={sc.per[i].ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}>{sc.per[i].ok ? tx('Correct', 'Benar') : tx('Wrong', 'Salah')} ({sc.per[i].points}/{q.points})</p>
              <p className="text-d-muted">{tx('Your answer', 'Jawaban Anda')}: {yours(q, run.resp[i], tx)}</p>
              {!sc.per[i].ok && <p>{tx('Correct answer', 'Jawaban benar')}: {Z.answerText(q)}</p>}
              {q.explanation && <p className="text-d-muted">{tx('Explanation', 'Penjelasan')}: {q.explanation}</p>}
            </li>
          ))}
        </ol>
      </div>
    )
  }

  const q = run.quiz.questions[run.i]
  const r = run.resp[run.i]
  const setR = (x: Z.Response) => setRun({ ...run, resp: run.resp.map((v, k) => (k === run.i ? x : v)) })
  const locked = run.feedback && run.checked
  const ok = Z.isCorrect(q, r)
  const last = run.i + 1 >= run.quiz.questions.length
  const opts = q.type === 'tf' ? [tx('True', 'Benar'), tx('False', 'Salah')] : q.options
  const go = () => { if (run.feedback && !run.checked) setRun({ ...run, checked: true }); else if (last) setRun({ ...run, done: true }); else setRun({ ...run, i: run.i + 1, checked: false }) }
  return (
    <div className="flex max-w-3xl flex-col gap-3">
      <div className="flex items-center justify-between text-sm text-d-muted">
        <span>{tx('Question', 'Pertanyaan')} {run.i + 1} / {run.quiz.questions.length}</span>
        {run.left !== null && <span aria-label={tx('Time left', 'Sisa waktu')} className="tabular-nums">{mmss(run.left)}</span>}
        <Btn size="sm" variant="quiet" onClick={() => setRun(null)}>{tx('Quit', 'Keluar')}</Btn>
      </div>
      <fieldset className="flex flex-col gap-2 rounded-d border border-d-border bg-d-surface p-5">
        <legend className="px-1 text-base font-medium whitespace-pre-wrap">{q.text} <span className="text-xs text-d-muted">({q.points} {tx('pt', 'poin')})</span></legend>
        {q.type === 'multi' && <p className="text-xs text-d-muted">{tx('Choose all that apply.', 'Pilih semua yang sesuai.')}</p>}
        {(q.type === 'short' || q.type === 'numeric')
          ? <TextInput aria-label={tx('Your answer', 'Jawaban Anda')} autoFocus disabled={locked} inputMode={q.type === 'numeric' ? 'decimal' : 'text'} value={r.text ?? ''} onChange={(e) => setR({ text: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') go() }} />
          : opts.map((o, j) => (
            <label key={j} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-d border border-d-border px-3 py-2 text-sm hover:bg-d-border/30">
              <input type={q.type === 'multi' ? 'checkbox' : 'radio'} name="qz-run" disabled={locked} className="h-5 w-5 accent-[var(--d-accent)]" checked={(r.sel ?? []).includes(j)}
                onChange={(e) => setR({ sel: q.type === 'multi' ? (e.target.checked ? [...(r.sel ?? []), j] : (r.sel ?? []).filter((x) => x !== j)) : [j] })} />
              <span>{o}</span>
            </label>
          ))}
      </fieldset>
      {locked && (
        <Notice tone={ok ? 'ok' : 'error'}>
          {ok ? tx('Correct.', 'Benar.') : `${tx('Not quite. Correct answer: ', 'Belum tepat. Jawaban benar: ')}${Z.answerText(q)}`}
          {q.explanation && <span className="block">{q.explanation}</span>}
        </Notice>
      )}
      <div><Btn variant="primary" size="lg" onClick={go}>{run.feedback && !run.checked ? tx('Check answer', 'Periksa jawaban') : last ? tx('Finish', 'Selesai') : tx('Next', 'Lanjut')}</Btn></div>
    </div>
  )
}
