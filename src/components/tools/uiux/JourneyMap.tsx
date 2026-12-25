'use client'

import { useState } from 'react'
import { Plus, Trash2, Download, FileImage, FolderOpen } from 'lucide-react'
import { Scroll, Column, Field, TextInput, TextArea, Btn, IconBtn, Section, Notice } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { loadImage, canvasToBlob, downloadBlob } from '@/lib/image/util'
import {
  ROW_LABELS, MAX_STAGES, type Journey, type RowKey,
  exampleJourney, emptyJourney, fitRows, normalizeEmotion, emotionPoints, pointsAttr,
  journeyToCsv, journeyToJson, parseJourneyJson, journeySvg,
} from '@/lib/uiux/journey'

const TEXT_ROWS: RowKey[] = ['actions', 'thoughts', 'pains', 'opportunities']

async function exportPng(j: Journey) {
  const url = URL.createObjectURL(new Blob([journeySvg(j)], { type: 'image/svg+xml' }))
  try {
    const img = await loadImage(url)
    const w = img.naturalWidth || img.width
    const h = img.naturalHeight || img.height
    const c = document.createElement('canvas')
    c.width = w * 2
    c.height = h * 2
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.scale(2, 2)
    ctx.drawImage(img, 0, 0, w, h)
    const blob = await canvasToBlob(c, 'image/png')
    if (blob) downloadBlob(blob, 'journey-map.png')
  } finally {
    URL.revokeObjectURL(url)
  }
}

export default function JourneyMap() {
  const tx = useInlineText()
  const [j, setJ] = useState<Journey>(exampleJourney)
  const [error, setError] = useState<string | null>(null)

  const update = (fn: (prev: Journey) => Journey) => setJ((prev) => fitRows(fn(prev)))
  const setCell = (k: RowKey, i: number, v: string) => update((p) => ({ ...p, cells: { ...p.cells, [k]: p.cells[k].map((c, n) => (n === i ? v : c)) } }))
  const setStage = (i: number, v: string) => update((p) => ({ ...p, stages: p.stages.map((s, n) => (n === i ? v : s)) }))
  const setEmotion = (i: number, v: number) => update((p) => ({ ...p, emotions: p.emotions.map((e, n) => (n === i ? normalizeEmotion(v) : e)) }))
  const addStage = () => update((p) => (p.stages.length >= MAX_STAGES ? p : { ...p, stages: [...p.stages, `${tx('Stage', 'Tahap')} ${p.stages.length + 1}`] }))
  const removeStage = (i: number) => update((p) => {
    if (p.stages.length <= 1) return p
    const drop = <T,>(a: T[]) => a.filter((_, n) => n !== i)
    return { ...p, stages: drop(p.stages), emotions: drop(p.emotions), cells: { actions: drop(p.cells.actions), thoughts: drop(p.cells.thoughts), pains: drop(p.cells.pains), opportunities: drop(p.cells.opportunities) } }
  })

  const stageW = Math.max(640, j.stages.length * 120)
  const points = emotionPoints(j.emotions, stageW, 160, 20)
  const base = `journey-${j.title ? j.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : 'map'}`

  const openJson = async (file: File) => {
    const r = parseJourneyJson(await file.text())
    if (r.ok) { setJ(r.journey); setError(null) } else setError(r.error)
  }

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-xl font-semibold">{tx('Journey & Empathy Map Builder', 'Pembuat Peta Perjalanan & Empati')}</h1>
          <p className="text-sm text-d-muted">
            {tx(
              'Maps one user journey: stages, actions, thoughts, emotions, pain points and opportunities, with an emotion curve.',
              'Memetakan satu perjalanan pengguna: tahap, tindakan, pikiran, emosi, titik nyeri, dan peluang, dengan kurva emosi.',
            )}
          </p>
          <p className="text-sm text-d-muted">
            {tx('It does not replace user interviews or collect research data; it organises what you already learned.', 'Tidak menggantikan wawancara pengguna dan tidak mengumpulkan data riset; hanya menata apa yang sudah Anda pelajari.')}
          </p>
          <div className="flex flex-wrap gap-2">
            <Btn size="sm" variant="secondary" onClick={() => { setJ(exampleJourney()); setError(null) }}>{tx('Try an example', 'Coba contoh')}</Btn>
            <Btn size="sm" variant="quiet" onClick={() => { setJ(emptyJourney()); setError(null) }}>{tx('Start blank', 'Mulai kosong')}</Btn>
          </div>
        </header>

        <Section title={tx('Map', 'Peta')}>
          <Field id="jm-title" label={tx('Journey name', 'Nama perjalanan')}>
            <TextInput id="jm-title" value={j.title} onChange={(e) => setJ((p) => ({ ...p, title: e.target.value }))} placeholder={tx('e.g. First purchase', 'mis. Pembelian pertama')} />
          </Field>

          <div className="overflow-x-auto rounded-d border border-d-border">
            <table className="min-w-full border-collapse text-sm">
              <thead>
                <tr className="bg-d-raised">
                  <th scope="col" className="w-36 p-2 text-left text-xs font-medium text-d-muted">{tx('Stage', 'Tahap')}</th>
                  {j.stages.map((s, i) => (
                    <th key={i} scope="col" className="min-w-40 p-2 align-top">
                      <div className="flex items-center gap-1">
                        <TextInput aria-label={`${tx('Stage', 'Tahap')} ${i + 1}`} value={s} onChange={(e) => setStage(i, e.target.value)} className="font-medium" />
                        <IconBtn label={`${tx('Remove stage', 'Hapus tahap')} ${i + 1}`} onClick={() => removeStage(i)} disabled={j.stages.length <= 1} className="h-11 w-11 sm:h-8 sm:w-8">
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </IconBtn>
                      </div>
                    </th>
                  ))}
                  <td className="p-2 align-top">
                    <Btn size="sm" onClick={addStage} disabled={j.stages.length >= MAX_STAGES}>
                      <Plus className="h-3.5 w-3.5" aria-hidden />{tx('Add stage', 'Tambah tahap')}
                    </Btn>
                  </td>
                </tr>
              </thead>
              <tbody>
                {TEXT_ROWS.slice(0, 2).map((k) => (
                  <Row key={k} label={tx(ROW_LABELS[k].en, ROW_LABELS[k].id)}>
                    {j.cells[k].map((c, i) => (
                      <TextArea key={i} rows={2} aria-label={`${tx(ROW_LABELS[k].en, ROW_LABELS[k].id)} - ${j.stages[i]}`} value={c} onChange={(e) => setCell(k, i, e.target.value)} className="min-h-16 text-sm" />
                    ))}
                  </Row>
                ))}
                <Row label={tx(ROW_LABELS.emotions.en, ROW_LABELS.emotions.id)}>
                  {j.emotions.map((e, i) => (
                    <TextInput
                      key={i}
                      type="number"
                      min={-2}
                      max={2}
                      step={1}
                      inputMode="numeric"
                      aria-label={`${tx('Emotion', 'Emosi')} - ${j.stages[i]}`}
                      value={e}
                      onChange={(ev) => setEmotion(i, Number(ev.target.value))}
                      className="font-mono"
                    />
                  ))}
                </Row>
                {TEXT_ROWS.slice(2).map((k) => (
                  <Row key={k} label={tx(ROW_LABELS[k].en, ROW_LABELS[k].id)}>
                    {j.cells[k].map((c, i) => (
                      <TextArea key={i} rows={2} aria-label={`${tx(ROW_LABELS[k].en, ROW_LABELS[k].id)} - ${j.stages[i]}`} value={c} onChange={(e) => setCell(k, i, e.target.value)} className="min-h-16 text-sm" />
                    ))}
                  </Row>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section title={tx('Emotion curve', 'Kurva emosi')}>
          <div className="overflow-x-auto rounded-d border border-d-border bg-d-raised p-3">
            <svg role="img" aria-label={tx('Emotion curve across stages', 'Kurva emosi di setiap tahap')} viewBox={`0 0 ${stageW} 160`} className="h-40 w-full min-w-[640px]">
              <line x1={20} x2={stageW - 20} y1={80} y2={80} className="stroke-d-border" strokeDasharray="4 4" />
              <text x={4} y={24} className="fill-d-muted text-[11px]">+2</text>
              <text x={4} y={84} className="fill-d-muted text-[11px]">0</text>
              <text x={4} y={148} className="fill-d-muted text-[11px]">-2</text>
              <polyline points={pointsAttr(points)} fill="none" strokeWidth={2.5} className="stroke-d-accent" />
              {points.map((p, i) => (
                <g key={i}>
                  <circle cx={p.x} cy={p.y} r={4} className="fill-d-accent" />
                  <text x={p.x} y={p.y - 8} textAnchor="middle" className="fill-d-ink text-[11px]">{p.score > 0 ? `+${p.score}` : p.score}</text>
                </g>
              ))}
            </svg>
          </div>
        </Section>

        <Section title={tx('Save and export', 'Simpan dan ekspor')}>
          <div className="flex flex-wrap gap-2">
            <Btn onClick={() => downloadBlob(new Blob([journeyToJson(j)], { type: 'application/json' }), `${base}.json`)}>
              <Download className="h-4 w-4" aria-hidden />{tx('Save as JSON', 'Simpan JSON')}
            </Btn>
            <Btn onClick={() => downloadBlob(new Blob([journeyToCsv(j)], { type: 'text/csv' }), `${base}.csv`)}>
              <Download className="h-4 w-4" aria-hidden />{tx('Export CSV', 'Ekspor CSV')}
            </Btn>
            <Btn onClick={() => exportPng(j)}>
              <FileImage className="h-4 w-4" aria-hidden />{tx('Export PNG', 'Ekspor PNG')}
            </Btn>
          </div>
          <FilePicker
            accept="application/json,.json"
            label={tx('Open a saved journey (JSON)', 'Buka perjalanan tersimpan (JSON)')}
            hint={tx('Choose a file saved by Save as JSON.', 'Pilih file yang disimpan lewat Simpan JSON.')}
            onFiles={(files) => openJson(files[0])}
          />
          {error && <Notice tone="error">{error}</Notice>}
          <p className="flex items-center gap-2 text-xs text-d-muted"><FolderOpen className="h-3.5 w-3.5" aria-hidden />{tx('Everything stays in this browser page until you download it.', 'Semua tetap di halaman browser ini sampai Anda mengunduhnya.')}</p>
        </Section>
      </Column>
    </Scroll>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <tr className="border-t border-d-border align-top">
      <th scope="row" className="w-36 p-2 text-left text-xs font-medium text-d-muted">{label}</th>
      {children}
      <td />
    </tr>
  )
}
