'use client'

/** Tournament Knockout & Swiss Standings. Knockout bracket, round-robin table, and Swiss pairings. */
import { useEffect, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextArea, Seg, Btn, Notice, Section } from '@/components/domain'
import {
  parsePlayers, knockout, roundRobin, rrStandings, swissPair, swissRounds, swissStandings,
  type Side, type RRResult, type SwissGame,
} from '@/lib/lifestyle/bracket'

type Mode = 'knockout' | 'rr' | 'swiss'

const DEFAULT_PLAYERS = 'Ava\nBen\nChen\nDara\nEli'

export default function Bracket({ onOutput, initialState }: ToolProps) {
  const [mode, setMode] = useState<Mode>((initialState?.mode as Mode) ?? 'knockout')
  const [text, setText] = useState(String(initialState?.players ?? DEFAULT_PLAYERS))
  const [picks, setPicks] = useState<Record<string, Side>>({})
  const [rrResults, setRrResults] = useState<Record<string, RRResult>>({})
  const [swissGames, setSwissGames] = useState<SwissGame[][]>([])
  const [swissTotal, setSwissTotal] = useState<number | null>(null)
  const [swissRematch, setSwissRematch] = useState<number[]>([])

  let players: string[] = []
  let error = ''
  try { players = parsePlayers(text) } catch (e) { error = e instanceof Error ? e.message : 'Check the player list.' }
  const n = players.length

  function editText(v: string) {
    setText(v)
    setPicks({})
    setRrResults({})
    setSwissGames([])
    setSwissTotal(null)
    setSwissRematch([])
  }

  // Cheap enough to recompute on each render; no memo needed for at most 32 players.
  const rounds = error || mode !== 'knockout' ? [] : knockout(players, picks)
  const champion = rounds.length ? rounds[rounds.length - 1][0]?.winner ?? null : null
  const fixtures = error || mode !== 'rr' ? [] : roundRobin(n)
  const rr = error || mode !== 'rr' ? [] : rrStandings(players, rrResults)
  const swissTable = error || mode !== 'swiss' ? [] : swissStandings(players, swissGames)

  const swissCount = swissTotal ?? (n ? swissRounds(n) : 0)
  const lastRound = swissGames[swissGames.length - 1]
  const lastDone = !lastRound || lastRound.every((g) => g.result !== null || g.b === null)

  function pairNext() {
    const p = swissPair(n, swissGames)
    const games: SwissGame[] = p.pairs.map(([a, b]) => ({ a, b, result: null }))
    if (p.bye !== null) games.push({ a: p.bye, b: null, result: null })
    setSwissGames((g) => [...g, games])
    if (p.repeat) setSwissRematch((r) => [...r, swissGames.length + 1])
  }

  function setSwissResult(r: number, g: number, res: RRResult) {
    setSwissGames((all) => all.map((round, ri) => ri !== r ? round : round.map((gm, gi) => gi !== g ? gm : { ...gm, result: res })))
  }

  useEffect(() => {
    if (error) return
    if (mode === 'knockout') onOutput({ mode, players: n }, { champion })
    if (mode === 'rr') onOutput({ mode, players: n }, { leader: rr[0]?.name ?? null })
    if (mode === 'swiss') onOutput({ mode, players: n }, { leader: swissTable[0]?.name ?? null })
  }, [mode, n, champion, rr, swissTable, error]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Scroll>
      <Column width="lg">
        <Page>
          <Field label="Players" id="players" hint="One name per line. 2 to 32 players." error={error}>
            <TextArea id="players" rows={5} value={text} onChange={(e) => editText(e.target.value)} />
          </Field>
        </Page>

        <Seg
          label="Format"
          value={mode}
          onChange={setMode}
          className="self-start"
          options={[
            { value: 'knockout', label: 'Knockout' },
            { value: 'rr', label: 'Round robin' },
            { value: 'swiss', label: 'Swiss' },
          ]}
        />

        {!error && mode === 'knockout' && (
          <Page>
            <Section title="Bracket" actions={champion ? <span className="text-sm font-medium">Champion: {champion}</span> : null}>
              <p className="text-xs text-d-muted">Tap a player to set the winner. Byes advance automatically. Seeds follow list order.</p>
              <div className="flex gap-4 overflow-x-auto pb-2" tabIndex={0} aria-label="Bracket rounds, scroll sideways for later rounds" role="region">
                {rounds.map((round, ri) => (
                  <div key={ri} className="flex min-w-44 flex-col justify-around gap-3">
                    <h3 className="text-xs font-semibold text-d-muted">{ri === rounds.length - 1 ? 'Final' : `Round ${ri + 1}`}</h3>
                    {round.map((m) => (
                      <div key={m.key} className="flex flex-col gap-1 rounded-d border border-d-border p-2">
                        {[{ name: m.a, side: 'a' as Side }, { name: m.b, side: 'b' as Side }].map(({ name, side }) =>
                          name ? (
                            <Btn
                              key={side}
                              size="lg"
                              className="min-h-11 justify-start"
                              variant={m.winner === name ? 'primary' : 'secondary'}
                              aria-pressed={picks[m.key] === side}
                              onClick={() => setPicks((p) => ({ ...p, [m.key]: side }))}
                            >
                              {name}
                            </Btn>
                          ) : (
                            <span key={side} className="px-3 py-2 text-sm italic text-d-muted">Bye</span>
                          ),
                        )}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </Section>
          </Page>
        )}

        {!error && mode === 'rr' && (
          <>
            <Page>
              <Section title="Fixtures">
                {fixtures.map((round, ri) => (
                  <div key={ri} className="flex flex-col gap-2">
                    <h3 className="text-xs font-semibold text-d-muted">Round {ri + 1}</h3>
                    {round.map((f) => {
                      const key = `${f.a}|${f.b}`
                      const res = rrResults[key] ?? null
                      if (f.b === null) return <p key={key} className="text-sm text-d-muted">{players[f.a]} has a bye.</p>
                      return (
                        <div key={key} className="flex flex-col gap-2 rounded-d border border-d-border p-2 sm:flex-row sm:items-center sm:justify-between">
                          <span className="text-sm font-medium">{players[f.a]} vs {players[f.b]}</span>
                          <div className="flex gap-2" role="group" aria-label={`Result ${players[f.a]} vs ${players[f.b]}`}>
                            <Btn size="lg" className="min-h-11 flex-1" aria-pressed={res === 'a'} variant={res === 'a' ? 'primary' : 'secondary'}
                              onClick={() => setRrResults((r) => ({ ...r, [key]: 'a' }))}>{players[f.a]} wins</Btn>
                            <Btn size="lg" className="min-h-11" aria-pressed={res === 'draw'} variant={res === 'draw' ? 'primary' : 'secondary'}
                              onClick={() => setRrResults((r) => ({ ...r, [key]: 'draw' }))}>Draw</Btn>
                            <Btn size="lg" className="min-h-11 flex-1" aria-pressed={res === 'b'} variant={res === 'b' ? 'primary' : 'secondary'}
                              onClick={() => setRrResults((r) => ({ ...r, [key]: 'b' }))}>{players[f.b]} wins</Btn>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ))}
              </Section>
            </Page>
            <Page>
              <Standings rows={rr.map((r) => ({ name: r.name, cols: [r.pts, r.w, r.d, r.l] }))} heads={['Pts', 'W', 'D', 'L']} />
              <p className="text-xs text-d-muted">Win 3 points, draw 1. Ties sort by wins, then list order (no head-to-head tiebreak).</p>
            </Page>
          </>
        )}

        {!error && mode === 'swiss' && (
          <>
            <Page>
              <Section title="Swiss rounds" actions={<span className="text-xs text-d-muted">Round {Math.min(swissGames.length, swissCount)} of {swissCount}</span>}>
                <div className="flex flex-wrap items-center gap-2">
                  <Btn size="lg" className="min-h-11" variant="primary"
                    disabled={!lastDone || swissGames.length >= swissCount}
                    onClick={pairNext}>
                    {swissGames.length === 0 ? 'Pair round 1' : `Pair round ${swissGames.length + 1}`}
                  </Btn>
                  <Field label="Rounds" id="swiss-rounds" className="w-28">
                    <input id="swiss-rounds" type="number" min={1} max={n || 1} inputMode="numeric"
                      value={swissCount} onChange={(e) => setSwissTotal(Math.max(1, Number(e.target.value) || 1))}
                      className="h-11 w-full rounded-d border border-d-border bg-d-raised px-3 text-sm" />
                  </Field>
                </div>
                {swissGames.map((round, ri) => (
                  <div key={ri} className="flex flex-col gap-2">
                    <h3 className="text-xs font-semibold text-d-muted">Round {ri + 1}</h3>
                    {round.map((g, gi) => {
                      if (g.b === null) return <p key={gi} className="text-sm text-d-muted">{players[g.a]} has a bye (1 point).</p>
                      return (
                        <div key={gi} className="flex flex-col gap-2 rounded-d border border-d-border p-2 sm:flex-row sm:items-center sm:justify-between">
                          <span className="text-sm font-medium">{players[g.a]} vs {players[g.b]}</span>
                          <div className="flex gap-2" role="group" aria-label={`Result ${players[g.a]} vs ${players[g.b]}`}>
                            <Btn size="lg" className="min-h-11 flex-1" aria-pressed={g.result === 'a'} variant={g.result === 'a' ? 'primary' : 'secondary'}
                              onClick={() => setSwissResult(ri, gi, 'a')}>{players[g.a]} wins</Btn>
                            <Btn size="lg" className="min-h-11" aria-pressed={g.result === 'draw'} variant={g.result === 'draw' ? 'primary' : 'secondary'}
                              onClick={() => setSwissResult(ri, gi, 'draw')}>Draw</Btn>
                            <Btn size="lg" className="min-h-11 flex-1" aria-pressed={g.result === 'b'} variant={g.result === 'b' ? 'primary' : 'secondary'}
                              onClick={() => setSwissResult(ri, gi, 'b')}>{players[g.b]} wins</Btn>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ))}
                {swissGames.length > 0 && !lastDone && <Notice tone="info">Set every result in this round to pair the next one.</Notice>}
                {swissRematch.length > 0 && <Notice tone="info">Round {swissRematch.join(', ')} allowed a rematch: no pairing without one existed.</Notice>}
              </Section>
            </Page>
            <Page>
              <Standings rows={swissTable.map((r) => ({ name: r.name, cols: [r.pts, Number(r.buchholz.toFixed(1))] }))} heads={['Pts', 'Buchholz']} />
              <p className="text-xs text-d-muted">Win 1, draw 0.5, bye 1. Buchholz is the sum of final scores of opponents faced.</p>
            </Page>
          </>
        )}
      </Column>
    </Scroll>
  )
}

function Standings({ rows, heads }: { rows: { name: string; cols: (number | string)[] }[]; heads: string[] }) {
  if (!rows.length) return <Notice tone="info">Enter players to see standings.</Notice>
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Standings</caption>
      <thead>
        <tr className="border-b border-d-border text-left text-d-muted">
          <th scope="col" className="py-2 font-medium">Player</th>
          {heads.map((h) => <th key={h} scope="col" className="py-2 text-right font-medium">{h}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-b border-d-border/70 last:border-b-0">
            <td className="py-2">{r.name}</td>
            {r.cols.map((c, j) => <td key={j} className="py-2 text-right tabular-nums">{c}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
