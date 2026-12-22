'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Field, TextArea, TextInput, Notice, CopyBtn, Row } from '@/components/domain'
import { textToBraille, brailleToText, dotsToChar, dotsToLetter, toNato } from '@/lib/lifestyle/braille'

// Dot numbers laid out as a 2 wide x 3 tall cell: rows [1,4] [2,5] [3,6].
const CELL: number[][] = [[1, 4], [2, 5], [3, 6]]

export default function BrailleLab({ onOutput, initialState }: ToolProps) {
  const [text, setText] = useState(typeof initialState?.text === 'string' ? (initialState.text as string) : 'Hello 42')
  const [braille, setBraille] = useState('')
  const [dots, setDots] = useState<boolean[]>(() => Array(6).fill(false)) // index = dot - 1
  const btnRefs = useRef<(HTMLButtonElement | null)[][]>([])

  const encoded = useMemo(() => textToBraille(text), [text])
  const decoded = useMemo(() => brailleToText(braille), [braille])
  const dotStr = useMemo(() => dots.map((on, i) => (on ? String(i + 1) : '')).join(''), [dots])
  const cellChar = dotsToChar(dotStr)
  const cellLetter = dotStr ? dotsToLetter(dotStr) : undefined
  const nato = useMemo(() => toNato(text).join(' '), [text])

  useEffect(() => {
    onOutput({ text }, { braille: encoded })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [encoded])

  function toggle(dot: number) {
    setDots((d) => d.map((v, i) => (i === dot - 1 ? !v : v)))
  }

  function move(r: number, c: number, dr: number, dc: number) {
    const nr = Math.min(2, Math.max(0, r + dr))
    const nc = Math.min(1, Math.max(0, c + dc))
    btnRefs.current[nr]?.[nc]?.focus()
  }

  return (
    <Scroll>
      <Column width="md">
        <Section title="Text to braille">
          <Field id="br-text" label="Text" hint="Letters, digits and . , ; ? ! ' - and space. Other characters are dropped.">
            <TextInput id="br-text" value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          {encoded
            ? (
              <>
                <p aria-label="Braille output" className="break-all rounded-d border border-d-border bg-d-raised p-3 font-mono text-3xl leading-relaxed">{encoded}</p>
                <div className="flex flex-wrap gap-2">
                  <CopyBtn value={encoded} label="Copy braille" size="md" />
                </div>
              </>
            )
            : <Notice>Type letters or digits above to see braille.</Notice>}
          {nato && (
            <div>
              <p className="mb-1 text-sm font-medium">NATO phonetic</p>
              <ol className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-d-muted">
                {toNato(text).map((w, i) => <li key={i}>{w}</li>)}
              </ol>
            </div>
          )}
        </Section>

        <Section title="Braille to text">
          <Field id="br-in" label="Braille characters" hint="Paste Unicode braille (U+2800 to U+28FF). Unknown characters are ignored.">
            <TextArea id="br-in" rows={3} mono value={braille} onChange={(e) => setBraille(e.target.value)} />
          </Field>
          <Row label="Text" value={decoded} copy mono={false} />
        </Section>

        <Section title="6-dot cell">
          <p className="text-sm text-d-muted">Click a dot, or focus the cell and use arrow keys then Space to toggle.</p>
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
            <div role="group" aria-label="6-dot braille cell" className="grid grid-cols-2 gap-3">
              {CELL.map((row, r) => row.map((dot, c) => (
                <button
                  key={dot}
                  ref={(el) => { (btnRefs.current[r] ??= [])[c] = el }}
                  type="button"
                  aria-pressed={dots[dot - 1]}
                  aria-label={`Dot ${dot}`}
                  onClick={() => toggle(dot)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowUp') { e.preventDefault(); move(r, c, -1, 0) }
                    else if (e.key === 'ArrowDown') { e.preventDefault(); move(r, c, 1, 0) }
                    else if (e.key === 'ArrowLeft') { e.preventDefault(); move(r, c, 0, -1) }
                    else if (e.key === 'ArrowRight') { e.preventDefault(); move(r, c, 0, 1) }
                  }}
                  className={`h-14 w-14 cursor-pointer rounded-full border-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent ${dots[dot - 1] ? 'border-d-accent bg-d-accent' : 'border-d-border bg-d-raised hover:bg-d-border/40'}`}
                />
              )))}
            </div>
            <div className="flex flex-col gap-2 text-sm">
              <p className="font-display text-3xl" aria-live="polite">{cellChar}</p>
              <p>Letter: <strong>{cellLetter ?? (dotStr ? 'not a letter' : 'none')}</strong></p>
              <p className="font-mono text-xs text-d-muted">U+{(0x2800 + [...dotStr].reduce((b, d) => b | (1 << (Number(d) - 1)), 0)).toString(16).toUpperCase()}</p>
            </div>
          </div>
        </Section>
      </Column>
    </Scroll>
  )
}
