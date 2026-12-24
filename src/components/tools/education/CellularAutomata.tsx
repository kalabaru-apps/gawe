'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Pause, Play, RotateCcw, StepForward } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Btn, Chip, Column, CopyBtn, Field, Notice, Scroll, Section, Seg, Stat, TextArea, TextInput, Switch } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { canvasToBlob, downloadBlob } from '@/lib/image/util'
import * as A from '@/lib/education/automata'

type Tab = 'life' | 'wolfram'
type Tool = 'paint' | 'erase'
type World = { g: Uint8Array; gen: number }

const SIZES = [32, 64, 128, 256] as const
const clampInt = (v: unknown, lo: number, hi: number, d: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : d }

function rgbOf(el: Element): [number, number, number] {
  const m = /rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)/.exec(getComputedStyle(el).color)
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [20, 20, 20]
}

function seedWorld(size: number, id = 'rpent'): World {
  const g = new Uint8Array(size * size)
  const p = A.PATTERNS.find((x) => x.id === id) ?? A.PATTERNS[4]
  const r = A.parseRle(p.rle)
  if (!('error' in r)) A.placeCentered(g, size, size, r)
  return { g, gen: 0 }
}

export default function CellularAutomata({ onOutput, initialState }: ToolProps) {
  const s0 = initialState ?? {}
  const [tab, setTab] = useState<Tab>(s0.tab === 'wolfram' ? 'wolfram' : 'life')
  const [ruleText, setRuleText] = useState(typeof s0.ruleText === 'string' ? s0.ruleText.slice(0, 30) : 'B3/S23')
  const [wrap, setWrap] = useState(s0.wrap !== false)
  const [size, setSize] = useState<number>(SIZES.includes(Number(s0.size) as 32) ? Number(s0.size) : 64)
  const [tool, setTool] = useState<Tool>('paint')
  const [density, setDensity] = useState(clampInt(s0.density, 5, 95, 30))
  const [seed, setSeed] = useState(clampInt(s0.seed, 0, 1e9, 7))
  const [speed, setSpeed] = useState(clampInt(s0.speed, 1, 60, 12))
  const [playing, setPlaying] = useState(false) // starts paused: also honours prefers-reduced-motion
  const [world, setWorld] = useState<World>(() => seedWorld(SIZES.includes(Number(s0.size) as 32) ? Number(s0.size) : 64))
  const [cursor, setCursor] = useState({ x: 32, y: 32 })
  const [focused, setFocused] = useState(false)
  const [rleText, setRleText] = useState('')
  const [rleErr, setRleErr] = useState('')
  const [wRule, setWRule] = useState(clampInt(s0.wRule, 0, 255, 90))
  const [wWidth, setWWidth] = useState(clampInt(s0.wWidth, 21, 401, 161))
  const [wSteps, setWSteps] = useState(clampInt(s0.wSteps, 8, 300, 80))
  const [wInit, setWInit] = useState<'single' | 'random'>(s0.wInit === 'random' ? 'random' : 'single')
  const [wWrap, setWWrap] = useState(s0.wWrap !== false)

  const canvas = useRef<HTMLCanvasElement>(null)
  const wcanvas = useRef<HTMLCanvasElement>(null)
  const painting = useRef<{ on: boolean; x: number; y: number } | null>(null)

  const parsedRule = useMemo(() => A.parseRule(ruleText), [ruleText])
  const ruleErr = 'error' in parsedRule ? parsedRule.error : ''
  const rule = useMemo<A.LifeRule>(() => ('error' in parsedRule ? { birth: 1 << 3, survive: (1 << 2) | (1 << 3), brain: false } : parsedRule), [parsedRule])
  const W = size

  useEffect(() => {
    onOutput({ tab, ruleText, wrap, size, density, seed, speed, wRule, wWidth, wSteps, wInit, wWrap }, { gen: world.gen })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, ruleText, wrap, size, density, seed, speed, wRule, wWidth, wSteps, wInit, wWrap])

  // fixed timestep loop, at most 8 generations per frame
  useEffect(() => {
    if (!playing || tab !== 'life') return
    let raf = 0
    let last = performance.now()
    let acc = 0
    const loop = (t: number) => {
      acc += (Math.min(t - last, 250) / 1000) * speed
      last = t
      const k = Math.min(Math.floor(acc), 8)
      acc -= Math.floor(acc)
      if (k > 0) setWorld((w) => { let g = w.g; for (let i = 0; i < k; i++) g = A.stepLife(g, W, W, rule, wrap); return { g, gen: w.gen + k } })
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing, tab, speed, rule, wrap, W])

  // paint the 2D grid
  useEffect(() => {
    const c = canvas.current
    if (!c || tab !== 'life') return
    const ctx = c.getContext('2d')
    if (!ctx) return
    c.width = W
    c.height = W
    const img = ctx.createImageData(W, W)
    const [r, g, b] = rgbOf(c)
    for (let i = 0; i < world.g.length; i++) {
      const v = world.g[i]
      if (v === 0) continue
      const o = i * 4
      img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = v === 1 ? 255 : 90
    }
    ctx.putImageData(img, 0, 0)
  }, [world, W, tab])

  // paint the 1D history
  useEffect(() => {
    const c = wcanvas.current
    if (!c || tab !== 'wolfram') return
    const ctx = c.getContext('2d')
    if (!ctx) return
    const rows = A.wolfram(wRule, wWidth, wSteps, wInit, seed, wWrap)
    c.width = wWidth
    c.height = wSteps
    const img = ctx.createImageData(wWidth, wSteps)
    const [r, g, b] = rgbOf(c)
    rows.forEach((row, y) => row.forEach((v, x) => { if (v) { const o = (y * wWidth + x) * 4; img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = 255 } }))
    ctx.putImageData(img, 0, 0)
  }, [tab, wRule, wWidth, wSteps, wInit, seed, wWrap])

  const cellAt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rc = e.currentTarget.getBoundingClientRect()
    return { x: Math.max(0, Math.min(W - 1, Math.floor(((e.clientX - rc.left) / rc.width) * W))), y: Math.max(0, Math.min(W - 1, Math.floor(((e.clientY - rc.top) / rc.height) * W))) }
  }
  const paintLine = (x0: number, y0: number, x1: number, y1: number, v: number) => {
    setWorld((w) => {
      const g = w.g.slice()
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
      for (let i = 0; i <= n; i++) g[Math.round(y0 + ((y1 - y0) * i) / n) * W + Math.round(x0 + ((x1 - x0) * i) / n)] = v
      return { ...w, g }
    })
  }
  const toggle = (x: number, y: number) => setWorld((w) => { const g = w.g.slice(); g[y * W + x] = g[y * W + x] === 1 ? 0 : 1; return { ...w, g } })
  const stepOnce = () => setWorld((w) => ({ g: A.stepLife(w.g, W, W, rule, wrap), gen: w.gen + 1 }))
  const fresh = (sz: number, id?: string) => { setPlaying(false); setWorld(seedWorld(sz, id)); setCursor({ x: Math.floor(sz / 2), y: Math.floor(sz / 2) }) }
  const loadPattern = (id: string) => {
    const p = A.PATTERNS.find((x) => x.id === id)
    if (!p) return
    const r = A.parseRle(p.rle)
    if ('error' in r) return
    const g = new Uint8Array(W * W)
    if (id === 'gun') { A.placeCentered(g, W, W, r, -Math.floor(W / 2 - r.w / 2) + 3, -Math.floor(W / 2 - r.h / 2) + 3); setWrap(false) }
    else A.placeCentered(g, W, W, r)
    setPlaying(false)
    setWorld({ g, gen: 0 })
  }
  const randomise = () => { setPlaying(false); setWorld({ g: A.randomFill(W, W, density / 100, seed), gen: 0 }) }
  const loadRle = () => {
    const r = A.parseRle(rleText)
    if ('error' in r) { setRleErr(r.error); return }
    if (r.w > W || r.h > W) { setRleErr(`Pattern is ${r.w} x ${r.h}; pick a grid at least that big.`); return }
    setRleErr('')
    const g = new Uint8Array(W * W)
    A.placeCentered(g, W, W, r)
    if (r.rule) { const pr = A.parseRule(r.rule); if (!('error' in pr)) setRuleText(r.rule) }
    setPlaying(false)
    setWorld({ g, gen: 0 })
  }
  const png = async (c: HTMLCanvasElement | null, name: string) => {
    if (!c) return
    // upscale so the picture is not tiny
    const k = Math.max(1, Math.floor(1024 / Math.max(c.width, c.height)))
    const out = document.createElement('canvas')
    out.width = c.width * k; out.height = c.height * k
    const ctx = out.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, out.width, out.height)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(c, 0, 0, out.width, out.height)
    const blob = await canvasToBlob(out, 'image/png')
    if (blob) downloadBlob(blob, name)
  }

  const onKey = (e: React.KeyboardEvent) => {
    const k = e.shiftKey ? 10 : 1
    const mv = (dx: number, dy: number) => { e.preventDefault(); setCursor((c) => ({ x: Math.max(0, Math.min(W - 1, c.x + dx * k)), y: Math.max(0, Math.min(W - 1, c.y + dy * k)) })) }
    if (e.key === 'ArrowLeft') mv(-1, 0)
    else if (e.key === 'ArrowRight') mv(1, 0)
    else if (e.key === 'ArrowUp') mv(0, -1)
    else if (e.key === 'ArrowDown') mv(0, 1)
    else if (e.key === ' ') { e.preventDefault(); toggle(cursor.x, cursor.y) }
    else if (e.key === '.') { e.preventDefault(); stepOnce() }
    else if (e.key === 'p' || e.key === 'P') { e.preventDefault(); setPlaying((p) => !p) }
  }

  const pop = A.population(world.g)
  const table = A.ruleTable(wRule)
  const flip = (k: number) => setWRule((r) => r ^ (1 << k))

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-1">
          <p className="text-sm">Draw cells and watch Conway&apos;s Game of Life and other life-like rules evolve, or grow Wolfram&apos;s one-dimensional rules line by line.</p>
          <p className="text-sm text-d-muted">Does not do: hexagonal or 3D grids, rules with more than 2 states (except Brian&apos;s Brain), or infinite boards. The grid is finite, wrapping or hard-edged.</p>
        </header>

        <Seg<Tab> label="Automaton type" value={tab} onChange={(v) => { setTab(v); setPlaying(false) }} options={[{ value: 'life', label: 'Life-like 2D' }, { value: 'wolfram', label: '1D Wolfram' }]} />

        {tab === 'life' && (
          <>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Pattern library">
              {A.PATTERNS.map((p) => <Chip key={p.id} on={false} onClick={() => loadPattern(p.id)}>{p.label}</Chip>)}
            </div>
            <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-6">
              <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4 max-lg:mb-6">
                <Section title="Rule">
                  <Field id="ca-rule" label="Rule (B/S)" hint="B = neighbour counts that create life, S = counts that keep it." error={ruleErr}>
                    <TextInput id="ca-rule" mono value={ruleText} onChange={(e) => setRuleText(e.target.value)} spellCheck={false} aria-invalid={!!ruleErr} />
                  </Field>
                  {ruleErr && <p className="text-xs text-d-muted">Using B3/S23 until the rule is valid.</p>}
                  <div className="flex flex-wrap gap-1.5">{A.RULES.map((r) => <Chip key={r.rule} on={ruleText.toLowerCase() === r.rule.toLowerCase()} onClick={() => setRuleText(r.rule)}>{r.label}</Chip>)}</div>
                  <Switch checked={wrap} onChange={setWrap} label="Wrap edges (torus)" />
                </Section>
                <Section title="Grid">
                  <Seg<string> label="Grid size" value={String(W)} onChange={(v) => { setSize(Number(v)); fresh(Number(v)) }} options={SIZES.map((x) => ({ value: String(x), label: `${x}` }))} />
                  <Seg<Tool> label="Drawing tool" value={tool} onChange={setTool} options={[{ value: 'paint', label: 'Paint' }, { value: 'erase', label: 'Erase' }]} />
                  <NumberSlider showLabel label="Random density" value={density} onChange={(v) => setDensity(Math.round(v))} min={5} max={95} unit="%" />
                  <Field id="ca-seed" label="Seed"><TextInput id="ca-seed" mono inputMode="numeric" value={seed} onChange={(e) => setSeed(clampInt(e.target.value, 0, 1e9, 0))} /></Field>
                  <div className="flex gap-2">
                    <Btn size="sm" onClick={randomise}>Random fill</Btn>
                    <Btn size="sm" onClick={() => { setPlaying(false); setWorld({ g: new Uint8Array(W * W), gen: 0 }) }}>Clear</Btn>
                  </div>
                </Section>
                <Section title="Import / export (RLE)">
                  <TextArea aria-label="RLE text" mono rows={3} value={rleText} onChange={(e) => setRleText(e.target.value)} placeholder="x = 3, y = 3, rule = B3/S23&#10;bob$2bo$3o!" spellCheck={false} />
                  {rleErr && <Notice tone="error">{rleErr}</Notice>}
                  <div className="flex flex-wrap gap-2">
                    <Btn size="sm" onClick={loadRle} disabled={!rleText.trim()}>Load pattern</Btn>
                    <Btn size="sm" onClick={() => setRleText(A.toRle(world.g, W, W, A.ruleString(rule)))}>Export grid</Btn>
                    <CopyBtn value={rleText} />
                  </div>
                </Section>
              </div>

              <div className="flex min-w-0 flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Btn variant="primary" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}{playing ? 'Pause' : 'Play'}</Btn>
                  <Btn onClick={stepOnce} aria-label="Step one generation"><StepForward className="h-4 w-4" aria-hidden />Step</Btn>
                  <Btn onClick={() => fresh(W)} aria-label="Reset to the R-pentomino"><RotateCcw className="h-4 w-4" aria-hidden />Reset</Btn>
                  <Btn onClick={() => png(canvas.current, 'life-grid.png')}><Download className="h-4 w-4" aria-hidden />PNG</Btn>
                  <div className="ml-auto w-full max-w-60"><NumberSlider showLabel label="Speed (generations per second)" value={speed} onChange={(v) => setSpeed(Math.round(v))} min={1} max={60} /></div>
                </div>
                <div className="grid grid-cols-3 gap-4 rounded-d border border-d-border bg-d-raised p-3">
                  <Stat label="Generation" value={world.gen.toLocaleString()} />
                  <Stat label="Population" value={pop.toLocaleString()} />
                  <Stat label="Rule" value={A.ruleString(rule)} tone="mono" />
                </div>
                <div className="relative mx-auto w-full max-w-[640px]">
                  <canvas
                    ref={canvas} tabIndex={0} role="img" aria-label={`Cellular automaton grid ${W} by ${W}. Arrow keys move the cursor, Space toggles a cell, period steps, P plays or pauses.`}
                    className="aspect-square w-full touch-none select-none rounded-d border border-d-border bg-d-surface text-d-ink focus-visible:outline-2 focus-visible:outline-d-accent"
                    style={{ imageRendering: 'pixelated' }}
                    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onKeyDown={onKey}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId)
                      const p = cellAt(e)
                      setCursor(p)
                      const on = tool === 'paint'
                      painting.current = { on, x: p.x, y: p.y }
                      paintLine(p.x, p.y, p.x, p.y, on ? 1 : 0)
                    }}
                    onPointerMove={(e) => {
                      const st = painting.current
                      if (!st) return
                      const p = cellAt(e)
                      if (p.x === st.x && p.y === st.y) return
                      paintLine(st.x, st.y, p.x, p.y, st.on ? 1 : 0)
                      painting.current = { ...st, x: p.x, y: p.y }
                    }}
                    onPointerUp={() => { painting.current = null }} onPointerCancel={() => { painting.current = null }}
                  />
                  {focused && <div className="pointer-events-none absolute border-2 border-d-accent" style={{ left: `${(cursor.x / W) * 100}%`, top: `${(cursor.y / W) * 100}%`, width: `${100 / W}%`, height: `${100 / W}%`, minWidth: 6, minHeight: 6 }} />}
                </div>
                <p className="text-xs text-d-muted">Drag to draw with mouse, finger or pen. Keyboard: click or Tab to the grid, arrows move the cursor (Shift = 10 cells), Space toggles, . steps, P plays. {rule.brain ? 'Brian\'s Brain: faint cells are dying.' : ''}</p>
                <p aria-live="polite" className="sr-only">Generation {world.gen}, population {pop}</p>
              </div>
            </div>
          </>
        )}

        {tab === 'wolfram' && (
          <>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Famous rules">
              {[[30, 'Rule 30 (chaos)'], [90, 'Rule 90 (Sierpinski)'], [110, 'Rule 110 (universal)'], [184, 'Rule 184 (traffic)'], [54, 'Rule 54']].map(([r, label]) => <Chip key={r} on={wRule === r} onClick={() => setWRule(Number(r))}>{label}</Chip>)}
            </div>
            <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-6">
              <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4 max-lg:mb-6">
                <Field id="ca-w-rule" label="Rule number (0 to 255)">
                  <TextInput id="ca-w-rule" type="number" min={0} max={255} inputMode="numeric" value={wRule} onChange={(e) => setWRule(clampInt(e.target.value, 0, 255, 0))} />
                </Field>
                <Section title="Rule table">
                  <p className="text-xs text-d-muted">Each box: the three cells above (left, middle, right) and the cell they produce. Press to flip the result; the rule number follows.</p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {table.map(({ pattern, out }) => {
                      const k = parseInt(pattern, 2)
                      return (
                        <button key={pattern} type="button" aria-pressed={out === 1} aria-label={`Pattern ${pattern} gives ${out}`} onClick={() => flip(k)}
                          className="flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-d border border-d-border py-1 hover:bg-d-border/40 focus-visible:outline-2 focus-visible:outline-d-accent">
                          <span className="font-mono text-xs">{pattern}</span>
                          <span className={`flex h-6 w-6 items-center justify-center rounded-sm border border-d-ink font-mono text-sm ${out ? 'bg-d-ink text-d-surface' : 'bg-d-raised text-d-ink'}`}>{out}</span>
                        </button>
                      )
                    })}
                  </div>
                  <p className="font-mono text-xs text-d-muted">Binary {table.map((t) => t.out).join('')} = {wRule}</p>
                </Section>
                <Section title="Start and size">
                  <Seg<'single' | 'random'> label="Start row" value={wInit} onChange={setWInit} options={[{ value: 'single', label: 'Single cell' }, { value: 'random', label: 'Random' }]} />
                  {wInit === 'random' && <Field id="ca-w-seed" label="Seed"><TextInput id="ca-w-seed" mono inputMode="numeric" value={seed} onChange={(e) => setSeed(clampInt(e.target.value, 0, 1e9, 0))} /></Field>}
                  <NumberSlider showLabel label="Width (cells)" value={wWidth} onChange={(v) => setWWidth(Math.round(v))} min={21} max={401} />
                  <NumberSlider showLabel label="Rows (time steps)" value={wSteps} onChange={(v) => setWSteps(Math.round(v))} min={8} max={300} />
                  <Switch checked={wWrap} onChange={setWWrap} label="Wrap edges" />
                </Section>
              </div>
              <div className="flex min-w-0 flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-semibold">Rule {wRule}: time runs downward</h2>
                  <Btn size="sm" onClick={() => png(wcanvas.current, `wolfram-rule-${wRule}.png`)}><Download className="h-3.5 w-3.5" aria-hidden />PNG</Btn>
                </div>
                <canvas ref={wcanvas} role="img" aria-label={`Rule ${wRule} pattern, ${wWidth} cells wide and ${wSteps} rows`}
                  className="w-full rounded-d border border-d-border bg-d-surface text-d-ink" style={{ imageRendering: 'pixelated', aspectRatio: `${wWidth} / ${wSteps}` }} />
                <p className="text-xs text-d-muted">Each row is made from the row above using the rule table. Dark = 1.</p>
              </div>
            </div>
          </>
        )}
      </Column>
    </Scroll>
  )
}
