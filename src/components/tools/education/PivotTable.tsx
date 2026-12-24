'use client'

/** CSV Pivot Table & Aggregator: group a table by up to two row fields and one column field, then sum, average, count and more. */
import { useEffect, useMemo, useState } from 'react'
import { Download, Plus, X } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, TextArea, Select, Btn, IconBtn, CopyBtn, Switch, Section, Notice, Chip } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBlob } from '@/lib/image/util'
import { parseTable, inferTypes, mulberry32 } from '@/lib/education/charts.ts'
import { pivot, sortResult, percentOf, toGrid, gridToCsv, AGG_LABEL, type Agg, type Filter, type Op } from '@/lib/education/pivot.ts'

const OPS: Op[] = ['=', '!=', '>', '>=', '<', '<=', 'contains', 'not contains']
const AGGS = Object.keys(AGG_LABEL) as Agg[]
const MAX_ROWS = 500, MAX_COLS = 60

const SALES = 'Region,Product,Quarter,Sales,Units,Customer\nEast,Laptop,Q1,"12,400.50",8,c01\nEast,Phone,Q1,"6,200",12,c02\nEast,Laptop,Q2,"13,100",9,c03\nEast,Phone,Q2,"7,050.25",14,c01\nWest,Laptop,Q1,"9,800",6,c04\nWest,Phone,Q1,"5,400",10,c05\nWest,Laptop,Q2,"11,250",7,c04\nWest,Phone,Q2,,11,c06\nNorth,Laptop,Q1,"4,300",3,c07\nNorth,Phone,Q1,"3,900",7,c08\nNorth,Laptop,Q2,"5,150",4,c07\nNorth,Phone,Q2,"4,600",8,c09'
const GRADES = 'Student,Class,Subject,Score\nAda,7A,Maths,88\nAda,7A,Science,92\nBen,7A,Maths,71\nBen,7A,Science,65\nCara,7B,Maths,95\nCara,7B,Science,89\nDev,7B,Maths,58\nDev,7B,Science,74\nEli,7B,Maths,80\nEli,7B,Science,83\nFay,7A,Maths,67\nFay,7A,Science,70'
function orders(n: number): string {
  const rnd = mulberry32(11)
  const R = ['North', 'South', 'East', 'West'], C = ['Books', 'Toys', 'Tech', 'Food'], M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']
  const out = ['Region,Category,Month,Amount,Customer']
  for (let i = 0; i < n; i++) out.push(`${R[Math.floor(rnd() * 4)]},${C[Math.floor(rnd() * 4)]},${M[Math.floor(rnd() * 6)]},${(5 + rnd() * 495).toFixed(2)},c${Math.floor(rnd() * 200)}`)
  return out.join('\n')
}

const num = (v: unknown, d: number | null) => (typeof v === 'number' && Number.isFinite(v) ? v : d)

export default function PivotTable({ onOutput, initialState }: ToolProps) {
  const init = initialState ?? {}
  const [text, setText] = useState(typeof init.text === 'string' ? init.text : SALES)
  const [r1, setR1] = useState<number | null>(num(init.r1, null))
  const [r2, setR2] = useState<number | null>(num(init.r2, null))
  const [cF, setCF] = useState<number | null>(num(init.cF, null))
  const [vF, setVF] = useState<number | null>(num(init.vF, null))
  const [agg, setAgg] = useState<Agg>(AGGS.includes(init.agg as Agg) ? (init.agg as Agg) : 'sum')
  const [filters, setFilters] = useState<Filter[]>(Array.isArray(init.filters) ? (init.filters as Filter[]).filter((f) => f && typeof f.col === 'number' && OPS.includes(f.op) && typeof f.value === 'string').slice(0, 3) : [])
  const [totals, setTotals] = useState(init.totals !== false)
  const [rowSort, setRowSort] = useState<'label' | 'desc' | 'asc'>(init.rowSort === 'desc' || init.rowSort === 'asc' ? init.rowSort : 'label')
  const [colSort, setColSort] = useState<'label' | 'desc'>(init.colSort === 'desc' ? 'desc' : 'label')
  const [decimals, setDecimals] = useState(typeof init.decimals === 'string' ? init.decimals : 'auto')
  const [thousands, setThousands] = useState(init.thousands !== false)
  const [pct, setPct] = useState<'none' | 'row' | 'col' | 'total'>(init.pct === 'row' || init.pct === 'col' || init.pct === 'total' ? init.pct : 'none')
  const [heat, setHeat] = useState(init.heat !== false)
  const [err, setErr] = useState('')

  const table = useMemo(() => parseTable(text), [text])
  const types = useMemo(() => inferTypes(table.headers, table.rows), [table])
  const n = table.headers.length
  const textCols = types.map((t, i) => (t === 'text' ? i : -1)).filter((i) => i >= 0)
  const ok = (v: number | null) => v !== null && v >= -1 && v < n
  const effR1 = ok(r1) ? (r1 as number) : (textCols[0] ?? -1)
  const effR2 = ok(r2) && r2 !== effR1 ? (r2 as number) : -1
  const effC = ok(cF) && cF !== effR1 && cF !== effR2 ? (cF as number) : -1
  const effV = ok(vF) ? (vF as number) : types.findIndex((t, i) => t === 'number' && i !== effR1 && i !== effR2 && i !== effC)
  const rowFields = [effR1, effR2].filter((v) => v >= 0)
  const flt = filters.filter((f) => f.col >= 0 && f.col < n && f.value.trim() !== '')

  const needsValue = agg !== 'count' && effV < 0
  const base = pivot(table.rows, { rows: rowFields, col: effC >= 0 ? effC : null, val: effV >= 0 ? effV : null, agg: needsValue ? 'count' : agg, filters: flt })
  const sorted = sortResult(base, rowSort, colSort)
  const pctOk = (agg === 'sum' || agg === 'count') && pct !== 'none'
  const shown = pctOk ? percentOf(sorted, pct as 'row' | 'col' | 'total') : sorted

  const finite = shown.cells.flat().filter((v): v is number => v !== null)
  const lo = finite.length ? Math.min(...finite) : 0, hi = finite.length ? Math.max(...finite) : 0
  const nf = useMemo(() => new Intl.NumberFormat('en-US', decimals === 'auto' ? { maximumFractionDigits: 2, useGrouping: thousands } : { minimumFractionDigits: Number(decimals), maximumFractionDigits: Number(decimals), useGrouping: thousands }), [decimals, thousands])
  const fmt = (v: number | null) => (v === null ? '' : `${nf.format(v)}${pctOk ? '%' : ''}`)
  const hasCols = effC >= 0
  const rowNames = rowFields.map((c) => table.headers[c])
  const colName = effC >= 0 ? table.headers[effC] : ''
  const grid = toGrid(shown, rowNames, colName, { totals })
  const aggName = needsValue ? 'Count' : AGG_LABEL[agg]
  const title = `${aggName}${effV >= 0 ? ` of ${table.headers[effV]}` : ' of rows'}${rowNames.length ? ` by ${rowNames.join(' and ')}` : ''}${colName ? `, across ${colName}` : ''}`

  useEffect(() => {
    onOutput(
      { r1: effR1, r2: effR2, cF: effC, vF: effV, agg, filters, totals, rowSort, colSort, decimals, thousands, pct, heat, ...(text.length <= 4000 ? { text } : {}) },
      { title, groups: shown.rowKeys.length, grand: shown.grand },
    )
  }, [effR1, effR2, effC, effV, agg, filters, totals, rowSort, colSort, decimals, thousands, pct, heat, text, title, shown.rowKeys.length, shown.grand]) // eslint-disable-line react-hooks/exhaustive-deps

  const onFile = async (files: File[]) => {
    const f = files[0]
    if (!f) return
    if (f.size > 40 * 1024 * 1024) { setErr('That file is over 40 MB. Trim it first.'); return }
    setErr(''); setText(await f.text()); setR1(null); setR2(null); setCF(null); setVF(null); setFilters([])
  }
  const load = (t: string) => { setText(t); setR1(null); setR2(null); setCF(null); setVF(null); setFilters([]); setErr('') }
  const setFilter = (i: number, patch: Partial<Filter>) => setFilters(filters.map((f, k) => (k === i ? { ...f, ...patch } : f)))
  const heatStyle = (v: number | null) => {
    if (!heat || v === null || hi === lo) return undefined
    return { backgroundColor: `rgba(20,184,166,${(0.05 + 0.35 * ((v - lo) / (hi - lo))).toFixed(3)})` }
  }
  const fieldSelect = (id: string, label: string, value: number, set: (v: number) => void, none: string, exclude: number[] = []) => (
    <Field id={id} label={label}>
      <Select id={id} value={value} onChange={(e) => set(Number(e.target.value))}>
        <option value={-1}>{none}</option>
        {table.headers.map((h, i) => (exclude.includes(i) ? null : <option key={i} value={i}>{h}</option>))}
      </Select>
    </Field>
  )
  const bigText = text.length > 100_000
  const csvName = 'pivot-table.csv'
  const dataOk = n > 0 && table.rows.length > 0

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          Group a CSV by one or two row fields and an optional column field, then sum, average, count, find min, max or median. It does not join tables or write formulas, and text that is not a number is ignored by sum, average, min, max and median.
        </p>
        <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex min-w-0 flex-col gap-3 lg:col-start-2 lg:row-start-1">
            {!dataOk && <Notice tone="error">No data found. Paste a CSV with a header row, or load a file.</Notice>}
            {dataOk && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-semibold">{title}</h2>
                  <p className="text-xs text-d-muted">{shown.used} of {shown.total} rows used{shown.nonNumeric ? `, ${shown.nonNumeric} non-numeric value(s) skipped` : ''}</p>
                </div>
                {needsValue && <Notice>{AGG_LABEL[agg]} needs a value column. Pick one, showing row counts until then.</Notice>}
                {pct !== 'none' && !pctOk && <Notice>Percent view works with Sum and Count only. Showing real values.</Notice>}
                {hasCols && shown.colKeys.length > MAX_COLS && <Notice>Showing the first {MAX_COLS} of {shown.colKeys.length} columns. The export has all of them.</Notice>}
                {shown.rowKeys.length > MAX_ROWS && <Notice>Showing the first {MAX_ROWS} of {shown.rowKeys.length} groups. The export has all of them.</Notice>}
                <div className="max-h-[70vh] overflow-auto rounded-d border border-d-border bg-d-surface">
                  <table className="w-full border-collapse text-sm">
                    <caption className="sr-only">{title}</caption>
                    <thead className="sticky top-0 bg-d-raised">
                      <tr>
                        {rowNames.length ? rowNames.map((h) => <th key={h} scope="col" className="border-b border-d-border px-3 py-2 text-left font-semibold">{h}</th>) : <th scope="col" className="border-b border-d-border px-3 py-2 text-left font-semibold">All rows</th>}
                        {hasCols && shown.colKeys.slice(0, MAX_COLS).map((c) => <th key={c} scope="col" className="border-b border-d-border px-3 py-2 text-right font-semibold">{c}</th>)}
                        {(totals || !hasCols) && <th scope="col" className="border-b border-d-border px-3 py-2 text-right font-semibold">Total</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {shown.rowKeys.slice(0, MAX_ROWS).map((k, i) => (
                        <tr key={k.join('\u0001')} className="hover:bg-d-border/20">
                          {rowNames.length ? k.map((part, j) => <th key={j} scope="row" className="border-b border-d-border/60 px-3 py-1.5 text-left font-medium">{part}</th>) : <th scope="row" className="border-b border-d-border/60 px-3 py-1.5 text-left font-medium">All</th>}
                          {hasCols && shown.cells[i].slice(0, MAX_COLS).map((v, j) => <td key={j} style={heatStyle(v)} className="border-b border-d-border/60 px-3 py-1.5 text-right tabular-nums">{fmt(v)}</td>)}
                          {(totals || !hasCols) && <td className="border-b border-d-border/60 bg-d-raised/60 px-3 py-1.5 text-right font-semibold tabular-nums">{fmt(shown.rowTotals[i])}</td>}
                        </tr>
                      ))}
                    </tbody>
                    {totals && rowNames.length > 0 && (
                      <tfoot className="sticky bottom-0 bg-d-raised">
                        <tr>
                          <th scope="row" colSpan={rowNames.length} className="border-t border-d-border px-3 py-2 text-left font-semibold">Total</th>
                          {hasCols && shown.colTotals.slice(0, MAX_COLS).map((v, j) => <td key={j} className="border-t border-d-border px-3 py-2 text-right font-semibold tabular-nums">{fmt(v)}</td>)}
                          <td className="border-t border-d-border px-3 py-2 text-right font-semibold tabular-nums">{fmt(shown.grand)}</td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Btn size="sm" onClick={() => downloadBlob(new Blob([gridToCsv(grid)], { type: 'text/csv' }), csvName)}><Download className="h-3.5 w-3.5" aria-hidden />Pivot CSV</Btn>
                  <CopyBtn value={gridToCsv(grid, '\t')} label="Copy as TSV" />
                </div>
                {agg === 'avg' || agg === 'median' || agg === 'min' || agg === 'max' || agg === 'distinct' ? <p className="text-xs text-d-muted">Totals are worked out from the original rows (the overall {aggName.toLowerCase()}), not from the cells above.</p> : null}
              </>
            )}
          </div>

          <div className="mt-4 flex min-w-0 flex-col gap-4 rounded-d border border-d-border bg-d-surface p-3 lg:col-start-1 lg:row-start-1 lg:mt-0">
            <Section title="Data">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sample data">
                <Chip on={false} onClick={() => load(SALES)}>Sales by region</Chip>
                <Chip on={false} onClick={() => load(GRADES)}>Student grades</Chip>
                <Chip on={false} onClick={() => load(orders(3000))}>3,000 orders</Chip>
                <Chip on={false} onClick={() => load(orders(50000))}>50,000 orders</Chip>
              </div>
              {bigText ? (
                <Notice>Large table loaded ({table.rows.length.toLocaleString()} rows). <button type="button" className="underline" onClick={() => setText('')}>Clear it</button> to type again.</Notice>
              ) : (
                <TextArea mono rows={5} aria-label="CSV data with a header row" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} placeholder={'Region,Product,Sales\nEast,Laptop,1200'} />
              )}
              <FilePicker accept=".csv,.tsv,.txt,text/csv,text/plain" onFiles={onFile} label="Load a CSV file" hint="Drop, click, or paste (Ctrl+V)." className="min-h-14" />
              {err && <Notice tone="error">{err}</Notice>}
              {table.truncated && <Notice>Only the first 200,000 rows are used.</Notice>}
              {n > 0 && (
                <div className="flex flex-wrap gap-1" aria-label="Detected columns">
                  {table.headers.map((h, i) => <span key={i} className="rounded-d border border-d-border px-2 py-0.5 text-xs text-d-muted">{h} <span className="opacity-80">({types[i]})</span></span>)}
                </div>
              )}
            </Section>

            <Section title="Layout">
              {fieldSelect('pv-r1', 'Rows', effR1, setR1, '(none)')}
              {fieldSelect('pv-r2', 'Then by (optional)', effR2, setR2, '(none)', [effR1])}
              {fieldSelect('pv-c', 'Columns (optional)', effC, setCF, '(none)', [effR1, effR2])}
              {fieldSelect('pv-v', 'Values', effV, setVF, '(count rows)')}
              <Field id="pv-agg" label="Calculate">
                <Select id="pv-agg" value={agg} onChange={(e) => setAgg(e.target.value as Agg)}>{AGGS.map((a) => <option key={a} value={a}>{AGG_LABEL[a]}</option>)}</Select>
              </Field>
            </Section>

            <Section title="Filter rows" actions={filters.length < 3 ? <Btn size="sm" variant="quiet" onClick={() => setFilters([...filters, { col: Math.max(0, effR1), op: '=', value: '' }])}><Plus className="h-3.5 w-3.5" aria-hidden />Add</Btn> : undefined}>
              {filters.length === 0 && <p className="text-xs text-d-muted">No filters. Every row is used.</p>}
              {filters.map((f, i) => (
                <div key={i} className="grid grid-cols-[1fr_auto] items-end gap-2">
                  <div className="grid grid-cols-2 gap-2">
                    <Select aria-label={`Filter ${i + 1} column`} value={f.col} onChange={(e) => setFilter(i, { col: Number(e.target.value) })}>{table.headers.map((h, c) => <option key={c} value={c}>{h}</option>)}</Select>
                    <Select aria-label={`Filter ${i + 1} operator`} value={f.op} onChange={(e) => setFilter(i, { op: e.target.value as Op })}>{OPS.map((o) => <option key={o} value={o}>{o}</option>)}</Select>
                    <TextInput className="col-span-2" aria-label={`Filter ${i + 1} value`} value={f.value} onChange={(e) => setFilter(i, { value: e.target.value })} placeholder="value" />
                  </div>
                  <IconBtn label={`Remove filter ${i + 1}`} onClick={() => setFilters(filters.filter((_, k) => k !== i))}><X className="h-4 w-4" aria-hidden /></IconBtn>
                </div>
              ))}
            </Section>

            <Section title="Show">
              <div className="grid grid-cols-2 gap-2">
                <Field id="pv-rs" label="Sort rows">
                  <Select id="pv-rs" value={rowSort} onChange={(e) => setRowSort(e.target.value as 'label' | 'desc' | 'asc')}>
                    <option value="label">By label</option><option value="desc">Total, high to low</option><option value="asc">Total, low to high</option>
                  </Select>
                </Field>
                <Field id="pv-cs" label="Sort columns">
                  <Select id="pv-cs" value={colSort} onChange={(e) => setColSort(e.target.value as 'label' | 'desc')}>
                    <option value="label">By label</option><option value="desc">Total, high to low</option>
                  </Select>
                </Field>
                <Field id="pv-dec" label="Decimals">
                  <Select id="pv-dec" value={decimals} onChange={(e) => setDecimals(e.target.value)}>
                    <option value="auto">Auto (up to 2)</option>{[0, 1, 2, 3, 4].map((d) => <option key={d} value={String(d)}>{d}</option>)}
                  </Select>
                </Field>
                <Field id="pv-pct" label="As percent of">
                  <Select id="pv-pct" value={pct} onChange={(e) => setPct(e.target.value as 'none' | 'row' | 'col' | 'total')}>
                    <option value="none">Real values</option><option value="row">Row total</option><option value="col">Column total</option><option value="total">Grand total</option>
                  </Select>
                </Field>
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                <Switch checked={totals} onChange={setTotals} label="Totals" />
                <Switch checked={thousands} onChange={setThousands} label="Thousands separator" />
                <Switch checked={heat} onChange={setHeat} label="Heat shading" />
              </div>
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
