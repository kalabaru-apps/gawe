'use client'

import { useState, useEffect, useRef, useMemo } from 'react'
import { useTranslation } from '@/lib/i18n'
import { analytics } from '@/lib/analytics'
import { Workbench, Toolbar, Pane, CodeArea, Chip, Row, Notice, Stat, Region, CopyBtn, SplitPane, WbButton, Seg } from '@/components/domain'
import { useInlineText } from '@/lib/i18n/inline'
import { parseRegex, explainRegex, explainFlags, toRailroad, type Shape } from '@/lib/dev/regex-parse'

/** Workbench: pattern bar with flag chips, highlighted test text, match list with groups */
const FLAG_OPTS = ['g', 'i', 'm', 's', 'u'] as const

export default function RegexTester({ onOutput, initialState }: any) {
  const { t } = useTranslation()
  const tx = useInlineText()
  const [view, setView] = useState<string>('matches')
  const [pattern, setPattern] = useState((initialState?.pattern as string) ?? '')
  const [flags, setFlags] = useState((initialState?.flags as string) ?? 'g')
  const [testString, setTestString] = useState((initialState?.testString as string) ?? '')
  const [matches, setMatches] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const firedRef = useRef(false)

  useEffect(() => {
    if (!pattern) {
      setMatches([])
      setError(null)
      return
    }
    try {
      const flagStr = flags.includes('g') ? flags : flags + 'g'
      const re = new RegExp(pattern, flagStr)
      const found = [...testString.matchAll(re)]
      setMatches(found.map((m) => m[0]))
      setError(null)
      if (!firedRef.current) { analytics.buttonClick('regex-tester', 'test'); firedRef.current = true }
      onOutput({ pattern, flags, testString }, { matchCount: found.length, matches: found.map((m) => m[0]) })
    } catch (e) {
      setError((e as Error).message)
      setMatches([])
    }
  }, [pattern, flags, testString, onOutput])

  const toggleFlag = (f: string) => setFlags((prev) => (prev.includes(f) ? prev.replace(f, '') : prev + f))

  return (
    <Workbench
      toolbar={
        <Region domain="workbench">
          <Toolbar>
            <input
              aria-label={t('dev.pattern', 'Pattern')}
              value={pattern}
              onChange={e => setPattern(e.target.value)}
              placeholder="([a-z]+)"
              className="flex h-8 min-w-64 flex-1 rounded-d border border-d-border bg-d-raised px-3 font-mono text-sm outline-none focus:border-d-accent"
            />
            <div className="flex items-center gap-1">
              {FLAG_OPTS.map(f => (
                <Chip key={f} on={flags.includes(f)} onClick={() => toggleFlag(f)} title={f}>
                  {f}
                </Chip>
              ))}
            </div>
          </Toolbar>
        </Region>
      }
    >
      <Region domain="workbench">
        <SplitPane
          left={
            <Pane label={t('dev.test_string', 'Test String')}>
              <CodeArea
                value={testString}
                onChange={setTestString}
                label={t('dev.test_string', 'Test String')}
                placeholder={t('dev.test_placeholder', 'Enter text to test against the pattern...')}
              />
              {error && <Notice tone="error">{error}</Notice>}
            </Pane>
          }
          right={
            <Pane label={t('dev.results', 'Results')}>
              <div className="mb-3">
                <Seg<string>
                  value={view}
                  onChange={setView}
                  label={tx('View', 'Tampilan')}
                  options={[{ value: 'matches', label: tx('Matches', 'Kecocokan') }, { value: 'explain', label: tx('Explain', 'Jelaskan') }, { value: 'rail', label: tx('Railroad', 'Railroad') }]}
                />
              </div>
              {view !== 'matches' && <RegexInsight pattern={pattern} flags={flags} view={view} />}
              {view === 'matches' && <><div className="mb-3">
                <Stat label={t('dev.matches', 'Matches')} value={matches.length} />
              </div>
              <Region domain="workbench" className="flex-1 overflow-auto">
                {matches.length > 0 ? (
                  <div className="space-y-1">
                    {matches.slice(0, 50).map((m, i) => (
                      <Row key={i} label={`${i+1}`} value={m} copy mono />
                    ))}
                    {matches.length > 50 && <p className="text-xs text-d-muted">{`... ${matches.length - 50} more`}</p>}
                  </div>
                ) : (
                  <Notice tone="info">{t('dev.match_prompt', 'Enter a pattern and test string : matches will be highlighted here')}</Notice>
                )}
              </Region></>}
            </Pane>
          }
        />
      </Region>
    </Workbench>
  )
}

function RegexInsight({ pattern, flags, view }: { pattern: string; flags: string; view: string }) {
  const tx = useInlineText()
  const id = tx('en', 'id') === 'id'
  const parsed = useMemo(() => {
    if (!pattern) return null
    try { return { ast: parseRegex(pattern), error: '' } } catch (e) { return { ast: null, error: (e as Error).message } }
  }, [pattern])
  const items = useMemo(() => (parsed?.ast ? explainRegex(parsed.ast) : []), [parsed])
  const rail = useMemo(() => (parsed?.ast ? toRailroad(parsed.ast) : null), [parsed])
  if (!pattern) return <Notice tone="info">{tx('Type a pattern in the bar above to see it explained or drawn.', 'Ketik pola di kolom atas untuk melihat penjelasan atau diagramnya.')}</Notice>
  if (!parsed?.ast) return <Notice tone="error">{tx('Cannot parse this pattern: ', 'Pola tidak dapat diurai: ')}{parsed?.error}</Notice>
  return (
    <div className="space-y-3">
      <p className="text-xs text-d-muted">{tx('Built-in parser covers common JS syntax; unusual constructs may be shown as plain characters.', 'Parser bawaan mencakup sintaks JS umum; konstruk yang jarang dipakai dapat tampil sebagai karakter biasa.')}</p>
      {view === 'explain' ? (
        <>
          <ol className="space-y-1.5">
            {items.map((x, i) => (
              <li key={i} style={{ marginLeft: x.depth * 16 }} className="text-sm">
                <code className="rounded bg-d-surface px-1.5 py-0.5 font-mono text-xs">{x.token}</code>{' '}
                <span className="text-d-ink">{id ? x.id : x.en}</span>
              </li>
            ))}
          </ol>
          {explainFlags(flags).length > 0 && (
            <div>
              <p className="text-xs font-semibold text-d-muted">{tx('Flags', 'Flag')}</p>
              <ul className="mt-1 space-y-1 text-sm">
                {explainFlags(flags).map((f) => (
                  <li key={f.flag}><code className="rounded bg-d-surface px-1.5 py-0.5 font-mono text-xs">{f.flag}</code> {id ? f.id : f.en}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      ) : (
        rail && (
          <div className="overflow-x-auto rounded-d border border-d-border bg-d-raised p-2">
            <svg role="img" aria-label={tx('Railroad diagram of the pattern', 'Diagram railroad dari pola')} width={rail.width} height={rail.height} viewBox={`0 0 ${rail.width} ${rail.height}`} className="text-d-ink">
              {rail.shapes.map((s, i) => <ShapeEl key={i} s={s} />)}
            </svg>
          </div>
        )
      )}
    </div>
  )
}

function ShapeEl({ s }: { s: Shape }) {
  if (s.k === 'path') return <path d={s.d} fill="none" stroke="currentColor" strokeWidth={1.5} opacity={0.7} />
  if (s.k === 'label') return <text x={s.x} y={s.y} textAnchor="middle" fontSize={10} fill="currentColor" opacity={0.6}>{s.text}</text>
  const group = s.kind === 'group'
  const rx = s.kind === 'lit' ? 12 : group ? 6 : 3
  const fill = group ? 'none' : s.kind === 'lit' ? 'rgba(16,185,129,0.15)' : s.kind === 'class' ? 'rgba(56,189,248,0.15)' : s.kind === 'anchor' ? 'rgba(239,68,68,0.15)' : 'rgba(168,85,247,0.15)'
  return (
    <g>
      <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={rx} fill={fill} stroke="currentColor" strokeWidth={group ? 1 : 1.2} strokeDasharray={group ? '4 3' : undefined} opacity={group ? 0.5 : 0.9} />
      {s.text && <text x={s.x + s.w / 2} y={s.y + s.h / 2 + 4} textAnchor="middle" fontSize={12} fontFamily="monospace" fill="currentColor">{s.text}</text>}
    </g>
  )
}
