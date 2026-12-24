'use client'

import { useEffect, useState } from 'react'
import type { ToolProps } from '@/types'
import { Chip, Column, CopyBtn, Field, Notice, Scroll, Section, Seg, Select, Stat, TextInput } from '@/components/domain'
import * as Q from '@/lib/education/queueing'

type Tab = 'model' | 'staff'
type Goal = 'pwait' | 'sl'
interface S {
  model: Q.Model; lambda: string; lUnit: Q.RateUnit; service: string; sUnit: Q.RateUnit; sMode: 'rate' | 'time'
  c: string; K: string; cv: string; out: Q.RateUnit; goal: Goal; pw: string; T: string; sl: string
}

const DEFAULT: S = { model: 'mmc', lambda: '120', lUnit: 'hour', service: '5', sUnit: 'min', sMode: 'time', c: '12', K: '30', cv: '1', out: 'min', goal: 'sl', pw: '20', T: '20', sl: '80' }
const MODELS: { value: Q.Model; label: string; long: string }[] = [
  { value: 'mm1', label: 'M/M/1', long: 'M/M/1: one server, unlimited waiting room' },
  { value: 'mmc', label: 'M/M/c', long: 'M/M/c (Erlang C): c servers, unlimited waiting room' },
  { value: 'mm1k', label: 'M/M/1/K', long: 'M/M/1/K: one server, at most K in the system' },
  { value: 'mmck', label: 'M/M/c/K', long: 'M/M/c/K: c servers, at most K in the system' },
  { value: 'mg1', label: 'M/G/1', long: 'M/G/1 (Pollaczek-Khinchine): one server, any service-time spread' },
  { value: 'erlangb', label: 'Erlang B', long: 'Erlang B (M/M/c/c): c lines, no waiting room, busy callers are lost' },
]
const UNIT_LABEL: Record<Q.RateUnit, string> = { sec: 'second', min: 'minute', hour: 'hour' }
const UNITS = (['sec', 'min', 'hour'] as const).map((u) => ({ value: u, label: `per ${UNIT_LABEL[u]}` }))
const TIME_UNITS = (['sec', 'min', 'hour'] as const).map((u) => ({ value: u, label: UNIT_LABEL[u] + 's' }))

const f4 = (v: number) => (Number.isFinite(v) ? String(+v.toPrecision(5)) : '-')
const pc = (v: number) => (Number.isFinite(v) ? `${(v * 100).toFixed(2)}%` : '-')

function restore(x?: Record<string, unknown>): S {
  if (!x) return DEFAULT
  const pick = <T extends string>(v: unknown, ok: readonly T[], d: T) => (ok.includes(v as T) ? (v as T) : d)
  const s = (v: unknown, d: string) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, 12) : d)
  const u: Q.RateUnit[] = ['sec', 'min', 'hour']
  return {
    model: pick(x.model, MODELS.map((m) => m.value), DEFAULT.model), lambda: s(x.lambda, DEFAULT.lambda), lUnit: pick(x.lUnit, u, DEFAULT.lUnit),
    service: s(x.service, DEFAULT.service), sUnit: pick(x.sUnit, u, DEFAULT.sUnit), sMode: pick(x.sMode, ['rate', 'time'], DEFAULT.sMode),
    c: s(x.c, DEFAULT.c), K: s(x.K, DEFAULT.K), cv: s(x.cv, DEFAULT.cv), out: pick(x.out, u, DEFAULT.out), goal: pick(x.goal, ['pwait', 'sl'], DEFAULT.goal),
    pw: s(x.pw, DEFAULT.pw), T: s(x.T, DEFAULT.T), sl: s(x.sl, DEFAULT.sl),
  }
}

export default function QueueingLab({ onOutput, initialState }: ToolProps) {
  const [s, setS] = useState<S>(() => restore(initialState))
  const [tab, setTab] = useState<Tab>('model')
  const set = (p: Partial<S>) => setS((x) => ({ ...x, ...p }))

  const lam = Q.ratePerSec(Number(s.lambda), s.lUnit)
  const svc = Number(s.service)
  const mu = s.sMode === 'rate' ? Q.ratePerSec(svc, s.sUnit) : svc > 0 ? 1 / (svc * Q.UNIT_SECONDS[s.sUnit]) : NaN
  const c = Math.round(Number(s.c))
  const K = Math.round(Number(s.K))
  const cv = Number(s.cv)
  const inputErrs: string[] = []
  if (!(Number(s.lambda) > 0)) inputErrs.push('Arrival rate must be a number above 0.')
  if (!(svc > 0)) inputErrs.push(s.sMode === 'rate' ? 'Service rate must be a number above 0.' : 'Mean service time must be a number above 0.')
  const needsC = ['mmc', 'mmck', 'erlangb'].includes(s.model)
  if (needsC && !(c >= 1 && c <= 1000)) inputErrs.push('Servers must be a whole number from 1 to 1000.')
  const needsK = s.model === 'mm1k' || s.model === 'mmck'
  if (needsK && !(K >= (s.model === 'mm1k' ? 1 : c) && K <= 2000)) inputErrs.push(`Capacity K must be a whole number from ${s.model === 'mm1k' ? 1 : Math.max(1, c)} (at least the servers) to 2000.`)
  if (s.model === 'mg1' && !(cv >= 0 && cv <= 20)) inputErrs.push('Service-time CV must be between 0 and 20 (0 = always the same length, 1 = exponential).')
  const ok = inputErrs.length === 0
  const t = Q.UNIT_SECONDS[s.out]
  const toT = (sec: number) => sec / t
  const outU = UNIT_LABEL[s.out]

  const m = ok ? Q.compute(s.model, { lambda: lam, mu, c: needsC ? c : 1, K: needsK ? K : 0, cv: Number.isFinite(cv) ? cv : 1 }) : null

  useEffect(() => {
    onOutput({ ...s }, { rho: m?.rho ?? null, L: m?.L ?? null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, m?.rho, m?.L])

  const copy = m && m.stable ? [
    `Model: ${MODELS.find((x) => x.value === s.model)?.long}`, `Offered load a = ${m.a} Erlangs`, `Utilisation rho = ${m.rho}`,
    `P(wait) = ${m.pWait}`, `P(blocked) = ${m.pBlock}`, `Lq = ${m.Lq}`, `L = ${m.L}`, `Wq = ${toT(m.Wq)} ${outU}s`, `W = ${toT(m.W)} ${outU}s`,
  ].join('\n') : ''

  const model = MODELS.find((x) => x.value === s.model) as (typeof MODELS)[number]

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-1">
          <p className="text-sm">Work out waits, queue lengths and busy probability for one or many servers, and find how many staff you need to hit a wait or service-level target.</p>
          <p className="text-sm text-d-muted">Does not do: priorities, balking or reneging, networks of queues, or non-Poisson arrivals. Averages are for steady state, not a single busy hour.</p>
        </header>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Examples">
          {Q.PRESETS.map((p) => (
            <Chip key={p.id} on={false} title={p.note} onClick={() => set({ model: p.model, lambda: String(p.lambda), lUnit: p.lUnit, service: String(p.service), sUnit: p.sUnit, sMode: p.sMode, c: String(p.c), K: String(p.K), cv: String(p.cv) })}>{p.label}</Chip>
          ))}
        </div>

        <div className="lg:grid lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4 max-lg:mb-6">
            <Section title="Model">
              <Field id="q-model" label="Queue type" hint={model.long}>
                <Select id="q-model" value={s.model} onChange={(e) => set({ model: e.target.value as Q.Model })}>{MODELS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</Select>
              </Field>
            </Section>
            <Section title="Rates">
              <div className="grid grid-cols-[1fr_auto] items-end gap-2">
                <Field id="q-lam" label="Arrival rate"><TextInput id="q-lam" type="number" min={0} step="any" inputMode="decimal" value={s.lambda} onChange={(e) => set({ lambda: e.target.value })} /></Field>
                <Select aria-label="Arrival rate unit" className="w-32" value={s.lUnit} onChange={(e) => set({ lUnit: e.target.value as Q.RateUnit })}>{UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}</Select>
              </div>
              <Seg<'rate' | 'time'> label="Service given as" value={s.sMode} onChange={(v) => set({ sMode: v })} options={[{ value: 'time', label: 'Mean time' }, { value: 'rate', label: 'Rate' }]} />
              <div className="grid grid-cols-[1fr_auto] items-end gap-2">
                <Field id="q-svc" label={s.sMode === 'time' ? 'Mean service time' : 'Service rate per server'}><TextInput id="q-svc" type="number" min={0} step="any" inputMode="decimal" value={s.service} onChange={(e) => set({ service: e.target.value })} /></Field>
                <Select aria-label="Service unit" className="w-32" value={s.sUnit} onChange={(e) => set({ sUnit: e.target.value as Q.RateUnit })}>{(s.sMode === 'time' ? TIME_UNITS : UNITS).map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}</Select>
              </div>
              {needsC && <Field id="q-c" label="Servers (c)"><TextInput id="q-c" type="number" min={1} max={1000} step={1} inputMode="numeric" value={s.c} onChange={(e) => set({ c: e.target.value })} /></Field>}
              {needsK && <Field id="q-k" label="Capacity K (total in system)" hint="Includes the people being served."><TextInput id="q-k" type="number" min={1} step={1} inputMode="numeric" value={s.K} onChange={(e) => set({ K: e.target.value })} /></Field>}
              {s.model === 'mg1' && <Field id="q-cv" label="Service-time CV" hint="Standard deviation / mean. 0 = constant, 1 = exponential."><TextInput id="q-cv" type="number" min={0} step="any" inputMode="decimal" value={s.cv} onChange={(e) => set({ cv: e.target.value })} /></Field>}
            </Section>
            <Section title="Show times in">
              <Seg<Q.RateUnit> label="Time unit for results" value={s.out} onChange={(v) => set({ out: v })} options={TIME_UNITS} />
            </Section>
            {inputErrs.map((e) => <Notice key={e} tone="error">{e}</Notice>)}
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <Seg<Tab> label="View" value={tab} onChange={setTab} options={[{ value: 'model', label: 'Results' }, { value: 'staff', label: 'Staffing' }]} />

            {tab === 'model' && ok && m && (
              !m.stable ? <Notice tone="error">{m.warning}</Notice> : (
                <div className="flex flex-col gap-4">
                  {m.rho > 0.9 && s.model !== 'erlangb' && <Notice>Utilisation is above 90%. Waits climb steeply near 100%, so small changes in demand matter a lot.</Notice>}
                  <div className="grid grid-cols-2 gap-4 rounded-d border border-d-border bg-d-raised p-4 sm:grid-cols-3">
                    <Stat label={s.model === 'erlangb' ? 'Line use (carried)' : 'Utilisation'} value={pc(m.rho)} note={`offered load ${f4(m.a)} Erlangs`} />
                    {s.model === 'erlangb' ? <Stat label="Blocking probability" value={pc(m.pBlock)} note="caller finds all lines busy" /> : <Stat label="P(has to wait)" value={pc(m.pWait)} note={needsK ? 'among those admitted' : undefined} />}
                    {needsK && <Stat label="P(turned away)" value={pc(m.pBlock)} note={`throughput ${f4(m.lambdaEff * Q.UNIT_SECONDS[s.lUnit])} ${UNITS.find((u) => u.value === s.lUnit)?.label}`} />}
                    {s.model !== 'erlangb' && <Stat label="Avg wait in queue (Wq)" value={`${f4(toT(m.Wq))}`} note={`${outU}s`} />}
                    {s.model !== 'erlangb' && <Stat label="Avg time in system (W)" value={`${f4(toT(m.W))}`} note={`${outU}s`} />}
                    {s.model !== 'erlangb' && <Stat label="Avg waiting (Lq)" value={f4(m.Lq)} note="people in the queue" />}
                    <Stat label="Avg in system (L)" value={f4(m.L)} note="queue plus being served" />
                  </div>

                  {m.dist.length > 0 ? (
                    <div className="flex flex-col gap-2 rounded-d border border-d-border bg-d-raised p-4">
                      <div className="flex items-center justify-between gap-2"><h2 className="font-display text-sm font-semibold">Probability of n in the system</h2><CopyBtn value={m.dist.map((p, n) => `${n}\t${p}`).join('\n')} label="Copy" /></div>
                      <DistChart dist={m.dist} servers={s.model === 'mm1' || s.model === 'mm1k' || s.model === 'mg1' ? 1 : c} />
                      <p className="text-xs text-d-muted">Solid bars: a free server exists (n below the number of servers). Hatched bars: arrivals must wait.{m.distTruncated ? ' The far tail is cut off.' : ''}</p>
                    </div>
                  ) : <Notice>M/G/1 has no simple distribution of n, so only the averages are shown. Set CV to 1 to compare with M/M/1.</Notice>}

                  <details className="rounded-d border border-d-border bg-d-raised p-3 text-sm">
                    <summary className="cursor-pointer font-medium">Show working</summary>
                    <div className="mt-2 flex flex-col gap-1.5 text-d-muted">
                      <p>lambda = {f4(lam)} per second, mu = {f4(mu)} per second. Offered load a = lambda / mu = {f4(m.a)} Erlangs.</p>
                      {(s.model === 'mm1') && <p>rho = lambda/mu. L = rho/(1-rho), Lq = rho^2/(1-rho), W = 1/(mu - lambda), Wq = rho/(mu - lambda).</p>}
                      {s.model === 'mmc' && <p>rho = a/c. Erlang C: C = B / (1 - rho (1 - B)) where B is Erlang B from the recursion B(k) = aB(k-1) / (k + aB(k-1)). Lq = C rho/(1 - rho), Wq = Lq/lambda, W = Wq + 1/mu, L = Lq + a.</p>}
                      {s.model === 'mg1' && <p>Pollaczek-Khinchine: Lq = rho^2 (1 + CV^2) / (2 (1 - rho)). Wq = Lq/lambda, W = Wq + 1/mu, L = lambda W. CV = 1 gives M/M/1; CV = 0 halves the wait.</p>}
                      {needsK && s.model !== 'erlangb' && <p>P(n) is proportional to a^n/n! for n up to c, then to (a^c/c!) (a/c)^(n-c), normalised over 0..K. Arrivals finding K in the system are lost, so throughput = lambda (1 - P(K)); Little&apos;s law L = throughput x W.</p>}
                      {s.model === 'erlangb' && <p>Blocking B(a, c) by the recursion B(k) = aB(k-1) / (k + aB(k-1)). Carried load = a (1 - B).</p>}
                    </div>
                  </details>
                  <div className="flex justify-end"><CopyBtn value={copy} label="Copy results" /></div>
                </div>
              )
            )}

            {tab === 'staff' && ok && <Staffing s={s} set={set} lam={lam} mu={mu} toT={toT} outU={outU} />}
            {tab !== 'model' && !ok && <Notice tone="error">Fix the inputs on the left first.</Notice>}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}

function Staffing({ s, set, lam, mu, toT, outU }: { s: S; set: (p: Partial<S>) => void; lam: number; mu: number; toT: (x: number) => number; outU: string }) {
  const a = lam / mu
  const pw = Number(s.pw) / 100
  const T = Number(s.T)
  const sl = Number(s.sl) / 100
  const errs: string[] = []
  if (s.model === 'erlangb') {
    if (!(pw > 0 && pw < 1)) errs.push('Target blocking must be between 0 and 100 percent.')
  } else if (s.goal === 'pwait') {
    if (!(pw > 0 && pw < 1)) errs.push('Target P(wait) must be between 0 and 100 percent.')
  } else {
    if (!(T >= 0)) errs.push('Answer time must be 0 seconds or more.')
    if (!(sl > 0 && sl < 1)) errs.push('Service level must be between 0 and 100 percent.')
  }
  let need: number | null = null
  if (!errs.length) {
    need = s.model === 'erlangb' ? Q.minServersBlocking(a, pw) : s.goal === 'pwait' ? Q.minServersPWait(lam, mu, pw) : Q.minServersServiceLevel(lam, mu, T, sl)
  }
  const from = Math.max(1, (need ?? Math.floor(a) + 1) - 3)
  const rows = Q.staffingTable(lam, mu, Number.isFinite(T) ? T : 0, from, 10)
  const blocking = s.model === 'erlangb'
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-raised p-4">
        <p className="text-sm text-d-muted">Uses the arrival and service rates on the left with c servers and an unlimited waiting room (Erlang C){blocking ? ', or Erlang B for lost calls' : ''}.</p>
        {!blocking && <Seg<Goal> label="Target" value={s.goal} onChange={(v) => set({ goal: v })} options={[{ value: 'sl', label: 'Service level' }, { value: 'pwait', label: 'P(wait)' }]} />}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {(blocking || s.goal === 'pwait') ? (
            <Field id="q-pw" label={blocking ? 'Max blocking (%)' : 'Max P(wait) (%)'}><TextInput id="q-pw" type="number" min={0} max={100} step="any" value={s.pw} onChange={(e) => set({ pw: e.target.value })} /></Field>
          ) : (
            <>
              <Field id="q-sl" label="Answered within time (%)"><TextInput id="q-sl" type="number" min={0} max={100} step="any" value={s.sl} onChange={(e) => set({ sl: e.target.value })} /></Field>
              <Field id="q-t" label="Answer time (seconds)"><TextInput id="q-t" type="number" min={0} step="any" value={s.T} onChange={(e) => set({ T: e.target.value })} /></Field>
            </>
          )}
        </div>
        {errs.map((e) => <Notice key={e} tone="error">{e}</Notice>)}
        {!errs.length && (need === null
          ? <Notice tone="error">No answer up to 5000 servers. Loosen the target.</Notice>
          : <Notice tone="ok">Minimum servers: <strong>{need}</strong> ({blocking ? `blocking at most ${pc(pw)}` : s.goal === 'pwait' ? `P(wait) at most ${pc(pw)}` : `${pc(sl)} answered within ${T} s`}) for an offered load of {f4(a)} Erlangs.</Notice>)}
      </div>

      <div className="flex flex-col gap-2 rounded-d border border-d-border bg-d-raised p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold">Servers versus results</h2>
          <CopyBtn label="Copy CSV" value={['servers,utilisation,P(wait),avg wait (' + outU + 's),service level,avg time in system (' + outU + 's)', ...rows.map((r) => [r.c, r.rho, r.pWait, toT(r.asa), r.sl, toT(r.W)].join(','))].join('\n')} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-left text-xs text-d-muted"><tr>{['Servers', 'Utilisation', blocking ? 'Blocking' : 'P(wait)', `Avg wait (${outU}s)`, `Answered in ${Number.isFinite(T) ? T : 0}s`, ''].map((h, i) => <th key={i} scope="col" className="px-2 py-1 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {rows.map((r) => {
                const stable = r.c > a
                const pick = r.c === need
                return (
                  <tr key={r.c} className={`border-t border-d-border/70 ${pick ? 'bg-d-border/40 font-semibold' : ''}`}>
                    <th scope="row" className="px-2 py-1 text-left font-mono">{r.c}</th>
                    <td className="px-2 font-mono text-[13px]">{pc(r.rho)}</td>
                    <td className="px-2 font-mono text-[13px]">{stable ? pc(blocking ? Q.erlangB(a, r.c) : r.pWait) : 'overloaded'}</td>
                    <td className="px-2 font-mono text-[13px]">{stable ? f4(toT(r.asa)) : '-'}</td>
                    <td className="px-2 font-mono text-[13px]">{stable ? pc(r.sl) : '-'}</td>
                    <td className="px-2 text-xs">{pick ? 'meets target' : ''}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <details className="text-sm"><summary className="cursor-pointer font-medium">Show working</summary>
          <p className="mt-2 text-d-muted">Erlang C: P(wait) = C(a, c). Average wait over all callers ASA = C / (c mu - lambda). Service level = 1 - C x exp(-(c mu - lambda) T): the chance a caller is answered within T. More servers always improve each measure, with diminishing returns.</p>
        </details>
      </div>
    </div>
  )
}

function DistChart({ dist, servers }: { dist: number[]; servers: number }) {
  const W = 560, H = 220, L = 44, R = 10, T = 10, B = 28
  const max = Math.max(...dist, 1e-9) * 1.1
  const bw = (W - L - R) / dist.length
  const y = (v: number) => T + (1 - v / max) * (H - T - B)
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max)
  const every = Math.ceil(dist.length / 16)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Bar chart of the probability of n customers in the system" className="w-full">
      <defs><pattern id="q-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" className="fill-d-raised" /><line x1="0" y1="0" x2="0" y2="5" className="stroke-d-accent" strokeWidth="2.5" /></pattern></defs>
      {ticks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="stroke-d-border" /><text x={L - 5} y={y(t) + 3} textAnchor="end" className="fill-d-muted text-[10px]">{f4(t)}</text></g>)}
      {dist.map((p, n) => (
        <g key={n}>
          <rect x={L + n * bw + 1} y={y(p)} width={Math.max(1, bw - 2)} height={H - B - y(p)} fill={n < servers ? undefined : 'url(#q-hatch)'} className={n < servers ? 'fill-d-accent' : 'stroke-d-accent'} strokeWidth={n < servers ? 0 : 1}><title>{`n = ${n}: ${(p * 100).toFixed(3)}%`}</title></rect>
          {n % every === 0 && <text x={L + n * bw + bw / 2} y={H - 10} textAnchor="middle" className="fill-d-muted text-[10px]">{n}</text>}
        </g>
      ))}
    </svg>
  )
}
