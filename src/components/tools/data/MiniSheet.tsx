'use client'

// Mini spreadsheet: typed grid with Excel-style formulas. Imports and exports CSV and .xlsx on the device.
// Does not upload anything, does not save cell contents: only the grid size is remembered.
import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { Table2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Btn, Chip, Notice, TextInput } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import {
  addrOf, colLetters, displayValue, evaluateSheet, isErr, parseClipboard, toCsvText, type Value,
} from '@/lib/data/formula'

const loadXlsx = () => import('@/lib/data/mini-xlsx')

const DEFAULT_ROWS = 50
const DEFAULT_COLS = 10
const MAX_ROWS = 200
const MAX_COLS = 26

const EXAMPLES: { en: string; id: string; cells: Record<string, string> }[] = [
  {
    en: 'Invoice total', id: 'Total faktur',
    cells: {
      A1: 'Item', B1: 'Qty', C1: 'Price', D1: 'Total',
      A2: 'Kopi', B2: '2', C2: '15000', D2: '=B2*C2',
      A3: 'Teh', B3: '3', C3: '8000', D3: '=B3*C3',
      A4: 'Gula', B4: '1', C4: '12000', D4: '=B4*C4',
      A5: 'Sum', D5: '=SUM(D2:D4)', E5: '=IF(D5>50000,"Discount","No discount")',
    },
  },
  {
    en: 'Lookup and count', id: 'Cari dan hitung',
    cells: {
      A1: 'Code', B1: 'Name', C1: 'Status',
      A2: 'P01', B2: 'Ana Putri', C2: 'Active',
      A3: 'P02', B3: 'Budi Santoso', C3: 'Inactive',
      A4: 'P03', B4: 'Citra Dewi', C4: 'Active',
      E1: 'Lookup code', F1: 'P02',
      E2: 'Name', F2: '=VLOOKUP(F1,A2:B4,2)',
      E3: 'Active count', F3: '=COUNTIF(C2:C4,"Active")',
    },
  },
  {
    en: 'Cycle demo', id: 'Contoh sirkular',
    cells: { A1: '=B1+1', B1: '=A1*2', C1: '=A1' },
  },
]

type Grid = Record<string, string>

export default function MiniSheet({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [rows, setRows] = useState(() => clampNum(initialState?.rows, DEFAULT_ROWS, DEFAULT_ROWS, MAX_ROWS))
  const [cols, setCols] = useState(() => clampNum(initialState?.cols, DEFAULT_COLS, DEFAULT_COLS, MAX_COLS))
  const [raw, setRaw] = useState<Grid>(EXAMPLES[0].cells)
  const [active, setActive] = useState('A1')
  const [editing, setEditing] = useState('')
  const [notice, setNotice] = useState<{ tone: 'error' | 'ok' | 'info'; text: string } | null>(null)
  const cellRefs = useRef(new Map<string, HTMLInputElement>())

  // Only the grid size is remembered. Cell contents never leave this tab.
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  useEffect(() => { emit.current({ rows, cols }, {}) }, [rows, cols])

  const result = useMemo(() => evaluateSheet(raw), [raw])
  const errorCells = useMemo(() => Object.keys(result.values).filter((k) => isErr(result.values[k])), [result])

  const setCell = (addr: string, text: string) => {
    setRaw((prev) => {
      const next = { ...prev }
      if (text === '') delete next[addr]
      else next[addr] = text
      return next
    })
  }

  const focusCell = (r: number, c: number) => {
    const nr = Math.min(rows, Math.max(1, r)), nc = Math.min(cols, Math.max(1, c))
    const addr = addrOf(nr, nc)
    setActive(addr)
    cellRefs.current.get(addr)?.focus()
  }

  const onCellKey = (e: KeyboardEvent<HTMLInputElement>, r: number, c: number) => {
    const input = e.currentTarget
    if (e.key === 'Enter') { e.preventDefault(); focusCell(r + 1, c) }
    else if (e.key === 'ArrowDown') { e.preventDefault(); focusCell(r + 1, c) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); focusCell(r - 1, c) }
    else if (e.key === 'ArrowLeft' && input.selectionStart === 0 && input.selectionEnd === 0) { e.preventDefault(); focusCell(r, c - 1) }
    else if (e.key === 'ArrowRight' && input.selectionStart === input.value.length) { e.preventDefault(); focusCell(r, c + 1) }
  }

  const onGridPaste = (e: ClipboardEvent) => {
    const text = e.clipboardData.getData('text/plain')
    if (!text.includes('\t') && !text.includes('\n')) return // single value: normal paste into the cell
    e.preventDefault()
    const m = parseClipboard(text)
    const [ar, ac] = splitAddr(active)
    const next = { ...raw }
    let w = 0
    m.forEach((line, dr) => line.forEach((v, dc) => {
      const r = ar + dr, c = ac + dc
      if (r > MAX_ROWS || c > MAX_COLS) return
      const addr = addrOf(r, c)
      if (v === '') delete next[addr]
      else next[addr] = v
      w++
    }))
    setRaw(next)
    setRows((n) => Math.max(n, Math.min(MAX_ROWS, ar + m.length - 1)))
    setCols((n) => Math.max(n, Math.min(MAX_COLS, ac + Math.max(...m.map((l) => l.length)) - 1)))
    setNotice({ tone: 'ok', text: tx(`Pasted ${w} cells.`, `${w} sel ditempel.`) })
  }

  const importFile = async (files: File[]) => {
    const f = files[0]
    try {
      const l = await loadXlsx()
      const got = l.readSheetFile(f.name, await f.arrayBuffer())
      const rowsOut = Math.min(MAX_ROWS, Math.max(DEFAULT_ROWS, got.rows))
      const colsOut = Math.min(MAX_COLS, Math.max(DEFAULT_COLS, got.cols))
      setRaw(got.raw)
      setRows(rowsOut)
      setCols(colsOut)
      const clipped = got.rows > MAX_ROWS || got.cols > MAX_COLS
      setNotice({
        tone: clipped ? 'info' : 'ok',
        text: clipped
          ? tx(`Imported ${f.name}. The grid holds up to ${MAX_ROWS} rows and ${MAX_COLS} columns; the rest was left out.`, `${f.name} diimpor. Grid memuat maksimal ${MAX_ROWS} baris dan ${MAX_COLS} kolom; sisanya tidak dimasukkan.`)
          : tx(`Imported ${f.name}: ${got.formulas} formulas kept.`, `${f.name} diimpor: ${got.formulas} rumus dipertahankan.`),
      })
    } catch {
      setNotice({ tone: 'error', text: tx('This file could not be read. Try .xlsx or CSV.', 'File ini tidak bisa dibaca. Coba .xlsx atau CSV.') })
    }
  }

  const usedBox = () => {
    let maxR = 1, maxC = 1
    for (const k of Object.keys(raw)) {
      const m = /^([A-Z]+)(\d+)$/.exec(k)
      if (!m) continue
      maxR = Math.max(maxR, Number(m[2]))
      maxC = Math.max(maxC, colIndexOf(m[1]))
    }
    return { maxR, maxC }
  }

  const exportCsv = () => {
    const { maxR, maxC } = usedBox()
    const matrix: string[][] = []
    for (let r = 1; r <= maxR; r++) {
      const line: string[] = []
      for (let c = 1; c <= maxC; c++) line.push(displayValue(result.values[addrOf(r, c)]))
      matrix.push(line)
    }
    downloadBlob(new Blob(['\uFEFF' + toCsvText(matrix)], { type: 'text/csv;charset=utf-8' }), 'sheet.csv')
  }

  const exportXlsx = async () => {
    const l = await loadXlsx()
    const bytes = l.sheetToXlsx(raw, result, rows, cols)
    downloadBlob(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'sheet.xlsx')
  }

  const activeRaw = raw[active] ?? ''
  const activeResult: Value | undefined = result.values[active]
  const precedents = result.precedents[active] ?? []
  const parseError = result.errors[active]

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="flex items-center gap-2 font-display text-lg font-semibold">
            <Table2 className="h-5 w-5 text-d-muted" aria-hidden />
            {tx('Mini Spreadsheet with Formulas', 'Spreadsheet Mini dengan Rumus')}
          </h1>
          <p className="text-sm text-d-muted">
            {tx('Type values and formulas like Excel (=SUM(A1:A3)). Imports and exports CSV and .xlsx.', 'Ketik nilai dan rumus seperti Excel (=SUM(A1:A3)). Impor dan ekspor CSV dan .xlsx.')}
          </p>
          <p className="text-sm text-d-muted">
            {tx('Not a full Excel: about 20 functions, no charts, no multiple sheets. Nothing is uploaded.', 'Bukan Excel penuh: sekitar 20 fungsi, tanpa grafik, tanpa banyak lembar. Tidak ada yang diunggah.')}
          </p>
        </header>

        <Section title={tx('Try an example', 'Coba contoh')}>
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((ex) => (
              <Chip key={ex.en} on={false} onClick={() => { setRaw(ex.cells); setNotice(null); setActive('A1') }}>
                {tx(ex.en, ex.id)}
              </Chip>
            ))}
          </div>
        </Section>

        <Section title={tx('Formula bar', 'Bilah rumus')}>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="w-14 shrink-0 font-mono text-sm text-d-muted">{active}</span>
            <TextInput
              aria-label={tx(`Contents of ${active}`, `Isi ${active}`)}
              mono
              value={activeRaw}
              onChange={(e) => setCell(active, e.target.value)}
              placeholder={tx('Type a value or =formula', 'Ketik nilai atau =rumus')}
              className="min-h-11 flex-1"
            />
          </div>
          <div className="text-sm">
            <p>
              <span className="text-d-muted">{tx('Result', 'Hasil')}: </span>
              <span className="font-mono">{displayValue(activeResult) || '-'}</span>
            </p>
            {activeRaw.startsWith('=') && (
              <p className="text-d-muted">
                {tx('Depends on', 'Bergantung pada')}: {precedents.length ? precedents.join(', ') : '-'}
              </p>
            )}
            {parseError && (
              <p role="alert" className="text-red-700 dark:text-red-300">
                {tx('Formula problem', 'Masalah rumus')}: {parseError}
              </p>
            )}
          </div>
        </Section>

        {errorCells.length > 0 && (
          <Notice tone="error">
            {tx(`${errorCells.length} cell(s) show an error. `, `${errorCells.length} sel menampilkan galat. `)}
            {result.cyclic.length > 0 && tx(`Circular reference at ${result.cyclic.join(', ')}.`, `Referensi sirkular di ${result.cyclic.join(', ')}.`)}
          </Notice>
        )}
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

        <Section
          title={tx('Grid', 'Grid')}
          actions={
            <div className="flex flex-wrap gap-2">
              <Btn size="sm" onClick={() => setRows((n) => Math.min(MAX_ROWS, n + 20))} disabled={rows >= MAX_ROWS}>
                {tx('+20 rows', '+20 baris')}
              </Btn>
              <Btn size="sm" onClick={() => setCols((n) => Math.min(MAX_COLS, n + 2))} disabled={cols >= MAX_COLS}>
                {tx('+2 columns', '+2 kolom')}
              </Btn>
            </div>
          }
        >
          <div className="max-h-[28rem] overflow-auto rounded-d border border-d-border" onPaste={onGridPaste}>
            <table className="border-collapse text-sm">
              <thead className="sticky top-0 z-10 bg-d-raised">
                <tr>
                  <th scope="col" className="w-10 border border-d-border px-2 py-1 text-xs font-medium text-d-muted">#</th>
                  {Array.from({ length: cols }, (_, i) => (
                    <th key={i} scope="col" className="min-w-28 border border-d-border px-2 py-1 text-xs font-medium text-d-muted">
                      {colLetters(i + 1)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: rows }, (_, ri) => ri + 1).map((r) => (
                  <tr key={r}>
                    <th scope="row" className="border border-d-border bg-d-raised px-2 py-1 text-center text-xs font-normal text-d-muted">{r}</th>
                    {Array.from({ length: cols }, (_, ci) => ci + 1).map((c) => {
                      const addr = addrOf(r, c)
                      const v = result.values[addr]
                      const isNum = typeof v === 'number'
                      return (
                        <td key={addr} className="border border-d-border p-0">
                          <input
                            ref={(el) => { if (el) cellRefs.current.set(addr, el); else cellRefs.current.delete(addr) }}
                            aria-label={addr}
                            value={editing === addr ? (raw[addr] ?? '') : displayValue(v)}
                            onFocus={() => { setActive(addr); setEditing(addr) }}
                            onBlur={() => setEditing((e) => (e === addr ? '' : e))}
                            onChange={(e) => setCell(addr, e.target.value)}
                            onKeyDown={(e) => onCellKey(e, r, c)}
                            readOnly={editing !== addr}
                            className={`h-11 w-28 min-w-0 bg-transparent px-2 font-mono text-[13px] outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-d-accent sm:h-8 ${isNum ? 'text-right' : ''} ${isErr(v) ? 'text-red-700 dark:text-red-300' : ''} ${active === addr ? 'bg-d-accent/10' : ''}`}
                          />
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-d-muted">
            {tx('Arrow keys and Enter move. Paste a block from Excel or Google Sheets (Ctrl+V) to fill cells.', 'Tombol panah dan Enter untuk pindah. Tempel blok dari Excel atau Google Sheets (Ctrl+V) untuk mengisi sel.')}
          </p>
        </Section>

        <Section title={tx('Import and export', 'Impor dan ekspor')}>
          <FilePicker
            accept=".xlsx,.xls,.ods,.csv,.tsv,.txt"
            label={tx('Import .xlsx or CSV', 'Impor .xlsx atau CSV')}
            hint={tx('Replaces the grid. Reads the first sheet only.', 'Mengganti isi grid. Hanya membaca lembar pertama.')}
            onFiles={importFile}
          />
          <div className="flex flex-wrap gap-2">
            <Btn variant="secondary" onClick={exportCsv} disabled={Object.keys(raw).length === 0}>
              {tx('Export CSV (values)', 'Ekspor CSV (nilai)')}
            </Btn>
            <Btn variant="primary" onClick={exportXlsx} disabled={Object.keys(raw).length === 0}>
              {tx('Export .xlsx (keeps formulas)', 'Ekspor .xlsx (rumus tetap)')}
            </Btn>
            <Btn variant="quiet" onClick={() => { setRaw({}); setNotice(null) }}>
              {tx('Clear sheet', 'Kosongkan lembar')}
            </Btn>
          </div>
          <p className="text-xs text-d-muted">
            {tx('CSV keeps computed values only. The .xlsx file keeps each formula and its last value.', 'CSV hanya menyimpan nilai hasil. File .xlsx menyimpan setiap rumus beserta nilai terakhirnya.')}
          </p>
        </Section>
      </Column>
    </Scroll>
  )
}

// ponytail: no sorting, no merged cells, no number formats or dates, no multiple sheets. Add when a user needs them.

function clampNum(v: unknown, d: number, min: number, max: number): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : d
}

function splitAddr(addr: string): [number, number] {
  const m = /^([A-Z]+)(\d+)$/.exec(addr)
  return m ? [Number(m[2]), colIndexOf(m[1])] : [1, 1]
}

function colIndexOf(letters: string): number {
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n
}
