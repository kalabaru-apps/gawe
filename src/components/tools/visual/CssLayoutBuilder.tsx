'use client'

/** CSS Grid & Flexbox Builder. Logic in @/lib/visual/csslayout; preview and CSS come from the same declarations. */
import type { ToolProps } from '@/types'
import { useEffect, useId, useMemo, useState } from 'react'
import { Scroll, Column, Field, TextInput, Select, Seg, Chip, CopyBtn, Notice, Section, Stage } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import {
  DEFAULT_FLEX, DEFAULT_GRID, FLEX_PRESETS, GRID_PRESETS, countTracks, declsToStyle, defaultFlexItem, defaultGridItem,
  flexContainerDecls, flexCss, flexItemDecls, gridContainerDecls, gridCss, gridItemDecls, layoutHtml, parseTracks,
  type FlexState, type GridState,
} from '@/lib/visual/csslayout'

type Tab = 'grid' | 'flex'
const HUES = [239, 160, 32, 330, 200, 280, 100, 10]
const card = 'rounded-d border border-d-border bg-d-raised p-3'

function Sel<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: readonly T[] }) {
  const id = useId()
  return (
    <Field id={id} label={label}>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </Select>
    </Field>
  )
}

const resize = <T,>(arr: T[], n: number, make: () => T) => (n <= arr.length ? arr.slice(0, n) : [...arr, ...Array.from({ length: n - arr.length }, make)])
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null)
function restore<T extends { items: unknown[] }>(raw: unknown, def: T): T {
  const o = obj(raw)
  if (!o || !Array.isArray(o.items) || o.items.length < 1 || o.items.length > 24) return def
  return { ...def, ...o, items: o.items.map((it) => ({ ...(def.items[0] as object), ...(obj(it) ?? {}) })) } as T
}

export default function CssLayoutBuilder({ onOutput, initialState }: ToolProps) {
  const [tab, setTab] = useState<Tab>(initialState?.tab === 'flex' ? 'flex' : 'grid')
  const [grid, setGrid] = useState<GridState>(() => restore(initialState?.grid, DEFAULT_GRID))
  const [flex, setFlex] = useState<FlexState>(() => restore(initialState?.flex, DEFAULT_FLEX))
  const [sel, setSel] = useState(0)

  const items = tab === 'grid' ? grid.items : flex.items
  const cur = Math.min(sel, items.length - 1)

  const colsCheck = useMemo(() => parseTracks(grid.cols), [grid.cols])
  const rowsCheck = useMemo(() => parseTracks(grid.rows), [grid.rows])
  const safeGrid = useMemo<GridState>(() => ({ ...grid, cols: colsCheck.ok ? grid.cols : '1fr', rows: rowsCheck.ok ? grid.rows : 'auto' }), [grid, colsCheck.ok, rowsCheck.ok])

  const css = tab === 'grid' ? gridCss(safeGrid) : flexCss(flex)
  const html = layoutHtml(items.length)
  const colCount = countTracks(safeGrid.cols)

  useEffect(() => {
    const t = setTimeout(() => onOutput({ tab, grid, flex }, { css }), 400)
    return () => clearTimeout(t)
  }, [tab, grid, flex, css, onOutput])

  const patchG = (p: Partial<GridState>) => setGrid((g) => ({ ...g, ...p }))
  const patchF = (p: Partial<FlexState>) => setFlex((f) => ({ ...f, ...p }))
  const setGItem = (p: Partial<GridState['items'][number]>) => setGrid((g) => ({ ...g, items: g.items.map((it, i) => (i === cur ? { ...it, ...p } : it)) }))
  const setFItem = (p: Partial<FlexState['items'][number]>) => setFlex((f) => ({ ...f, items: f.items.map((it, i) => (i === cur ? { ...it, ...p } : it)) }))

  const containerStyle = declsToStyle(tab === 'grid' ? gridContainerDecls(safeGrid) : flexContainerDecls(flex))
  const itemStyle = (i: number) => declsToStyle(tab === 'grid' ? gridItemDecls(grid.items[i]) : flexItemDecls(flex.items[i]))

  return (
    <Stage>
      <Scroll>
        <Column width="xl">
          <header className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="font-serif text-3xl font-semibold">CSS Grid &amp; Flexbox Builder</h1>
              <p className="mt-1 max-w-2xl text-sm text-d-muted">Build a layout visually and copy clean CSS and HTML. It does not write full pages, and the preview uses your browser&apos;s own layout engine. Stays on your device.</p>
            </div>
            <Seg label="Layout mode" value={tab} onChange={(v) => { setTab(v); setSel(0) }} options={[{ value: 'grid', label: 'Grid' }, { value: 'flex', label: 'Flexbox' }]} />
          </header>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Presets">
            {tab === 'grid'
              ? GRID_PRESETS.map((p) => <Chip key={p.name} on={false} onClick={() => { setGrid(p.state); setSel(0) }}>{p.name}</Chip>)
              : FLEX_PRESETS.map((p) => <Chip key={p.name} on={false} onClick={() => { setFlex(p.state); setSel(0) }}>{p.name}</Chip>)}
          </div>

          <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex min-w-0 flex-col gap-4">
              <div className="min-h-[18rem] overflow-auto rounded-d border border-d-border bg-d-surface p-3" aria-label="Layout preview">
                <div style={{ ...containerStyle, minHeight: '16rem' }}>
                  {items.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      aria-pressed={i === cur}
                      aria-label={`Item ${i + 1}`}
                      onClick={() => setSel(i)}
                      style={{ ...itemStyle(i), background: `hsl(${HUES[i % HUES.length]} 70% 55% / 0.85)`, minWidth: 48, minHeight: 48 }}
                      className={`cursor-pointer rounded-d p-2 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent ${i === cur ? 'ring-2 ring-d-ink ring-offset-2 ring-offset-d-surface' : ''}`}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid min-w-0 gap-4 md:grid-cols-2">
                {([['CSS', css], ['HTML', html]] as const).map(([t, v]) => (
                  <div key={t} className={`${card} min-w-0`}>
                    <div className="mb-2 flex items-center justify-between"><h2 className="font-display text-sm font-semibold">{t}</h2><CopyBtn value={v} label={`Copy ${t}`} /></div>
                    <pre className="max-h-72 overflow-auto rounded-d bg-d-surface p-3 font-mono text-xs">{v}</pre>
                  </div>
                ))}
              </div>
            </div>

            <aside className={`${card} flex min-w-0 flex-col gap-5 self-start`} aria-label="Options">
              {tab === 'grid' ? (
                <>
                  <Section title="Tracks">
                    <Field id="g-cols" label="Columns" error={colsCheck.ok ? undefined : colsCheck.error} hint={colsCheck.ok ? `${colCount} explicit` : undefined}>
                      <TextInput id="g-cols" mono value={grid.cols} onChange={(e) => patchG({ cols: e.target.value })} aria-invalid={!colsCheck.ok} />
                    </Field>
                    <Field id="g-rows" label="Rows" error={rowsCheck.ok ? undefined : rowsCheck.error}>
                      <TextInput id="g-rows" mono value={grid.rows} onChange={(e) => patchG({ rows: e.target.value })} aria-invalid={!rowsCheck.ok} />
                    </Field>
                    <div className="flex flex-wrap gap-1.5">
                      {['1fr 1fr 1fr', 'repeat(4, 1fr)', '200px 1fr', 'repeat(auto-fit, minmax(120px, 1fr))'].map((s) => <Chip key={s} on={grid.cols === s} onClick={() => patchG({ cols: s })}>{s.length > 16 ? 'auto-fit' : s}</Chip>)}
                    </div>
                  </Section>
                  <Section title="Gap and alignment">
                    <NumberSlider showLabel label="Column gap" value={grid.colGap} onChange={(v) => patchG({ colGap: v })} min={0} max={64} unit="px" />
                    <NumberSlider showLabel label="Row gap" value={grid.rowGap} onChange={(v) => patchG({ rowGap: v })} min={0} max={64} unit="px" />
                    <div className="grid grid-cols-2 gap-2">
                      <Sel label="justify-items" value={grid.justifyItems} onChange={(v) => patchG({ justifyItems: v })} options={['stretch', 'start', 'center', 'end']} />
                      <Sel label="align-items" value={grid.alignItems} onChange={(v) => patchG({ alignItems: v })} options={['stretch', 'start', 'center', 'end']} />
                      <Sel label="justify-content" value={grid.justifyContent} onChange={(v) => patchG({ justifyContent: v })} options={['start', 'center', 'end', 'space-between', 'space-around', 'space-evenly', 'stretch']} />
                      <Sel label="align-content" value={grid.alignContent} onChange={(v) => patchG({ alignContent: v })} options={['start', 'center', 'end', 'space-between', 'space-around', 'space-evenly', 'stretch']} />
                    </div>
                  </Section>
                </>
              ) : (
                <Section title="Container">
                  <div className="grid grid-cols-2 gap-2">
                    <Sel label="direction" value={flex.direction} onChange={(v) => patchF({ direction: v })} options={['row', 'row-reverse', 'column', 'column-reverse']} />
                    <Sel label="wrap" value={flex.wrap} onChange={(v) => patchF({ wrap: v })} options={['nowrap', 'wrap', 'wrap-reverse']} />
                    <Sel label="justify-content" value={flex.justify} onChange={(v) => patchF({ justify: v })} options={['flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly']} />
                    <Sel label="align-items" value={flex.align} onChange={(v) => patchF({ align: v })} options={['stretch', 'flex-start', 'center', 'flex-end', 'baseline']} />
                    <Sel label="align-content" value={flex.alignContent} onChange={(v) => patchF({ alignContent: v })} options={['normal', 'flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly', 'stretch']} />
                  </div>
                  <NumberSlider showLabel label="Gap" value={flex.gap} onChange={(v) => patchF({ gap: v })} min={0} max={64} unit="px" />
                </Section>
              )}

              <Section title="Items">
                <NumberSlider showLabel label="Item count" value={items.length} min={1} max={24}
                  onChange={(n) => (tab === 'grid' ? setGrid((g) => ({ ...g, items: resize(g.items, n, defaultGridItem) })) : setFlex((f) => ({ ...f, items: resize(f.items, n, defaultFlexItem) })))} />
                <p className="text-xs text-d-muted">Selected: item {cur + 1}. Click an item in the preview to edit it.</p>
                {tab === 'grid' ? (
                  <>
                    <NumberSlider showLabel label="Column start (0 = auto)" value={grid.items[cur].colStart} onChange={(v) => setGItem({ colStart: v })} min={0} max={Math.max(colCount, 1) + 1} />
                    <NumberSlider showLabel label="Column span" value={grid.items[cur].colSpan} onChange={(v) => setGItem({ colSpan: Math.max(1, v) })} min={1} max={Math.max(colCount, 1) + 2} />
                    <NumberSlider showLabel label="Row start (0 = auto)" value={grid.items[cur].rowStart} onChange={(v) => setGItem({ rowStart: v })} min={0} max={12} />
                    <NumberSlider showLabel label="Row span" value={grid.items[cur].rowSpan} onChange={(v) => setGItem({ rowSpan: Math.max(1, v) })} min={1} max={12} />
                  </>
                ) : (
                  <>
                    <NumberSlider showLabel label="flex-grow" value={flex.items[cur].grow} onChange={(v) => setFItem({ grow: v })} min={0} max={10} />
                    <NumberSlider showLabel label="flex-shrink" value={flex.items[cur].shrink} onChange={(v) => setFItem({ shrink: v })} min={0} max={10} />
                    <Field id="f-basis" label="flex-basis" hint="auto, 0, 160px, 30%">
                      <TextInput id="f-basis" mono value={flex.items[cur].basis} onChange={(e) => setFItem({ basis: e.target.value })} />
                    </Field>
                    <NumberSlider showLabel label="order" value={flex.items[cur].order} onChange={(v) => setFItem({ order: v })} min={-5} max={10} />
                    <Sel label="align-self" value={flex.items[cur].alignSelf} onChange={(v) => setFItem({ alignSelf: v })} options={['auto', 'stretch', 'flex-start', 'center', 'flex-end', 'baseline']} />
                  </>
                )}
              </Section>
              {!colsCheck.ok && tab === 'grid' && <Notice tone="error">Columns value is invalid, so 1fr is used until you fix it.</Notice>}
            </aside>
          </div>
        </Column>
      </Scroll>
    </Stage>
  )
}
