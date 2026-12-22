'use client'

/** Tabletop RPG Dice Roller & Odds Sim. One expression box, roll history, and a 10,000-roll estimate. */
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextInput, Btn, Notice, Stat, Section } from '@/components/domain'
import { roll, simulate, histogram, type RollResult } from '@/lib/lifestyle/dice'

const SIM_RUNS = 10000
const HISTORY_MAX = 20

interface HistoryItem { expression: string; total: number }

export default function DiceLab({ onOutput, initialState }: ToolProps) {
  const [expr, setExpr] = useState(String(initialState?.expression ?? '4d6kh3+2'))
  const [result, setResult] = useState<RollResult | null>(null)
  const [error, setError] = useState('')
  const [history, setHistory] = useState<HistoryItem[]>([])
  const [sim, setSim] = useState<{ expression: string; totals: number[]; mean: number } | null>(null)

  function doRoll(e?: FormEvent) {
    e?.preventDefault()
    if (!expr.trim()) { setError('Enter a dice expression, for example 2d20kl1+3.'); setResult(null); return }
    try {
      const r = roll(expr)
      setResult(r)
      setError('')
      setHistory((h) => [{ expression: r.expression, total: r.total }, ...h].slice(0, HISTORY_MAX))
    } catch (err) {
      setResult(null)
      setError(err instanceof Error ? err.message : 'Could not read that expression.')
    }
  }

  function runSim() {
    try {
      const s = simulate(expr, SIM_RUNS)
      setSim({ expression: expr, ...s })
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read that expression.')
    }
  }

  useEffect(() => {
    if (result) onOutput({ expression: result.expression }, { total: result.total })
  }, [result]) // eslint-disable-line react-hooks/exhaustive-deps

  const bars = useMemo(() => (sim ? histogram(sim.totals) : []), [sim])
  const maxCount = Math.max(1, ...bars.map((b) => b.count))
  const simStale = sim && sim.expression !== expr

  return (
    <Scroll>
      <Column width="md">
        <Page>
          <form onSubmit={doRoll} className="flex flex-col gap-4">
            <Field label="Dice expression" id="dice-expr" hint="d = die, kh/kl = keep highest/lowest, d% = d100. Example: 4d6kh3+2">
              <div className="flex gap-2">
                <TextInput
                  id="dice-expr"
                  mono
                  value={expr}
                  onChange={(e) => setExpr(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  className="min-w-0 flex-1"
                />
              </div>
            </Field>
            <div className="flex flex-wrap gap-2">
              <Btn type="submit" variant="primary" size="lg" className="min-h-11 flex-1">Roll</Btn>
              <Btn type="button" size="lg" className="min-h-11" onClick={runSim}>Odds (10,000 rolls)</Btn>
            </div>
          </form>
        </Page>

        {error && <Notice tone="error">{error}</Notice>}

        {result && (
          <Page>
            <Section title="Result">
              <Stat label={result.expression} value={result.total} note="Total" />
              <div className="flex flex-col gap-3">
                {result.terms.map((t, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm text-d-muted">{t.term.kind === 'dice' ? `${t.term.sign < 0 ? '-' : '+'}${t.term.count}d${t.term.sides}` : `${t.term.sign < 0 ? '-' : '+'}${t.term.value}`}</span>
                    {t.dice.map((d, j) => (
                      <span
                        key={j}
                        aria-label={`${d.value}${d.kept ? '' : ', dropped'}`}
                        className={d.kept ? 'inline-flex h-9 min-w-9 items-center justify-center rounded-d border border-d-border px-2 font-mono text-sm'
                          : 'inline-flex h-9 min-w-9 items-center justify-center rounded-d border border-d-border px-2 font-mono text-sm text-d-muted line-through'}
                      >
                        {d.value}
                      </span>
                    ))}
                    {t.dice.length === 0 && <span className="font-mono text-sm">{t.subtotal}</span>}
                    {t.dice.length > 0 && <span className="font-mono text-sm text-d-muted">= {t.subtotal}</span>}
                  </div>
                ))}
              </div>
              <p className="text-xs text-d-muted">Struck-through dice were dropped by kh/kl.</p>
            </Section>
          </Page>
        )}

        {history.length > 0 && (
          <Page>
            <Section title="History" actions={<Btn size="sm" variant="quiet" onClick={() => setHistory([])}>Clear</Btn>}>
              <ol className="flex flex-col gap-1 text-sm">
                {history.map((h, i) => (
                  <li key={i} className="flex justify-between gap-3 border-b border-d-border/70 py-1 last:border-b-0">
                    <span className="font-mono">{h.expression}</span>
                    <span className="font-semibold tabular-nums">{h.total}</span>
                  </li>
                ))}
              </ol>
            </Section>
          </Page>
        )}

        {sim && (
          <Page>
            <Section title="Odds estimate" actions={<span className="text-xs text-d-muted">{sim.totals.length.toLocaleString()} simulated rolls</span>}>
              <Stat label="Mean total (estimate)" value={sim.mean.toFixed(2)} />
              {simStale && <Notice tone="info">The expression changed. Run Odds again to update this estimate.</Notice>}
              <svg role="img" aria-label={`Histogram of ${sim.expression} totals, estimated from 10,000 rolls`} viewBox={`0 0 ${Math.max(bars.length, 1) * 20} 120`} className="h-40 w-full">
                {bars.map((b, i) => {
                  const h = (b.count / maxCount) * 100
                  return (
                    <g key={b.value}>
                      <rect x={i * 20 + 2} y={110 - h} width={16} height={h} className="fill-d-accent" />
                      <text x={i * 20 + 10} y={118} textAnchor="middle" className="fill-d-muted text-[8px]">{b.value}</text>
                    </g>
                  )
                })}
              </svg>
              <p className="text-xs text-d-muted">Estimate from random rolls, not an exact probability.</p>
            </Section>
          </Page>
        )}
      </Column>
    </Scroll>
  )
}
