'use client'

import { useEffect, useState } from 'react'
import { Play } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Btn, Chip, Column, CopyBtn, Field, Notice, Scroll, Section, Seg, Select, Stat, TextInput } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import * as M from '@/lib/education/markov'

type Tab = 'analysis' | 'time' | 'sim'

interface Model { names: string[]; cells: string[][]; start: string[] }

const fmtN = (v: number) => (Math.abs(v) < 1e-12 ? '0' : String(+v.toPrecision(6)))
const pct = (v: number) => `${(v * 100).toFixed(2)}%`
const DASH = ['', '7 4', '2 3', '9 3 2 3', '5 2 1 2', '12 4', '1 3', '3 6']

function fromPreset(p: M.Preset): Model {
  return { names: p.names.slice(), cells: p.P.map((r) => r.map(fmtN)), start: p.start.map(fmtN) }
}

function parseCell(s: string): number {
  const t = s.trim()
  const f = /^(\d*\.?\d+)\s*\/\s*(\d*\.?\d+)$/.exec(t)
  if (f) return Number(f[2]) === 0 ? NaN : Number(f[1]) / Number(f[2])
  if (t === '') return NaN
  return Number(t)
}

function restore(s?: Record<string, unknown>): Model {
  const base = fromPreset(M.PRESETS[0])
  try {
    const names = s?.names as unknown
    const cells = s?.cells as unknown
    const start = s?.start as unknown
    if (!Array.isArray(names) || !Array.isArray(cells) || !Array.isArray(start)) return base
    const n = names.length
    if (n < 2 || n > 8 || cells.length !== n || start.length !== n) return base
    if (!cells.every((r) => Array.isArray(r) && r.length === n)) return base
    return { names: names.map((x) => String(x).slice(0, 12)), cells: cells.map((r: unknown[]) => r.map((x) => String(x).slice(0, 12))), start: start.map((x) => String(x).slice(0, 12)) }
  } catch { return base }
}

export default function MarkovLab({ onOutput, initialState }: ToolProps) {
  const [m, setM] = useState<Model>(() => restore(initialState))
  const [tab, setTab] = useState<Tab>('analysis')
  const [target, setTarget] = useState(() => { const t = Number(initialState?.target); return Number.isInteger(t) && t >= 0 && t < 8 ? t : 1 })
  const [nSteps, setNSteps] = useState(() => { const t = Number(initialState?.nSteps); return t >= 0 && t <= 60 ? Math.round(t) : 10 })
  const [seed, setSeed] = useState(() => { const t = Number(initialState?.seed); return Number.isFinite(t) ? Math.abs(Math.round(t)) : 42 })
  const [simSteps, setSimSteps] = useState(() => { const t = Number(initialState?.simSteps); return [1000, 10000, 100000, 1000000].includes(t) ? t : 100000 })
  const [simStart, setSimStart] = useState(0)
  const [simRes, setSimRes] = useState<{ key: string; counts: number[]; path: number[]; total: number; last: number } | null>(null)

  const n = m.names.length
  const P = m.cells.map((r) => r.map(parseCell))
  const badNum = P.some((r) => r.some((v) => !Number.isFinite(v)))
  const rowErr = badNum ? [] : M.validateRows(P)
  const valid = !badNum && rowErr.every((e) => !e)
  const tgt = Math.min(target, n - 1)
  const start0 = m.start.map(parseCell)
  const startOk = start0.every((v) => Number.isFinite(v) && v >= 0) && start0.reduce((a, b) => a + b, 0) > 0
  const startSum = startOk ? start0.reduce((a, b) => a + b, 0) : 1
  const pi0 = startOk ? start0.map((v) => v / startSum) : start0.map((_, i) => (i === 0 ? 1 : 0))

  useEffect(() => {
    onOutput({ names: m.names, cells: m.cells, start: m.start, target, nSteps, seed, simSteps }, { states: n })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m, target, nSteps, seed, simSteps])

  const setCell = (i: number, j: number, v: string) => setM((p) => ({ ...p, cells: p.cells.map((r, a) => (a === i ? r.map((c, b) => (b === j ? v : c)) : r)) }))
  const resize = (k: number) => setM((p) => {
    const names = Array.from({ length: k }, (_, i) => p.names[i] ?? `S${i + 1}`)
    const cells = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => p.cells[i]?.[j] ?? (i === j ? '1' : '0')))
    const start = Array.from({ length: k }, (_, i) => p.start[i] ?? '0')
    return { names, cells, start }
  })
  const load = (p: M.Preset) => { setM(fromPreset(p)); setTarget(Math.min(1, p.names.length - 1)); setSimRes(null) }

  const key = JSON.stringify([P, pi0, simSteps, seed, simStart])
  const runSim = () => {
    if (!valid) return
    const s = M.simulate(P, Math.min(simStart, n - 1), simSteps, seed)
    setSimRes({ key, counts: s.counts, path: s.path, total: simSteps + 1, last: s.last })
  }

  const cl = valid ? M.classify(P) : null
  const st = valid ? M.stationary(P, pi0) : null
  const hit = valid ? M.hittingTimes(P, tgt) : null
  const ab = valid ? M.absorption(P) : null

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-1">
          <p className="text-sm">Edit a Markov chain (a transition matrix) and see its long-run behaviour, how it evolves step by step, and a seeded simulation.</p>
          <p className="text-sm text-d-muted">Does not do: continuous-time chains, infinite state spaces, or hidden Markov models. Up to 8 states, probabilities typed as decimals or fractions like 1/3.</p>
        </header>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Examples">
          {M.PRESETS.map((p) => <Chip key={p.id} on={false} title={p.note} onClick={() => load(p)}>{p.label}</Chip>)}
        </div>

        <div className="lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4 max-lg:mb-6">
            <Section title="Transition matrix">
              <NumberSlider showLabel label="Number of states" value={n} onChange={(v) => resize(Math.max(2, Math.min(8, Math.round(v))))} min={2} max={8} />
              <p className="text-xs text-d-muted">Row = from, column = to. Each row must add up to 1.</p>
              <div className="overflow-x-auto">
                <table className="border-separate border-spacing-1 text-sm">
                  <thead>
                    <tr><th className="w-20" />{m.names.map((nm, j) => <th key={j} scope="col" className="max-w-16 truncate px-1 text-center text-xs font-medium text-d-muted">{nm || `S${j + 1}`}</th>)}<th className="px-1 text-xs font-medium text-d-muted">Sum</th></tr>
                  </thead>
                  <tbody>
                    {m.cells.map((row, i) => {
                      const sum = row.map(parseCell).reduce((a, b) => a + b, 0)
                      const bad = !!rowErr[i] || badNum
                      return (
                        <tr key={i}>
                          <th scope="row" className="pr-1">
                            <TextInput aria-label={`Name of state ${i + 1}`} className="h-9 px-1.5 text-xs" value={m.names[i]} maxLength={12}
                              onChange={(e) => setM((p) => ({ ...p, names: p.names.map((x, k) => (k === i ? e.target.value : x)) }))} />
                          </th>
                          {row.map((c, j) => (
                            <td key={j}>
                              <TextInput aria-label={`Probability from ${m.names[i] || i + 1} to ${m.names[j] || j + 1}`} inputMode="decimal" mono
                                className="h-11 w-14 px-1 text-center text-xs sm:h-9" value={c} onChange={(e) => setCell(i, j, e.target.value)} />
                            </td>
                          ))}
                          <td className={`px-1 text-center font-mono text-xs ${bad ? 'font-semibold text-red-700 dark:text-red-300' : 'text-d-muted'}`}>{Number.isFinite(sum) ? fmtN(sum) : '?'}{bad ? ' !' : ''}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {badNum && <Notice tone="error">Some cells are not numbers. Use decimals (0.25) or fractions (1/4).</Notice>}
              {!badNum && rowErr.some(Boolean) && (
                <Notice tone="error">
                  {rowErr.map((e, i) => e && <span key={i} className="block">Row {m.names[i] || i + 1} {e}.</span>)}
                </Notice>
              )}
              <Btn size="sm" disabled={badNum} onClick={() => setM((p) => ({ ...p, cells: M.normaliseRows(p.cells.map((r) => r.map(parseCell))).map((r) => r.map(fmtN)) }))}>Normalise rows</Btn>
            </Section>

            <Section title="Start distribution">
              <div className="flex flex-wrap gap-2">
                {m.start.map((v, i) => (
                  <Field key={i} id={`mk-s${i}`} label={m.names[i] || `S${i + 1}`} className="w-16">
                    <TextInput id={`mk-s${i}`} inputMode="decimal" mono className="h-11 px-1 text-center text-xs sm:h-9" value={v}
                      onChange={(e) => setM((p) => ({ ...p, start: p.start.map((x, k) => (k === i ? e.target.value : x)) }))} />
                  </Field>
                ))}
              </div>
              {!startOk ? <Notice tone="error">Start values must be 0 or more and not all zero. Using the first state for now.</Notice>
                : Math.abs(startSum - 1) > 1e-9 && <p className="text-xs text-d-muted">These add to {fmtN(startSum)}; they are scaled to add to 1.</p>}
            </Section>
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <Seg<Tab> label="View" value={tab} onChange={setTab} options={[{ value: 'analysis', label: 'Analysis' }, { value: 'time', label: 'Over time' }, { value: 'sim', label: 'Simulation' }]} />
            {!valid && <Notice tone="error">Fix the matrix first: every row needs probabilities of 0 or more that add up to 1. The Normalise rows button rescales each row.</Notice>}

            {valid && cl && st && hit && tab === 'analysis' && (
              <div className="flex flex-col gap-4">
                <Diagram names={m.names} P={P} absorbing={cl.absorbing} />
                <div className="grid grid-cols-2 gap-4 rounded-d border border-d-border bg-d-raised p-4 sm:grid-cols-4">
                  <Stat label="Irreducible" value={cl.irreducible ? 'Yes' : 'No'} note={cl.irreducible ? 'every state reaches every other' : `${cl.classes.length} communicating classes`} />
                  <Stat label="Period" value={cl.irreducible ? (cl.period[0] === 1 ? '1 (aperiodic)' : String(cl.period[0])) : 'per class'} />
                  <Stat label="Absorbing states" value={cl.absorbing.length ? cl.absorbing.map((i) => m.names[i] || i + 1).join(', ') : 'none'} />
                  <Stat label="Recurrent states" value={cl.recurrent.filter(Boolean).length} note={`of ${n}`} />
                </div>

                <div className="flex flex-col gap-2 rounded-d border border-d-border bg-d-raised p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-sm font-semibold">Stationary distribution (pi P = pi)</h2>
                    <CopyBtn value={m.names.map((nm, i) => `${nm || i + 1}\t${st.pi[i]}`).join('\n')} label="Copy" />
                  </div>
                  <Bars names={m.names} values={st.pi} />
                  <p className="text-xs text-d-muted">{st.method === 'exact' ? 'Solved exactly from the linear system.' : 'Found by averaging many steps.'} {st.note}</p>
                </div>

                <div className="flex flex-col gap-2 rounded-d border border-d-border bg-d-raised p-4">
                  <h2 className="font-display text-sm font-semibold">Classes</h2>
                  <ul className="flex flex-col gap-1 text-sm">
                    {cl.classes.map((c, k) => (
                      <li key={k}>{`{${c.map((i) => m.names[i] || i + 1).join(', ')}}`}: {cl.closed[k] ? 'closed (recurrent)' : 'open (transient, the chain can leave and never return)'}{cl.closed[k] ? `, period ${cl.period[k] || 1}` : ''}</li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-col gap-2 rounded-d border border-d-border bg-d-raised p-4">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <h2 className="font-display text-sm font-semibold">Expected steps to reach a target</h2>
                    <Field id="mk-tgt" label="Target state" className="w-36">
                      <Select id="mk-tgt" value={tgt} onChange={(e) => setTarget(Number(e.target.value))}>{m.names.map((nm, i) => <option key={i} value={i}>{nm || `S${i + 1}`}</option>)}</Select>
                    </Field>
                  </div>
                  <dl className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
                    {hit.map((h, i) => (
                      <div key={i} className="flex gap-3 border-b border-d-border/70 py-1.5 text-sm"><dt className="w-28 shrink-0 text-d-muted">From {m.names[i] || i + 1}</dt><dd className="font-mono text-[13px]">{i === tgt ? '0 (already there)' : Number.isFinite(h) ? `${fmtN(h)} steps` : 'never certain to arrive'}</dd></div>
                    ))}
                  </dl>
                </div>

                {ab && (
                  <div className="flex flex-col gap-2 rounded-d border border-d-border bg-d-raised p-4">
                    <h2 className="font-display text-sm font-semibold">Absorption</h2>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm tabular-nums">
                        <thead className="text-left text-xs text-d-muted"><tr><th scope="col" className="py-1 pr-3 font-medium">Start in</th>{ab.absorbing.map((a) => <th key={a} scope="col" className="px-2 font-medium">P(end in {m.names[a] || a + 1})</th>)}<th scope="col" className="px-2 font-medium">Expected steps</th></tr></thead>
                        <tbody>{ab.transient.map((t, r) => (
                          <tr key={t} className="border-t border-d-border/70"><th scope="row" className="py-1 pr-3 text-left font-medium">{m.names[t] || t + 1}</th>{ab.B[r].map((v, c) => <td key={c} className="px-2 font-mono text-[13px]">{fmtN(v)}</td>)}<td className="px-2 font-mono text-[13px]">{fmtN(ab.steps[r])}</td></tr>
                        ))}</tbody>
                      </table>
                    </div>
                    <details className="text-sm"><summary className="cursor-pointer font-medium">Show working</summary>
                      <p className="mt-2 text-d-muted">Split the matrix into Q (transient to transient) and R (transient to absorbing). Fundamental matrix N = (I - Q)^-1 counts expected visits to each transient state. Absorption probabilities are B = N R, expected steps are N times a column of ones.</p>
                    </details>
                  </div>
                )}
              </div>
            )}

            {valid && tab === 'time' && (
              <TimeView names={m.names} P={P} pi0={pi0} n={nSteps} setN={setNSteps} pi={st ? st.pi : []} unique={!!st?.unique} />
            )}

            {valid && tab === 'sim' && (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-2 gap-3 rounded-d border border-d-border bg-d-raised p-4 sm:grid-cols-4">
                  <Field id="mk-ss" label="Steps"><Select id="mk-ss" value={simSteps} onChange={(e) => setSimSteps(Number(e.target.value))}>{[1000, 10000, 100000, 1000000].map((v) => <option key={v} value={v}>{v.toLocaleString()}</option>)}</Select></Field>
                  <Field id="mk-seed" label="Seed"><TextInput id="mk-seed" mono inputMode="numeric" value={seed} onChange={(e) => setSeed(Math.abs(Math.round(Number(e.target.value))) || 0)} /></Field>
                  <Field id="mk-st" label="Start in"><Select id="mk-st" value={Math.min(simStart, n - 1)} onChange={(e) => setSimStart(Number(e.target.value))}>{m.names.map((nm, i) => <option key={i} value={i}>{nm || `S${i + 1}`}</option>)}</Select></Field>
                  <div className="flex items-end"><Btn variant="primary" className="w-full" onClick={runSim}><Play className="h-4 w-4" aria-hidden />Run simulation</Btn></div>
                </div>
                {!simRes && <Notice>Press Run simulation. The same seed always gives the same walk.</Notice>}
                {simRes && simRes.key !== key && <Notice>The matrix or settings changed since this run. Press Run simulation again.</Notice>}
                {simRes && (
                  <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-raised p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-sm font-semibold">Visit frequency after {simRes.total - 1} steps</h2>
                      <CopyBtn label="Copy" value={m.names.map((nm, i) => `${nm || i + 1}\t${simRes.counts[i] / simRes.total}`).join('\n')} />
                    </div>
                    <Bars names={m.names} values={simRes.counts.map((c) => c / simRes.total)} compare={st?.unique ? st.pi : undefined} />
                    {st?.unique && <p className="text-xs text-d-muted">Bars = simulated share of time in each state. The vertical tick marks the stationary value. Largest gap: {pct(Math.max(...simRes.counts.map((c, i) => Math.abs(c / simRes.total - st.pi[i]))))}. It shrinks roughly like 1/sqrt(steps).</p>}
                    {!st?.unique && <p className="text-xs text-d-muted">This chain has no single stationary distribution, so the long-run share depends on the start and on chance.</p>}
                    <p className="break-words font-mono text-xs text-d-muted">First steps: {simRes.path.map((s) => m.names[s] || s + 1).join(' > ')}{simRes.total > 60 ? ' ...' : ''}</p>
                    <p className="text-xs text-d-muted">Ended in {m.names[simRes.last] || simRes.last + 1}.</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}

/** Horizontal bars with numbers (and an optional comparison tick). */
function Bars({ names, values, compare }: { names: string[]; values: number[]; compare?: number[] }) {
  return (
    <ul className="flex flex-col gap-1.5" aria-label="Probabilities">
      {values.map((v, i) => (
        <li key={i} className="flex items-center gap-3 text-sm">
          <span className="w-20 shrink-0 truncate text-d-muted">{names[i] || `S${i + 1}`}</span>
          <div className="relative h-4 flex-1 rounded-sm bg-d-border/40">
            <div className="h-full rounded-sm bg-d-accent" style={{ width: `${Math.max(0, Math.min(1, v)) * 100}%` }} />
            {compare && <div className="absolute top-[-3px] h-[22px] w-[3px] bg-d-ink" style={{ left: `calc(${Math.max(0, Math.min(1, compare[i])) * 100}% - 1px)` }} />}
          </div>
          <span className="w-28 shrink-0 text-right font-mono text-xs tabular-nums">{fmtN(v)} ({pct(v)})</span>
        </li>
      ))}
    </ul>
  )
}

function TimeView({ names, P, pi0, n, setN, pi, unique }: { names: string[]; P: number[][]; pi0: number[]; n: number; setN: (v: number) => void; pi: number[]; unique: boolean }) {
  const dist = M.nStep(pi0, P, 60)
  const W = 560, H = 260, L = 40, R = 16, T = 12, B = 30
  const x = (k: number) => L + (k / 60) * (W - L - R)
  const y = (v: number) => T + (1 - v) * (H - T - B)
  const csv = ['n,' + names.join(','), ...dist.map((d, k) => `${k},${d.join(',')}`)].join('\n')
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-raised p-4">
        <NumberSlider showLabel label="Step number n" value={n} onChange={(v) => setN(Math.max(0, Math.min(60, Math.round(v))))} min={0} max={60} />
        <h2 className="font-display text-sm font-semibold">Distribution after {n} step{n === 1 ? '' : 's'}</h2>
        <Bars names={names} values={dist[n]} compare={unique ? pi : undefined} />
        {unique && <p className="text-xs text-d-muted">Black tick = stationary value that the chain settles toward (periodic chains swing around it instead of settling).</p>}
      </div>
      <div className="rounded-d border border-d-border bg-d-raised p-3">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Probability of each state against step number" className="w-full">
          {[0, 0.25, 0.5, 0.75, 1].map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="stroke-d-border" strokeWidth={1} /><text x={L - 6} y={y(t) + 4} textAnchor="end" className="fill-d-muted text-[10px]">{t}</text></g>)}
          {[0, 10, 20, 30, 40, 50, 60].map((k) => <text key={k} x={x(k)} y={H - 10} textAnchor="middle" className="fill-d-muted text-[10px]">{k}</text>)}
          <line x1={x(n)} x2={x(n)} y1={T} y2={H - B} className="stroke-d-muted" strokeDasharray="2 3" />
          {names.map((nm, i) => (
            <polyline key={i} fill="none" className="stroke-d-ink" strokeWidth={1.8} strokeDasharray={DASH[i % DASH.length]}
              points={dist.map((d, k) => `${x(k)},${y(d[i])}`).join(' ')} aria-label={nm} />
          ))}
        </svg>
        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Legend">
          {names.map((nm, i) => (
            <li key={i} className="flex items-center gap-1.5"><svg width="30" height="8" aria-hidden><line x1="0" x2="30" y1="4" y2="4" className="stroke-d-ink" strokeWidth={2} strokeDasharray={DASH[i % DASH.length]} /></svg>{nm || `S${i + 1}`}</li>
          ))}
        </ul>
      </div>
      <details className="rounded-d border border-d-border bg-d-raised p-3 text-sm">
        <summary className="cursor-pointer font-medium">Table of distributions (n = 0 to 60)</summary>
        <div className="mt-2 flex justify-end"><CopyBtn value={csv} label="Copy CSV" /></div>
        <div className="mt-2 max-h-72 overflow-auto">
          <table className="w-full text-xs tabular-nums">
            <thead className="sticky top-0 bg-d-raised text-left text-d-muted"><tr><th scope="col" className="px-2 py-1 font-medium">n</th>{names.map((nm, i) => <th key={i} scope="col" className="px-2 font-medium">{nm || `S${i + 1}`}</th>)}</tr></thead>
            <tbody>{dist.map((d, k) => <tr key={k} className={`border-t border-d-border/70 ${k === n ? 'bg-d-border/40' : ''}`}><th scope="row" className="px-2 py-1 text-left font-medium">{k}</th>{d.map((v, i) => <td key={i} className="px-2 font-mono">{fmtN(v)}</td>)}</tr>)}</tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-d-muted">pi_n = pi_(n-1) x P, starting from your start distribution.</p>
      </details>
    </div>
  )
}

function Diagram({ names, P, absorbing }: { names: string[]; P: number[][]; absorbing: number[] }) {
  const n = names.length
  const W = 560, H = 380, cx = W / 2, cy = H / 2, r = 24
  const pos = names.map((_, i) => {
    if (n === 2) return { x: cx + (i === 0 ? -130 : 130), y: cy }
    const a = -Math.PI / 2 + (i / n) * 2 * Math.PI
    return { x: cx + 190 * Math.cos(a), y: cy + 125 * Math.sin(a) }
  })
  const edges: React.ReactNode[] = []
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const p = P[i][j]
      if (!(p > 0)) continue
      const sw = 1 + p * 3
      if (i === j) {
        const a = Math.atan2(pos[i].y - cy, pos[i].x - cx)
        const ox = pos[i].x + Math.cos(a) * (r + 14)
        const oy = pos[i].y + Math.sin(a) * (r + 14)
        edges.push(
          <g key={`${i}-${j}`}>
            <circle cx={ox} cy={oy} r={14} fill="none" className="stroke-d-ink" strokeWidth={sw} markerEnd="url(#mk-arrow)" strokeDasharray="0" />
            <text x={pos[i].x + Math.cos(a) * (r + 38)} y={pos[i].y + Math.sin(a) * (r + 38) + 4} textAnchor="middle" className="fill-d-ink stroke-d-surface text-[11px]" strokeWidth={3} paintOrder="stroke">{fmtN(p)}</text>
          </g>,
        )
        continue
      }
      const dx = pos[j].x - pos[i].x
      const dy = pos[j].y - pos[i].y
      const len = Math.hypot(dx, dy)
      const ux = dx / len
      const uy = dy / len
      const bend = Math.min(40, len * 0.18)
      const nx = -uy
      const ny = ux
      const mx = (pos[i].x + pos[j].x) / 2 + nx * bend * 2
      const my = (pos[i].y + pos[j].y) / 2 + ny * bend * 2
      // start/end on the circle edge, aimed at the control point
      const sdx = mx - pos[i].x, sdy = my - pos[i].y, sl = Math.hypot(sdx, sdy)
      const edx = mx - pos[j].x, edy = my - pos[j].y, el = Math.hypot(edx, edy)
      const sx = pos[i].x + (sdx / sl) * r, sy = pos[i].y + (sdy / sl) * r
      const ex = pos[j].x + (edx / el) * (r + 4), ey = pos[j].y + (edy / el) * (r + 4)
      const lx = 0.25 * sx + 0.5 * mx + 0.25 * ex
      const ly = 0.25 * sy + 0.5 * my + 0.25 * ey
      edges.push(
        <g key={`${i}-${j}`}>
          <path d={`M${sx},${sy} Q${mx},${my} ${ex},${ey}`} fill="none" className="stroke-d-ink" strokeWidth={sw} markerEnd="url(#mk-arrow)" />
          <text x={lx} y={ly + 4} textAnchor="middle" className="fill-d-ink stroke-d-surface text-[11px]" strokeWidth={3} paintOrder="stroke">{fmtN(p)}</text>
        </g>,
      )
    }
  }
  return (
    <div className="rounded-d border border-d-border bg-d-raised p-3">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`State diagram with ${n} states and arrows labelled by probability`} className="mx-auto w-full max-w-2xl">
        <defs><marker id="mk-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" className="fill-d-ink" /></marker></defs>
        {edges}
        {pos.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={r} className="fill-d-surface stroke-d-ink" strokeWidth={2} />
            {absorbing.includes(i) && <circle cx={p.x} cy={p.y} r={r - 5} fill="none" className="stroke-d-ink" strokeWidth={1.5} />}
            <text x={p.x} y={p.y + 4} textAnchor="middle" className="fill-d-ink text-[12px] font-semibold">{(names[i] || `S${i + 1}`).slice(0, 5)}</text>
          </g>
        ))}
      </svg>
      <p className="mt-1 text-center text-xs text-d-muted">Arrow thickness grows with probability and every arrow is labelled. A double ring marks an absorbing state.</p>
    </div>
  )
}
