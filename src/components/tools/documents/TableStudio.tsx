'use client'

/** Table Studio: spreadsheet-style grid exporting Markdown, ASCII box, HTML, LaTeX and CSV. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Download, Minus, Plus } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextArea, Seg, Btn, CopyBtn, Section, Switch, Notice } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBlob } from '@/lib/imaging'
import {
  MAX_ROWS, MAX_COLS, EXPORTERS, makeTable, fit, parseTable, pasteAt, setCell, addRow, removeRow, moveRow, addCol, removeCol, moveCol,
  cols, rows, type Table, type Align, type Format,
} from '@/lib/docs/tables'

const SAMPLE: Table = {
  cells: [['Item', 'Qty', 'Notes'], ['Pens', '12', 'Blue & black'], ['Paper', '3', '100% recycled']],
  align: ['l', 'r', 'c'],
  header: true,
}

const FORMATS: { value: Format; label: string; ext: string; mime: string }[] = [
  { value: 'markdown', label: 'Markdown', ext: 'md', mime: 'text/markdown' },
  { value: 'ascii', label: 'ASCII box', ext: 'txt', mime: 'text/plain' },
  { value: 'html', label: 'HTML', ext: 'html', mime: 'text/html' },
  { value: 'latex', label: 'LaTeX', ext: 'tex', mime: 'application/x-tex' },
  { value: 'csv', label: 'CSV', ext: 'csv', mime: 'text/csv' },
]

const LIMIT = `Tables are limited to ${MAX_ROWS} rows and ${MAX_COLS} columns; the rest was cut off.`

function restore(s?: Record<string, unknown>): Table {
  const t = s?.table as Partial<Table> | undefined
  if (!t || !Array.isArray(t.cells) || !t.cells.length) return SAMPLE
  const cells = t.cells.map((r) => (Array.isArray(r) ? r.map((c) => (typeof c === 'string' ? c : '')) : []))
  const align = Array.isArray(t.align) ? (t.align.map((a) => (a === 'c' || a === 'r' ? a : 'l')) as Align[]) : []
  return fit(cells, align, t.header !== false).table
}

const ALIGNS: { v: Align; label: string; Icon: typeof AlignLeft }[] = [
  { v: 'l', label: 'left', Icon: AlignLeft },
  { v: 'c', label: 'centre', Icon: AlignCenter },
  { v: 'r', label: 'right', Icon: AlignRight },
]

export default function TableStudio({ onOutput, initialState }: ToolProps) {
  const [t, setT] = useState<Table>(() => restore(initialState))
  const [fmt, setFmt] = useState<Format>(() => (FORMATS.some((f) => f.value === initialState?.fmt) ? (initialState?.fmt as Format) : 'markdown'))
  const [pos, setPos] = useState({ r: 0, c: 0 })
  const [importText, setImportText] = useState('')
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error' | 'info'; text: string } | null>(null)
  const grid = useRef<HTMLDivElement>(null)

  const out = useMemo(() => EXPORTERS[fmt](t), [t, fmt])
  const cur = FORMATS.find((f) => f.value === fmt)!
  const r = Math.min(pos.r, rows(t) - 1)
  const c = Math.min(pos.c, cols(t) - 1)

  useEffect(() => {
    // ponytail: skips saving oversized tables, add IndexedDB storage when needed
    const small = JSON.stringify(t).length < 100_000
    onOutput(small ? { table: t, fmt } : { fmt }, { length: out.length })
  }, [t, fmt, out.length, onOutput])

  const focusCell = (rr: number, cc: number) => {
    requestAnimationFrame(() => grid.current?.querySelector<HTMLInputElement>(`[data-cell="${rr}-${cc}"]`)?.focus())
  }
  const apply = (n: Table | null, limitText: string, then?: [number, number]) => {
    if (!n) return setMsg({ tone: 'error', text: limitText })
    setMsg(null)
    setT(n)
    if (then) {
      setPos({ r: then[0], c: then[1] })
      focusCell(then[0], then[1])
    }
  }

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>, rr: number, cc: number) => {
    const el = e.currentTarget
    const go = (a: number, b: number) => {
      e.preventDefault()
      focusCell(a, b)
    }
    if (e.key === 'Enter') {
      if (rr + 1 < rows(t)) go(rr + 1, cc)
      else {
        const n = addRow(t, rr + 1)
        if (n) {
          e.preventDefault()
          setT(n)
          setPos({ r: rr + 1, c: cc })
          focusCell(rr + 1, cc)
        }
      }
    } else if (e.key === 'ArrowDown' && rr + 1 < rows(t)) go(rr + 1, cc)
    else if (e.key === 'ArrowUp' && rr > 0) go(rr - 1, cc)
    else if (e.key === 'ArrowRight' && cc + 1 < cols(t) && el.selectionStart === el.value.length && el.selectionEnd === el.value.length) go(rr, cc + 1)
    else if (e.key === 'ArrowLeft' && cc > 0 && el.selectionStart === 0 && el.selectionEnd === 0) go(rr, cc - 1)
    else if (e.key === 'Tab' && !e.shiftKey && cc + 1 === cols(t) && rr + 1 < rows(t)) go(rr + 1, 0)
    else if (e.key === 'Tab' && e.shiftKey && cc === 0 && rr > 0) go(rr - 1, cols(t) - 1)
  }

  const onPaste = (e: React.ClipboardEvent<HTMLInputElement>, rr: number, cc: number) => {
    const res = pasteAt(t, rr, cc, e.clipboardData.getData('text'))
    if (!res) return
    e.preventDefault()
    setT(res.table)
    setMsg(res.truncated ? { tone: 'info', text: LIMIT } : null)
  }

  const runImport = (text: string) => {
    if (!text.trim()) return
    const res = parseTable(text)
    setT(res.table)
    setPos({ r: 0, c: 0 })
    setImportText('')
    setMsg(res.truncated ? { tone: 'info', text: LIMIT } : { tone: 'ok', text: `Imported ${rows(res.table)} rows and ${cols(res.table)} columns.` })
  }

  const btn = 'min-h-11'

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          Edit a table like a spreadsheet, then copy it as Markdown, an ASCII box, HTML, LaTeX or CSV. It does not calculate formulas or merge cells.
          Saved only in this browser.
        </p>

        <Page className="flex flex-col gap-3 p-4">
          <Section title="Table" actions={<Switch checked={t.header} onChange={(v) => setT({ ...t, header: v })} label="Header row" />}>
            <div ref={grid} className="overflow-auto rounded-d border border-d-border">
              <table className="border-collapse text-sm">
                <thead>
                  <tr>
                    <th className="w-8 bg-d-surface" />
                    {t.align.map((a, i) => (
                      <th key={i} className="min-w-36 bg-d-surface p-1 font-normal">
                        <div role="radiogroup" aria-label={`Column ${i + 1} alignment`} className="inline-flex overflow-hidden rounded-d border border-d-border bg-d-raised">
                          {ALIGNS.map(({ v, label, Icon }) => (
                            <button
                              key={v}
                              type="button"
                              role="radio"
                              aria-checked={a === v}
                              aria-label={`Align column ${i + 1} ${label}`}
                              title={`Align ${label}`}
                              onClick={() => setT({ ...t, align: t.align.map((x, j) => (j === i ? v : x)) })}
                              className={`flex h-11 w-11 cursor-pointer items-center justify-center focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-d-accent ${a === v ? 'bg-d-ink text-d-surface' : 'text-d-muted hover:bg-d-border/40'}`}
                            >
                              <Icon className="h-4 w-4" aria-hidden />
                            </button>
                          ))}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {t.cells.map((row, i) => (
                    <tr key={i}>
                      <th scope="row" className="bg-d-surface px-2 text-xs font-normal text-d-muted">{i + 1}</th>
                      {row.map((v, j) => (
                        <td key={j} className="border border-d-border p-0">
                          <input
                            data-cell={`${i}-${j}`}
                            aria-label={`Row ${i + 1}, column ${j + 1}`}
                            value={v}
                            onChange={(e) => setT(setCell(t, i, j, e.target.value))}
                            onFocus={() => setPos({ r: i, c: j })}
                            onKeyDown={(e) => onKey(e, i, j)}
                            onPaste={(e) => onPaste(e, i, j)}
                            className={`h-11 w-full min-w-36 bg-d-raised px-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-d-accent ${t.header && i === 0 ? 'font-semibold' : ''} ${t.align[j] === 'r' ? 'text-right' : t.align[j] === 'c' ? 'text-center' : ''}`}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-xs text-d-muted">
              Selected: row {r + 1}, column {c + 1}. Enter moves down, Tab moves right. Paste copied spreadsheet cells to fill the grid. Up to {MAX_ROWS} rows and {MAX_COLS} columns.
            </p>
            <div className="flex flex-wrap gap-2">
              <Btn size="lg" className={btn} onClick={() => apply(addRow(t, r), `Row limit is ${MAX_ROWS}.`, [r, c])}><Plus className="h-4 w-4" aria-hidden />Row above</Btn>
              <Btn size="lg" className={btn} onClick={() => apply(addRow(t, r + 1), `Row limit is ${MAX_ROWS}.`, [r + 1, c])}><Plus className="h-4 w-4" aria-hidden />Row below</Btn>
              <Btn size="lg" className={btn} disabled={rows(t) <= 1} onClick={() => apply(removeRow(t, r), '', [Math.max(0, Math.min(r, rows(t) - 2)), c])}><Minus className="h-4 w-4" aria-hidden />Remove row</Btn>
              <Btn size="lg" className={btn} disabled={r === 0} onClick={() => apply(moveRow(t, r, -1), '', [r - 1, c])}><ArrowUp className="h-4 w-4" aria-hidden />Move row up</Btn>
              <Btn size="lg" className={btn} disabled={r >= rows(t) - 1} onClick={() => apply(moveRow(t, r, 1), '', [r + 1, c])}><ArrowDown className="h-4 w-4" aria-hidden />Move row down</Btn>
            </div>
            <div className="flex flex-wrap gap-2">
              <Btn size="lg" className={btn} onClick={() => apply(addCol(t, c), `Column limit is ${MAX_COLS}.`, [r, c])}><Plus className="h-4 w-4" aria-hidden />Column left</Btn>
              <Btn size="lg" className={btn} onClick={() => apply(addCol(t, c + 1), `Column limit is ${MAX_COLS}.`, [r, c + 1])}><Plus className="h-4 w-4" aria-hidden />Column right</Btn>
              <Btn size="lg" className={btn} disabled={cols(t) <= 1} onClick={() => apply(removeCol(t, c), '', [r, Math.max(0, Math.min(c, cols(t) - 2))])}><Minus className="h-4 w-4" aria-hidden />Remove column</Btn>
              <Btn size="lg" className={btn} disabled={c === 0} onClick={() => apply(moveCol(t, c, -1), '', [r, c - 1])}><ArrowLeft className="h-4 w-4" aria-hidden />Move column left</Btn>
              <Btn size="lg" className={btn} disabled={c >= cols(t) - 1} onClick={() => apply(moveCol(t, c, 1), '', [r, c + 1])}><ArrowRight className="h-4 w-4" aria-hidden />Move column right</Btn>
              <Btn size="lg" variant="danger" className={btn} onClick={() => { setT(makeTable(3, 3)); setPos({ r: 0, c: 0 }); setMsg(null) }}>Clear table</Btn>
            </div>
            {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
          </Section>
        </Page>

        <Page className="flex flex-col gap-3 p-4">
          <Section title="Output" actions={<Seg label="Output format" value={fmt} onChange={setFmt} options={FORMATS.map((f) => ({ value: f.value, label: f.label }))} />}>
            <pre className="max-h-96 overflow-auto rounded-d bg-d-surface p-3 font-mono text-xs leading-relaxed" tabIndex={0} aria-label={`${cur.label} output`}>{out}</pre>
            <div className="flex flex-wrap gap-2">
              <CopyBtn value={out} label={`Copy ${cur.label}`} size="md" className="min-h-11" />
              <Btn size="lg" onClick={() => downloadBlob(new Blob([out], { type: `${cur.mime};charset=utf-8` }), `table.${cur.ext}`)}><Download className="h-4 w-4" aria-hidden />Download .{cur.ext}</Btn>
            </div>
          </Section>
        </Page>

        <Page className="flex flex-col gap-3 p-4">
          <Section title="Import">
            <FilePicker accept=".csv,.tsv,.md,.txt,text/csv,text/plain" label="Choose a CSV, TSV or Markdown file" onFiles={async (f) => runImport(await f[0].text())} />
            <Field id="ts-import" label="Or paste a table" hint="Markdown table, CSV or tab-separated text from Excel or Sheets. This replaces the current table.">
              <TextArea id="ts-import" rows={5} mono value={importText} onChange={(e) => setImportText(e.target.value)} placeholder={'| a | b |\n| --- | --- |\n| 1 | 2 |'} />
            </Field>
            <Btn size="lg" variant="primary" className="self-start" disabled={!importText.trim()} onClick={() => runImport(importText)}>Import and replace</Btn>
          </Section>
        </Page>
      </Column>
    </Scroll>
  )
}
