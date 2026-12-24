'use client'

/** ROC Curve, PR & Confusion Matrix Lab: scores and true labels in, curves, AUC and threshold metrics out. */
import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, TextArea, Select, Seg, Btn, CopyBtn, Section, Notice, Chip, Stat } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { canvasToBlob, downloadBlob } from '@/lib/image/util'
import { parseTable, parseNum, fmtNum } from '@/lib/education/charts.ts'
import { toLabel, pairsFromTable, rocCurve, prCurve, metrics, confusionAt, bestThreshold, sampleScores, curveCsv, curveSvg } from '@/lib/education/roc.ts'

type Kind = 'good' | 'mediocre' | 'random' | 'imbalanced'
const KINDS: { v: Kind; label: string }[] = [{ v: 'good', label: 'Good model' }, { v: 'mediocre', label: 'Mediocre model' }, { v: 'random', label: 'Random guessing' }, { v: 'imbalanced', label: 'Imbalanced (6% positive)' }]
const nz = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const cnt = (s: string) => Math.max(0, Math.floor(Number(s) || 0))
const f4 = (v: number | null) => (v === null ? 'n/a' : fmtNum(v, 4))

export default function RocLab({ onOutput, initialState }: ToolProps) {
  const init = initialState ?? {}
  const [seed, setSeed] = useState(nz(init.seed, 3))
  const [text, setText] = useState(typeof init.text === 'string' ? init.text : sampleScores('mediocre', 200, 3))
  const [kind, setKind] = useState<Kind | null>(typeof init.text === 'string' ? null : 'mediocre')
  const [mode, setMode] = useState<'scores' | 'matrix'>(init.mode === 'matrix' ? 'matrix' : 'scores')
  const [sc, setSc] = useState<number | null>(null)
  const [lc, setLc] = useState<number | null>(null)
  const [thr, setThr] = useState<number | null>(typeof init.thr === 'number' ? init.thr : null)
  const [counts, setCounts] = useState({ tp: String(init.tp ?? 40), fp: String(init.fp ?? 10), fn: String(init.fn ?? 20), tn: String(init.tn ?? 30) })
  const [err, setErr] = useState('')

  const table = parseTable(text)
  const n = table.headers.length
  const distinct = (c: number) => new Set(table.rows.slice(0, 500).map((r) => r[c])).size
  const numLike = (c: number) => table.rows.slice(0, 500).filter((r) => parseNum(r[c]) !== null).length >= Math.min(5, table.rows.length) * 0.9
  const labLike = (c: number) => { const rs = table.rows.slice(0, 500); return rs.length > 0 && rs.filter((r) => toLabel(r[c]) !== null).length / rs.length >= 0.9 }
  const defScore = Math.max(0, [...Array(n).keys()].find((c) => numLike(c) && distinct(c) > 3) ?? 0)
  const effSc = sc !== null && sc < n ? sc : defScore
  const defLab = [...Array(n).keys()].reverse().find((c) => c !== effSc && labLike(c)) ?? Math.min(n - 1, effSc === 0 ? 1 : 0)
  const effLc = lc !== null && lc < n ? lc : defLab
  const pairs = n >= 2 ? pairsFromTable(table.rows, effSc, effLc) : { scores: [], labels: [] as (0 | 1)[], skipped: 0 }
  const P = pairs.labels.filter((l) => l === 1).length
  const N = pairs.labels.length - P
  const hasData = pairs.scores.length > 0
  let smin = Infinity, smax = -Infinity
  for (const s of pairs.scores) { if (s < smin) smin = s; if (s > smax) smax = s }
  if (!hasData) { smin = 0; smax = 1 }
  if (smax === smin) smax = smin + 1
  const roc = hasData ? rocCurve(pairs.scores, pairs.labels) : null
  const pr = hasData ? prCurve(pairs.scores, pairs.labels) : null
  const youden = hasData ? bestThreshold(pairs.scores, pairs.labels, 'youden') : null
  const bestF1 = hasData ? bestThreshold(pairs.scores, pairs.labels, 'f1') : null
  const effThr = thr !== null ? Math.min(smax, Math.max(smin, thr)) : youden?.thr ?? (smin + smax) / 2
  const m = mode === 'matrix' ? metrics(cnt(counts.tp), cnt(counts.fp), cnt(counts.fn), cnt(counts.tn)) : hasData ? confusionAt(pairs.scores, pairs.labels, effThr) : metrics(0, 0, 0, 0)
  const total = m.tp + m.fp + m.fn + m.tn
  const curvesOk = mode === 'scores' && hasData && P > 0 && N > 0

  const rocMark = curvesOk && m.fpr !== null && m.recall !== null ? { x: m.fpr, y: m.recall } : null
  const prMark = curvesOk && m.precision !== null && m.recall !== null ? { x: m.recall, y: m.precision } : null
  const rocSvg = curvesOk && roc ? curveSvg('roc', roc.fpr, roc.tpr, rocMark, `ROC curve, AUC = ${f4(roc.auc)}`, null) : ''
  const prSvg = curvesOk && pr ? curveSvg('pr', pr.recall, pr.precision, prMark, `Precision-recall, AP = ${f4(pr.ap)}`, pr.prevalence) : ''

  useEffect(() => {
    onOutput(
      { seed, mode, thr, tp: counts.tp, fp: counts.fp, fn: counts.fn, tn: counts.tn, ...(text.length <= 4000 ? { text } : {}) },
      { auc: roc?.auc ?? null, ap: pr?.ap ?? null, f1: m.f1, mcc: m.mcc },
    )
  }, [seed, mode, thr, counts, text, roc?.auc, pr?.ap, m.f1, m.mcc]) // eslint-disable-line react-hooks/exhaustive-deps

  const load = (t: string, k: Kind | null) => { setText(t); setKind(k); setSc(null); setLc(null); setThr(null); setErr('') }
  const sample = (k: Kind) => load(sampleScores(k, 300, seed), k)
  const onFile = async (files: File[]) => {
    const f = files[0]
    if (!f) return
    if (f.size > 30 * 1024 * 1024) { setErr('That file is over 30 MB. Trim it first.'); return }
    load(await f.text(), null)
  }
  const combinedSvg = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 920 460" width="920" height="460"><rect width="920" height="460" fill="#fff"/><g>${rocSvg}</g><g transform="translate(460 0)">${prSvg}</g></svg>`
  const savePng = async () => {
    const url = URL.createObjectURL(new Blob([combinedSvg()], { type: 'image/svg+xml' }))
    try {
      const img = new window.Image()
      await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('decode')); img.src = url })
      const c = document.createElement('canvas')
      c.width = 1840; c.height = 920
      c.getContext('2d')?.drawImage(img, 0, 0, 1840, 920)
      const b = await canvasToBlob(c, 'image/png')
      if (b) downloadBlob(b, 'roc-pr-curves.png')
    } catch { setErr('Could not draw the PNG in this browser.') } finally { URL.revokeObjectURL(url) }
  }

  const matrixCell = (label: string, name: string, v: number) => (
    <td className="border border-d-border p-3 text-center align-top">
      <p className="text-xs font-semibold text-d-muted">{label}</p>
      <p className="font-display text-2xl font-semibold tabular-nums">{v}</p>
      <p className="text-xs text-d-muted">{total ? ((v / total) * 100).toFixed(1) : '0.0'}% of {name}</p>
    </td>
  )
  const rows: { name: string; val: string; formula: string; work: string }[] = [
    { name: 'Accuracy', val: f4(m.accuracy), formula: '(TP + TN) / all', work: `(${m.tp} + ${m.tn}) / ${total}` },
    { name: 'Precision', val: f4(m.precision), formula: 'TP / (TP + FP)', work: `${m.tp} / (${m.tp} + ${m.fp})` },
    { name: 'Recall (sensitivity)', val: f4(m.recall), formula: 'TP / (TP + FN)', work: `${m.tp} / (${m.tp} + ${m.fn})` },
    { name: 'Specificity', val: f4(m.specificity), formula: 'TN / (TN + FP)', work: `${m.tn} / (${m.tn} + ${m.fp})` },
    { name: 'F1 score', val: f4(m.f1), formula: '2TP / (2TP + FP + FN)', work: `${2 * m.tp} / (${2 * m.tp} + ${m.fp} + ${m.fn})` },
    { name: 'MCC', val: f4(m.mcc), formula: '(TP x TN - FP x FN) / sqrt((TP+FP)(TP+FN)(TN+FP)(TN+FN))', work: `(${m.tp} x ${m.tn} - ${m.fp} x ${m.fn}) / sqrt(${m.tp + m.fp} x ${m.tp + m.fn} x ${m.tn + m.fp} x ${m.tn + m.fn})` },
    { name: 'Balanced accuracy', val: f4(m.balancedAccuracy), formula: '(recall + specificity) / 2', work: `(${f4(m.recall)} + ${f4(m.specificity)}) / 2` },
  ]
  const summaryText = [`TP ${m.tp}, FP ${m.fp}, FN ${m.fn}, TN ${m.tn}`, ...rows.map((r) => `${r.name}: ${r.val}`), ...(roc ? [`AUC: ${f4(roc.auc)}`, `Average precision: ${f4(pr?.ap ?? null)}`] : [])].join('\n')
  const aucWord = roc?.auc == null ? '' : roc.auc >= 0.9 ? 'excellent' : roc.auc >= 0.8 ? 'good' : roc.auc >= 0.7 ? 'fair' : roc.auc > 0.55 ? 'weak' : 'about as good as a coin flip'
  const bigText = text.length > 100_000
  const thrStep = Math.max((smax - smin) / 500, 1e-6)

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          Check how well a model&apos;s scores separate positives from negatives: ROC and precision-recall curves, exact AUC, and a confusion matrix you can slide along any threshold. It does not train models, and AUC here compares only the scores you give it.
        </p>
        <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex min-w-0 flex-col gap-3 lg:col-start-2 lg:row-start-1">
            {mode === 'scores' && !hasData && <Notice tone="error">No usable rows. Each row needs a score (a number) and a label (1/0, true/false, yes/no).</Notice>}
            {mode === 'scores' && hasData && (P === 0 || N === 0) && <Notice tone="error">All labels are the same ({P ? 'all positive' : 'all negative'}), so the curves are undefined. Include both classes.</Notice>}
            {mode === 'scores' && pairs.skipped > 0 && <Notice>{pairs.skipped} row(s) skipped because the score or label could not be read.</Notice>}
            {err && <Notice tone="error">{err}</Notice>}
            {mode === 'scores' && curvesOk && roc && pr && (
              <>
                <div className="grid grid-cols-2 gap-3 rounded-d border border-d-border bg-d-surface p-3 sm:grid-cols-4">
                  <Stat label="AUC (area under ROC)" value={f4(roc.auc)} note={aucWord} />
                  <Stat label="Average precision" value={f4(pr.ap)} note={`Baseline ${f4(pr.prevalence)}`} />
                  <Stat label="Positives" value={P} />
                  <Stat label="Negatives" value={N} />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-d border border-d-border bg-white p-1 [&>svg]:h-auto [&>svg]:w-full" role="img" aria-label={`ROC curve with AUC ${f4(roc.auc)}. The marker sits at false positive rate ${f4(m.fpr)}, true positive rate ${f4(m.recall)}.`} dangerouslySetInnerHTML={{ __html: rocSvg }} />
                  <div className="rounded-d border border-d-border bg-white p-1 [&>svg]:h-auto [&>svg]:w-full" role="img" aria-label={`Precision-recall curve with average precision ${f4(pr.ap)}. The marker sits at recall ${f4(m.recall)}, precision ${f4(m.precision)}.`} dangerouslySetInnerHTML={{ __html: prSvg }} />
                </div>
                <p className="text-xs text-d-muted">Dashed line: ROC = chance (AUC 0.5); PR = fraction of positives. Orange cross = current threshold. Tied scores count as half a win in AUC.</p>
              </>
            )}
            {mode === 'matrix' && <Notice>Matrix-only mode: type the four counts on the left. Curves need scores, so switch to Scores to see them.</Notice>}
            {(mode === 'matrix' || curvesOk) && (
              <div className="rounded-d border border-d-border bg-d-surface p-3">
                <h2 className="mb-2 font-display text-sm font-semibold">Confusion matrix{mode === 'scores' ? ` at threshold ${fmtNum(effThr, 5)} (positive when score is at least this)` : ''}</h2>
                <table className="w-full table-fixed border-collapse text-sm">
                  <caption className="sr-only">Confusion matrix of actual versus predicted class</caption>
                  <thead><tr><td className="w-24" /><th scope="col" className="border border-d-border bg-d-raised p-2 text-xs">Predicted positive</th><th scope="col" className="border border-d-border bg-d-raised p-2 text-xs">Predicted negative</th></tr></thead>
                  <tbody>
                    <tr><th scope="row" className="border border-d-border bg-d-raised p-2 text-xs">Actually positive</th>{matrixCell('TP (true positive)', 'all', m.tp)}{matrixCell('FN (missed)', 'all', m.fn)}</tr>
                    <tr><th scope="row" className="border border-d-border bg-d-raised p-2 text-xs">Actually negative</th>{matrixCell('FP (false alarm)', 'all', m.fp)}{matrixCell('TN (true negative)', 'all', m.tn)}</tr>
                  </tbody>
                </table>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
                  {rows.map((r) => <div key={r.name} className="flex justify-between gap-2 border-b border-d-border/60 py-1"><dt className="text-d-muted">{r.name}</dt><dd className="font-medium tabular-nums">{r.val}</dd></div>)}
                </dl>
                <details className="mt-2">
                  <summary className="cursor-pointer text-sm font-medium">Show working</summary>
                  <ul className="mt-1 space-y-1 text-xs text-d-muted">
                    {rows.map((r) => <li key={r.name}><span className="font-medium text-d-ink">{r.name}</span> = {r.formula} = {r.work} = {r.val}</li>)}
                    <li>An n/a means the bottom of the fraction is 0 (for example no predicted positives). MCC is shown as 0 in that case.</li>
                  </ul>
                </details>
                <div className="mt-3 flex flex-wrap gap-2">
                  <CopyBtn value={summaryText} label="Copy results" />
                  {curvesOk && roc && pr && (
                    <>
                      <Btn size="sm" onClick={() => downloadBlob(new Blob([curveCsv(roc, pr)], { type: 'text/csv' }), 'roc-curve-points.csv')}><Download className="h-3.5 w-3.5" aria-hidden />Curve points CSV</Btn>
                      <Btn size="sm" onClick={savePng}><Download className="h-3.5 w-3.5" aria-hidden />Curves PNG</Btn>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 flex min-w-0 flex-col gap-4 rounded-d border border-d-border bg-d-surface p-3 lg:col-start-1 lg:row-start-1 lg:mt-0">
            <Seg<'scores' | 'matrix'> label="Input mode" value={mode} onChange={setMode} options={[{ value: 'scores', label: 'Scores + labels' }, { value: 'matrix', label: 'Confusion matrix only' }]} />
            {mode === 'scores' ? (
              <>
                <Section title="Data">
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sample data">
                    {KINDS.map((k) => <Chip key={k.v} on={kind === k.v} onClick={() => sample(k.v)}>{k.label}</Chip>)}
                  </div>
                  <Field id="roc-seed" label="Sample seed" hint="Same seed, same sample.">
                    <TextInput id="roc-seed" type="number" value={seed} onChange={(e) => setSeed(Math.floor(Number(e.target.value)) || 0)} />
                  </Field>
                  {bigText ? (
                    <Notice>Large table loaded ({table.rows.length.toLocaleString()} rows). <button type="button" className="underline" onClick={() => load('', null)}>Clear it</button> to type again.</Notice>
                  ) : (
                    <TextArea mono rows={6} aria-label="Two columns: score, then true label" value={text} onChange={(e) => { setText(e.target.value); setKind(null); setThr(null) }} spellCheck={false} placeholder={'score,label\n0.91,1\n0.35,0'} />
                  )}
                  <FilePicker accept=".csv,.tsv,.txt,text/csv,text/plain" onFiles={onFile} label="Load a CSV file" hint="Drop, click, or paste (Ctrl+V)." className="min-h-14" />
                  {n > 2 && (
                    <div className="grid grid-cols-2 gap-2">
                      <Field id="roc-sc" label="Score column"><Select id="roc-sc" value={effSc} onChange={(e) => setSc(Number(e.target.value))}>{table.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}</Select></Field>
                      <Field id="roc-lc" label="Label column"><Select id="roc-lc" value={effLc} onChange={(e) => setLc(Number(e.target.value))}>{table.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}</Select></Field>
                    </div>
                  )}
                  <p className="text-xs text-d-muted">Labels: 1/0, true/false, yes/no. Higher score means more likely positive.</p>
                </Section>
                <Section title="Threshold">
                  <NumberSlider showLabel label="Classify as positive when score is at least" value={+effThr.toPrecision(6)} onChange={setThr} min={+smin.toPrecision(6)} max={+smax.toPrecision(6)} step={+thrStep.toPrecision(2)} />
                  <div className="flex flex-wrap gap-2">
                    <Btn size="sm" disabled={!youden} onClick={() => youden && setThr(youden.thr)}>Best Youden J{youden ? ` (${fmtNum(youden.thr, 4)})` : ''}</Btn>
                    <Btn size="sm" disabled={!bestF1} onClick={() => bestF1 && setThr(bestF1.thr)}>Best F1{bestF1 ? ` (${fmtNum(bestF1.thr, 4)})` : ''}</Btn>
                  </div>
                  <p className="text-xs text-d-muted">Youden J = recall + specificity - 1, the point furthest above the chance line.</p>
                </Section>
              </>
            ) : (
              <Section title="Counts">
                <div className="grid grid-cols-2 gap-2">
                  {(['tp', 'fp', 'fn', 'tn'] as const).map((k) => (
                    <Field key={k} id={`roc-${k}`} label={{ tp: 'TP (true positive)', fp: 'FP (false alarm)', fn: 'FN (missed)', tn: 'TN (true negative)' }[k]}>
                      <TextInput id={`roc-${k}`} type="number" min={0} step={1} value={counts[k]} onChange={(e) => setCounts({ ...counts, [k]: e.target.value })} />
                    </Field>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Examples">
                  <Chip on={false} onClick={() => setCounts({ tp: '40', fp: '10', fn: '20', tn: '30' })}>Textbook: 40 / 10 / 20 / 30</Chip>
                  <Chip on={false} onClick={() => setCounts({ tp: '5', fp: '95', fn: '5', tn: '895' })}>Rare disease test</Chip>
                </div>
              </Section>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
