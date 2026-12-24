'use client'

import { useEffect, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Seg, CopyBtn, Notice, Stat, Chip } from '@/components/domain'
import PlotArea from '@/components/tools/education/shared/PlotArea'
import { analyse, sampleSize, daysToFinish, type AbInput } from '@/lib/education/abtest.ts'
import { betaPdf, betaQuantile, fmt } from '@/lib/education/dist.ts'

const s = (v: unknown, d: string) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : d)
const pct = (v: number, sig = 3) => `${fmt(v * 100, sig)}%`
const signed = (v: number, sig = 3) => `${v >= 0 ? '+' : ''}${fmt(v * 100, sig)}%`

function Num({ id, label, value, onChange, hint }: { id: string; label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  return <Field id={id} label={label} hint={hint}><TextInput id={id} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} /></Field>
}

export default function AbTestLab({ onOutput, initialState }: ToolProps) {
  const i = initialState ?? {}
  const [tab, setTab] = useState<'test' | 'size'>(i.tab === 'size' ? 'size' : 'test')
  const [v, setV] = useState({ nA: s(i.nA, '1000'), xA: s(i.xA, '200'), nB: s(i.nB, '1000'), xB: s(i.xB, '240'), alpha: s(i.alpha, '0.05'), two: i.two === false ? false : true })
  const [z, setZ] = useState({ base: s(i.base, '10'), mde: s(i.mde, '20'), rel: i.rel === false ? false : true, alpha: s(i.zAlpha, '0.05'), power: s(i.power, '80'), two: i.zTwo === false ? false : true, daily: s(i.daily, '1000'), variants: s(i.variants, '2') })

  useEffect(() => { onOutput({ tab, ...v, base: z.base, mde: z.mde, rel: z.rel, zAlpha: z.alpha, power: z.power, zTwo: z.two, daily: z.daily, variants: z.variants }, { tab }) }, [tab, v, z, onOutput])

  const num = (t: string) => (t.trim() === '' ? NaN : Number(t))
  const input: AbInput = { nA: num(v.nA), xA: num(v.xA), nB: num(v.nB), xB: num(v.xB), alpha: num(v.alpha), twoSided: v.two }
  const r = analyse(input)

  const ss = sampleSize(num(z.base) / 100, num(z.mde) / 100, z.rel, num(z.alpha), num(z.power) / 100, z.two)
  const variants = Math.max(2, Math.round(num(z.variants)) || 2)
  const days = typeof ss !== 'string' ? daysToFinish(ss.n, variants, num(z.daily)) : NaN

  const examples: { label: string; set: Partial<typeof v> }[] = [
    { label: '200/1000 vs 240/1000', set: { nA: '1000', xA: '200', nB: '1000', xB: '240' } },
    { label: 'No real difference', set: { nA: '5000', xA: '500', nB: '5000', xB: '505' } },
    { label: 'Too little data', set: { nA: '100', xA: '10', nB: '100', xB: '16' } },
    { label: 'Huge sample, tiny lift', set: { nA: '100000', xA: '10000', nB: '100000', xB: '10300' } },
  ]

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-1">
          <p className="text-sm">Compare two conversion rates with a z-test and a Bayesian estimate, or work out how many visitors an experiment needs.</p>
          <p className="text-sm text-d-muted">It only handles yes/no outcomes (converted or not) and two variants at a time. It cannot fix a badly run experiment.</p>
        </header>
        <Seg label="Section" value={tab} onChange={setTab} options={[{ value: 'test', label: 'Test result' }, { value: 'size', label: 'Sample size' }]} />
        {tab === 'test' ? (
          <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
            <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-surface p-4">
              <div className="grid grid-cols-2 gap-3">
                <Num id="ab-na" label="Visitors A" value={v.nA} onChange={(t) => setV({ ...v, nA: t })} />
                <Num id="ab-xa" label="Conversions A" value={v.xA} onChange={(t) => setV({ ...v, xA: t })} />
                <Num id="ab-nb" label="Visitors B" value={v.nB} onChange={(t) => setV({ ...v, nB: t })} />
                <Num id="ab-xb" label="Conversions B" value={v.xB} onChange={(t) => setV({ ...v, xB: t })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Num id="ab-alpha" label="Alpha" value={v.alpha} onChange={(t) => setV({ ...v, alpha: t })} hint="Chance of a false alarm you accept." />
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium">Test type</span>
                  <Seg label="Test type" value={v.two ? 'two' : 'one'} onChange={(t) => setV({ ...v, two: t === 'two' })} options={[{ value: 'two', label: 'Two-sided' }, { value: 'one', label: 'B > A' }]} />
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5" aria-label="Examples">
                {examples.map((e) => <Chip key={e.label} on={false} onClick={() => setV({ ...v, ...e.set })}>{e.label}</Chip>)}
              </div>
              <p className="text-xs text-d-muted">Peeking at results daily, or testing many variants and metrics, inflates false positives. Fix the sample size first and judge once.</p>
            </div>
            <div className="flex min-w-0 flex-col gap-3">
              {typeof r === 'string' ? <Notice tone="error">{r}</Notice> : (
                <>
                  <Notice tone={r.significant ? 'ok' : 'info'}>{r.verdict}</Notice>
                  <div className="grid grid-cols-2 gap-4 rounded-d border border-d-border bg-d-surface p-4 sm:grid-cols-4">
                    <Stat label="Rate A" value={pct(r.pA)} note={`${fmt(input.xA)} of ${fmt(input.nA)}`} />
                    <Stat label="Rate B" value={pct(r.pB)} note={`${fmt(input.xB)} of ${fmt(input.nB)}`} />
                    <Stat label="Absolute lift" value={signed(r.absLift)} note={`CI ${signed(r.absCI[0])} to ${signed(r.absCI[1])}`} />
                    <Stat label="Relative lift" value={Number.isFinite(r.relLift) ? signed(r.relLift) : 'n/a'} note={r.relCI ? `CI ${signed(r.relCI[0])} to ${signed(r.relCI[1])}` : 'needs conversions in both'} />
                  </div>
                  <div className="grid grid-cols-2 gap-4 rounded-d border border-d-border bg-d-surface p-4 sm:grid-cols-4">
                    <Stat label="z statistic" value={fmt(r.z, 4)} />
                    <Stat label={v.two ? 'p-value (two-sided)' : 'p-value (B > A)'} value={r.pValue < 0.0001 ? '< 0.0001' : fmt(r.pValue, 4)} note={`alpha ${fmt(input.alpha)}`} />
                    <Stat label="Chance B beats A" value={pct(r.probBBeatsA, 4)} note="Bayesian, uniform prior" />
                    <Stat label="Expected loss" value={`B: ${pct(r.lossChooseB, 2)}`} note={`A: ${pct(r.lossChooseA, 2)} (rate points lost if wrong)`} />
                  </div>
                  <Posterior a={r.postA} b={r.postB} />
                  <div><CopyBtn label="Copy results" value={`A: ${input.xA}/${input.nA} = ${r.pA}\nB: ${input.xB}/${input.nB} = ${r.pB}\nabsolute lift = ${r.absLift} (CI ${r.absCI[0]} to ${r.absCI[1]})\nrelative lift = ${r.relLift}\nz = ${r.z}, p = ${r.pValue}\nP(B > A) = ${r.probBBeatsA}\nexpected loss choose B = ${r.lossChooseB}, choose A = ${r.lossChooseA}\n${r.verdict}`} /></div>
                  <details className="rounded-d border border-d-border bg-d-surface px-4 py-2 text-sm">
                    <summary className="cursor-pointer font-medium">Show working</summary>
                    <ol className="mt-2 list-decimal space-y-1 pl-5 font-mono text-[13px]">
                      <li>pooled p = (xA + xB) / (nA + nB) = {fmt((input.xA + input.xB) / (input.nA + input.nB), 5)}</li>
                      <li>SE = sqrt(p(1 - p)(1/nA + 1/nB)); z = (pB - pA) / SE = {fmt(r.z, 5)}</li>
                      <li>Posterior of each rate = Beta(1 + conversions, 1 + non-conversions): A = Beta({input.xA + 1}, {input.nA - input.xA + 1}), B = Beta({input.xB + 1}, {input.nB - input.xB + 1})</li>
                      <li>P(B &gt; A) = integral of pdf_B(p) x cdf_A(p) dp, numerical (Simpson, 2000 steps). No random sampling, so there is no seed.</li>
                      <li>95% credible interval A: {pct(r.credA[0])} to {pct(r.credA[1])}; B: {pct(r.credB[0])} to {pct(r.credB[1])}</li>
                    </ol>
                  </details>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
            <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-surface p-4">
              <div className="grid grid-cols-2 gap-3">
                <Num id="sz-base" label="Baseline rate (%)" value={z.base} onChange={(t) => setZ({ ...z, base: t })} />
                <Num id="sz-mde" label={z.rel ? 'Minimum effect (% relative)' : 'Minimum effect (points)'} value={z.mde} onChange={(t) => setZ({ ...z, mde: t })} />
              </div>
              <Seg label="Effect type" value={z.rel ? 'rel' : 'abs'} onChange={(t) => setZ({ ...z, rel: t === 'rel' })} options={[{ value: 'rel', label: 'Relative lift' }, { value: 'abs', label: 'Absolute points' }]} />
              <div className="grid grid-cols-2 gap-3">
                <Num id="sz-alpha" label="Alpha" value={z.alpha} onChange={(t) => setZ({ ...z, alpha: t })} />
                <Num id="sz-power" label="Power (%)" value={z.power} onChange={(t) => setZ({ ...z, power: t })} hint="Chance of detecting a real effect." />
              </div>
              <Seg label="Test type" value={z.two ? 'two' : 'one'} onChange={(t) => setZ({ ...z, two: t === 'two' })} options={[{ value: 'two', label: 'Two-sided' }, { value: 'one', label: 'One-sided' }]} />
              <div className="grid grid-cols-2 gap-3">
                <Num id="sz-daily" label="Visitors per day (all variants)" value={z.daily} onChange={(t) => setZ({ ...z, daily: t })} />
                <Num id="sz-var" label="Variants" value={z.variants} onChange={(t) => setZ({ ...z, variants: t })} />
              </div>
              <div className="flex flex-wrap gap-1.5" aria-label="Examples">
                <Chip on={false} onClick={() => setZ({ ...z, base: '10', mde: '20', rel: true, alpha: '0.05', power: '80', two: true })}>10% baseline, +20%</Chip>
                <Chip on={false} onClick={() => setZ({ ...z, base: '2', mde: '10', rel: true, alpha: '0.05', power: '80', two: true })}>2% baseline, +10%</Chip>
                <Chip on={false} onClick={() => setZ({ ...z, base: '30', mde: '2', rel: false, alpha: '0.05', power: '90', two: true })}>30% baseline, +2 points</Chip>
              </div>
            </div>
            <div className="flex min-w-0 flex-col gap-3">
              {typeof ss === 'string' ? <Notice tone="error">{ss}</Notice> : (
                <>
                  <div className="grid grid-cols-2 gap-4 rounded-d border border-d-border bg-d-surface p-4 sm:grid-cols-4">
                    <Stat label="Visitors per variant" value={ss.n.toLocaleString()} />
                    <Stat label={`Total (${variants} variants)`} value={(ss.n * variants).toLocaleString()} />
                    <Stat label="Days to finish" value={Number.isFinite(days) ? String(days) : 'enter daily visitors'} />
                    <Stat label="Rate to detect" value={`${fmt(num(z.base), 4)}% to ${pct(ss.p2, 4)}`} />
                  </div>
                  <Notice tone="info">Run the test for the full duration, ideally whole weeks, and judge it once. Stopping early when the result looks good raises the false-positive rate well above alpha. Several variants or metrics need a stricter alpha.</Notice>
                  <details className="rounded-d border border-d-border bg-d-surface px-4 py-2 text-sm">
                    <summary className="cursor-pointer font-medium">Show working</summary>
                    <p className="mt-2 font-mono text-[13px]">n = (z_alpha x sqrt(2 p̄ (1 - p̄)) + z_power x sqrt(p1 (1 - p1) + p2 (1 - p2)))^2 / (p2 - p1)^2, rounded up, where p̄ is the average of p1 and p2. Normal approximation; for very small rates (under about 0.5%) treat the result as a rough guide.</p>
                  </details>
                  <div><CopyBtn label="Copy results" value={`Per variant: ${ss.n}\nTotal: ${ss.n * variants}\nDays: ${days}`} /></div>
                </>
              )}
            </div>
          </div>
        )}
      </Column>
    </Scroll>
  )
}

function Posterior({ a, b }: { a: [number, number]; b: [number, number] }) {
  const lo = Math.min(betaQuantile(0.0005, a[0], a[1]), betaQuantile(0.0005, b[0], b[1]))
  const hi = Math.max(betaQuantile(0.9995, a[0], a[1]), betaQuantile(0.9995, b[0], b[1]))
  const pad = (hi - lo) * 0.08 || 0.01
  let ymax = 0
  for (let k = 0; k <= 200; k++) { const x = lo + ((hi - lo) * k) / 200; ymax = Math.max(ymax, betaPdf(x, a[0], a[1]), betaPdf(x, b[0], b[1])) }
  ymax = (isFinite(ymax) && ymax > 0 ? ymax : 1) * 1.2
  const sig = JSON.stringify([a, b])
  return (
    <PlotArea
      key={sig}
      initial={{ x0: Math.max(0, lo - pad), x1: Math.min(1, hi + pad), y0: -ymax * 0.05, y1: ymax }}
      height={300}
      deps={[sig]}
      ariaLabel="Posterior distributions of the conversion rates of A and B"
      draw={(p) => {
        const { ctx } = p
        const curve = (ab: [number, number], dash: number[], label: string, ly: number) => {
          ctx.setLineDash(dash); ctx.lineWidth = 2.5; ctx.strokeStyle = p.colors.fg; ctx.fillStyle = p.colors.fg
          ctx.beginPath()
          let pen = false
          for (let k = 0; k <= p.w; k += 2) { const y = betaPdf(p.ux(k), ab[0], ab[1]); if (!isFinite(y)) { pen = false; continue }; if (pen) ctx.lineTo(k, p.py(y)); else { ctx.moveTo(k, p.py(y)); pen = true } }
          ctx.stroke(); ctx.setLineDash([])
          ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif'
          ctx.beginPath(); ctx.setLineDash(dash); ctx.moveTo(10, ly); ctx.lineTo(40, ly); ctx.stroke(); ctx.setLineDash([])
          ctx.fillText(label, 46, ly + 4)
        }
        ctx.globalAlpha = 0.18; ctx.fillStyle = p.colors.accent
        for (const ab of [b]) { ctx.beginPath(); ctx.moveTo(p.px(p.view.x0), p.py(0)); for (let k = 0; k <= p.w; k += 2) { const y = betaPdf(p.ux(k), ab[0], ab[1]); ctx.lineTo(k, p.py(isFinite(y) ? y : 0)) } ctx.lineTo(p.w, p.py(0)); ctx.closePath(); ctx.fill() }
        ctx.globalAlpha = 1
        curve(a, [], 'A (solid)', 16)
        curve(b, [8, 5], 'B (dashed, shaded)', 34)
      }}
    />
  )
}
