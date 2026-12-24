'use client'

/** K-Means Clustering & PCA Explorer: cluster numeric columns, see the elbow, silhouette and a PCA scatter. */
import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, TextArea, Select, Seg, Btn, Switch, Section, Notice, Chip, Stat } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import PlotArea, { type PlotCtx } from '@/components/tools/education/shared/PlotArea'
import { downloadBlob } from '@/lib/image/util'
import { parseTable, toCsv, niceScale, fmtNum } from '@/lib/education/charts.ts'
import { numericColumns, extract, standardize, kmeans, elbow, silhouette, pca, generate } from '@/lib/education/kmeans.ts'

const COLORS = ['#0072B2', '#E69F00', '#009E73', '#CC79A7', '#56B4E9', '#D55E00', '#B8A600', '#444444', '#7B3294', '#1B9E77']
type Kind = 'blobs' | 'moons' | 'rings'

function genText(kind: Kind, n: number, seed: number) {
  const { headers, X } = generate(kind, n, seed)
  return [headers.join(','), ...X.map((r) => r.map((v) => v.toFixed(4)).join(','))].join('\n')
}

function drawMarker(ctx: CanvasRenderingContext2D, shape: number, x: number, y: number, r: number) {
  ctx.beginPath()
  switch (shape % 6) {
    case 0: ctx.arc(x, y, r, 0, Math.PI * 2); break
    case 1: ctx.rect(x - r, y - r, r * 2, r * 2); break
    case 2: ctx.moveTo(x, y - r - 1); ctx.lineTo(x + r + 1, y + r); ctx.lineTo(x - r - 1, y + r); ctx.closePath(); break
    case 3: ctx.moveTo(x, y - r - 1); ctx.lineTo(x + r + 1, y); ctx.lineTo(x, y + r + 1); ctx.lineTo(x - r - 1, y); ctx.closePath(); break
    case 4: ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r); break
    default: ctx.moveTo(x - r - 1, y); ctx.lineTo(x + r + 1, y); ctx.moveTo(x, y - r - 1); ctx.lineTo(x, y + r + 1)
  }
}
function MarkerIcon({ shape, color }: { shape: number; color: string }) {
  const d = [
    'M10 4a6 6 0 1 0 .01 0Z', 'M5 5h10v10H5Z', 'M10 4l6 12H4Z', 'M10 3l7 7-7 7-7-7Z', 'M5 5l10 10M15 5L5 15', 'M3 10h14M10 3v14',
  ][shape % 6]
  const line = shape % 6 >= 4
  return <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden><path d={d} fill={line ? 'none' : color} stroke={line ? color : 'currentColor'} strokeWidth={line ? 2.5 : 1} /></svg>
}

const nz = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)

export default function KMeansPca({ onOutput, initialState }: ToolProps) {
  const init = initialState ?? {}
  const [text, setText] = useState(typeof init.text === 'string' ? init.text : genText('blobs', 300, 7))
  const [kind, setKind] = useState<Kind | null>(typeof init.text === 'string' ? null : 'blobs')
  const [dataSeed, setDataSeed] = useState(nz(init.dataSeed, 7))
  const [sel, setSel] = useState<number[] | null>(Array.isArray(init.sel) ? (init.sel as unknown[]).filter((v): v is number => typeof v === 'number') : null)
  const [std, setStd] = useState(init.std !== false)
  const [k, setK] = useState(Math.min(10, Math.max(1, nz(init.k, 3))))
  const [iters, setIters] = useState(Math.min(300, Math.max(1, nz(init.iters, 100))))
  const [seed, setSeed] = useState(nz(init.seed, 1))
  const [mode, setMode] = useState<'pca' | 'features'>(init.mode === 'features' ? 'features' : 'pca')
  const [fx, setFx] = useState(nz(init.fx, 0))
  const [fy, setFy] = useState(nz(init.fy, 1))
  const [err, setErr] = useState('')

  const table = parseTable(text)
  const numCols = numericColumns(table.headers, table.rows)
  const feats = (sel ?? numCols).filter((c) => numCols.includes(c)).slice(0, 12)
  const ex = extract(table.rows, feats)
  const Xraw = ex.X
  const X = std ? standardize(Xraw) : Xraw
  const n = X.length
  const kk = Math.min(k, Math.max(1, n))
  const ready = feats.length >= 1 && n >= 2
  const km = ready ? kmeans(X, kk, { seed, maxIter: iters, restarts: n > 20000 ? 2 : 5 }) : null
  const sil = km && n >= 2 ? silhouette(X, km.labels) : null
  const el = ready ? elbow(X, 10, { seed }) : []
  const pc = ready ? pca(X) : null
  const ax = Math.min(Math.max(0, fx), Math.max(0, feats.length - 1)), ay = Math.min(Math.max(0, fy), Math.max(0, feats.length - 1))
  const useFeat = mode === 'features' && feats.length >= 2
  const pts: [number, number][] = !ready ? [] : useFeat ? Xraw.map((r) => [r[ax], r[ay]]) : pc ? pc.scores.map((s) => [s[0], s.length > 1 ? s[1] : 0]) : []
  const cent: [number, number][] = []
  if (km) {
    for (let c = 0; c < km.centroids.length; c++) {
      let sx = 0, sy = 0, cnt = 0
      for (let i = 0; i < pts.length; i++) if (km.labels[i] === c) { sx += pts[i][0]; sy += pts[i][1]; cnt++ }
      cent.push(cnt ? [sx / cnt, sy / cnt] : [0, 0])
    }
  }
  let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity
  for (const p of pts) { if (p[0] < bx0) bx0 = p[0]; if (p[0] > bx1) bx1 = p[0]; if (p[1] < by0) by0 = p[1]; if (p[1] > by1) by1 = p[1] }
  if (!Number.isFinite(bx0)) { bx0 = -1; bx1 = 1; by0 = -1; by1 = 1 }
  const padX = (bx1 - bx0 || 1) * 0.08, padY = (by1 - by0 || 1) * 0.08
  const initial = { x0: bx0 - padX, x1: bx1 + padX, y0: by0 - padY, y1: by1 + padY }
  const plotKey = `${text.length}|${feats.join(',')}|${std}|${useFeat ? `${ax}-${ay}` : 'pca'}`
  const axisNames = useFeat ? [table.headers[feats[ax]], table.headers[feats[ay]]] : ['PC1', 'PC2']

  useEffect(() => {
    onOutput(
      { std, k, iters, seed, mode, fx: ax, fy: ay, dataSeed, sel: feats, ...(text.length <= 4000 ? { text } : {}) },
      { inertia: km?.inertia ?? null, silhouette: sil, n },
    )
  }, [std, k, iters, seed, mode, ax, ay, dataSeed, feats.join(','), text, km?.inertia, sil, n]) // eslint-disable-line react-hooks/exhaustive-deps

  const load = (t: string, k0: Kind | null, kSet?: number) => { setText(t); setKind(k0); setSel(null); setErr(''); if (kSet) setK(kSet) }
  const sample = (kd: Kind) => load(genText(kd, 300, dataSeed), kd, kd === 'blobs' ? 3 : 2)
  const onFile = async (files: File[]) => {
    const f = files[0]
    if (!f) return
    if (f.size > 40 * 1024 * 1024) { setErr('That file is over 40 MB. Trim it first.'); return }
    load(await f.text(), null)
  }
  const toggle = (c: number) => setSel(feats.includes(c) ? feats.filter((v) => v !== c) : [...feats, c].sort((a, b) => a - b))

  const exportCsv = () => {
    if (!km) return
    const lab = new Map<number, number>()
    ex.kept.forEach((src, i) => lab.set(src, km.labels[i] + 1))
    downloadBlob(new Blob([toCsv([...table.headers, 'cluster'], table.rows.map((r, i) => [...r, lab.get(i) ?? '']))], { type: 'text/csv' }), 'kmeans-clusters.csv')
  }

  const draw = (p: PlotCtx) => {
    if (!km) return
    const { ctx } = p
    const r = pts.length > 5000 ? 2 : pts.length > 1000 ? 3 : 4
    ctx.lineWidth = 1.5
    for (let c = 0; c < kk; c++) {
      ctx.fillStyle = COLORS[c % COLORS.length]; ctx.strokeStyle = COLORS[c % COLORS.length]
      const shape = c % 6
      const line = shape >= 4
      for (let i = 0; i < pts.length; i++) {
        if (km.labels[i] !== c) continue
        const x = p.px(pts[i][0]), y = p.py(pts[i][1])
        if (x < -10 || y < -10 || x > p.w + 10 || y > p.h + 10) continue
        drawMarker(ctx, shape, x, y, r)
        if (line) ctx.stroke(); else ctx.fill()
      }
    }
    cent.forEach((cc, c) => {
      const x = p.px(cc[0]), y = p.py(cc[1])
      ctx.lineWidth = 6; ctx.strokeStyle = '#fff'; drawMarker(ctx, 4, x, y, 9); ctx.stroke()
      ctx.lineWidth = 3; ctx.strokeStyle = '#000'; drawMarker(ctx, 4, x, y, 9); ctx.stroke()
      ctx.font = '700 12px ui-sans-serif, system-ui, sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.fillStyle = '#000'
      ctx.strokeText(String(c + 1), x + 11, y - 8); ctx.fillText(String(c + 1), x + 11, y - 8)
    })
  }

  // elbow chart geometry
  const EW = 340, EH = 190, EL = 52, ET = 14, EB = 34, ER = 12
  const ens = el.length ? niceScale(0, Math.max(...el.map((e) => e.inertia)), 4) : { lo: 0, hi: 1, ticks: [0, 1] }
  const ex0 = (kv: number) => EL + ((kv - 1) / 9) * (EW - EL - ER)
  const ey0 = (v: number) => ET + (1 - (v - ens.lo) / (ens.hi - ens.lo || 1)) * (EH - ET - EB)
  const silWord = sil === null ? 'needs k of at least 2' : sil > 0.7 ? 'strong structure' : sil > 0.5 ? 'reasonable structure' : sil > 0.25 ? 'weak structure' : 'little or no structure'
  const bigText = text.length > 100_000

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          Group rows of numbers into k clusters with K-Means, judge k with the elbow chart and silhouette score, and view the data in two PCA dimensions. K-Means finds round, similar-sized clumps; it does not find curved shapes or decide k for you.
        </p>
        <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex min-w-0 flex-col gap-3 lg:col-start-2 lg:row-start-1">
            {!ready && <Notice tone="error">Need at least 1 numeric column and 2 complete rows. Paste a CSV with a header, or try a sample.</Notice>}
            {ex.dropped > 0 && ready && <Notice>{ex.dropped} row(s) with a missing or non-numeric value in the chosen columns were left out.</Notice>}
            {ready && km && (
              <>
                <div className="grid grid-cols-2 gap-3 rounded-d border border-d-border bg-d-surface p-3 sm:grid-cols-4">
                  <Stat label="Rows clustered" value={n.toLocaleString()} />
                  <Stat label="Inertia (within-cluster sum of squares)" value={fmtNum(km.inertia, 5)} />
                  <Stat label="Silhouette" value={sil === null ? 'n/a' : fmtNum(sil, 3)} note={silWord} />
                  <Stat label="Iterations" value={km.iterations} />
                </div>
                <div className="rounded-d border border-d-border bg-d-surface p-3">
                  <p className="mb-2 text-sm font-medium">{useFeat ? `Two features: ${axisNames[0]} vs ${axisNames[1]}` : 'PCA projection: first two principal components'}</p>
                  <PlotArea key={plotKey} initial={initial} draw={draw} height={400} deps={[km, pts, kk]}
                    ariaLabel={`Scatter of ${n} points in ${kk} clusters on ${axisNames.join(' and ')}. Clusters use different colours and marker shapes. Centroids are black crosses.`} />
                  <p className="mt-1 text-xs text-d-muted">X axis: {axisNames[0]}. Y axis: {axisNames[1]}. Black crosses with numbers are cluster centres.{pts.length > 5000 ? ' Small markers because there are many points.' : ''}</p>
                  {kind && kind !== 'blobs' && <Notice className="mt-2">K-Means draws straight boundaries between round clumps, so it cuts {kind} in the wrong place. Compare with how your eye groups them.</Notice>}
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-d border border-d-border bg-d-surface p-3">
                    <p className="mb-1 text-sm font-medium">Elbow: inertia for k = 1 to 10</p>
                    <svg viewBox={`0 0 ${EW} ${EH}`} className="w-full" role="img" aria-label={`Elbow chart. Inertia by k: ${el.map((e) => `${e.k}: ${fmtNum(e.inertia, 3)}`).join(', ')}. Chosen k is ${kk}.`}>
                      {ens.ticks.map((t) => (
                        <g key={t}><line x1={EL} x2={EW - ER} y1={ey0(t)} y2={ey0(t)} stroke="currentColor" strokeOpacity="0.15" /><text x={EL - 6} y={ey0(t) + 4} textAnchor="end" fontSize="10" fill="currentColor" fillOpacity="0.75">{fmtNum(t, 3)}</text></g>
                      ))}
                      {el.map((e) => <text key={e.k} x={ex0(e.k)} y={EH - EB + 16} textAnchor="middle" fontSize="10" fill="currentColor" fillOpacity="0.75">{e.k}</text>)}
                      <text x={(EL + EW - ER) / 2} y={EH - 4} textAnchor="middle" fontSize="11" fill="currentColor" fillOpacity="0.75">k (number of clusters)</text>
                      <polyline fill="none" stroke="#0072B2" strokeWidth="2.5" points={el.map((e) => `${ex0(e.k)},${ey0(e.inertia)}`).join(' ')} />
                      {el.map((e) => <circle key={e.k} cx={ex0(e.k)} cy={ey0(e.inertia)} r={e.k === kk ? 6 : 3.5} fill={e.k === kk ? '#D55E00' : '#0072B2'} stroke="#fff" strokeWidth="1.5" />)}
                    </svg>
                    <p className="text-xs text-d-muted">Look for the bend where adding clusters stops helping much. Orange dot = your k.</p>
                  </div>
                  <div className="rounded-d border border-d-border bg-d-surface p-3">
                    <p className="mb-1 text-sm font-medium">Clusters</p>
                    <table className="w-full text-left text-xs">
                      <thead><tr><th scope="col" className="py-1 pr-2">Marker</th><th scope="col" className="pr-2">Size</th><th scope="col" className="pr-2">Share</th><th scope="col">Centre ({std ? 'z-scores' : 'original units'})</th></tr></thead>
                      <tbody>
                        {km.centroids.map((c, i) => (
                          <tr key={i} className="border-t border-d-border/60">
                            <td className="py-1 pr-2"><span className="inline-flex items-center gap-1"><MarkerIcon shape={i} color={COLORS[i % COLORS.length]} />{i + 1}</span></td>
                            <td className="pr-2 tabular-nums">{km.sizes[i]}</td>
                            <td className="pr-2 tabular-nums">{((km.sizes[i] / n) * 100).toFixed(1)}%</td>
                            <td className="font-mono">{c.map((v) => fmtNum(v, 3)).join(', ')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="mt-1 text-xs text-d-muted">Centre order: {feats.map((f) => table.headers[f]).join(', ')}.</p>
                  </div>
                </div>
                {pc && feats.length >= 2 && (
                  <div className="rounded-d border border-d-border bg-d-surface p-3">
                    <p className="mb-2 text-sm font-medium">PCA: explained variance and loadings</p>
                    <div className="flex flex-col gap-1.5">
                      {pc.ratio.slice(0, 6).map((r, i) => (
                        <div key={i} className="flex items-center gap-2 text-xs">
                          <span className="w-9 shrink-0 font-medium">PC{i + 1}</span>
                          <div className="h-3 flex-1 rounded-sm bg-d-border/50" role="img" aria-label={`PC${i + 1} explains ${(r * 100).toFixed(1)} percent of the variance`}><div className="h-3 rounded-sm bg-d-accent" style={{ width: `${Math.max(0.5, r * 100)}%` }} /></div>
                          <span className="w-14 shrink-0 text-right tabular-nums">{(r * 100).toFixed(1)}%</span>
                        </div>
                      ))}
                    </div>
                    <p className="mt-1 text-xs text-d-muted">PC1 + PC2 keep {((pc.ratio[0] + (pc.ratio[1] ?? 0)) * 100).toFixed(1)}% of the spread. {std ? 'Features were standardised first.' : 'Features were not standardised, so big-valued columns dominate.'}</p>
                    <div className="mt-2 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead><tr><th scope="col" className="py-1 pr-3">Feature</th>{pc.components.slice(0, 3).map((_, i) => <th key={i} scope="col" className="pr-3 text-right">PC{i + 1} loading</th>)}</tr></thead>
                        <tbody>
                          {feats.map((f, j) => (
                            <tr key={f} className="border-t border-d-border/60"><th scope="row" className="py-1 pr-3 font-medium">{table.headers[f]}</th>{pc.components.slice(0, 3).map((c, i) => <td key={i} className="pr-3 text-right tabular-nums">{c[j].toFixed(3)}</td>)}</tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <Btn size="sm" onClick={exportCsv}><Download className="h-3.5 w-3.5" aria-hidden />CSV with cluster labels</Btn>
                </div>
              </>
            )}
          </div>

          <div className="mt-4 flex min-w-0 flex-col gap-4 rounded-d border border-d-border bg-d-surface p-3 lg:col-start-1 lg:row-start-1 lg:mt-0">
            <Section title="Data">
              <div className="flex flex-wrap items-end gap-1.5" role="group" aria-label="Sample data">
                <Chip on={kind === 'blobs'} onClick={() => sample('blobs')}>3 blobs</Chip>
                <Chip on={kind === 'moons'} onClick={() => sample('moons')}>Two moons</Chip>
                <Chip on={kind === 'rings'} onClick={() => sample('rings')}>Rings</Chip>
              </div>
              <Field id="km-dseed" label="Sample data seed" hint="Same seed, same sample.">
                <TextInput id="km-dseed" type="number" value={dataSeed} onChange={(e) => setDataSeed(Math.floor(Number(e.target.value)) || 0)} />
              </Field>
              {bigText ? (
                <Notice>Large table loaded ({table.rows.length.toLocaleString()} rows). <button type="button" className="underline" onClick={() => load('', null)}>Clear it</button> to type again.</Notice>
              ) : (
                <TextArea mono rows={5} aria-label="Numeric CSV data with a header row" value={text} onChange={(e) => { setText(e.target.value); setKind(null) }} spellCheck={false} placeholder={'height,weight\n170,65\n182,80'} />
              )}
              <FilePicker accept=".csv,.tsv,.txt,text/csv,text/plain" onFiles={onFile} label="Load a CSV file" hint="Drop, click, or paste (Ctrl+V)." className="min-h-14" />
              {err && <Notice tone="error">{err}</Notice>}
              {table.truncated && <Notice>Only the first 200,000 rows are used.</Notice>}
            </Section>

            <Section title="Features">
              {numCols.length === 0 ? <p className="text-xs text-d-muted">No numeric columns found yet.</p> : (
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Feature columns to cluster">
                  {numCols.map((c) => <Chip key={c} on={feats.includes(c)} onClick={() => toggle(c)}>{table.headers[c]}</Chip>)}
                </div>
              )}
              {numCols.length > 12 && <p className="text-xs text-d-muted">Up to 12 features are used.</p>}
              <Switch checked={std} onChange={setStd} label="Standardise (mean 0, spread 1)" />
              <p className="text-xs text-d-muted">Turn this on when columns use different units, such as cm and kg.</p>
            </Section>

            <Section title="K-Means">
              <NumberSlider showLabel label="k (clusters)" value={k} onChange={(v) => setK(Math.round(v))} min={1} max={10} />
              <NumberSlider showLabel label="Max iterations" value={iters} onChange={(v) => setIters(Math.round(v))} min={1} max={300} />
              <Field id="km-seed" label="Seed (K-Means++ start)" hint="Same seed, same clusters. Best of 5 starts.">
                <TextInput id="km-seed" type="number" value={seed} onChange={(e) => setSeed(Math.floor(Number(e.target.value)) || 0)} />
              </Field>
            </Section>

            <Section title="Scatter view">
              <Seg<'pca' | 'features'> label="Scatter view" value={mode} onChange={setMode} options={[{ value: 'pca', label: 'PCA' }, { value: 'features', label: 'Two features' }]} />
              {mode === 'features' && feats.length >= 2 && (
                <div className="grid grid-cols-2 gap-2">
                  <Field id="km-fx" label="X feature"><Select id="km-fx" value={ax} onChange={(e) => setFx(Number(e.target.value))}>{feats.map((f, i) => <option key={f} value={i}>{table.headers[f]}</option>)}</Select></Field>
                  <Field id="km-fy" label="Y feature"><Select id="km-fy" value={ay} onChange={(e) => setFy(Number(e.target.value))}>{feats.map((f, i) => <option key={f} value={i}>{table.headers[f]}</option>)}</Select></Field>
                </div>
              )}
              {mode === 'features' && feats.length < 2 && <p className="text-xs text-d-muted">Pick two or more features to compare them directly.</p>}
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
