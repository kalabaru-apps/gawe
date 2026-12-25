'use client'

/** Heuristic evaluation workbench: log findings against Nielsen's 10 heuristics, score them across evaluators, export CSV or print. */
import { useMemo, useState } from 'react'
import { Trash2, Printer } from 'lucide-react'
import { Scroll, Column, Section, Field, TextInput, TextArea, Select, Btn, IconBtn, Notice, Chip, Stat } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { PrintSheet } from '@/components/tools/shared/PrintSheet'
import { downloadBlob } from '@/lib/image/util'
import { useInlineText } from '@/lib/i18n/inline'
import {
  HEURISTICS, SEVERITY_LABEL, SEVERITY_LABEL_ID, type Finding, evaluatorKey, findingsCsv, scoreHeuristics, scoresCsv, sortBySeverity,
} from '@/lib/uiux/heuristics'

type Item = Finding & { id: number }

const SAMPLE: Omit<Item, 'id'>[] = [
  { evaluator: 'Evaluator A', heuristic: 'H1', severity: 3, description: 'Upload has no progress indicator, so users press Upload again and create duplicates.' },
  { evaluator: 'Evaluator A', heuristic: 'H5', severity: 4, description: 'Delete sits next to Save with no confirmation step.' },
  { evaluator: 'Evaluator B', heuristic: 'H5', severity: 3, description: 'Date field accepts 31 February and only rejects it on submit.' },
  { evaluator: 'Evaluator B', heuristic: 'H6', severity: 2, description: 'Filters use status codes the user has to memorise.' },
  { evaluator: 'Evaluator B', heuristic: 'H10', severity: 1, description: 'The help link opens a 404 page.' },
]

export default function Heuristics() {
  const tx = useInlineText()
  const [evaluator, setEvaluator] = useState('')
  const [items, setItems] = useState<Item[]>([])
  const [nextId, setNextId] = useState(1)
  const [heuristic, setHeuristic] = useState('H1')
  const [severity, setSeverity] = useState(2)
  const [description, setDescription] = useState('')
  const [shot, setShot] = useState<string | undefined>()
  const [error, setError] = useState('')

  const sorted = useMemo(() => sortBySeverity(items), [items])
  const scores = useMemo(() => scoreHeuristics(items), [items])
  const evaluators = useMemo(() => new Set(items.map((f) => evaluatorKey(f.evaluator))).size, [items])
  const name = (id: string) => HEURISTICS.find((h) => h.id === id) ?? { id, name: id, nameId: id }
  const sevText = (n: number) => `${n} ${tx(SEVERITY_LABEL[n], SEVERITY_LABEL_ID[n])}`

  const add = () => {
    if (!description.trim()) { setError(tx('Describe the problem and where it happens.', 'Jelaskan masalahnya dan di mana terjadinya.')); return }
    setError('')
    setItems((prev) => [...prev, { id: nextId, evaluator, heuristic, severity, description: description.trim(), shot }])
    setNextId((n) => n + 1)
    setDescription('')
    setShot(undefined)
  }
  const remove = (it: Item) => {
    if (it.shot) URL.revokeObjectURL(it.shot)
    setItems((prev) => prev.filter((x) => x.id !== it.id))
  }
  const pickShot = (files: File[]) => {
    if (shot) URL.revokeObjectURL(shot)
    setShot(files[0] ? URL.createObjectURL(files[0]) : undefined)
  }
  const loadSample = () => {
    setItems(SAMPLE.map((s, i) => ({ ...s, id: nextId + i })))
    setNextId((n) => n + SAMPLE.length)
  }
  const exportCsv = (which: 'findings' | 'scores') => {
    const csv = which === 'findings' ? findingsCsv(items) : scoresCsv(items)
    downloadBlob(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }), `heuristics-${which}.csv`)
  }

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-xl font-semibold">{tx('Heuristic Evaluation Workbench', 'Meja Kerja Evaluasi Heuristik')}</h1>
          <p className="text-sm text-d-muted">{tx("Log usability problems against Nielsen's 10 heuristics, rate them 0 to 4, and average the scores across evaluators.", 'Catat masalah kegunaan berdasarkan 10 heuristik Nielsen, beri nilai 0 sampai 4, lalu rata-ratakan nilai antar evaluator.')}</p>
          <p className="text-sm text-d-muted">{tx('It does not test with real users and does not collect names: findings stay in this tab.', 'Alat ini tidak menguji dengan pengguna nyata dan tidak menyimpan data pribadi: temuan hanya ada di tab ini.')}</p>
        </header>

        <div className="flex flex-wrap items-end gap-3">
          <Field id="ev-name" label={tx('Evaluator name or code', 'Nama atau kode evaluator')} hint={tx('Optional. Use a code such as A or B.', 'Opsional. Gunakan kode seperti A atau B.')} className="min-w-56 flex-1">
            <TextInput id="ev-name" value={evaluator} onChange={(e) => setEvaluator(e.target.value)} autoComplete="off" />
          </Field>
          <Chip on={false} onClick={loadSample}>{tx('Try an example', 'Coba contoh')}</Chip>
        </div>

        <Section title={tx('Add finding', 'Tambah temuan')}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="h-sel" label={tx('Heuristic', 'Heuristik')}>
              <Select id="h-sel" value={heuristic} onChange={(e) => setHeuristic(e.target.value)}>
                {HEURISTICS.map((h) => <option key={h.id} value={h.id}>{`${h.id} ${tx(h.name, h.nameId)}`}</option>)}
              </Select>
            </Field>
            <Field id="h-sev" label={tx('Severity (Nielsen 0 to 4)', 'Tingkat keparahan (Nielsen 0 sampai 4)')}>
              <Select id="h-sev" value={severity} onChange={(e) => setSeverity(Number(e.target.value))}>
                {[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{sevText(n)}</option>)}
              </Select>
            </Field>
          </div>
          <Field id="h-desc" label={tx('What happens, where, and why it matters', 'Apa yang terjadi, di mana, dan mengapa penting')} error={error}>
            <TextArea id="h-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          {shot ? (
            <div className="flex flex-wrap items-center gap-3">
              <img src={shot} alt={tx('Screenshot for this finding', 'Tangkapan layar untuk temuan ini')} className="h-20 rounded-d border border-d-border object-contain" />
              <Btn size="sm" variant="quiet" onClick={() => { URL.revokeObjectURL(shot); setShot(undefined) }}>{tx('Remove screenshot', 'Hapus tangkapan layar')}</Btn>
            </div>
          ) : (
            <FilePicker accept="image/*" label={tx('Add screenshot (optional)', 'Tambah tangkapan layar (opsional)')} onFiles={pickShot} />
          )}
          <div><Btn variant="primary" onClick={add}>{tx('Add finding', 'Tambah temuan')}</Btn></div>
        </Section>

        <div className="grid gap-6 lg:grid-cols-2">
          <Section title={tx('Findings, most severe first', 'Temuan, paling parah dulu')} actions={<span className="text-xs text-d-muted">{items.length}</span>}>
            {sorted.length === 0 && <Notice tone="info">{tx('No findings yet. Add one above or try the example.', 'Belum ada temuan. Tambahkan di atas atau coba contohnya.')}</Notice>}
            <ul className="flex flex-col gap-2">
              {sorted.map((it) => (
                <li key={it.id} className="flex gap-3 rounded-d border border-d-border bg-d-raised p-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{it.heuristic} {tx(name(it.heuristic).name, name(it.heuristic).nameId)}</p>
                    <p className="text-xs text-d-muted">{sevText(it.severity)} · {evaluatorKey(it.evaluator)}</p>
                    <p className="mt-1 text-sm">{it.description}</p>
                    {it.shot && <img src={it.shot} alt={tx('Screenshot for this finding', 'Tangkapan layar untuk temuan ini')} className="mt-2 h-20 rounded-d border border-d-border object-contain" />}
                  </div>
                  <IconBtn label={tx('Delete finding', 'Hapus temuan')} onClick={() => remove(it)}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                </li>
              ))}
            </ul>
          </Section>

          <Section title={tx('Score per heuristic', 'Skor per heuristik')} actions={<span className="text-xs text-d-muted">{tx('Evaluators', 'Evaluator')}: {evaluators}</span>}>
            <p className="text-xs text-d-muted">{tx('Each evaluator counts once per heuristic, at their worst severity. No finding counts as 0. The score is the average over evaluators.', 'Tiap evaluator dihitung sekali per heuristik, pada tingkat terburuknya. Tanpa temuan dihitung 0. Skor adalah rata-rata antar evaluator.')}</p>
            <ol className="flex flex-col gap-2">
              {scores.map((s) => (
                <li key={s.id} className="flex flex-col gap-1">
                  <div className="flex justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate">{s.id} {tx(s.name, s.nameId)}</span>
                    <span className="shrink-0 font-mono tabular-nums">{s.average.toFixed(2)} / 4</span>
                  </div>
                  <div role="img" aria-label={`${s.id}: ${s.average.toFixed(2)}`} className="h-2 overflow-hidden rounded-full bg-d-border">
                    <div className="h-full bg-d-accent" style={{ width: `${(s.average / 4) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ol>
            <Stat label={tx('Findings logged', 'Temuan tercatat')} value={items.length} />
          </Section>
        </div>

        <div className="flex flex-wrap gap-2">
          <Btn onClick={() => exportCsv('findings')} disabled={!items.length}>{tx('Export findings CSV', 'Ekspor CSV temuan')}</Btn>
          <Btn onClick={() => exportCsv('scores')} disabled={!items.length}>{tx('Export scores CSV', 'Ekspor CSV skor')}</Btn>
          <Btn variant="primary" onClick={() => window.print()} disabled={!items.length}><Printer className="h-4 w-4" aria-hidden />{tx('Print report', 'Cetak laporan')}</Btn>
          {items.length > 0 && (
            <Btn variant="danger" onClick={() => { if (window.confirm(tx('Delete all findings?', 'Hapus semua temuan?'))) { items.forEach((it) => it.shot && URL.revokeObjectURL(it.shot)); setItems([]) } }}>
              {tx('Clear all', 'Hapus semua')}
            </Btn>
          )}
        </div>
      </Column>

      <PrintSheet id="heuristic-report" size="A4" margin="12mm">
        <h1 style={{ fontSize: 18, fontWeight: 700 }}>{tx('Heuristic Evaluation Report', 'Laporan Evaluasi Heuristik')}</h1>
        <p style={{ fontSize: 11 }}>{new Date().toISOString().slice(0, 10)} · {tx('Evaluators', 'Evaluator')}: {evaluators} · {tx('Findings', 'Temuan')}: {items.length}</p>
        <p style={{ fontSize: 10 }}>{tx('Fictional sample names where used. Nielsen severity 0 to 4.', 'Nama contoh bersifat fiktif. Tingkat keparahan Nielsen 0 sampai 4.')}</p>
        <table style={{ width: '100%', fontSize: 11, borderCollapse: 'collapse', margin: '12px 0' }}>
          <thead><tr><th align="left">{tx('Heuristic', 'Heuristik')}</th><th align="right">{tx('Findings', 'Temuan')}</th><th align="right">{tx('Average', 'Rata-rata')}</th></tr></thead>
          <tbody>{scores.map((s) => <tr key={s.id}><td>{s.id} {tx(s.name, s.nameId)}</td><td align="right">{s.count}</td><td align="right">{s.average.toFixed(2)}</td></tr>)}</tbody>
        </table>
        {sorted.map((it) => (
          <div key={it.id} style={{ borderTop: '1px solid #999', padding: '6px 0', fontSize: 11, breakInside: 'avoid' }}>
            <strong>{it.heuristic} {tx(name(it.heuristic).name, name(it.heuristic).nameId)}</strong> · {sevText(it.severity)} · {evaluatorKey(it.evaluator)}
            <p style={{ margin: '3px 0' }}>{it.description}</p>
            {it.shot && <img src={it.shot} alt="" style={{ maxHeight: 180, maxWidth: '100%' }} />}
          </div>
        ))}
      </PrintSheet>
    </Scroll>
  )
}
