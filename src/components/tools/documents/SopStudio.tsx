'use client'

/** SOP & Checklist Studio: build steps, tick them off in run mode, export PDF, Markdown, text or JSON. */
import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Download, ListPlus, Plus, RotateCcw, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, TextArea, Seg, Btn, IconBtn, Chip, Notice, CopyBtn } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBlob } from '@/lib/image/util'
import { downloadBytes } from '@/lib/pdf/pdfjs'
import { TEMPLATES, flatten, fromJson, fromTemplate, newStep, progress, toMarkdown, toText, type Lang, type Revision, type Sop, type Step } from '@/lib/documents/sop'
import { buildSopPdf } from '@/lib/documents/sop-pdf'

const card = 'rounded-d border border-d-border bg-d-raised p-4'

// Immutable tree edits.
const mapSteps = (list: Step[], id: string, fn: (s: Step) => Step): Step[] => list.map((s) => (s.id === id ? fn(s) : { ...s, children: mapSteps(s.children, id, fn) }))
const dropStep = (list: Step[], id: string): Step[] => list.filter((s) => s.id !== id).map((s) => ({ ...s, children: dropStep(s.children, id) }))
function moveStep(list: Step[], id: string, d: -1 | 1): Step[] {
  const i = list.findIndex((s) => s.id === id)
  if (i < 0) return list.map((s) => ({ ...s, children: moveStep(s.children, id, d) }))
  const j = i + d
  if (j < 0 || j >= list.length) return list
  const c = [...list]
  ;[c[i], c[j]] = [c[j], c[i]]
  return c
}

function StepEditor({ step, no, depth, tx, edit }: { step: Step; no: string; depth: number; tx: (e: string, i: string) => string; edit: (kind: 'set' | 'up' | 'down' | 'del' | 'child', id: string, patch?: Partial<Step>) => void }) {
  const f = (k: keyof Step, label: string, wide = false) => (
    <Field label={label} id={`sop-${step.id}-${k}`} className={wide ? 'sm:col-span-2' : ''}>
      <TextInput id={`sop-${step.id}-${k}`} value={step[k] as string} onChange={(e) => edit('set', step.id, { [k]: e.target.value })} />
    </Field>
  )
  return (
    <li className="flex flex-col gap-2" style={{ marginLeft: depth ? 16 : 0 }}>
      <div className="rounded-d border border-d-border bg-d-surface p-3">
        <div className="flex items-start gap-2">
          <span className="mt-2.5 w-10 shrink-0 font-mono text-xs text-d-muted">{no}</span>
          <div className="min-w-0 flex-1">
            <TextInput aria-label={tx(`Step ${no}`, `Langkah ${no}`)} value={step.text} placeholder={tx('What to do', 'Apa yang dikerjakan')} onChange={(e) => edit('set', step.id, { text: e.target.value })} />
          </div>
          <IconBtn label={tx(`Move step ${no} up`, `Naikkan langkah ${no}`)} className="h-11 w-11 sm:h-9 sm:w-9" onClick={() => edit('up', step.id)}><ArrowUp className="h-4 w-4" aria-hidden /></IconBtn>
          <IconBtn label={tx(`Move step ${no} down`, `Turunkan langkah ${no}`)} className="h-11 w-11 sm:h-9 sm:w-9" onClick={() => edit('down', step.id)}><ArrowDown className="h-4 w-4" aria-hidden /></IconBtn>
          <IconBtn label={tx(`Delete step ${no}`, `Hapus langkah ${no}`)} className="h-11 w-11 sm:h-9 sm:w-9" onClick={() => edit('del', step.id)}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
        </div>
        <details className="mt-2">
          <summary className="min-h-11 cursor-pointer py-2 text-sm text-d-muted sm:min-h-0 sm:py-1">{tx('Details (who, when, warning, evidence, decision)', 'Rincian (pelaksana, kapan, peringatan, bukti, keputusan)')}</summary>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {f('who', tx('Who', 'Pelaksana'))}{f('when', tx('When', 'Kapan'))}{f('duration', tx('Duration', 'Durasi'))}{f('warning', tx('Warning', 'Peringatan'))}
            {f('evidence', tx('Evidence required', 'Bukti yang diperlukan'))}{f('branch', tx('Decision, e.g. if X go to step 4', 'Keputusan, mis. jika X ke langkah 4'))}
          </div>
        </details>
        {depth < 3 && <div className="mt-2"><Btn size="sm" variant="quiet" onClick={() => edit('child', step.id)}><ListPlus className="h-4 w-4" aria-hidden />{tx('Add substep', 'Tambah sub-langkah')}</Btn></div>}
      </div>
      {step.children.length > 0 && (
        <ol className="flex list-none flex-col gap-2 p-0">
          {step.children.map((c, i) => <StepEditor key={c.id} step={c} no={`${no}.${i + 1}`} depth={depth + 1} tx={tx} edit={edit} />)}
        </ol>
      )}
    </li>
  )
}

export default function SopStudio({ onOutput }: ToolProps) {
  const tx = useInlineText()
  const lang: Lang = tx('en', 'id') as Lang
  const [sop, setSop] = useState<Sop>(() => fromTemplate('onboarding', lang))
  const [mode, setMode] = useState<'edit' | 'run'>('edit')
  const [done, setDone] = useState<Record<string, number>>({})
  const [msg, setMsg] = useState<{ tone: 'error' | 'ok'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { onOutput({ mode }, {}) }, [mode, onOutput])

  const flat = useMemo(() => flatten(sop.steps), [sop.steps])
  const prog = progress(flat, Object.fromEntries(Object.entries(done).map(([k, v]) => [k, !!v])))
  const md = useMemo(() => toMarkdown(sop, lang), [sop, lang])
  const upd = (p: Partial<Sop>) => setSop((s) => ({ ...s, ...p }))

  const edit = (kind: 'set' | 'up' | 'down' | 'del' | 'child', id: string, patch?: Partial<Step>) =>
    setSop((s) => {
      if (kind === 'set') return { ...s, steps: mapSteps(s.steps, id, (x) => ({ ...x, ...patch })) }
      if (kind === 'up' || kind === 'down') return { ...s, steps: moveStep(s.steps, id, kind === 'up' ? -1 : 1) }
      if (kind === 'del') return { ...s, steps: dropStep(s.steps, id) }
      return { ...s, steps: mapSteps(s.steps, id, (x) => ({ ...x, children: [...x.children, newStep()] })) }
    })
  const setRev = (i: number, p: Partial<Revision>) => upd({ revisions: sop.revisions.map((r, k) => (k === i ? { ...r, ...p } : r)) })

  const load = (id: string) => { setSop(fromTemplate(id, lang)); setDone({}); setMsg(null) }
  const fname = (ext: string) => `${(sop.title.trim() || 'sop').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sop'}.${ext}`

  async function pdf() {
    setBusy(true); setMsg(null)
    try {
      const r = await buildSopPdf(sop, lang)
      downloadBytes(r.bytes, fname('pdf'))
      if (r.replaced) setMsg({ tone: 'ok', text: tx(`${r.replaced} character(s) the built-in PDF font cannot draw were replaced with ?.`, `${r.replaced} karakter yang tidak bisa digambar font bawaan PDF diganti dengan ?.`) })
    } catch { setMsg({ tone: 'error', text: tx('Could not build the PDF.', 'PDF tidak bisa dibuat.') }) } finally { setBusy(false) }
  }
  async function open(files: File[]) {
    const f = files[0]
    if (!f) return
    const r = fromJson(await f.text())
    if (typeof r === 'string') setMsg({ tone: 'error', text: tx('This file is not a saved SOP from this tool.', 'Berkas ini bukan SOP tersimpan dari alat ini.') })
    else { setSop(r); setDone({}); setMsg({ tone: 'ok', text: tx('SOP loaded.', 'SOP dimuat.') }) }
  }
  const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })

  return (
    <Scroll>
      <Column width="lg">
        <div className="text-sm text-d-muted">
          <p>{tx('Write a procedure as numbered steps, then print it as a checklist or tick it off on screen.', 'Tulis prosedur sebagai langkah bernomor, lalu cetak sebagai daftar periksa atau centang di layar.')}</p>
          <p>{tx('Not done: nothing is saved in the browser. Download the JSON file to keep your work. Ticks and times in Run mode are lost when you close the page.', 'Belum ada: tidak ada yang disimpan di browser. Unduh berkas JSON untuk menyimpan pekerjaan. Centang dan waktu di mode Jalankan hilang saat halaman ditutup.')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={tx('Start from a template', 'Mulai dari templat')}>
          {TEMPLATES.map((t) => <Chip key={t.id} on={false} onClick={() => load(t.id)}>{tx(t.name[0], t.name[1])}</Chip>)}
          <Chip on={false} onClick={() => { setSop(fromTemplate('none', lang)); setDone({}) }}>{tx('Blank', 'Kosong')}</Chip>
        </div>
        <Seg label={tx('Mode', 'Mode')} value={mode} onChange={setMode} options={[{ value: 'edit', label: tx('Edit', 'Ubah') }, { value: 'run', label: tx('Run checklist', 'Jalankan daftar periksa') }]} />
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

        {mode === 'edit' ? (
          <div className="flex flex-col gap-4">
            <section className={`${card} flex flex-col gap-3`}>
              <Field label={tx('Title', 'Judul')} id="sop-title"><TextInput id="sop-title" value={sop.title} onChange={(e) => upd({ title: e.target.value })} /></Field>
              <Field label={tx('Purpose', 'Tujuan')} id="sop-purpose"><TextArea id="sop-purpose" rows={2} value={sop.purpose} onChange={(e) => upd({ purpose: e.target.value })} /></Field>
              <Field label={tx('Scope', 'Ruang lingkup')} id="sop-scope"><TextArea id="sop-scope" rows={2} value={sop.scope} onChange={(e) => upd({ scope: e.target.value })} /></Field>
              <Field label={tx('Roles (one per line)', 'Peran (satu per baris)')} id="sop-roles"><TextArea id="sop-roles" rows={3} value={sop.roles} onChange={(e) => upd({ roles: e.target.value })} /></Field>
            </section>
            <section className={`${card} flex flex-col gap-3`}>
              <h2 className="font-display text-sm font-semibold">{tx('Steps', 'Langkah')}</h2>
              <ol className="flex list-none flex-col gap-2 p-0">
                {sop.steps.map((s, i) => <StepEditor key={s.id} step={s} no={`${i + 1}`} depth={0} tx={tx} edit={edit} />)}
              </ol>
              <div><Btn onClick={() => upd({ steps: [...sop.steps, newStep()] })}><Plus className="h-4 w-4" aria-hidden />{tx('Add step', 'Tambah langkah')}</Btn></div>
            </section>
            <section className={`${card} flex flex-col gap-3`}>
              <h2 className="font-display text-sm font-semibold">{tx('Version and approval', 'Versi dan persetujuan')}</h2>
              {sop.revisions.map((r, i) => (
                <div key={i} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[1fr_1fr_1fr_1fr_auto]">
                  {(['version', 'date', 'author', 'approver'] as const).map((k) => (
                    <Field key={k} label={{ version: tx('Version', 'Versi'), date: tx('Date', 'Tanggal'), author: tx('Author', 'Penyusun'), approver: tx('Approver', 'Penyetuju') }[k]} id={`sop-rev-${i}-${k}`}>
                      <TextInput id={`sop-rev-${i}-${k}`} value={r[k]} onChange={(e) => setRev(i, { [k]: e.target.value })} />
                    </Field>
                  ))}
                  <IconBtn label={tx(`Remove row ${i + 1}`, `Hapus baris ${i + 1}`)} className="h-11 w-11" onClick={() => upd({ revisions: sop.revisions.filter((_, k) => k !== i) })}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                </div>
              ))}
              <div><Btn onClick={() => upd({ revisions: [...sop.revisions, { version: '', date: '', author: '', approver: '' }] })}><Plus className="h-4 w-4" aria-hidden />{tx('Add row', 'Tambah baris')}</Btn></div>
            </section>
          </div>
        ) : (
          <section className={`${card} flex flex-col gap-3`} aria-label={tx('Run checklist', 'Jalankan daftar periksa')}>
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm" aria-live="polite">{tx(`${prog.done} of ${prog.total} done (${prog.pct}%)`, `${prog.done} dari ${prog.total} selesai (${prog.pct}%)`)}</p>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-d-border" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={prog.pct} aria-label={tx('Progress', 'Kemajuan')}>
                  <div className="h-full bg-d-accent" style={{ width: `${prog.pct}%` }} />
                </div>
              </div>
              <Btn onClick={() => setDone({})}><RotateCcw className="h-4 w-4" aria-hidden />{tx('Reset', 'Reset')}</Btn>
            </div>
            <ul className="flex list-none flex-col p-0">
              {flat.filter((f) => f.step.text.trim()).map((f) => (
                <li key={f.step.id} style={{ paddingLeft: f.depth * 20 }} className="border-b border-d-border/70 last:border-b-0">
                  <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
                    <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[var(--d-accent)]" checked={!!done[f.step.id]} onChange={(e) => setDone((d) => ({ ...d, [f.step.id]: e.target.checked ? Date.now() : 0 }))} />
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="font-mono text-xs text-d-muted">{f.no}</span> <span className={done[f.step.id] ? 'text-d-muted line-through' : ''}>{f.step.text}</span>
                      {(f.step.who || f.step.duration || f.step.when) && <span className="block text-xs text-d-muted">{[f.step.who, f.step.when, f.step.duration].filter(Boolean).join(' | ')}</span>}
                      {f.step.warning && <span className="block text-xs font-semibold text-red-700 dark:text-red-300">{f.step.warning}</span>}
                      {f.step.evidence && <span className="block text-xs text-d-muted">{tx('Evidence: ', 'Bukti: ')}{f.step.evidence}</span>}
                      {f.step.branch && <span className="block text-xs text-d-muted">{tx('Decision: ', 'Keputusan: ')}{f.step.branch}</span>}
                    </span>
                    {done[f.step.id] ? <span className="shrink-0 text-xs text-d-muted">{time(done[f.step.id])}</span> : null}
                  </label>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className={`${card} flex flex-col gap-3`}>
          <h2 className="font-display text-sm font-semibold">{tx('Export and open', 'Ekspor dan buka')}</h2>
          <div className="flex flex-wrap gap-2">
            <Btn variant="primary" size="lg" disabled={busy} onClick={pdf}><Download className="h-4 w-4" aria-hidden />PDF</Btn>
            <Btn size="lg" onClick={() => downloadBlob(new Blob([md], { type: 'text/markdown' }), fname('md'))}>Markdown</Btn>
            <Btn size="lg" onClick={() => downloadBlob(new Blob([toText(sop, lang)], { type: 'text/plain' }), fname('txt'))}>TXT</Btn>
            <Btn size="lg" onClick={() => downloadBlob(new Blob([JSON.stringify(sop, null, 2)], { type: 'application/json' }), fname('json'))}>JSON</Btn>
            <CopyBtn value={md} label={tx('Copy Markdown', 'Salin Markdown')} size="md" />
          </div>
          <FilePicker accept=".json,application/json" onFiles={open} label={tx('Open a saved SOP (JSON)', 'Buka SOP tersimpan (JSON)')} hint={tx('Replaces what is on screen.', 'Menggantikan isi layar.')} />
        </section>
      </Column>
    </Scroll>
  )
}
