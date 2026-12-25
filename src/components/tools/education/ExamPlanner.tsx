'use client'

import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2, Download, Printer } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { Scroll, Column, Field, TextInput, Select, Btn, IconBtn, Notice, Section, Stat, Chip, CopyBtn } from '@/components/domain/kit'
import { addDays, buildPlan, toCsv, toIcs, type Subject } from '@/lib/education/study-plan'

const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const DAYS: [string, string][] = [['Sun', 'Min'], ['Mon', 'Sen'], ['Tue', 'Sel'], ['Wed', 'Rab'], ['Thu', 'Kam'], ['Fri', 'Jum'], ['Sat', 'Sab']]
let uid = 0
const nid = () => `s${++uid}`

function example(today: string): Subject[] {
  return [
    { id: nid(), name: 'Mathematics', exam: addDays(today, 14), difficulty: 4, confidence: 2, topics: 6 },
    { id: nid(), name: 'Biology', exam: addDays(today, 21), difficulty: 3, confidence: 3, topics: 5 },
    { id: nid(), name: 'History', exam: addDays(today, 28), difficulty: 2, confidence: 4, topics: 4 },
  ]
}

export default function ExamPlanner({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [today, setToday] = useState(todayIso)
  const [subjects, setSubjects] = useState<Subject[]>(() => example(todayIso()))
  const [hours, setHours] = useState<number[]>(() => (Array.isArray(initialState?.hours) && initialState.hours.length === 7 ? (initialState.hours as number[]) : [2, 3, 3, 3, 3, 3, 2]))
  const [rest, setRest] = useState<number | null>(typeof initialState?.rest === 'number' ? initialState.rest : 0)
  const [ticks, setTicks] = useState<Set<string>>(new Set())

  const plan = useMemo(() => buildPlan(subjects, { today, hours, restWeekday: rest }), [subjects, today, hours, rest])
  const names = useMemo(() => Object.fromEntries(subjects.map((s) => [s.id, s.name || '-'])), [subjects])
  useEffect(() => { onOutput({ hours, rest }, { days: plan.days.length }) }, [hours, rest, plan.days.length, onOutput])

  const upd = (id: string, p: Partial<Subject>) => setSubjects((l) => l.map((s) => (s.id === id ? { ...s, ...p } : s)))
  const num = (v: string, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.floor(Number(v)) || lo))
  const studyDays = plan.days.filter((d) => d.items.length)
  const totalH = plan.days.reduce((s, d) => s + d.used, 0)
  const short = Object.entries(plan.unplacedLearnHours)
  const bad = subjects.filter((s) => s.exam <= today)

  const toggle = (k: string) => setTicks((t) => { const n = new Set(t); if (n.has(k)) n.delete(k); else n.add(k); return n })
  const allItems = studyDays.flatMap((d) => d.items.map((it) => `${d.date}|${it.subjectId}|${it.kind}|${it.topic}`))
  const doneN = allItems.filter((k) => ticks.has(k)).length

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Builds a day-by-day study schedule from your exam dates, your free hours and how weak each subject is. ', 'Menyusun jadwal belajar harian dari tanggal ujian, jam luang, dan seberapa lemah tiap mata pelajaran. ')}
          {tx('It does not know your syllabus; topic count is your own estimate. Ticks stay in this tab only.', 'Alat ini tidak tahu silabus Anda; jumlah topik adalah perkiraan Anda. Centang hanya tersimpan di tab ini.')}
        </p>
        <div className="mt-4 flex flex-wrap gap-2 print:hidden">
          <Chip on={false} onClick={() => setSubjects(example(today))}>{tx('Try an example', 'Coba contoh')}</Chip>
        </div>
        <div className="mt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-6">
          <div className="print:hidden">
            <Field id="ep-today" label={tx('Start date', 'Tanggal mulai')}><TextInput id="ep-today" type="date" value={today} onChange={(e) => e.target.value && setToday(e.target.value)} /></Field>
            <Section title={tx('Subjects', 'Mata pelajaran')} actions={<Btn size="sm" onClick={() => setSubjects((l) => [...l, { id: nid(), name: '', exam: addDays(today, 14), difficulty: 3, confidence: 3, topics: 4 }])}><Plus className="h-4 w-4" aria-hidden />{tx('Add', 'Tambah')}</Btn>}>
              <div className="flex flex-col gap-3">
                {subjects.map((s, n) => (
                  <fieldset key={s.id} className="rounded-d border border-d-border bg-d-raised p-3">
                    <legend className="px-1 text-xs text-d-muted">{tx('Subject', 'Mapel')} {n + 1}</legend>
                    <div className="grid grid-cols-2 gap-2">
                      <Field id={`${s.id}-n`} label={tx('Name', 'Nama')} className="col-span-2"><TextInput id={`${s.id}-n`} value={s.name} onChange={(e) => upd(s.id, { name: e.target.value })} /></Field>
                      <Field id={`${s.id}-e`} label={tx('Exam date', 'Tanggal ujian')}><TextInput id={`${s.id}-e`} type="date" value={s.exam} onChange={(e) => upd(s.id, { exam: e.target.value })} /></Field>
                      <Field id={`${s.id}-t`} label={tx('Topics', 'Jumlah topik')}><TextInput id={`${s.id}-t`} type="number" min={1} max={100} value={s.topics} onChange={(e) => upd(s.id, { topics: num(e.target.value, 1, 100) })} /></Field>
                      <Field id={`${s.id}-d`} label={tx('Difficulty (1-5)', 'Kesulitan (1-5)')}><TextInput id={`${s.id}-d`} type="number" min={1} max={5} value={s.difficulty} onChange={(e) => upd(s.id, { difficulty: num(e.target.value, 1, 5) })} /></Field>
                      <Field id={`${s.id}-c`} label={tx('Confidence (1-5)', 'Keyakinan (1-5)')}><TextInput id={`${s.id}-c`} type="number" min={1} max={5} value={s.confidence} onChange={(e) => upd(s.id, { confidence: num(e.target.value, 1, 5) })} /></Field>
                    </div>
                    <IconBtn label={tx('Remove subject', 'Hapus mapel')} className="mt-2 h-11 w-11" onClick={() => setSubjects((l) => l.filter((x) => x.id !== s.id))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                  </fieldset>
                ))}
              </div>
            </Section>
            <Section title={tx('Hours free per weekday', 'Jam luang per hari')}>
              <div className="grid grid-cols-7 gap-1">
                {DAYS.map((d, k) => (
                  <Field key={k} id={`ep-h${k}`} label={tx(...d)}>
                    <TextInput id={`ep-h${k}`} type="number" min={0} max={16} step={0.5} value={hours[k]} onChange={(e) => setHours((h) => h.map((x, j) => (j === k ? Math.min(16, Math.max(0, Number(e.target.value) || 0)) : x)))} className="px-1" />
                  </Field>
                ))}
              </div>
              <Field id="ep-rest" label={tx('Rest day', 'Hari libur belajar')} className="mt-3">
                <Select id="ep-rest" value={rest === null ? '' : String(rest)} onChange={(e) => setRest(e.target.value === '' ? null : Number(e.target.value))}>
                  <option value="">{tx('None', 'Tidak ada')}</option>
                  {DAYS.map((d, k) => <option key={k} value={k}>{tx(...d)}</option>)}
                </Select>
              </Field>
            </Section>
          </div>
          <div className="mt-4 lg:mt-0">
            {bad.length > 0 && <Notice tone="error">{tx('Exam date must be after the start date for: ', 'Tanggal ujian harus setelah tanggal mulai untuk: ')}{bad.map((s) => s.name || '-').join(', ')}</Notice>}
            {short.length > 0 && <Notice tone="error" className="mt-2">{tx('Not enough free hours before the exam: ', 'Jam luang tidak cukup sebelum ujian: ')}{short.map(([id, h]) => `${names[id]} (${h}h)`).join(', ')}. {tx('Add hours or move the date.', 'Tambah jam atau geser tanggal.')}</Notice>}
            {plan.unplacedReviews > 0 && <Notice tone="info" className="mt-2">{plan.unplacedReviews} {tx('review slots did not fit before the exams.', 'sesi ulang tidak muat sebelum ujian.')}</Notice>}
            <div className="mt-2 grid grid-cols-3 gap-2">
              <Stat label={tx('Study days', 'Hari belajar')} value={studyDays.length} />
              <Stat label={tx('Total hours', 'Total jam')} value={totalH} />
              <Stat label={tx('Done', 'Selesai')} value={`${doneN}/${allItems.length}`} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2 print:hidden">
              <Btn disabled={!studyDays.length} onClick={() => downloadBlob(new Blob([toIcs(plan, names)], { type: 'text/calendar' }), 'study-plan.ics')}><Download className="h-4 w-4" aria-hidden />ICS</Btn>
              <Btn disabled={!studyDays.length} onClick={() => downloadBlob(new Blob([toCsv(plan, names)], { type: 'text/csv' }), 'study-plan.csv')}><Download className="h-4 w-4" aria-hidden />CSV</Btn>
              <CopyBtn value={toCsv(plan, names)} label={tx('Copy CSV', 'Salin CSV')} />
              <Btn onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden />{tx('Print', 'Cetak')}</Btn>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm text-d-ink">
                <caption className="sr-only">{tx('Study schedule', 'Jadwal belajar')}</caption>
                <thead><tr className="border-b border-d-border text-left text-xs text-d-muted"><th scope="col" className="py-1 pr-2">{tx('Date', 'Tanggal')}</th><th scope="col">{tx('Plan', 'Rencana')}</th><th scope="col" className="text-right">{tx('Hours', 'Jam')}</th></tr></thead>
                <tbody>
                  {studyDays.map((d) => (
                    <tr key={d.date} className="border-b border-d-border/60 align-top">
                      <td className="whitespace-nowrap py-1.5 pr-2 font-mono text-xs">{d.date} {tx(...DAYS[d.weekday])}</td>
                      <td>
                        <ul>
                          {d.items.map((it) => {
                            const k = `${d.date}|${it.subjectId}|${it.kind}|${it.topic}`
                            return (
                              <li key={k}>
                                <label className="flex min-h-9 items-center gap-2">
                                  <input type="checkbox" checked={ticks.has(k)} onChange={() => toggle(k)} />
                                  <span className={ticks.has(k) ? 'line-through opacity-60' : ''}>{names[it.subjectId]}: {it.kind === 'review' ? tx('review topic', 'ulang topik') : tx('topic', 'topik')} {it.topic} ({it.hours}h)</span>
                                </label>
                              </li>
                            )
                          })}
                        </ul>
                      </td>
                      <td className="py-1.5 text-right font-mono text-xs">{d.used}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!studyDays.length && <p className="py-4 text-sm text-d-muted">{tx('Add a subject with an exam date after the start date.', 'Tambahkan mapel dengan tanggal ujian setelah tanggal mulai.')}</p>}
            </div>
            <p className="mt-3 text-xs text-d-muted">{tx('Rule of thumb, not a guarantee: weaker and harder subjects get more hours; each topic is revisited 1, 3 and 7 days later.', 'Panduan kasar, bukan jaminan: mapel yang lebih lemah dan sulit mendapat lebih banyak jam; tiap topik diulang 1, 3, dan 7 hari kemudian.')}</p>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
