'use client'

// Eisenhower matrix. Tasks stay in this browser's local storage ('gawe-eisenhower').
import { useEffect, useRef, useState } from 'react'
import { GripVertical, Trash2, WandSparkles } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Select, Btn, IconBtn, Section, Notice, CopyBtn } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { loadJson, saveJson, uid } from '@/lib/time/local'
import { QUADRANTS, counts, moveTask, sanitizeTasks, suggestQuadrant, toCsv, toMarkdown, type Quadrant, type Task } from '@/lib/time/eisenhower'
import { isoOf } from '@/lib/time/countdown'

const KEY = 'gawe-eisenhower'
const EXAMPLE: Task[] = [
  { id: 'e1', title: 'Send client proposal', due: '', q: 'do', done: false },
  { id: 'e2', title: 'Plan next quarter', due: '', q: 'schedule', done: false },
  { id: 'e3', title: 'Reply to routine emails', due: '', q: 'delegate', done: false },
  { id: 'e4', title: 'Reorganise old files', due: '', q: 'eliminate', done: false },
]

export default function EisenhowerMatrix({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const NAME: Record<Quadrant, [string, string, string]> = {
    do: ['Do', 'Kerjakan sekarang', 'Important and urgent'],
    schedule: ['Schedule', 'Jadwalkan', 'Important, not urgent'],
    delegate: ['Delegate', 'Delegasikan', 'Urgent, not important'],
    eliminate: ['Eliminate', 'Buang', 'Neither'],
  }
  const nm = (q: Quadrant) => tx(NAME[q][0], NAME[q][1])
  // tools load client-only (ssr: false), so reading storage in the initializer is safe
  const [tasks, setTasks] = useState<Task[]>(() => { const raw = loadJson<unknown>(KEY, null); return Array.isArray(raw) ? sanitizeTasks(raw) : EXAMPLE })
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')
  const [newQ, setNewQ] = useState<Quadrant>('schedule')
  const [days, setDays] = useState(() => (typeof initialState?.days === 'number' && initialState.days >= 0 ? initialState.days : 2))
  const [dragId, setDragId] = useState<string | null>(null)
  const [overQ, setOverQ] = useState<Quadrant | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const today = isoOf(new Date())

  useEffect(() => { saveJson(KEY, tasks) }, [tasks])
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  useEffect(() => { emit.current({ days }, { tasks: tasks.length }) }, [days, tasks.length])

  const c = counts(tasks)
  const add = () => {
    const t = title.trim()
    if (!t) return
    setTasks((p) => [...p, { id: uid(), title: t, due, q: newQ, done: false }])
    setTitle(''); setDue('')
  }
  const dl = (name: string, body: string, type: string) => downloadBlob(new Blob([body], { type }), name)

  const endDrag = (e: React.PointerEvent) => {
    if (!dragId) return
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-q]')?.getAttribute('data-q') as Quadrant | null
    if (target && QUADRANTS.includes(target)) setTasks((p) => moveTask(p, dragId, target))
    setDragId(null); setOverQ(null)
  }
  const track = (e: React.PointerEvent) => {
    if (!dragId) return
    const q = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-q]')?.getAttribute('data-q') as Quadrant | null
    setOverQ(q && QUADRANTS.includes(q) ? q : null)
  }

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Sort tasks by importance and urgency to decide what to do first. It does not sync or remind you; tasks live only in this browser.',
            'Urutkan tugas menurut kepentingan dan urgensi untuk menentukan prioritas. Tidak ada sinkronisasi atau pengingat; tugas hanya tersimpan di peramban ini.')}
        </p>
        <Section title={tx('Add a task', 'Tambah tugas')}>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
            <Field id="eis-title" label={tx('Task', 'Tugas')}>
              <TextInput id="eis-title" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add() }} placeholder={tx('e.g. Finish report', 'mis. Selesaikan laporan')} />
            </Field>
            <Field id="eis-due" label={tx('Due date (optional)', 'Tenggat (opsional)')}>
              <TextInput id="eis-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            </Field>
            <Field id="eis-q" label={tx('Quadrant', 'Kuadran')}>
              <Select id="eis-q" value={newQ} onChange={(e) => setNewQ(e.target.value as Quadrant)}>
                {QUADRANTS.map((q) => <option key={q} value={q}>{nm(q)}</option>)}
              </Select>
            </Field>
            <Btn variant="primary" className="h-11 sm:h-9" onClick={add} disabled={!title.trim()}>{tx('Add', 'Tambah')}</Btn>
          </div>
          <div className="mt-3 max-w-xs">
            <Field id="eis-days" label={tx('Urgent if due within (days)', 'Mendesak bila tenggat dalam (hari)')} hint={tx('Used for the "suggest" hint on each card.', 'Dipakai untuk saran pada tiap kartu.')}>
              <TextInput id="eis-days" type="number" min={0} value={days} onChange={(e) => setDays(Math.max(0, Number(e.target.value) || 0))} />
            </Field>
          </div>
        </Section>

        {tasks.length === 0 && <Notice tone="info">{tx('No tasks yet. Add one above.', 'Belum ada tugas. Tambahkan di atas.')}</Notice>}
        <div className="grid gap-3 sm:grid-cols-2" onPointerMove={track} onPointerUp={endDrag} onPointerCancel={() => { setDragId(null); setOverQ(null) }}>
          {QUADRANTS.map((q) => (
            <section key={q} data-q={q} aria-label={nm(q)} className={`min-h-40 rounded-d border p-3 ${overQ === q ? 'border-d-accent bg-d-accent/10' : 'border-d-border bg-d-raised'}`}>
              <h3 className="text-sm font-semibold text-d-ink">{nm(q)} <span className="font-normal text-d-muted">· {tx(NAME[q][2], ({ do: 'Penting dan mendesak', schedule: 'Penting, tidak mendesak', delegate: 'Mendesak, tidak penting', eliminate: 'Tidak keduanya' })[q])}</span></h3>
              <p className="mb-2 text-xs text-d-muted">{c[q].open} {tx('open', 'terbuka')}, {c[q].done} {tx('done', 'selesai')}</p>
              <ul className="flex flex-col gap-2">
                {tasks.filter((t) => t.q === q).map((t) => {
                  const sug = t.due && !t.done ? suggestQuadrant(t, today, days) : t.q
                  return (
                    <li key={t.id} className={`flex flex-wrap items-center gap-2 rounded-d border border-d-border bg-d-surface p-2 ${dragId === t.id ? 'opacity-50' : ''}`}>
                      <span role="img" aria-label={tx('Drag handle', 'Gagang geser')} onPointerDown={(e) => { e.preventDefault(); setDragId(t.id) }} className="cursor-grab touch-none text-d-muted"><GripVertical className="h-4 w-4" aria-hidden /></span>
                      <input type="checkbox" className="h-5 w-5" checked={t.done} aria-label={tx(`Done: ${t.title}`, `Selesai: ${t.title}`)} onChange={() => setTasks((p) => p.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))} />
                      <span className={`min-w-0 flex-1 break-words text-sm ${t.done ? 'text-d-muted line-through' : 'text-d-ink'}`}>{t.title}{t.due && <span className="ml-2 text-xs text-d-muted">{t.due}</span>}</span>
                      <Select aria-label={tx(`Move ${t.title} to`, `Pindahkan ${t.title} ke`)} className="h-11 w-auto sm:h-8" value={t.q} onChange={(e) => setTasks((p) => moveTask(p, t.id, e.target.value as Quadrant))}>
                        {QUADRANTS.map((x) => <option key={x} value={x}>{nm(x)}</option>)}
                      </Select>
                      {sug !== t.q && (
                        <Btn size="sm" variant="quiet" className="h-11 sm:h-8" onClick={() => setTasks((p) => moveTask(p, t.id, sug))} title={tx('Due date suggests another quadrant', 'Tenggat menyarankan kuadran lain')}>
                          <WandSparkles className="h-3.5 w-3.5" aria-hidden />{tx('Suggest', 'Saran')}: {nm(sug)}
                        </Btn>
                      )}
                      <IconBtn label={tx(`Delete ${t.title}`, `Hapus ${t.title}`)} className="h-11 w-11 sm:h-8 sm:w-8" onClick={() => setTasks((p) => p.filter((x) => x.id !== t.id))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>

        <Section title={tx('Export and data', 'Ekspor dan data')}>
          <div className="flex flex-wrap gap-2">
            <CopyBtn value={toMarkdown(tasks)} label={tx('Copy Markdown', 'Salin Markdown')} />
            <Btn size="sm" onClick={() => dl('eisenhower.md', toMarkdown(tasks), 'text/markdown')}>Markdown</Btn>
            <Btn size="sm" onClick={() => dl('eisenhower.csv', toCsv(tasks), 'text/csv')}>CSV</Btn>
            <Btn size="sm" onClick={() => dl('eisenhower.json', JSON.stringify(tasks, null, 2), 'application/json')}>JSON</Btn>
            <Btn size="sm" variant="danger" onClick={() => { if (confirmClear) { setTasks([]); setConfirmClear(false) } else setConfirmClear(true) }}>
              {confirmClear ? tx('Click again to clear all', 'Klik lagi untuk hapus semua') : tx('Clear all', 'Hapus semua')}
            </Btn>
          </div>
          <Notice tone="info" className="mt-3">{tx('Tasks are saved on this device only (browser local storage). Clearing site data removes them.', 'Tugas hanya disimpan di perangkat ini (penyimpanan lokal peramban). Menghapus data situs akan menghapusnya.')}</Notice>
        </Section>
      </Column>
    </Scroll>
  )
}
