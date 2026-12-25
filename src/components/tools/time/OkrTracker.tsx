'use client'

// OKR tracker. Data stays in this browser's local storage ('gawe-okr').
import { useEffect, useRef, useState } from 'react'
import { Plus, Printer, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Select, Btn, IconBtn, Section, Stat, Notice, CopyBtn } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { loadJson, saveJson, uid } from '@/lib/time/local'
import { band, clampWeight, krProgress, objectiveProgress, overallProgress, quarterRange, sanitizeObjectives, score, toCsv, toMarkdown, type KeyResult, type KrType, type Objective } from '@/lib/time/okr'

const KEY = 'gawe-okr'
const EXAMPLE: Objective[] = [{
  id: 'o1', title: 'Grow monthly sales', weight: 1,
  krs: [
    { id: 'k1', title: 'Monthly revenue (million Rp)', type: 'number', start: 100, target: 150, current: 120, weight: 2, confidence: 7, checkins: [{ date: '2026-12-01', value: 110, note: 'First promo week' }] },
    { id: 'k2', title: 'Customer complaints per month', type: 'number', start: 20, target: 5, current: 14, weight: 1, confidence: 5, checkins: [] },
    { id: 'k3', title: 'Launch loyalty programme', type: 'yesno', start: 0, target: 1, current: 0, weight: 1, confidence: 6, checkins: [] },
  ],
}]
const pct = (x: number) => `${Math.round(x * 100)}%`
const bandCls = { red: 'text-red-700 dark:text-red-300', yellow: 'text-amber-700 dark:text-amber-300', green: 'text-green-700 dark:text-green-300' }

function Bar({ value, label }: { value: number; label: string }) {
  return <div role="img" aria-label={`${label} ${pct(value)}`} className="h-2 w-full overflow-hidden rounded-full bg-d-border"><div className="h-full bg-d-accent" style={{ width: pct(value) }} /></div>
}

export default function OkrTracker({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const now = new Date()
  const [objs, setObjs] = useState<Objective[]>(() => { const raw = loadJson<unknown>(KEY, null); return Array.isArray(raw) ? sanitizeObjectives(raw) : EXAMPLE })
  const [year, setYear] = useState(() => (typeof initialState?.year === 'number' ? initialState.year : now.getFullYear()))
  const [q, setQ] = useState<1 | 2 | 3 | 4>(() => ([1, 2, 3, 4].includes(initialState?.q as number) ? (initialState?.q as 1 | 2 | 3 | 4) : (Math.floor(now.getMonth() / 3) + 1) as 1 | 2 | 3 | 4))
  const [newObj, setNewObj] = useState('')
  const [krDraft, setKrDraft] = useState<Record<string, { title: string; type: KrType; start: string; target: string; weight: string }>>({})
  const [ci, setCi] = useState<Record<string, { value: string; note: string }>>({})
  useEffect(() => { saveJson(KEY, objs) }, [objs])
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  useEffect(() => { emit.current({ year, q }, { objectives: objs.length }) }, [year, q, objs.length])

  const range = quarterRange(year, q)
  const label = `${year} Q${q} (${range.start} - ${range.end})`
  const overall = overallProgress(objs)
  const patchObj = (id: string, f: (o: Objective) => Objective) => setObjs((p) => p.map((o) => (o.id === id ? f(o) : o)))
  const patchKr = (oid: string, kid: string, f: (k: KeyResult) => KeyResult) => patchObj(oid, (o) => ({ ...o, krs: o.krs.map((k) => (k.id === kid ? f(k) : k)) }))
  const num = (s: string, d = 0) => { const n = Number(s); return Number.isFinite(n) ? n : d }
  const dl = (n: string, b: string, t: string) => downloadBlob(new Blob([b], { type: t }), n)
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

  const addKr = (oid: string) => {
    const d = krDraft[oid] ?? { title: '', type: 'number' as KrType, start: '0', target: '100', weight: '1' }
    if (!d.title.trim()) return
    const kr: KeyResult = { id: uid(), title: d.title.trim(), type: d.type, start: d.type === 'yesno' ? 0 : num(d.start), target: d.type === 'yesno' ? 1 : num(d.target, 100), current: d.type === 'yesno' ? 0 : num(d.start), weight: clampWeight(num(d.weight, 1)), confidence: 5, checkins: [] }
    patchObj(oid, (o) => ({ ...o, krs: [...o.krs, kr] }))
    setKrDraft((p) => ({ ...p, [oid]: { title: '', type: d.type, start: d.start, target: d.target, weight: d.weight } }))
  }

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Track objectives and key results with check-ins, a 0.0 to 1.0 score and confidence. It does not sync with a team or remind you; data stays in this browser.',
            'Pantau objective dan key result dengan check-in, skor 0,0 sampai 1,0, dan tingkat keyakinan. Tidak ada sinkronisasi tim atau pengingat; data tersimpan di peramban ini.')}
        </p>
        <div className="grid gap-3 sm:grid-cols-[8rem_8rem_minmax(0,1fr)] sm:items-end">
          <Field id="okr-year" label={tx('Year', 'Tahun')}><TextInput id="okr-year" type="number" value={year} onChange={(e) => setYear(Math.min(2100, Math.max(2000, Number(e.target.value) || year)))} /></Field>
          <Field id="okr-q" label={tx('Quarter', 'Kuartal')}>
            <Select id="okr-q" value={q} onChange={(e) => setQ(Number(e.target.value) as 1 | 2 | 3 | 4)}>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>Q{n}</option>)}</Select>
          </Field>
          <p className="text-sm text-d-muted">{range.start} - {range.end}</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label={tx('Overall progress', 'Progres keseluruhan')} value={pct(overall)} />
          <Stat label={tx('Score (0.0 - 1.0)', 'Skor (0,0 - 1,0)')} value={score(overall).toFixed(1)} note={tx(`Band: ${band(score(overall))} (guidance only)`, `Pita: ${band(score(overall))} (hanya panduan)`)} />
          <Stat label={tx('Objectives', 'Objective')} value={String(objs.length)} />
        </div>
        <p className="text-xs text-d-muted">{tx('Common bands: 0.0-0.3 red, 0.4-0.6 yellow, 0.7-1.0 green. Many teams aim for about 0.7 on stretch goals. These are conventions, not rules.', 'Pita umum: 0,0-0,3 merah, 0,4-0,6 kuning, 0,7-1,0 hijau. Banyak tim menargetkan sekitar 0,7 untuk target menantang. Ini kebiasaan, bukan aturan.')}</p>

        {objs.map((o) => {
          const p = objectiveProgress(o)
          return (
            <Section key={o.id} title={o.title} actions={<IconBtn label={tx(`Delete objective ${o.title}`, `Hapus objective ${o.title}`)} className="h-11 w-11 sm:h-8 sm:w-8" onClick={() => setObjs((x) => x.filter((y) => y.id !== o.id))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>}>
              <div className="mb-3 flex flex-wrap items-center gap-3">
                <div className="min-w-40 flex-1"><Bar value={p} label={o.title} /></div>
                <span className={`text-sm font-medium ${bandCls[band(score(p))]}`}>{pct(p)} · {tx('score', 'skor')} {score(p).toFixed(1)}</span>
                <label className="flex items-center gap-2 text-xs text-d-muted">{tx('Weight', 'Bobot')}
                  <TextInput aria-label={tx('Objective weight', 'Bobot objective')} type="number" min={0} className="w-20" value={o.weight} onChange={(e) => patchObj(o.id, (x) => ({ ...x, weight: Math.max(0, num(e.target.value, 1)) }))} />
                </label>
              </div>
              <ul className="flex flex-col gap-3">
                {o.krs.map((k) => {
                  const kp = krProgress(k)
                  const c = ci[k.id] ?? { value: String(k.current), note: '' }
                  return (
                    <li key={k.id} className="rounded-d border border-d-border bg-d-raised p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="min-w-0 flex-1 break-words text-sm font-medium text-d-ink">{k.title}</span>
                        <span className="text-xs text-d-muted">{k.type === 'yesno' ? tx('yes/no', 'ya/tidak') : `${k.start} -> ${k.target}${k.type === 'percent' ? '%' : ''}`}</span>
                        <IconBtn label={tx(`Delete key result ${k.title}`, `Hapus key result ${k.title}`)} className="h-11 w-11 sm:h-8 sm:w-8" onClick={() => patchObj(o.id, (x) => ({ ...x, krs: x.krs.filter((y) => y.id !== k.id) }))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                      </div>
                      <div className="my-2"><Bar value={kp} label={k.title} /></div>
                      <p className="text-xs text-d-muted">{tx('Now', 'Sekarang')}: {k.current}{k.type === 'percent' ? '%' : ''} · {pct(kp)} · {tx('weight', 'bobot')} {k.weight} · {tx('confidence', 'keyakinan')} {k.confidence}/10</p>
                      <div className="mt-2 grid gap-2 sm:grid-cols-[7rem_minmax(0,1fr)_auto_7rem_6rem] sm:items-end">
                        <Field id={`ci-v-${k.id}`} label={k.type === 'yesno' ? tx('Done? (1 = yes)', 'Selesai? (1 = ya)') : tx('New value', 'Nilai baru')}>
                          <TextInput id={`ci-v-${k.id}`} type="number" value={c.value} onChange={(e) => setCi((x) => ({ ...x, [k.id]: { ...c, value: e.target.value } }))} />
                        </Field>
                        <Field id={`ci-n-${k.id}`} label={tx('Check-in note', 'Catatan check-in')}>
                          <TextInput id={`ci-n-${k.id}`} value={c.note} onChange={(e) => setCi((x) => ({ ...x, [k.id]: { ...c, note: e.target.value } }))} />
                        </Field>
                        <Btn size="sm" className="h-11 sm:h-9" onClick={() => { const v = num(c.value, k.current); patchKr(o.id, k.id, (x) => ({ ...x, current: v, checkins: [...x.checkins, { date: today, value: v, note: c.note }] })); setCi((x) => ({ ...x, [k.id]: { value: String(v), note: '' } })) }}>{tx('Check in', 'Check-in')}</Btn>
                        <Field id={`ci-c-${k.id}`} label={`${tx('Confidence', 'Keyakinan')} ${k.confidence}/10`}>
                          <input id={`ci-c-${k.id}`} type="range" min={1} max={10} value={k.confidence} className="h-11 w-full sm:h-9" onChange={(e) => patchKr(o.id, k.id, (x) => ({ ...x, confidence: Number(e.target.value) }))} />
                        </Field>
                        <Field id={`kr-w-${k.id}`} label={tx('Weight (0.1-10)', 'Bobot (0,1-10)')}>
                          <TextInput id={`kr-w-${k.id}`} type="number" min={0.1} max={10} step={0.1} key={k.weight} defaultValue={k.weight} onBlur={(e) => { const w = clampWeight(num(e.target.value, 1)); e.target.value = String(w); patchKr(o.id, k.id, (x) => ({ ...x, weight: w })) }} />
                        </Field>
                      </div>
                      {k.checkins.length > 0 && (
                        <details className="mt-2 text-xs text-d-muted">
                          <summary className="cursor-pointer">{tx(`History (${k.checkins.length})`, `Riwayat (${k.checkins.length})`)}</summary>
                          <ul className="mt-1 list-disc pl-4">{[...k.checkins].reverse().map((h, i) => <li key={i}>{h.date}: {h.value}{h.note ? ` - ${h.note}` : ''}</li>)}</ul>
                        </details>
                      )}
                    </li>
                  )
                })}
              </ul>
              {(() => {
                const d = krDraft[o.id] ?? { title: '', type: 'number' as KrType, start: '0', target: '100', weight: '1' }
                const set = (patch: Partial<typeof d>) => setKrDraft((x) => ({ ...x, [o.id]: { ...d, ...patch } }))
                return (
                  <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,2fr)_8rem_6rem_6rem_6rem_auto] sm:items-end">
                    <Field id={`kr-t-${o.id}`} label={tx('New key result', 'Key result baru')}><TextInput id={`kr-t-${o.id}`} value={d.title} onChange={(e) => set({ title: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') addKr(o.id) }} /></Field>
                    <Field id={`kr-y-${o.id}`} label={tx('Type', 'Jenis')}>
                      <Select id={`kr-y-${o.id}`} value={d.type} onChange={(e) => { const t = e.target.value as KrType; set({ type: t, target: t === 'percent' ? '100' : d.target }) }}>
                        <option value="number">{tx('Number', 'Angka')}</option><option value="percent">{tx('Percent', 'Persen')}</option><option value="yesno">{tx('Yes/no', 'Ya/tidak')}</option>
                      </Select>
                    </Field>
                    <Field id={`kr-s-${o.id}`} label={tx('Start', 'Awal')}><TextInput id={`kr-s-${o.id}`} type="number" disabled={d.type === 'yesno'} value={d.start} onChange={(e) => set({ start: e.target.value })} /></Field>
                    <Field id={`kr-g-${o.id}`} label={tx('Target', 'Target')}><TextInput id={`kr-g-${o.id}`} type="number" disabled={d.type === 'yesno'} value={d.target} onChange={(e) => set({ target: e.target.value })} /></Field>
                    <Field id={`kr-wt-${o.id}`} label={tx('Weight (0.1-10)', 'Bobot (0,1-10)')}><TextInput id={`kr-wt-${o.id}`} type="number" min={0.1} max={10} step={0.1} value={d.weight} onChange={(e) => set({ weight: e.target.value })} /></Field>
                    <Btn size="sm" className="h-11 sm:h-9" onClick={() => addKr(o.id)} disabled={!d.title.trim()}><Plus className="h-3.5 w-3.5" aria-hidden />{tx('Add', 'Tambah')}</Btn>
                  </div>
                )
              })()}
            </Section>
          )
        })}

        <Section title={tx('Add objective', 'Tambah objective')}>
          <div className="flex flex-wrap items-end gap-2">
            <Field id="okr-new" label={tx('Objective', 'Objective')} className="min-w-52 flex-1"><TextInput id="okr-new" value={newObj} onChange={(e) => setNewObj(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && newObj.trim()) { setObjs((p) => [...p, { id: uid(), title: newObj.trim(), weight: 1, krs: [] }]); setNewObj('') } }} /></Field>
            <Btn variant="primary" className="h-11 sm:h-9" disabled={!newObj.trim()} onClick={() => { setObjs((p) => [...p, { id: uid(), title: newObj.trim(), weight: 1, krs: [] }]); setNewObj('') }}>{tx('Add', 'Tambah')}</Btn>
          </div>
        </Section>

        <Section title={tx('Export', 'Ekspor')}>
          <div className="flex flex-wrap gap-2">
            <CopyBtn value={toMarkdown(objs, label)} label={tx('Copy Markdown', 'Salin Markdown')} />
            <Btn size="sm" onClick={() => dl(`okr-${year}-q${q}.md`, toMarkdown(objs, label), 'text/markdown')}>Markdown</Btn>
            <Btn size="sm" onClick={() => dl(`okr-${year}-q${q}.csv`, toCsv(objs), 'text/csv')}>CSV</Btn>
            <Btn size="sm" onClick={() => dl(`okr-${year}-q${q}.json`, JSON.stringify(objs, null, 2), 'application/json')}>JSON</Btn>
            <Btn size="sm" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" aria-hidden />{tx('Print summary', 'Cetak ringkasan')}</Btn>
          </div>
          <Notice tone="info" className="mt-3">{tx('Saved on this device only. Clearing site data removes it; export JSON to keep a copy.', 'Hanya disimpan di perangkat ini. Menghapus data situs akan menghapusnya; ekspor JSON untuk cadangan.')}</Notice>
        </Section>
      </Column>
    </Scroll>
  )
}
