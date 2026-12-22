'use client'

/** 3x3 Rubik's cube trainer. Flat cross net, 12 move buttons, keyboard turns, scramble, undo, speedcube timer. */
import { useEffect, useState, type KeyboardEvent } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Btn, Notice, Section, Stat } from '@/components/domain'
import { FACES, NET, applyMove, applySeq, isSolved, scramble, solvedState, type Face, type State } from '@/lib/lifestyle/cube'

const COLOR: Record<Face, string> = { U: '#f5f5f5', R: '#d7262d', F: '#1f9d55', D: '#f2d02b', L: '#f08a24', B: '#2f6fd6' }
const FACE_NAME: Record<Face, string> = { U: 'Up', R: 'Right', F: 'Front', D: 'Down', L: 'Left', B: 'Back' }
const MOVE_BUTTONS = FACES.flatMap((f) => [f, `${f}'`] as const)

function fmt(ms: number): string {
  const total = Math.floor(ms / 10)
  const m = Math.floor(total / 6000)
  const s = Math.floor((total % 6000) / 100)
  const cs = total % 100
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`
}

export default function RubiksSim({ onOutput }: ToolProps) {
  const [cube, setCube] = useState<State>(solvedState())
  const [history, setHistory] = useState<State[]>([])
  const [moves, setMoves] = useState<string[]>([])
  const [scrambled, setScrambled] = useState(false)
  const [start, setStart] = useState<number | null>(null)
  const [stopped, setStopped] = useState<number | null>(null) // elapsed ms once solved
  const [now, setNow] = useState(() => Date.now())
  const [double, setDouble] = useState(false)
  const solved = isSolved(cube)
  const elapsed = stopped ?? (start !== null ? now - start : 0)

  useEffect(() => {
    if (start === null || stopped !== null) return
    const id = window.setInterval(() => setNow(Date.now()), 37)
    return () => window.clearInterval(id)
  }, [start, stopped])

  function doMove(m: string, t: number) {
    const next = applyMove(cube, m)
    setHistory((h) => [...h, cube])
    setCube(next)
    setMoves((list) => [...list, m])
    if (scrambled && start === null) { setStart(t); setNow(t) }
    if (isSolved(next) && start !== null && stopped === null) setStopped(t - start)
    onOutput({ moves: moves.length + 1 }, { solved: isSolved(next) })
  }

  function turn(face: Face, prime: boolean, t: number) {
    const m = double ? `${face}2` : prime ? `${face}'` : face
    setDouble(false)
    doMove(m, t)
  }

  function undo() {
    const prev = history[history.length - 1]
    if (!prev) return
    setHistory((h) => h.slice(0, -1))
    setCube(prev)
    setMoves((list) => list.slice(0, -1))
    if (stopped !== null && !isSolved(prev)) setStopped(null)
  }

  function doScramble() {
    const seq = scramble(25)
    setCube(applySeq(solvedState(), seq))
    setHistory([])
    setMoves(seq)
    setScrambled(true)
    setStart(null)
    setStopped(null)
    setDouble(false)
    onOutput({ scramble: seq.length }, { solved: false })
  }

  function reset() {
    setCube(solvedState())
    setHistory([])
    setMoves([])
    setScrambled(false)
    setStart(null)
    setStopped(null)
    setDouble(false)
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === '2') { setDouble(true); e.preventDefault(); return }
    const k = e.key.toUpperCase()
    if ((FACES as readonly string[]).includes(k)) {
      e.preventDefault()
      turn(k as Face, e.shiftKey, Date.now())
    }
  }

  return (
    <Scroll>
      <Column width="md">
        <div
          tabIndex={0}
          onKeyDown={onKey}
          aria-label="Cube area. Press U D L R F B to turn, Shift for prime, 2 before a face for double."
          className="touch-none rounded-d outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent"
        >
          <Page>
            <Section title="Cube net" actions={solved && moves.length > 0 ? <span className="text-sm font-medium">Solved</span> : null}>
              <div className="mx-auto grid grid-cols-4 gap-2" role="img" aria-label={solved ? 'Cube is solved' : `Cube net, ${moves.length} moves`}>
                {NET.flatMap((row, r) => row.map((face, c) => (
                  face ? (
                    <div key={`${r}-${c}`} className="grid w-[4.5rem] grid-cols-3 gap-px rounded-sm bg-d-ink p-px sm:w-[5.25rem]">
                      {Array.from({ length: 9 }, (_, i) => {
                        const fi = FACES.indexOf(face)
                        return <span key={i} className="block aspect-square min-w-0 rounded-[2px]" style={{ backgroundColor: COLOR[cube[fi * 9 + i]] }} />
                      })}
                    </div>
                  ) : <div key={`${r}-${c}`} />
                )))}
              </div>
              <p className="text-center text-xs text-d-muted">Net: U top; L F R B across; D bottom.</p>
            </Section>
          </Page>

          <Page>
            <Section title="Moves" actions={<span className="text-xs text-d-muted">Keyboard: U D L R F B, Shift = prime, 2 = double</span>}>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
                {MOVE_BUTTONS.map((m) => (
                  <Btn key={m} size="lg" className="min-h-11" aria-label={`${FACE_NAME[m[0] as Face]}${m.endsWith("'") ? ' prime' : ''}`} onClick={() => turn(m[0] as Face, m.endsWith("'"), Date.now())}>
                    {m}
                  </Btn>
                ))}
              </div>
              {double && <Notice tone="info">Double turn armed. Press a face key or button next.</Notice>}
              <div className="flex flex-wrap gap-2">
                <Btn size="lg" className="min-h-11" variant="primary" onClick={doScramble}>Scramble (25 moves)</Btn>
                <Btn size="lg" className="min-h-11" disabled={!history.length} onClick={undo}>Undo</Btn>
                <Btn size="lg" className="min-h-11" variant="quiet" onClick={reset}>Reset</Btn>
              </div>
            </Section>
          </Page>

          <Page>
            <Section title="Speedcube timer">
              <Stat label={scrambled && start === null ? 'Make the first turn to start' : stopped !== null ? 'Solved in' : 'Time'} value={fmt(elapsed)} tone="mono" />
              {stopped !== null && <Notice tone="ok">Solved. Scramble again to time another attempt.</Notice>}
              <p className="text-xs text-d-muted">Moves so far: {moves.length}. Timer starts on the first turn after a scramble and stops when the cube is solved.</p>
            </Section>
          </Page>
        </div>
      </Column>
    </Scroll>
  )
}
