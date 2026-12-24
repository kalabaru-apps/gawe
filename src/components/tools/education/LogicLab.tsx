'use client'

import { useEffect, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Btn, Chip, Column, CopyBtn, Field, Notice, Scroll, Section, Seg, Stat, TextInput } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import * as L from '@/lib/education/logic'

type Mode = 'expr' | 'table'
type Sort = 'order' | 'true' | 'false'
type Dial = 'sym' | 'verilog' | 'js'
const NAMES = ['A', 'B', 'C', 'D', 'E', 'F']
const DASHES = ['', '7 4', '2 3', '9 3 2 3', '4 2']
const mark = (v: number) => (v === 2 ? 'x' : String(v))

interface St { mode: Mode; expr: string; expr2: string; nVars: number; cells: string }

function restore(x?: Record<string, unknown>): St {
  const d: St = { mode: 'expr', expr: L.PRESETS[3].expr, expr2: '(A|B)&(A|C)&(B|C)', nVars: 3, cells: '00010111' }
  if (!x) return d
  const nVars = Number(x.nVars)
  const n = Number.isInteger(nVars) && nVars >= 2 && nVars <= 6 ? nVars : d.nVars
  const cells = typeof x.cells === 'string' && x.cells.length === 1 << n && /^[012]+$/.test(x.cells) ? x.cells : '0'.repeat(1 << n)
  return {
    mode: x.mode === 'table' ? 'table' : 'expr', expr: typeof x.expr === 'string' ? x.expr.slice(0, 400) : d.expr,
    expr2: typeof x.expr2 === 'string' ? x.expr2.slice(0, 400) : d.expr2, nVars: n, cells,
  }
}

function ErrorCaret({ src, e }: { src: string; e: L.ParseError }) {
  return (
    <Notice tone="error">
      <p>{e.message}</p>
      <pre className="mt-1 overflow-x-auto font-mono text-xs leading-tight" aria-hidden>{src}{'\n'}{' '.repeat(Math.min(e.pos, src.length))}^ (position {e.pos + 1})</pre>
    </Notice>
  )
}

export default function LogicLab({ onOutput, initialState }: ToolProps) {
  const [st, setSt] = useState<St>(() => restore(initialState))
  const [sort, setSort] = useState<Sort>('order')
  const [dial, setDial] = useState<Dial>('sym')
  const set = (p: Partial<St>) => setSt((x) => ({ ...x, ...p }))

  const parsed = st.mode === 'expr' ? L.parse(st.expr) : null
  const vars = parsed ? (parsed.ok ? parsed.vars : []) : NAMES.slice(0, st.nVars)
  const n = vars.length
  const table: Uint8Array | null = parsed ? (parsed.ok ? L.truthTable(parsed.ast, vars) : null) : Uint8Array.from(st.cells.split('').map(Number))
  const mn = table ? L.minimise(table, vars) : null
  const second = L.parse(st.expr2)
  const cmpAst = parsed?.ok ? parsed.ast : mn ? mn.sop : null
  const eq = cmpAst && second.ok ? L.equivalent(cmpAst, second.ast) : null

  useEffect(() => {
    onOutput({ ...st }, { vars: n })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st])

  const cycle = (m: number) => {
    if (st.mode !== 'table') return
    const c = st.cells.split('')
    c[m] = String((Number(c[m]) + 1) % 3)
    set({ cells: c.join('') })
  }
  const setN = (k: number) => set({ nVars: k, cells: Array.from({ length: 1 << k }, (_, i) => st.cells[i] ?? '0').join('') })

  const rows = table ? Array.from({ length: table.length }, (_, i) => i) : []
  if (sort !== 'order') rows.sort((a, b) => (sort === 'true' ? Number(table![b] === 1) - Number(table![a] === 1) : Number(table![a] === 1) - Number(table![b] === 1)) || a - b)

  const primaryAst = parsed?.ok ? parsed.ast : mn ? mn.sop : null
  const primary = primaryAst ? L.fmt(primaryAst, dial) : ''
  const copyText = !primaryAst ? '' : dial === 'verilog' ? `assign F = ${primary};` : dial === 'js' ? `const F = (${vars.join(', ')}) => ${primary};` : `F = ${primary}`
  const kl = n >= 2 && n <= 4 ? L.kLayout(vars) : null
  const v = table ? L.verdict(table) : null

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-1">
          <p className="text-sm">Type a Boolean expression to get its truth table, minimal AND-OR and OR-AND forms, a Karnaugh map and a gate diagram. Or fill in a truth table and get the expression.</p>
          <p className="text-sm text-d-muted">Does not do: more than 6 variables, multi-output circuits, or timing and hazards. Minimisation is exact (Quine-McCluskey), so it can be slow only on huge tables.</p>
        </header>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Examples">
          {L.PRESETS.map((p) => <Chip key={p.id} on={st.mode === 'expr' && st.expr === p.expr} title={p.note} onClick={() => set({ mode: 'expr', expr: p.expr })}>{p.label}</Chip>)}
        </div>

        <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4 max-lg:mb-6">
            <Seg<Mode> label="Input mode" value={st.mode} onChange={(mode) => set({ mode })} options={[{ value: 'expr', label: 'Expression' }, { value: 'table', label: 'Truth table' }]} />
            {st.mode === 'expr' ? (
              <Field id="lg-expr" label="Expression" hint="Operators: ! ~ NOT, & AND, ^ XOR, | OR, -> IMPLIES, <-> IFF (also NAND, NOR, XNOR). Strongest first: NOT, AND, XOR, OR, ->, <->.">
                <TextInput id="lg-expr" mono value={st.expr} onChange={(e) => set({ expr: e.target.value })} spellCheck={false} autoComplete="off" aria-invalid={parsed ? !parsed.ok : false} />
              </Field>
            ) : (
              <Section title="Truth table entry">
                <NumberSlider showLabel label="Variables" value={st.nVars} onChange={(k) => setN(Math.max(2, Math.min(6, Math.round(k))))} min={2} max={6} />
                <p className="text-xs text-d-muted">Click an output in the table or K-map to cycle 0, 1, x (x = don&apos;t care, lets the minimiser pick whichever is simpler).</p>
                <div className="flex gap-2">
                  <Btn size="sm" onClick={() => set({ cells: '0'.repeat(1 << st.nVars) })}>All 0</Btn>
                  <Btn size="sm" onClick={() => set({ cells: '1'.repeat(1 << st.nVars) })}>All 1</Btn>
                </div>
                {mn && <Btn size="sm" onClick={() => set({ mode: 'expr', expr: L.fmt(mn.sop) })}><ArrowRight className="h-3.5 w-3.5" aria-hidden />Use minimal SOP as expression</Btn>}
              </Section>
            )}
            {parsed && !parsed.ok && <ErrorCaret src={st.expr} e={parsed.error} />}

            <Section title="Compare with another expression">
              <Field id="lg-expr2" label="Second expression">
                <TextInput id="lg-expr2" mono value={st.expr2} onChange={(e) => set({ expr2: e.target.value })} spellCheck={false} autoComplete="off" />
              </Field>
              {st.expr2.trim() && !second.ok && <ErrorCaret src={st.expr2} e={second.error} />}
              {eq && (eq.equal
                ? <Notice tone="ok">Equivalent: both expressions give the same output on all {1 << eq.vars.length} rows.</Notice>
                : <Notice tone="error">Not equivalent. They differ when {eq.vars.map((x) => `${x} = ${eq.counter?.[x] ? 1 : 0}`).join(', ')}.</Notice>)}
              {st.mode === 'table' && <p className="text-xs text-d-muted">In table mode the comparison is with the minimal SOP of the table.</p>}
            </Section>

            <Section title="Copy as">
              <Seg<Dial> label="Copy format" value={dial} onChange={setDial} options={[{ value: 'sym', label: 'Expression' }, { value: 'verilog', label: 'Verilog' }, { value: 'js', label: 'JavaScript' }]} />
              <pre className="max-h-28 overflow-auto whitespace-pre-wrap break-all rounded-d border border-d-border bg-d-surface p-2 font-mono text-xs">{copyText || '-'}</pre>
              <CopyBtn value={copyText} label="Copy" />
            </Section>
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            {table && mn && v && (
              <>
                <div className="grid grid-cols-2 gap-4 rounded-d border border-d-border bg-d-raised p-4 sm:grid-cols-4">
                  <Stat label="Verdict" value={v.verdict === 'tautology' ? 'Tautology' : v.verdict === 'contradiction' ? 'Contradiction' : 'Satisfiable'} note={v.verdict === 'tautology' ? 'always true' : v.verdict === 'contradiction' ? 'always false' : 'true for some inputs, false for others'} />
                  <Stat label="Variables" value={n} note={vars.join(', ') || 'none'} />
                  <Stat label="True rows" value={`${v.trueRows} / ${v.total}`} />
                  <Stat label="Minimal SOP terms" value={mn.sopQ.cover.length} note={`by ${mn.sopQ.method}`} />
                </div>

                <div className="grid gap-4 xl:grid-cols-2">
                  <div className="flex min-w-0 flex-col gap-2 rounded-d border border-d-border bg-d-raised p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-display text-sm font-semibold">Truth table</h2>
                      <Seg<Sort> label="Sort rows" value={sort} onChange={setSort} options={[{ value: 'order', label: 'In order' }, { value: 'true', label: 'True first' }, { value: 'false', label: 'False first' }]} />
                    </div>
                    <div className="max-h-96 overflow-auto rounded-d border border-d-border">
                      <table className="w-full text-center font-mono text-sm tabular-nums">
                        <thead className="sticky top-0 bg-d-surface text-xs text-d-muted"><tr><th scope="col" className="px-2 py-1.5 font-medium">#</th>{vars.map((x) => <th key={x} scope="col" className="px-2 font-medium">{x}</th>)}<th scope="col" className="px-2 font-medium">F</th></tr></thead>
                        <tbody>
                          {rows.map((m) => (
                            <tr key={m} className={`border-t border-d-border/70 ${table[m] === 1 ? 'bg-d-accent/15 font-semibold' : ''}`}>
                              <th scope="row" className="px-2 py-1 text-xs font-normal text-d-muted">{m}</th>
                              {L.rowBits(m, n).map((b, i) => <td key={i} className="px-2">{b}</td>)}
                              <td className="px-1">
                                {st.mode === 'table' ? (
                                  <button type="button" onClick={() => cycle(m)} aria-label={`Output for row ${m}: ${mark(table[m])}. Activate to change.`}
                                    className="h-11 min-w-11 cursor-pointer rounded-d border border-d-border px-2 hover:bg-d-border/40 focus-visible:outline-2 focus-visible:outline-d-accent sm:h-8">{mark(table[m])}</button>
                                ) : mark(table[m])}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="text-xs text-d-muted">Shaded rows are true. Row number = the inputs read as a binary number, {vars[0] ?? 'first variable'} first.</p>
                  </div>

                  <div className="flex min-w-0 flex-col gap-2 rounded-d border border-d-border bg-d-raised p-4">
                    <h2 className="font-display text-sm font-semibold">Karnaugh map</h2>
                    {kl ? <KMap L={kl} vars={vars} table={table} cover={mn.sopQ.cover} editable={st.mode === 'table'} onCycle={cycle} />
                      : <p className="text-sm text-d-muted">Karnaugh maps are drawn for 2 to 4 variables. This has {n}.</p>}
                  </div>
                </div>

                <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-raised p-4">
                  <h2 className="font-display text-sm font-semibold">Minimised forms</h2>
                  <Form label="Minimal SOP (sum of products)" text={L.fmt(mn.sop, 'sym', true)} note={mn.sopQ.method === 'constant' ? 'constant' : `${mn.sopQ.primes.length} prime implicants, cover chosen by ${mn.sopQ.method === 'Petrick' ? "Petrick's method (smallest exact cover)" : mn.sopQ.method === 'greedy' ? 'greedy search (may not be the absolute minimum)' : 'essential primes only (no choice needed)'}`} />
                  <Form label="Minimal POS (product of sums)" text={L.fmt(mn.pos, 'sym', true)} note={mn.posQ.method === 'constant' ? 'constant' : `cover chosen by ${mn.posQ.method === 'Petrick' ? "Petrick's method" : mn.posQ.method === 'greedy' ? 'greedy search' : 'essential primes only'}`} />
                  <Form label="Canonical SOP" text={L.mintermsOf(table).length ? L.fmt(L.canonicalSop(table, vars), 'sym', true) : '0'} note={`minterms: ${L.mintermsOf(table).join(', ') || 'none'}${L.dontCaresOf(table).length ? `; don't care: ${L.dontCaresOf(table).join(', ')}` : ''}`} />
                  <Form label="Canonical POS" text={L.maxtermsOf(table).length ? L.fmt(L.canonicalPos(table, vars), 'sym', true) : '1'} note={`maxterms: ${L.maxtermsOf(table).join(', ') || 'none'}`} />
                  {kl && mn.sopQ.cover.length > 0 && (
                    <div>
                      <h3 className="text-sm font-medium">K-map groups</h3>
                      <ul className="mt-1 flex flex-col gap-1 text-sm">
                        {L.kGroups(mn.sopQ.cover, kl, vars).map((g, i) => (
                          <li key={i} className="flex items-center gap-2">
                            <svg width="34" height="10" aria-hidden><line x1="1" x2="33" y1="5" y2="5" className="stroke-d-ink" strokeWidth={2} strokeDasharray={DASHES[i % DASHES.length]} /></svg>
                            <span className="font-mono text-[13px]">{g.text}</span><span className="text-d-muted">covers {g.size} cell{g.size === 1 ? '' : 's'} (2^{Math.log2(g.size)})</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-raised p-4">
                  <div className="flex items-center justify-between gap-2"><h2 className="font-display text-sm font-semibold">Gates for the minimal SOP</h2><CopyBtn label="Copy netlist" value={L.netlist(mn.sopQ.cover, vars)} /></div>
                  {mn.sopQ.cover.length ? <Circuit cover={mn.sopQ.cover} vars={vars} /> : <p className="text-sm text-d-muted">The output is always 0, so there are no gates to draw.</p>}
                  <pre className="overflow-x-auto rounded-d border border-d-border bg-d-surface p-2 font-mono text-xs">{L.netlist(mn.sopQ.cover, vars)}</pre>
                </div>
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}

function Form({ label, text, note }: { label: string; text: string; note: string }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-d-border/70 pb-2 last:border-b-0">
      <div className="flex items-center justify-between gap-2"><span className="text-xs text-d-muted">{label}</span><CopyBtn value={text} /></div>
      <p className="break-words font-mono text-sm">F = {text}</p>
      <p className="text-xs text-d-muted">{note}</p>
    </div>
  )
}

function KMap({ L: kl, vars, table, cover, editable, onCycle }: { L: L.KLayout; vars: string[]; table: Uint8Array; cover: L.Implicant[]; editable: boolean; onCycle: (m: number) => void }) {
  const S = 56, X0 = 74, Y0 = 44
  const W = X0 + kl.cols * S + 10
  const H = Y0 + kl.rows * S + 10
  const groups = L.kGroups(cover, kl, vars)
  const code = (v: number, bits: number) => v.toString(2).padStart(bits, '0')
  const rb = kl.rowVars.length
  const cb = kl.colVars.length
  const inGroup = (g: L.KGroup, r: number, c: number) => {
    const wr = (v: number, size: number) => (size > 2 ? (v + size) % size : v)
    const rr = wr(r, kl.rows)
    const cc = wr(c, kl.cols)
    if (rr < 0 || rr >= kl.rows || cc < 0 || cc >= kl.cols) return false
    return g.cells.some(([a, b]) => a === rr && b === cc)
  }
  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Karnaugh map" className="mx-auto w-full" style={{ maxWidth: W * 1.3 }}>
        <text x={X0 - 8} y={18} textAnchor="end" className="fill-d-muted text-[11px]">{kl.rowVars.join('')} \ {kl.colVars.join('')}</text>
        {kl.colCodes.map((cc, c) => <text key={c} x={X0 + c * S + S / 2} y={Y0 - 8} textAnchor="middle" className="fill-d-muted font-mono text-[12px]">{code(cc, cb)}</text>)}
        {kl.rowCodes.map((rc, r) => <text key={r} x={X0 - 8} y={Y0 + r * S + S / 2 + 4} textAnchor="end" className="fill-d-muted font-mono text-[12px]">{code(rc, rb)}</text>)}
        {kl.rowCodes.map((_, r) => kl.colCodes.map((__, c) => {
          const m = kl.cell(r, c)
          const val = table[m]
          const x = X0 + c * S
          const y = Y0 + r * S
          return (
            <g key={`${r}-${c}`} role={editable ? 'button' : undefined} tabIndex={editable ? 0 : undefined} aria-label={`Cell ${m}, output ${mark(val)}${editable ? '. Activate to change.' : ''}`}
              className={editable ? 'cursor-pointer outline-none focus-visible:[&>rect]:stroke-d-accent' : ''}
              onClick={() => editable && onCycle(m)} onKeyDown={(e) => { if (editable && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onCycle(m) } }}>
              <rect x={x} y={y} width={S} height={S} className={`stroke-d-border ${val === 1 ? 'fill-d-accent/20' : 'fill-d-raised'}`} strokeWidth={1.5} />
              <text x={x + S / 2} y={y + S / 2 + 6} textAnchor="middle" className={`fill-d-ink font-mono text-[18px] ${val === 1 ? 'font-bold' : ''}`}>{mark(val)}</text>
              <text x={x + 4} y={y + 11} className="fill-d-muted text-[9px]">{m}</text>
            </g>
          )
        }))}
        {groups.map((g, gi) => {
          const inset = 3 + (gi % 3) * 3.5
          const dash = DASHES[gi % DASHES.length]
          return (
            <g key={gi} fill="none" className="pointer-events-none stroke-d-ink" strokeWidth={2} strokeDasharray={dash} strokeLinecap="round">
              {g.cells.map(([r, c]) => {
                const x = X0 + c * S
                const y = Y0 + r * S
                const up = inGroup(g, r - 1, c), dn = inGroup(g, r + 1, c), lf = inGroup(g, r, c - 1), rt = inGroup(g, r, c + 1)
                const x1 = x + (lf ? 0 : inset), x2 = x + S - (rt ? 0 : inset)
                const y1 = y + (up ? 0 : inset), y2 = y + S - (dn ? 0 : inset)
                return (
                  <g key={`${r}-${c}`}>
                    {!up && <line x1={x1} x2={x2} y1={y + inset} y2={y + inset} />}
                    {!dn && <line x1={x1} x2={x2} y1={y + S - inset} y2={y + S - inset} />}
                    {!lf && <line x1={x + inset} x2={x + inset} y1={y1} y2={y2} />}
                    {!rt && <line x1={x + S - inset} x2={x + S - inset} y1={y1} y2={y2} />}
                  </g>
                )
              })}
            </g>
          )
        })}
      </svg>
      <p className="mt-1 text-xs text-d-muted">Rows and columns use Gray code, so neighbours (and the opposite edges) differ in one variable. Each outline is a group of 1, 2, 4, 8 or 16 cells; the line style tells groups apart.</p>
    </div>
  )
}

function Circuit({ cover, vars }: { cover: L.Implicant[]; vars: string[] }) {
  const c = L.circuit(cover, vars)
  return (
    <div className="overflow-x-auto rounded-d border border-d-border bg-d-surface p-2">
      <svg viewBox={`0 0 ${c.width} ${c.height}`} role="img" aria-label="Logic gate diagram of the minimal sum of products" className="mx-auto" style={{ width: Math.min(c.width, 720), minWidth: Math.min(c.width, 320) }}>
        {c.lines.map(([x1, y1, x2, y2], i) => <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className="stroke-d-ink" strokeWidth={1.5} />)}
        {c.dots.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={3} className="fill-d-ink" />)}
        {c.gates.map((g, i) => {
          if (g.kind === 'NOT') {
            return <g key={i}><path d={`M${g.x},${g.y} L${g.x + g.w},${g.y} L${g.x + g.w / 2},${g.y + g.h - 3} Z`} className="fill-d-raised stroke-d-ink" strokeWidth={1.5} /><circle cx={g.x + g.w / 2} cy={g.y + g.h - 1} r={2.2} className="fill-d-raised stroke-d-ink" strokeWidth={1.2} /></g>
          }
          const d = g.kind === 'AND'
            ? `M${g.x},${g.y} L${g.x + g.w / 2},${g.y} A${g.w / 2},${g.h / 2} 0 0 1 ${g.x + g.w / 2},${g.y + g.h} L${g.x},${g.y + g.h} Z`
            : `M${g.x},${g.y} Q${g.x + g.w * 0.65},${g.y} ${g.x + g.w},${g.y + g.h / 2} Q${g.x + g.w * 0.65},${g.y + g.h} ${g.x},${g.y + g.h} Q${g.x + g.w * 0.28},${g.y + g.h / 2} ${g.x},${g.y} Z`
          return (
            <g key={i}>
              <path d={d} className="fill-d-raised stroke-d-ink" strokeWidth={1.5} />
              <text x={g.x + g.w * 0.4} y={g.y + g.h / 2 + 3} textAnchor="middle" className="fill-d-ink text-[10px] font-semibold">{g.kind}</text>
            </g>
          )
        })}
        {c.labels.map((l, i) => <text key={i} x={l.x} y={l.y} textAnchor={l.anchor} className="fill-d-ink text-[12px] font-semibold">{l.text}</text>)}
      </svg>
    </div>
  )
}
