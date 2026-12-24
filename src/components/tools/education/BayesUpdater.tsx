'use client'

import { useEffect, useId, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Select, Seg, Btn, IconBtn, CopyBtn, Notice, Stat, Chip } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import PlotArea from '@/components/tools/education/shared/PlotArea'
import { diagnostic, sequential, jeffreys, betaPosterior, oddsOf, type Evidence } from '@/lib/education/bayes.ts'
import { betaPdf, betaQuantile, fmt } from '@/lib/education/dist.ts'

type Tab = 'diag' | 'seq' | 'beta'
const ACC = 'hsl(var(--d-accent))'
const RAISED = 'hsl(var(--d-raised))'
const pc = (v: number, sig = 3) => (Number.isFinite(v) ? `${fmt(v * 100, sig)}%` : 'n/a')
const clamp = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && v >= lo && v <= hi ? v : d)
const strv = (v: unknown, d: string) => (typeof v === 'string' && v.length < 40 ? v : d)

const DIAG_EX = [
  { label: 'Medical screening', prev: 1, sens: 90, spec: 95 },
  { label: 'Spam filter', prev: 40, sens: 95, spec: 99 },
  { label: 'DNA match', prev: 0.01, sens: 99.9, spec: 99.9 },
  { label: 'Rare disease', prev: 0.1, sens: 99, spec: 99 },
]

function FreqGrid({ d }: { d: { tp: number; fp: number; fn: number; tn: number } }) {
  const uid = useId().replace(/:/g, '')
  const cols = 40, cell = 14, gap = 2
  const kinds = [...Array(d.tp).fill('tp'), ...Array(d.fn).fill('fn'), ...Array(d.fp).fill('fp'), ...Array(d.tn).fill('tn')] as ('tp' | 'fn' | 'fp' | 'tn')[]
  const rows = Math.ceil(kinds.length / cols)
  const W = cols * cell, H = rows * cell
  const fill = (k: string) => (k === 'tp' ? ACC : k === 'fn' ? `url(#${uid}fn)` : k === 'fp' ? `url(#${uid}fp)` : 'transparent')
  const legend = [
    { k: 'tp', t: `True positive: ${d.tp}` }, { k: 'fp', t: `False positive: ${d.fp}` }, { k: 'fn', t: `False negative: ${d.fn}` }, { k: 'tn', t: `True negative: ${d.tn}` },
  ]
  const Swatch = ({ k }: { k: string }) => (
    <svg width="16" height="16" aria-hidden><rect x="1" y="1" width="14" height="14" style={{ fill: fill(k) }} stroke="currentColor" strokeWidth={k === 'tn' ? 0.6 : 1.4} /></svg>
  )
  return (
    <figure className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`1000 people: ${d.tp} true positives, ${d.fp} false positives, ${d.fn} false negatives, ${d.tn} true negatives`} className="w-full max-w-3xl text-d-ink">
        <defs>
          <pattern id={`${uid}fp`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" style={{ fill: RAISED }} /><line x1="0" y1="0" x2="0" y2="6" stroke="currentColor" strokeWidth="2.5" /></pattern>
          <pattern id={`${uid}fn`} width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" style={{ fill: RAISED }} /><circle cx="3" cy="3" r="1.8" fill="currentColor" /></pattern>
        </defs>
        {kinds.map((k, n) => (
          <rect key={n} x={(n % cols) * cell + gap / 2} y={Math.floor(n / cols) * cell + gap / 2} width={cell - gap} height={cell - gap} style={{ fill: fill(k) }} stroke="currentColor" strokeOpacity={k === 'tn' ? 0.25 : 0.9} strokeWidth={k === 'tn' ? 0.5 : 1} />
        ))}
      </svg>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {legend.map((l) => <span key={l.k} className="inline-flex items-center gap-1.5"><Swatch k={l.k} />{l.t}</span>)}
      </figcaption>
    </figure>
  )
}

function Diag({ p, set }: { p: { prev: number; sens: number; spec: number }; set: (v: Partial<{ prev: number; sens: number; spec: number }>) => void }) {
  const d = diagnostic(p.prev / 100, p.sens / 100, p.spec / 100)
  return (
    <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-surface p-4">
        <NumberSlider showLabel label="Prevalence: how many truly have it (%)" value={p.prev} onChange={(v) => set({ prev: v })} min={0} max={100} step={0.01} unit="%" />
        <NumberSlider showLabel label="Sensitivity: true positive rate (%)" value={p.sens} onChange={(v) => set({ sens: v })} min={0} max={100} step={0.1} unit="%" />
        <NumberSlider showLabel label="Specificity: true negative rate (%)" value={p.spec} onChange={(v) => set({ spec: v })} min={0} max={100} step={0.1} unit="%" />
        <div className="flex flex-wrap gap-1.5" aria-label="Examples">{DIAG_EX.map((e) => <Chip key={e.label} on={false} onClick={() => set(e)}>{e.label}</Chip>)}</div>
        <p className="text-xs text-d-muted">Assumes the tested person is like the population the prevalence describes. Real tests also vary by group and by how the test is used.</p>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        {typeof d === 'string' ? <Notice tone="error">{d}</Notice> : (
          <>
            <Notice tone="info"><span className="text-d-ink">Of {d.total} people, <strong>{d.positives}</strong> test positive, only <strong>{d.tp}</strong> truly {d.tp === 1 ? 'has' : 'have'} it.</span> A positive result is right {pc(d.ppv)} of the time.</Notice>
            <div className="grid grid-cols-2 gap-4 rounded-d border border-d-border bg-d-surface p-4 sm:grid-cols-3">
              <Stat label="Positive predictive value" value={pc(d.ppv)} note="P(has it | positive)" />
              <Stat label="Negative predictive value" value={pc(d.npv)} note="P(healthy | negative)" />
              <Stat label="False positive rate" value={pc(d.fpr)} note={`false negative rate ${pc(d.fnr)}`} />
              <Stat label="Likelihood ratio +" value={fmt(d.lrPos, 4)} note="sensitivity / (1 - specificity)" />
              <Stat label="Likelihood ratio -" value={fmt(d.lrNeg, 4)} note="(1 - sensitivity) / specificity" />
              <Stat label="Pre-test odds" value={fmt(oddsOf(p.prev / 100), 4)} note="prevalence / (1 - prevalence)" />
            </div>
            <FreqGrid d={d} />
            <details className="rounded-d border border-d-border bg-d-surface px-4 py-2 text-sm">
              <summary className="cursor-pointer font-medium">Show working</summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5 font-mono text-[13px]">
                <li>P(positive and sick) = prevalence x sensitivity = {fmt(p.prev / 100, 4)} x {fmt(p.sens / 100, 4)} = {fmt((p.prev / 100) * (p.sens / 100), 4)}</li>
                <li>P(positive and healthy) = (1 - prevalence)(1 - specificity) = {fmt((1 - p.prev / 100) * (1 - p.spec / 100), 4)}</li>
                <li>PPV = first / (first + second) = {fmt(d.ppv, 5)}</li>
                <li>Counts are rounded so that they add up to exactly {d.total}.</li>
              </ol>
            </details>
            <div><CopyBtn label="Copy results" value={`prevalence ${p.prev}%, sensitivity ${p.sens}%, specificity ${p.spec}%\nPPV = ${d.ppv}\nNPV = ${d.npv}\nLR+ = ${d.lrPos}\nLR- = ${d.lrNeg}\nOf ${d.total} people, ${d.positives} test positive, only ${d.tp} truly have it.`} /></div>
          </>
        )}
      </div>
    </div>
  )
}

interface Ev { label: string; mode: 'lr' | 'pair'; lr: string; pH: string; pN: string }
const SEQ_EX: { label: string; prior: string; ev: Ev[] }[] = [
  { label: 'LR 3 then LR 4', prior: '20', ev: [{ label: 'Evidence 1', mode: 'lr', lr: '3', pH: '0.6', pN: '0.2' }, { label: 'Evidence 2', mode: 'lr', lr: '4', pH: '0.8', pN: '0.2' }] },
  { label: 'Spam: 3 words', prior: '40', ev: [{ label: '"winner"', mode: 'pair', lr: '1', pH: '0.30', pN: '0.01' }, { label: '"meeting"', mode: 'pair', lr: '1', pH: '0.02', pN: '0.15' }, { label: '"free"', mode: 'pair', lr: '1', pH: '0.40', pN: '0.05' }] },
  { label: 'Two positive tests', prior: '1', ev: [{ label: 'Test 1 positive', mode: 'pair', lr: '1', pH: '0.9', pN: '0.05' }, { label: 'Test 2 positive', mode: 'pair', lr: '1', pH: '0.9', pN: '0.05' }] },
  { label: 'DNA match', prior: '0.01', ev: [{ label: 'DNA match', mode: 'lr', lr: '1000000', pH: '1', pN: '0.000001' }] },
]
function Seq({ st, set }: { st: { prior: string; ev: Ev[] }; set: (v: Partial<{ prior: string; ev: Ev[] }>) => void }) {
  const num = (t: string) => (t.trim() === '' ? NaN : Number(t))
  const evs: Evidence[] = st.ev.map((e) => ({ label: e.label, mode: e.mode, lr: num(e.lr), pH: num(e.pH), pNotH: num(e.pN) }))
  const r = sequential(num(st.prior) / 100, evs)
  const upd = (k: number, p: Partial<Ev>) => set({ ev: st.ev.map((e, j) => (j === k ? { ...e, ...p } : e)) })
  return (
    <div className="grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-surface p-4">
        <Field id="bs-prior" label="Prior probability of H (%)" hint="How likely H is before any evidence."><TextInput id="bs-prior" inputMode="decimal" value={st.prior} onChange={(e) => set({ prior: e.target.value })} /></Field>
        <div className="flex flex-col gap-2">
          {st.ev.map((e, k) => (
            <fieldset key={k} className="flex flex-col gap-2 rounded-d border border-d-border bg-d-raised p-2.5">
              <legend className="px-1 text-xs text-d-muted">Evidence {k + 1}</legend>
              <div className="flex gap-2">
                <TextInput aria-label={`Evidence ${k + 1} name`} value={e.label} onChange={(x) => upd(k, { label: x.target.value })} />
                <IconBtn label={`Remove evidence ${k + 1}`} onClick={() => set({ ev: st.ev.filter((_, j) => j !== k) })} className="h-9 w-9 shrink-0"><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
              </div>
              <Seg label={`Evidence ${k + 1} input type`} value={e.mode} onChange={(m) => upd(k, { mode: m })} options={[{ value: 'lr', label: 'Likelihood ratio' }, { value: 'pair', label: 'P(E|H), P(E|not H)' }]} />
              {e.mode === 'lr' ? (
                <Field id={`bs-lr${k}`} label="Likelihood ratio" hint="How many times likelier the evidence is if H is true."><TextInput id={`bs-lr${k}`} inputMode="decimal" value={e.lr} onChange={(x) => upd(k, { lr: x.target.value })} /></Field>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Field id={`bs-ph${k}`} label="P(E | H)"><TextInput id={`bs-ph${k}`} inputMode="decimal" value={e.pH} onChange={(x) => upd(k, { pH: x.target.value })} /></Field>
                  <Field id={`bs-pn${k}`} label="P(E | not H)"><TextInput id={`bs-pn${k}`} inputMode="decimal" value={e.pN} onChange={(x) => upd(k, { pN: x.target.value })} /></Field>
                </div>
              )}
            </fieldset>
          ))}
          {st.ev.length < 12 && <Btn size="sm" onClick={() => set({ ev: [...st.ev, { label: `Evidence ${st.ev.length + 1}`, mode: 'lr', lr: '2', pH: '0.6', pN: '0.3' }] })}><Plus className="h-3.5 w-3.5" aria-hidden />Add evidence</Btn>}
        </div>
        <div className="flex flex-wrap gap-1.5" aria-label="Examples">{SEQ_EX.map((e) => <Chip key={e.label} on={false} onClick={() => set({ prior: e.prior, ev: e.ev })}>{e.label}</Chip>)}</div>
        <p className="text-xs text-d-muted">Assumes the pieces of evidence are independent given H. If they are not (two tests of the same blood sample), multiplying overstates the result.</p>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        {typeof r === 'string' ? <Notice tone="error">{r}</Notice> : (
          <>
            <div className="grid grid-cols-2 gap-4 rounded-d border border-d-border bg-d-surface p-4 sm:grid-cols-4">
              <Stat label="Prior" value={pc(num(st.prior) / 100)} note={`odds ${fmt(r.priorOdds, 4)}`} />
              <Stat label="Posterior" value={pc(r.post, 4)} note={`odds ${fmt(r.postOdds, 4)}`} />
              <Stat label="Bayes factor" value={fmt(r.bayesFactor, 4)} note="product of the likelihood ratios" />
              <Stat label="Strength (Jeffreys scale)" value={jeffreys(r.bayesFactor).replace(' evidence', '')} />
            </div>
            <Notice tone="info">Odds form: posterior odds = prior odds x LR1 x LR2 ... = {fmt(r.priorOdds, 4)}{r.steps.map((s) => ` x ${fmt(s.lr, 4)}`).join('')} = {fmt(r.postOdds, 4)}, which is a probability of {pc(r.post, 4)}.</Notice>
            <StepChart prior={num(st.prior) / 100} labels={st.ev.map((e) => e.label)} posts={r.steps.map((s) => s.post)} />
            <div><CopyBtn label="Copy results" value={`prior = ${num(st.prior) / 100}\n${r.steps.map((s, k) => `after ${st.ev[k].label}: LR ${s.lr}, posterior ${s.post}`).join('\n')}\nBayes factor = ${r.bayesFactor}\nposterior = ${r.post}`} /></div>
          </>
        )}
      </div>
    </div>
  )
}
function StepChart({ prior, labels, posts }: { prior: number; labels: string[]; posts: number[] }) {
  const items = [{ l: 'Prior', v: prior }, ...posts.map((v, k) => ({ l: `After ${labels[k] || k + 1}`, v }))]
  return (
    <figure className="rounded-d border border-d-border bg-d-surface p-4">
      <figcaption className="mb-2 text-sm font-medium">Probability of H after each piece of evidence</figcaption>
      <ol className="flex flex-col gap-1.5">
        {items.map((it, k) => (
          <li key={k} className="grid grid-cols-[minmax(6rem,10rem)_minmax(0,1fr)_4.5rem] items-center gap-2 text-sm">
            <span className="truncate" title={it.l}>{it.l}</span>
            <div className="relative h-5 rounded-sm border border-d-border bg-d-raised" role="img" aria-label={`${it.l}: ${pc(it.v, 4)}`}>
              <div className="h-full bg-d-accent" style={{ width: `${Math.max(0, Math.min(100, it.v * 100))}%` }} />
              {[25, 50, 75].map((t) => <span key={t} className="absolute top-0 h-full w-px bg-d-border" style={{ left: `${t}%` }} />)}
            </div>
            <span className="text-right font-mono tabular-nums">{pc(it.v, 3)}</span>
          </li>
        ))}
      </ol>
    </figure>
  )
}

function BetaTab({ st, set }: { st: { a: string; b: string; h: string; t: string; level: string }; set: (v: Partial<{ a: string; b: string; h: string; t: string; level: string }>) => void }) {
  const num = (x: string) => (x.trim() === '' ? NaN : Number(x))
  const a = num(st.a), b = num(st.b), h = num(st.h), t = num(st.t)
  const post = betaPosterior(a, b, h, t, Number(st.level) / 100)
  let plot: React.ReactNode = null
  if (typeof post !== 'string') {
    const lo = Math.min(betaQuantile(0.0005, a, b), betaQuantile(0.0005, post.a, post.b)), hi = Math.max(betaQuantile(0.9995, a, b), betaQuantile(0.9995, post.a, post.b))
    let ym = 0
    for (let k = 1; k < 200; k++) { const x = lo + ((hi - lo) * k) / 200; for (const v of [betaPdf(x, a, b), betaPdf(x, post.a, post.b)]) if (isFinite(v)) ym = Math.max(ym, v) }
    ym = (ym || 1) * 1.2
    const sig = JSON.stringify([a, b, post.a, post.b, post.lo, post.hi])
    plot = (
      <PlotArea key={sig} initial={{ x0: Math.max(0, lo - 0.03), x1: Math.min(1, hi + 0.03), y0: -ym * 0.05, y1: ym }} height={320} deps={[sig]}
        ariaLabel={`Prior and posterior Beta densities for the probability of heads; credible interval ${fmt(post.lo, 3)} to ${fmt(post.hi, 3)}`}
        draw={(p) => {
          const { ctx } = p
          const pdf = (x: number) => { const v = betaPdf(x, post.a, post.b); return isFinite(v) ? v : 0 }
          ctx.globalAlpha = 0.25; ctx.fillStyle = p.colors.accent; ctx.beginPath(); ctx.moveTo(p.px(post.lo), p.py(0))
          for (let k = Math.floor(p.px(post.lo)); k <= p.px(post.hi); k += 2) ctx.lineTo(k, p.py(pdf(p.ux(k))))
          ctx.lineTo(p.px(post.hi), p.py(0)); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1
          const curve = (aa: number, bb: number, dash: number[]) => {
            ctx.setLineDash(dash); ctx.strokeStyle = p.colors.fg; ctx.lineWidth = 2.5; ctx.beginPath()
            let pen = false
            for (let k = 0; k <= p.w; k += 2) { const y = betaPdf(p.ux(k), aa, bb); if (!isFinite(y)) { pen = false; continue } if (pen) ctx.lineTo(k, p.py(y)); else { ctx.moveTo(k, p.py(y)); pen = true } }
            ctx.stroke(); ctx.setLineDash([])
          }
          curve(a, b, [8, 5]); curve(post.a, post.b, [])
          ctx.font = '12px ui-sans-serif, system-ui, sans-serif'; ctx.fillStyle = p.colors.fg
          ctx.fillText('solid: posterior (shaded = credible interval)', 10, 18); ctx.fillText('dashed: prior', 10, 34)
        }} />
    )
  }
  return (
    <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-surface p-4">
        <div className="grid grid-cols-2 gap-3">
          <Field id="bb-a" label="Prior a (heads)"><TextInput id="bb-a" inputMode="decimal" value={st.a} onChange={(e) => set({ a: e.target.value })} /></Field>
          <Field id="bb-b" label="Prior b (tails)"><TextInput id="bb-b" inputMode="decimal" value={st.b} onChange={(e) => set({ b: e.target.value })} /></Field>
        </div>
        <div className="flex flex-wrap gap-1.5" aria-label="Prior presets">
          <Chip on={false} onClick={() => set({ a: '1', b: '1' })}>Uniform (1, 1)</Chip>
          <Chip on={false} onClick={() => set({ a: '0.5', b: '0.5' })}>Jeffreys (0.5, 0.5)</Chip>
          <Chip on={false} onClick={() => set({ a: '10', b: '10' })}>Fair-ish (10, 10)</Chip>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field id="bb-h" label="Observed heads"><TextInput id="bb-h" inputMode="numeric" value={st.h} onChange={(e) => set({ h: e.target.value })} /></Field>
          <Field id="bb-t" label="Observed tails"><TextInput id="bb-t" inputMode="numeric" value={st.t} onChange={(e) => set({ t: e.target.value })} /></Field>
        </div>
        <Field id="bb-l" label="Credible interval"><Select id="bb-l" value={st.level} onChange={(e) => set({ level: e.target.value })}>{['80', '90', '95', '99'].map((v) => <option key={v} value={v}>{v}%</option>)}</Select></Field>
        <div className="flex flex-wrap gap-1.5" aria-label="Examples">
          <Chip on={false} onClick={() => set({ h: '7', t: '3' })}>7 heads, 3 tails</Chip>
          <Chip on={false} onClick={() => set({ h: '0', t: '5' })}>0 heads in 5</Chip>
          <Chip on={false} onClick={() => set({ h: '60', t: '40' })}>60 of 100</Chip>
        </div>
        <p className="text-xs text-d-muted">Works for any yes/no process: coin flips, clicks, defects. The prior is a Beta curve; a and b act like pretend earlier heads and tails.</p>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        {typeof post === 'string' ? <Notice tone="error">{post}</Notice> : (
          <>
            <div className="grid grid-cols-2 gap-4 rounded-d border border-d-border bg-d-surface p-4 sm:grid-cols-4">
              <Stat label="Posterior" value={`Beta(${fmt(post.a, 5)}, ${fmt(post.b, 5)})`} note="prior + observed counts" />
              <Stat label="Mean" value={fmt(post.mean, 5)} note="(a + heads) / (a + b + n)" />
              <Stat label="Most likely value" value={Number.isFinite(post.mode) ? fmt(post.mode, 5) : 'edge'} note={Number.isFinite(post.mode) ? 'mode' : 'a or b is 1 or less'} />
              <Stat label={`${st.level}% credible interval`} value={`${fmt(post.lo, 4)} to ${fmt(post.hi, 4)}`} note={`std dev ${fmt(post.sd, 3)}`} />
            </div>
            {plot}
            <div><CopyBtn label="Copy results" value={`Posterior Beta(${post.a}, ${post.b})\nmean = ${post.mean}\n${st.level}% credible interval: ${post.lo} to ${post.hi}`} /></div>
          </>
        )}
      </div>
    </div>
  )
}

export default function BayesUpdater({ onOutput, initialState }: ToolProps) {
  const i = initialState ?? {}
  const [tab, setTab] = useState<Tab>(i.tab === 'seq' || i.tab === 'beta' ? i.tab : 'diag')
  const [dg, setDg] = useState({ prev: clamp(i.prev, 1, 0, 100), sens: clamp(i.sens, 90, 0, 100), spec: clamp(i.spec, 91, 0, 100) })
  const [sq, setSq] = useState<{ prior: string; ev: Ev[] }>(() => {
    const ev = Array.isArray(i.ev) ? (i.ev as unknown[]).filter((e): e is Ev => !!e && typeof e === 'object' && typeof (e as Ev).label === 'string' && ((e as Ev).mode === 'lr' || (e as Ev).mode === 'pair')).slice(0, 12).map((e) => ({ label: strv(e.label, ''), mode: e.mode, lr: strv(e.lr, '2'), pH: strv(e.pH, '0.6'), pN: strv(e.pN, '0.3') })) : []
    return { prior: strv(i.prior, '20'), ev: ev.length ? ev : SEQ_EX[0].ev }
  })
  const [bt, setBt] = useState({ a: strv(i.a, '1'), b: strv(i.b, '1'), h: strv(i.h, '7'), t: strv(i.t, '3'), level: strv(i.level, '95') })

  useEffect(() => { onOutput({ tab, ...dg, prior: sq.prior, ev: sq.ev, ...bt }, { tab }) }, [tab, dg, sq, bt, onOutput])

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-1">
          <p className="text-sm">See how new evidence changes a probability: why a positive test can still be probably wrong, how several clues combine, and how coin counts update a belief.</p>
          <p className="text-sm text-d-muted">It applies Bayes&apos; rule to numbers you supply. It cannot tell you whether those numbers (prevalence, error rates, priors) are right.</p>
        </header>
        <Seg label="Section" value={tab} onChange={setTab} options={[{ value: 'diag', label: 'Diagnostic test' }, { value: 'seq', label: 'Sequential update' }, { value: 'beta', label: 'Coin / Beta' }]} />
        {tab === 'diag' && <Diag p={dg} set={(v) => setDg((s) => ({ ...s, ...v }))} />}
        {tab === 'seq' && <Seq st={sq} set={(v) => setSq((s) => ({ ...s, ...v }))} />}
        {tab === 'beta' && <BetaTab st={bt} set={(v) => setBt((s) => ({ ...s, ...v }))} />}
      </Column>
    </Scroll>
  )
}
