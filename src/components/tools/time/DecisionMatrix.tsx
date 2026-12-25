'use client'

// Weighted decision matrix with weight sensitivity. Everything stays in memory.
import { useEffect, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, TextArea, Seg, Btn, IconBtn, Section, Notice, Chip, CopyBtn } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { uid } from '@/lib/time/local'
import { normalise, ranks, sensitivity, toCsv, toMarkdown, totals, type Criterion, type Option } from '@/lib/time/decision'

interface Preset { id: string; en: string; idn: string; criteria: [string, number][]; options: [string, number[]][] }
const PRESETS: Preset[] = [
  { id: 'laptop', en: 'Choosing a laptop', idn: 'Memilih laptop', criteria: [['Price', 5], ['Performance', 4], ['Battery', 3], ['Weight', 2]], options: [['Laptop A', [4, 3, 4, 5]], ['Laptop B', [3, 5, 3, 3]], ['Laptop C', [5, 2, 4, 4]]] },
  { id: 'vendor', en: 'Vendor selection', idn: 'Pemilihan vendor', criteria: [['Cost', 5], ['Quality', 5], ['Delivery time', 3], ['Support', 3], ['Track record', 2]], options: [['Vendor 1', [3, 5, 4, 4, 5]], ['Vendor 2', [5, 3, 3, 3, 3]], ['Vendor 3', [4, 4, 5, 2, 4]]] },
  { id: 'job', en: 'Job offer', idn: 'Tawaran kerja', criteria: [['Salary', 5], ['Growth', 4], ['Work-life balance', 4], ['Commute', 2], ['Team', 3]], options: [['Offer A', [5, 3, 2, 2, 3]], ['Offer B', [3, 5, 4, 3, 4]], ['Stay', [2, 2, 4, 5, 5]]] },
]
const build = (p: Preset): { c: Criterion[]; o: Option[] } => {
  const c = p.criteria.map(([name, weight]) => ({ id: uid(), name, weight }))
  return { c, o: p.options.map(([name, s]) => ({ id: uid(), name, notes: '', scores: Object.fromEntries(c.map((x, i) => [x.id, s[i]])) })) }
}

export default function DecisionMatrix({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [init] = useState(() => build(PRESETS[0]))
  const [crit, setCrit] = useState<Criterion[]>(init.c)
  const [opts, setOpts] = useState<Option[]>(init.o)
  const [scale, setScale] = useState<'5' | '10'>(initialState?.scale === '10' ? '10' : '5')
  const max = Number(scale)
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  useEffect(() => { emit.current({ scale }, { options: opts.length, criteria: crit.length }) }, [scale, opts.length, crit.length])

  const t = totals(opts, crit)
  const r = ranks(t)
  const w = normalise(crit.map((c) => c.weight))
  const top = Math.max(1e-9, ...t)
  const sens = sensitivity(opts, crit)
  const tied = r.filter((x) => x === 1).length > 1
  const winnerNames = opts.filter((_, i) => r[i] === 1).map((o) => o.name).join(', ')
  const dl = (n: string, b: string, ty: string) => downloadBlob(new Blob([b], { type: ty }), n)
  const setScore = (oid: string, cid: string, v: string) => {
    const n = Math.min(max, Math.max(0, Number(v) || 0))
    setOpts((p) => p.map((o) => (o.id === oid ? { ...o, scores: { ...o.scores, [cid]: n } } : o)))
  }
  const load = (p: Preset) => { const b = build(p); setCrit(b.c); setOpts(b.o) }
  const unstable = sens.filter((s) => !s.stable)

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Compare options against weighted criteria and see which weights could change the winner. It supports a decision, it does not make it for you.',
            'Bandingkan pilihan terhadap kriteria berbobot dan lihat bobot mana yang bisa mengubah pemenang. Alat ini membantu memutuskan, bukan memutuskan untuk Anda.')}
        </p>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={tx('Presets', 'Contoh')}>
          <span className="text-xs text-d-muted">{tx('Try an example', 'Coba contoh')}:</span>
          {PRESETS.map((p) => <Chip key={p.id} on={false} onClick={() => load(p)}>{tx(p.en, p.idn)}</Chip>)}
          <Seg label={tx('Score scale', 'Skala skor')} value={scale} onChange={setScale} options={[{ value: '5', label: '1-5' }, { value: '10', label: '1-10' }]} />
        </div>

        <Section title={tx('Scores', 'Skor')}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <thead>
                <tr className="text-left text-xs text-d-muted">
                  <th className="p-1">{tx('Option', 'Pilihan')}</th>
                  {crit.map((c) => (
                    <th key={c.id} className="p-1 align-bottom">
                      <TextInput aria-label={tx('Criterion name', 'Nama kriteria')} value={c.name} onChange={(e) => setCrit((p) => p.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x)))} />
                      <div className="mt-1 flex items-center gap-1">
                        <TextInput aria-label={tx(`Weight of ${c.name}`, `Bobot ${c.name}`)} type="number" min={0} className="w-16" value={c.weight} onChange={(e) => setCrit((p) => p.map((x) => (x.id === c.id ? { ...x, weight: Math.max(0, Number(e.target.value) || 0) } : x)))} />
                        <span>{Math.round(w[crit.indexOf(c)] * 100)}%</span>
                        <IconBtn label={tx(`Remove criterion ${c.name}`, `Hapus kriteria ${c.name}`)} className="h-11 w-11 sm:h-8 sm:w-8" disabled={crit.length <= 1} onClick={() => setCrit((p) => p.filter((x) => x.id !== c.id))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                      </div>
                    </th>
                  ))}
                  <th className="p-1">{tx('Total', 'Total')}</th><th className="p-1">{tx('Rank', 'Peringkat')}</th>
                </tr>
              </thead>
              <tbody>
                {opts.map((o, i) => (
                  <tr key={o.id} className="border-t border-d-border">
                    <td className="p-1"><div className="flex items-center gap-1">
                      <TextInput aria-label={tx('Option name', 'Nama pilihan')} value={o.name} onChange={(e) => setOpts((p) => p.map((x) => (x.id === o.id ? { ...x, name: e.target.value } : x)))} />
                      <IconBtn label={tx(`Remove option ${o.name}`, `Hapus pilihan ${o.name}`)} className="h-11 w-11 sm:h-8 sm:w-8" disabled={opts.length <= 1} onClick={() => setOpts((p) => p.filter((x) => x.id !== o.id))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn></div></td>
                    {crit.map((c) => (
                      <td key={c.id} className="p-1"><TextInput aria-label={`${o.name}, ${c.name}`} type="number" min={0} max={max} className="w-16" value={o.scores[c.id] ?? 0} onChange={(e) => setScore(o.id, c.id, e.target.value)} /></td>
                    ))}
                    <td className="p-1 font-mono tabular-nums">{t[i].toFixed(2)}</td>
                    <td className="p-1 font-semibold">{r[i]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn size="sm" onClick={() => setOpts((p) => [...p, { id: uid(), name: tx(`Option ${p.length + 1}`, `Pilihan ${p.length + 1}`), notes: '', scores: Object.fromEntries(crit.map((c) => [c.id, 0])) }])}><Plus className="h-3.5 w-3.5" aria-hidden />{tx('Add option', 'Tambah pilihan')}</Btn>
            <Btn size="sm" onClick={() => setCrit((p) => [...p, { id: uid(), name: tx(`Criterion ${p.length + 1}`, `Kriteria ${p.length + 1}`), weight: 1 }])}><Plus className="h-3.5 w-3.5" aria-hidden />{tx('Add criterion', 'Tambah kriteria')}</Btn>
          </div>
          <p className="mt-2 text-xs text-d-muted">{tx(`Total = sum of (weight share x score). Scores 0-${max}; higher is better, so score "low price" as a high number. Weights are relative.`, `Total = jumlah (porsi bobot x skor). Skor 0-${max}; lebih tinggi lebih baik, jadi beri harga murah skor tinggi. Bobot bersifat relatif.`)}</p>
        </Section>

        <Section title={tx('Result', 'Hasil')}>
          {tied && <Notice tone="info" className="mb-3">{tx(`Tie for first place: ${winnerNames}. Use the notes or adjust a weight to break it.`, `Seri di peringkat pertama: ${winnerNames}. Gunakan catatan atau ubah bobot untuk memutuskan.`)}</Notice>}
          <ol className="flex flex-col gap-2">
            {opts.map((o, i) => ({ o, i })).sort((a, b) => t[b.i] - t[a.i]).map(({ o, i }) => (
              <li key={o.id} className="flex items-center gap-3 text-sm">
                <span className="w-6 font-semibold">{r[i]}</span><span className="w-32 truncate">{o.name}</span>
                <div role="img" aria-label={`${o.name} ${t[i].toFixed(2)}`} className="h-3 flex-1 overflow-hidden rounded-full bg-d-border"><div className="h-full bg-d-accent" style={{ width: `${(t[i] / top) * 100}%` }} /></div>
                <span className="w-12 text-right font-mono tabular-nums">{t[i].toFixed(2)}</span>
              </li>
            ))}
          </ol>
        </Section>

        <Section title={tx('Sensitivity: change one weight by -50% to +50%', 'Sensitivitas: ubah satu bobot -50% sampai +50%')}>
          <Notice tone={unstable.length ? 'info' : 'ok'} className="mb-3">
            {unstable.length ? tx(`The winner changes if you move: ${unstable.map((s) => s.criterion).join(', ')}.`, `Pemenang berubah bila Anda menggeser: ${unstable.map((s) => s.criterion).join(', ')}.`) : tx('Stable: the winner stays the same for every weight change tested.', 'Stabil: pemenang tetap sama pada setiap perubahan bobot yang diuji.')}
          </Notice>
          <div className="overflow-x-auto"><table className="w-full min-w-[30rem] text-xs">
            <thead><tr className="text-left text-d-muted"><th className="p-1">{tx('Criterion', 'Kriteria')}</th>{sens[0]?.steps.map((s) => <th key={s.pct} className="p-1">{s.pct > 0 ? '+' : ''}{s.pct}%</th>)}<th className="p-1">{tx('Stable', 'Stabil')}</th></tr></thead>
            <tbody>{sens.map((s) => <tr key={s.criterion} className="border-t border-d-border"><td className="p-1">{s.criterion}</td>{s.steps.map((x) => <td key={x.pct} className="p-1">{x.winners.join(' / ')}</td>)}<td className="p-1">{s.stable ? tx('yes', 'ya') : tx('no', 'tidak')}</td></tr>)}</tbody>
          </table></div>
        </Section>

        <Section title={tx('Pros, cons and notes', 'Plus, minus, dan catatan')}>
          <div className="grid gap-3 sm:grid-cols-2">
            {opts.map((o) => <Field key={o.id} id={`dm-n-${o.id}`} label={o.name}><TextArea id={`dm-n-${o.id}`} rows={3} value={o.notes} onChange={(e) => setOpts((p) => p.map((x) => (x.id === o.id ? { ...x, notes: e.target.value } : x)))} /></Field>)}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyBtn value={toMarkdown(opts, crit)} label={tx('Copy Markdown', 'Salin Markdown')} />
            <Btn size="sm" onClick={() => dl('decision.md', toMarkdown(opts, crit), 'text/markdown')}>Markdown</Btn>
            <Btn size="sm" onClick={() => dl('decision.csv', toCsv(opts, crit), 'text/csv')}>CSV</Btn>
          </div>
        </Section>
      </Column>
    </Scroll>
  )
}
