'use client'

/** Chart & Graph Builder: paste or load a table, pick columns, get an accessible SVG chart. Everything stays in the browser. */
import { useEffect, useMemo, useRef, useState } from 'react'
import Papa from 'papaparse'
import { Download, Image as ImageIcon, Plus } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, TextArea, Select, Seg, Btn, CopyBtn, Switch, Section, Notice, Chip } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { canvasToBlob, downloadBlob } from '@/lib/image/util'
import { parseTable, inferTypes, parseNum, renderChart, sortByFirst, PALETTES, type ChartType, type ChartSpec } from '@/lib/education/charts.ts'

const TYPES: { value: ChartType; label: string }[] = [
  { value: 'bar', label: 'Bar' }, { value: 'line', label: 'Line' }, { value: 'area', label: 'Area' }, { value: 'scatter', label: 'Scatter' },
  { value: 'pie', label: 'Pie / donut' }, { value: 'hist', label: 'Histogram' }, { value: 'box', label: 'Box plot' },
]
const SIZES: Record<string, { label: string; w: number; h: number }> = {
  wide: { label: 'Wide 800 x 480', w: 800, h: 480 }, slide: { label: 'Slide 960 x 540', w: 960, h: 540 },
  square: { label: 'Square 600 x 600', w: 600, h: 600 }, compact: { label: 'Compact 600 x 360', w: 600, h: 360 },
}
const HIST_SCORES = [52, 58, 61, 63, 64, 66, 67, 68, 69, 70, 71, 72, 72, 73, 74, 75, 75, 76, 77, 78, 78, 79, 80, 81, 82, 83, 84, 85, 86, 88, 89, 91, 92, 94, 95, 97, 45, 49, 55, 60]

interface Sample { name: string; text: string; type: ChartType; x: number | null; y: number[] | null; title: string; xTitle: string; yTitle: string }
const SAMPLES: Sample[] = [
  { name: 'Monthly sales (bar)', type: 'bar', x: 0, y: [1, 2, 3], title: 'Sales by channel', xTitle: 'Month', yTitle: 'Units sold',
    text: 'Month,Online,Store,Phone\nJan,120,200,40\nFeb,135,185,38\nMar,160,190,45\nApr,190,210,42\nMay,230,205,50\nJun,260,220,48' },
  { name: 'Temperature vs sales (scatter)', type: 'scatter', x: 0, y: [1], title: 'Hot days, more ice cream', xTitle: 'Temperature (C)', yTitle: 'Sales ($)',
    text: 'Temp (C),Ice cream sales ($)\n14,215\n16,325\n18,185\n19,332\n22,406\n23,522\n25,412\n26,614\n28,544\n30,421\n31,445\n33,408\n35,707\n37,610' },
  { name: 'Exam scores (histogram)', type: 'hist', x: null, y: [0], title: 'Exam scores', xTitle: 'Score', yTitle: 'Students',
    text: `Score\n${HIST_SCORES.join('\n')}` },
  { name: 'Browser share (pie)', type: 'pie', x: 0, y: [1], title: 'Browser share', xTitle: '', yTitle: '',
    text: 'Browser,Share %\nChrome,65\nSafari,19\nEdge,5\nFirefox,3\nSamsung,2.5\nOther,5.5' },
  { name: 'Class heights (box)', type: 'box', x: null, y: [0, 1, 2], title: 'Height by class', xTitle: '', yTitle: 'Height (cm)',
    text: 'Class A,Class B,Class C\n150,152,158\n153,155,160\n155,158,162\n157,160,163\n158,161,165\n160,162,166\n161,164,168\n163,165,170\n165,168,172\n168,170,175\n172,171,199\n190,174,178' },
  { name: 'Population trend (line)', type: 'line', x: 0, y: [1, 2], title: 'Population (millions)', xTitle: 'Year', yTitle: 'Millions',
    text: 'Year,Indonesia,Japan\n1990,181,124\n2000,212,127\n2010,244,128\n2020,274,126\n2023,278,124' },
]

const str = (v: unknown, d: string) => (typeof v === 'string' ? v : d)
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d)

export default function ChartBuilder({ onOutput, initialState }: ToolProps) {
  const s0 = SAMPLES[0]
  const init = initialState ?? {}
  const [text, setText] = useState(str(init.text, s0.text))
  const [type, setType] = useState<ChartType>(oneOf(init.type, TYPES.map((t) => t.value), s0.type))
  const [xCol, setXCol] = useState<number | null>(typeof init.xCol === 'number' ? init.xCol : s0.x)
  const [yCols, setYCols] = useState<number[] | null>(Array.isArray(init.yCols) ? (init.yCols as unknown[]).filter((n): n is number => typeof n === 'number') : s0.y)
  const [title, setTitle] = useState(str(init.title, s0.title))
  const [xTitle, setXTitle] = useState(str(init.xTitle, s0.xTitle))
  const [yTitle, setYTitle] = useState(str(init.yTitle, s0.yTitle))
  const [palette, setPalette] = useState(oneOf(init.palette, Object.keys(PALETTES), 'safe'))
  const [legend, setLegend] = useState<'right' | 'bottom' | 'none'>(oneOf(init.legend, ['right', 'bottom', 'none'] as const, 'right'))
  const [grid, setGrid] = useState(bool(init.grid, true))
  const [logY, setLogY] = useState(bool(init.logY, false))
  const [labels, setLabels] = useState(bool(init.labels, false))
  const [stacked, setStacked] = useState(bool(init.stacked, false))
  const [donut, setDonut] = useState(bool(init.donut, false))
  const [sort, setSort] = useState<'none' | 'asc' | 'desc'>(oneOf(init.sort, ['none', 'asc', 'desc'] as const, 'none'))
  const [size, setSize] = useState(oneOf(init.size, Object.keys(SIZES), 'wide'))
  const [binMode, setBinMode] = useState<'fd' | 'count'>(oneOf(init.binMode, ['fd', 'count'] as const, 'fd'))
  const [binCount, setBinCount] = useState(typeof init.binCount === 'number' ? init.binCount : 10)
  const [view, setView] = useState<'text' | 'grid'>('text')
  const [tip, setTip] = useState('')
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const wrap = useRef<HTMLDivElement>(null)

  const table = useMemo(() => parseTable(text), [text])
  const types = useMemo(() => inferTypes(table.headers, table.rows), [table])
  const nCols = table.headers.length
  const defX = types.findIndex((t) => t === 'text')
  const effX = xCol !== null && xCol >= -1 && xCol < nCols ? xCol : defX
  const autoY = types.map((t, i) => (t === 'number' && i !== effX ? i : -1)).filter((i) => i >= 0).slice(0, 4)
  const effY = (yCols ?? autoY).filter((c) => c >= 0 && c < nCols)
  const yKey = effY.join(',')
  const limit = type === 'hist' || type === 'box' ? Infinity : 2000
  const szW = (SIZES[size] ?? SIZES.wide).w
  const szH = (SIZES[size] ?? SIZES.wide).h

  const built = (() => {
    const rows = table.rows.length > limit ? table.rows.slice(0, limit) : table.rows
    let cats = rows.map((r, i) => (effX >= 0 ? r[effX] || '(blank)' : String(i + 1)))
    let xNums: (number | null)[] = rows.map((r, i) => (effX >= 0 ? parseNum(r[effX]) : i + 1))
    if (xNums.every((v) => v === null)) xNums = rows.map((_, i) => i + 1)
    let series = (yKey ? yKey.split(',').map(Number) : []).map((c) => ({ name: table.headers[c], values: rows.map((r) => parseNum(r[c])) }))
    const srt = sortByFirst(cats, xNums, series, type === 'hist' || type === 'box' || type === 'scatter' ? 'none' : sort)
    cats = srt.cats; xNums = srt.xNums; series = srt.series
    const spec: ChartSpec = { type, title, xTitle, yTitle, categories: cats, xNums, series, stacked, donut, palette, legend, grid, logY, labels, width: szW, height: szH, binMode, binCount }
    return { spec, out: renderChart(spec), clipped: table.rows.length > limit }
  })()

  useEffect(() => {
    onOutput(
      { type, xCol: effX, yCols: yKey ? yKey.split(',').map(Number) : [], title, xTitle, yTitle, palette, legend, grid, logY, labels, stacked, donut, sort, size, binMode, binCount, ...(text.length <= 4000 ? { text } : {}) },
      { summary: built.out.summary },
    )
  }, [type, effX, yKey, title, xTitle, yTitle, palette, legend, grid, logY, labels, stacked, donut, sort, size, binMode, binCount, text, built.out.summary]) // eslint-disable-line react-hooks/exhaustive-deps

  const loadSample = (s: Sample) => {
    setText(s.text); setType(s.type); setXCol(s.x === null ? -1 : s.x); setYCols(s.y)
    setTitle(s.title); setXTitle(s.xTitle); setYTitle(s.yTitle); setTip(''); setMsg(null)
  }
  const onFile = async (files: File[]) => {
    const f = files[0]
    if (!f) return
    if (f.size > 25 * 1024 * 1024) { setMsg({ tone: 'error', text: 'That file is over 25 MB. Trim it to the columns you need first.' }); return }
    setText(await f.text()); setXCol(null); setYCols(null); setMsg(null)
  }
  const toggleY = (c: number) => {
    const cur = effY
    setYCols(cur.includes(c) ? cur.filter((v) => v !== c) : [...cur, c].sort((a, b) => a - b))
  }
  const writeGrid = (headers: string[], rows: string[][]) => setText(Papa.unparse([headers, ...rows]))
  const setCell = (r: number, c: number, v: string) => {
    if (r < 0) { const h = [...table.headers]; h[c] = v; writeGrid(h, table.rows) } else { const rows = table.rows.map((x) => x.slice()); rows[r][c] = v; writeGrid(table.headers, rows) }
  }

  const fileBase = `chart-${type}`
  const svgBlob = () => new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${built.out.svg}`], { type: 'image/svg+xml' })
  const pngBlob = async (scale: number): Promise<Blob | null> => {
    const url = URL.createObjectURL(svgBlob())
    try {
      const img = new window.Image()
      await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('decode')); img.src = url })
      const c = document.createElement('canvas')
      c.width = szW * scale; c.height = szH * scale
      const ctx = c.getContext('2d')
      if (!ctx) return null
      ctx.drawImage(img, 0, 0, c.width, c.height)
      return await canvasToBlob(c, 'image/png')
    } finally { URL.revokeObjectURL(url) }
  }
  const savePng = async (scale: number) => {
    const b = await pngBlob(scale).catch(() => null)
    if (!b) setMsg({ tone: 'error', text: 'Could not draw the PNG in this browser. Use the SVG download instead.' })
    else downloadBlob(b, `${fileBase}${scale === 2 ? '@2x' : ''}.png`)
  }
  const copyImage = async () => {
    try {
      if (!('ClipboardItem' in window)) throw new Error('unsupported')
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob(2).then((b) => { if (!b) throw new Error('png'); return b }) })])
      setMsg({ tone: 'ok', text: 'Chart copied as an image.' })
    } catch { setMsg({ tone: 'error', text: 'This browser cannot copy images. Download the PNG instead.' }) }
  }

  const showTip = (t: EventTarget | null) => {
    const el = (t as Element | null)?.closest?.('[data-tip]')
    if (el) setTip(el.getAttribute('data-tip') ?? '')
  }
  const onKey = (e: React.KeyboardEvent) => {
    const target = e.target as Element
    if (!target.getAttribute?.('data-tip')) return
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' ? built.out.stride : e.key === 'ArrowUp' ? -built.out.stride : 0
    if (!d) return
    const all = Array.from(wrap.current?.querySelectorAll('[data-tip]') ?? [])
    const i = all.indexOf(target)
    const next = all[Math.min(all.length - 1, Math.max(0, i + d))] as unknown as HTMLElement | undefined
    if (next) { e.preventDefault(); next.focus() }
  }

  const bigText = text.length > 100_000
  const needX = type === 'bar' || type === 'line' || type === 'area' || type === 'scatter' || type === 'pie'

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          Turn a table into a bar, line, area, scatter, pie, histogram or box chart you can save as SVG or PNG. It draws what you give it; it does not fit trendlines or clean messy data.
        </p>
        <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex min-w-0 flex-col gap-3 lg:col-start-2 lg:row-start-1">
            <div className="rounded-d border border-d-border bg-d-surface p-3">
              <div
                ref={wrap}
                role="group"
                aria-label={built.out.summary}
                onPointerOver={(e) => showTip(e.target)}
                onPointerDown={(e) => showTip(e.target)}
                onFocus={(e) => showTip(e.target)}
                onKeyDown={onKey}
                className="mx-auto max-w-full overflow-hidden rounded-d bg-white [&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
                style={{ maxWidth: szW }}
                dangerouslySetInnerHTML={{ __html: built.out.svg }}
              />
              <p aria-live="polite" className="mt-2 min-h-5 text-sm text-d-ink">{tip || <span className="text-d-muted">Hover, tap or Tab to a mark to read its value. Arrow keys move between marks.</span>}</p>
            </div>
            {built.out.note && <Notice>{built.out.note}</Notice>}
            {built.clipped && <Notice>Plotting the first 2000 of {table.rows.length} rows to stay fast. Histogram and box plot use every row.</Notice>}
            {type === 'scatter' && effX >= 0 && types[effX] !== 'number' && <Notice>The X column is not numeric, so points use row numbers 1, 2, 3 for X.</Notice>}
            {logY && type === 'hist' && <Notice>Log axis does not apply to histograms or pies.</Notice>}
            {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
            <div className="flex flex-wrap gap-2">
              <Btn size="sm" onClick={() => downloadBlob(svgBlob(), `${fileBase}.svg`)}><Download className="h-3.5 w-3.5" aria-hidden />SVG</Btn>
              <Btn size="sm" onClick={() => savePng(1)}><Download className="h-3.5 w-3.5" aria-hidden />PNG 1x</Btn>
              <Btn size="sm" onClick={() => savePng(2)}><Download className="h-3.5 w-3.5" aria-hidden />PNG 2x</Btn>
              <Btn size="sm" onClick={() => downloadBlob(new Blob([built.out.csv], { type: 'text/csv' }), `${fileBase}-data.csv`)}><Download className="h-3.5 w-3.5" aria-hidden />Data CSV</Btn>
              <Btn size="sm" onClick={copyImage}><ImageIcon className="h-3.5 w-3.5" aria-hidden />Copy image</Btn>
              <CopyBtn value={built.out.csv} label="Copy data" />
            </div>
            <details className="rounded-d border border-d-border bg-d-surface p-3">
              <summary className="cursor-pointer text-sm font-medium">Show data table</summary>
              <div className="mt-2 max-h-72 overflow-auto">
                <table className="w-full text-left text-xs">
                  <caption className="sr-only">{built.out.summary}</caption>
                  <thead><tr>{built.out.head.map((h, i) => <th key={i} scope="col" className="border-b border-d-border px-2 py-1 font-semibold">{h}</th>)}</tr></thead>
                  <tbody>
                    {built.out.rows.slice(0, 200).map((r, i) => (
                      <tr key={i}>{r.map((c, j) => <td key={j} className="border-b border-d-border/60 px-2 py-1 tabular-nums">{c === null ? '' : String(c)}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
                {built.out.rows.length > 200 && <p className="py-1 text-xs text-d-muted">First 200 rows shown. Downloads have all of them.</p>}
              </div>
            </details>
          </div>

          <div className="mt-4 flex min-w-0 flex-col gap-4 rounded-d border border-d-border bg-d-surface p-3 lg:col-start-1 lg:row-start-1 lg:mt-0">
            <Section title="Data" actions={<Seg<'text' | 'grid'> label="Data editor" value={view} onChange={setView} options={[{ value: 'text', label: 'Text' }, { value: 'grid', label: 'Grid' }]} />}>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sample datasets">
                {SAMPLES.map((s) => <Chip key={s.name} on={false} onClick={() => loadSample(s)}>{s.name}</Chip>)}
              </div>
              {view === 'text' ? (
                bigText ? (
                  <Notice>Large table loaded ({table.rows.length} rows). <button type="button" className="underline" onClick={() => setText('')}>Clear it</button> to type again.</Notice>
                ) : (
                  <TextArea mono rows={6} aria-label="Table data, one row per line, first line is the header" value={text} onChange={(e) => { setText(e.target.value) }} placeholder={'Month,Sales\nJan,120\nFeb,135'} spellCheck={false} />
                )
              ) : table.rows.length > 100 || nCols > 12 ? (
                <Notice>The grid edits up to 100 rows and 12 columns. Use the text box for bigger tables.</Notice>
              ) : (
                <div className="max-h-64 overflow-auto rounded-d border border-d-border">
                  <table className="text-xs">
                    <thead><tr>{table.headers.map((h, c) => (
                      <th key={c} className="p-0"><input aria-label={`Header of column ${c + 1}`} value={h} onChange={(e) => setCell(-1, c, e.target.value)} className="h-9 w-24 border-b border-d-border bg-d-raised px-2 font-semibold text-d-ink" /></th>
                    ))}</tr></thead>
                    <tbody>{table.rows.map((r, i) => (
                      <tr key={i}>{r.map((v, c) => (
                        <td key={c} className="p-0"><input aria-label={`Row ${i + 1}, ${table.headers[c]}`} value={v} onChange={(e) => setCell(i, c, e.target.value)} className="h-9 w-24 border-b border-d-border/60 bg-transparent px-2 tabular-nums text-d-ink" /></td>
                      ))}</tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
              {view === 'grid' && table.rows.length > 0 && table.rows.length <= 100 && (
                <Btn size="sm" onClick={() => writeGrid(table.headers, [...table.rows, table.rows[table.rows.length - 1]])}><Plus className="h-3.5 w-3.5" aria-hidden />Duplicate last row</Btn>
              )}
              <FilePicker accept=".csv,.tsv,.txt,text/csv,text/plain" onFiles={onFile} label="Load a CSV file" hint="Drop, click, or paste (Ctrl+V)." className="min-h-14" />
            </Section>

            <Section title="Chart">
              <Field id="cb-type" label="Chart type">
                <Select id="cb-type" value={type} onChange={(e) => setType(e.target.value as ChartType)}>{TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</Select>
              </Field>
              {needX && (
                <Field id="cb-x" label={type === 'scatter' ? 'X column (numbers)' : 'X column (labels)'}>
                  <Select id="cb-x" value={effX} onChange={(e) => setXCol(Number(e.target.value))}>
                    <option value={-1}>(row number)</option>
                    {table.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                  </Select>
                </Field>
              )}
              <div role="group" aria-label={type === 'hist' ? 'Column to bin' : type === 'pie' ? 'Value column' : 'Y columns'} className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">{type === 'hist' ? 'Column to bin (first selected is used)' : type === 'pie' ? 'Value column (first selected is used)' : 'Y columns (one series each)'}</span>
                <div className="flex flex-wrap gap-1.5">
                  {table.headers.map((h, i) => (i === effX && needX ? null : <Chip key={i} on={effY.includes(i)} onClick={() => toggleY(i)} title={types[i] === 'number' ? 'Numeric column' : 'Mostly text'}>{h}</Chip>))}
                </div>
              </div>
              {type === 'hist' && (
                <div className="flex flex-col gap-2">
                  <Seg<'fd' | 'count'> label="Bin rule" value={binMode} onChange={setBinMode} options={[{ value: 'fd', label: 'Automatic (Freedman-Diaconis)' }, { value: 'count', label: 'Fixed count' }]} />
                  {binMode === 'count' && <NumberSlider showLabel label="Number of bins" value={binCount} onChange={setBinCount} min={2} max={60} />}
                </div>
              )}
              {(type === 'bar' || type === 'area') && <Switch checked={stacked} onChange={setStacked} label="Stack series" />}
              {type === 'pie' && <Switch checked={donut} onChange={setDonut} label="Donut hole" />}
              {(type === 'bar' || type === 'line' || type === 'area' || type === 'pie') && (
                <Field id="cb-sort" label="Sort by first series">
                  <Select id="cb-sort" value={sort} onChange={(e) => setSort(e.target.value as 'none' | 'asc' | 'desc')}>
                    <option value="none">Keep table order</option><option value="desc">High to low</option><option value="asc">Low to high</option>
                  </Select>
                </Field>
              )}
            </Section>

            <Section title="Labels and style">
              <Field id="cb-title" label="Title"><TextInput id="cb-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} /></Field>
              {type !== 'pie' && (
                <div className="grid grid-cols-2 gap-2">
                  <Field id="cb-xt" label="X axis title"><TextInput id="cb-xt" value={xTitle} onChange={(e) => setXTitle(e.target.value)} maxLength={80} /></Field>
                  <Field id="cb-yt" label="Y axis title"><TextInput id="cb-yt" value={yTitle} onChange={(e) => setYTitle(e.target.value)} maxLength={80} /></Field>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <Field id="cb-pal" label="Colours">
                  <Select id="cb-pal" value={palette} onChange={(e) => setPalette(e.target.value)}>{Object.entries(PALETTES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
                </Field>
                <Field id="cb-size" label="Size">
                  <Select id="cb-size" value={size} onChange={(e) => setSize(e.target.value)}>{Object.entries(SIZES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
                </Field>
              </div>
              <Seg<'right' | 'bottom' | 'none'> label="Legend position" value={legend} onChange={setLegend} options={[{ value: 'right', label: 'Legend right' }, { value: 'bottom', label: 'Bottom' }, { value: 'none', label: 'Hidden' }]} />
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                <Switch checked={grid} onChange={setGrid} label="Gridlines" />
                <Switch checked={labels} onChange={setLabels} label="Value labels" />
                {(type === 'bar' || type === 'line' || type === 'area' || type === 'scatter' || type === 'box') && <Switch checked={logY} onChange={setLogY} label="Log Y axis" />}
              </div>
              <p className="text-xs text-d-muted">Series differ by shape, dash or fill pattern as well as colour. Zero and negative values are skipped on a log axis.</p>
            </Section>
          </div>
        </div>
        <p className="text-xs text-d-muted">
          Cells are read as text: numbers like 1,234.50, $5, (12) and 45% are understood. Decimal commas (12,5) are not.
        </p>
      </Column>
    </Scroll>
  )
}
