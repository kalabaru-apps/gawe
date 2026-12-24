'use client'

import { useEffect, useState } from 'react'
import { Loader2, Play, Plus, X } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Btn, Chip, Column, CopyBtn, Field, IconBtn, Notice, Scroll, Section, Seg, Stat, TextArea, TextInput } from '@/components/domain'
import * as N from '@/lib/education/numtheory'

type Tab = 'primes' | 'gcd' | 'mod' | 'seq'
type SeqKind = 'fib' | 'lucas' | 'sieve' | 'collatz' | 'perfect' | 'amicable'
interface Cong { a: string; m: string }

interface Inputs {
  text: string
  tab: Tab
  gcdText: string
  pm: [string, string, string]
  inv: [string, string]
  dl: [string, string, string]
  crt: Cong[]
  seq: SeqKind
}

const DEFAULTS: Inputs = {
  text: '600851475143', tab: 'primes', gcdText: '240 46',
  pm: ['4', '13', '497'], inv: ['3', '11'], dl: ['2', '8', '11'],
  crt: [{ a: '2', m: '3' }, { a: '3', m: '5' }, { a: '2', m: '7' }], seq: 'fib',
}

const str = (v: unknown, d: string) => (typeof v === 'string' ? v.slice(0, 400) : d)
function restore(s?: Record<string, unknown>): Inputs {
  if (!s) return DEFAULTS
  const tup = (v: unknown, d: string[]) => (Array.isArray(v) && v.length === d.length ? v.map((x, i) => str(x, d[i])) : d)
  const crt = Array.isArray(s.crt) ? (s.crt as unknown[]).slice(0, 6).map((r) => ({ a: str((r as Cong)?.a, ''), m: str((r as Cong)?.m, '') })) : DEFAULTS.crt
  const tab = (['primes', 'gcd', 'mod', 'seq'] as const).find((t) => t === s.tab) ?? DEFAULTS.tab
  const seq = (['fib', 'lucas', 'sieve', 'collatz', 'perfect', 'amicable'] as const).find((t) => t === s.seq) ?? DEFAULTS.seq
  return {
    text: str(s.text, DEFAULTS.text), tab, gcdText: str(s.gcdText, DEFAULTS.gcdText), seq,
    pm: tup(s.pm, DEFAULTS.pm) as Inputs['pm'], inv: tup(s.inv, DEFAULTS.inv) as Inputs['inv'], dl: tup(s.dl, DEFAULTS.dl) as Inputs['dl'],
    crt: crt.length ? crt : DEFAULTS.crt,
  }
}

type Calc = { title: string; lines: string[]; error?: string }
type Res =
  | { kind: 'error'; message: string }
  | { kind: 'primes'; n: bigint; verdict: N.PrimeVerdict; fact: N.FactorResult; ar: N.Arithmetic | null; perfect: boolean; next: bigint | null; prev: bigint | null; divs: bigint[] | null }
  | { kind: 'gcd'; nums: bigint[]; r: ReturnType<typeof N.gcdList> }
  | { kind: 'mod'; calcs: Calc[]; crt: N.CrtResult | null; crtError?: string }
  | { kind: 'seq'; title: string; summary: string; full: string; note?: string }

const short = (s: string, n = 120) => (s.length > n ? `${s.slice(0, n - 30)}...${s.slice(-24)} (${s.length} digits)` : s)

function compute(i: Inputs): Res {
  const one = (s: string) => N.parseBig(s)
  if (i.tab === 'primes') {
    const p = one(i.text)
    if (!p.ok) return { kind: 'error', message: p.error }
    if (p.value < N.ONE) return { kind: 'error', message: 'Use a whole number of 1 or more for factoring.' }
    const n = p.value
    const digits = n.toString().length
    const verdict = N.isPrime(n)
    const fact = N.factorize(n)
    const ar = fact.complete ? N.arithmetic(n, fact.factors) : null
    const cap = digits > 60 ? 1500 : 100000
    const divs = ar && ar.divisorCount <= BigInt(2000) ? N.divisors(fact.factors) : null
    return { kind: 'primes', n, verdict, fact, ar, perfect: ar ? N.isPerfect(n, ar) : false, next: N.nextPrime(n, cap), prev: N.prevPrime(n, cap), divs }
  }
  if (i.tab === 'gcd') {
    const parts = i.gcdText.split(/[\s,;]+/).filter(Boolean)
    if (parts.length < 2) return { kind: 'error', message: 'Type at least two whole numbers, separated by spaces, commas or new lines.' }
    if (parts.length > 20) return { kind: 'error', message: 'At most 20 numbers.' }
    const nums: bigint[] = []
    for (const t of parts) {
      const p = one(t)
      if (!p.ok) return { kind: 'error', message: p.error }
      nums.push(p.value)
    }
    if (nums.every((x) => x === N.Z)) return { kind: 'error', message: 'gcd(0, 0) is not defined: use at least one non-zero number.' }
    return { kind: 'gcd', nums, r: N.gcdList(nums) }
  }
  if (i.tab === 'mod') {
    const calcs: Calc[] = []
    const get = (xs: string[]) => { const o = xs.map(one); const bad = o.find((x) => !x.ok); return bad && !bad.ok ? { error: bad.error } : { v: o.map((x) => (x as { value: bigint }).value) } }
    {
      const r = get(i.pm)
      if ('error' in r) calcs.push({ title: 'a^b mod m', lines: [], error: r.error })
      else if (r.v[1] < N.Z) calcs.push({ title: 'a^b mod m', lines: [], error: 'Exponent b must be 0 or more (use the inverse for negative powers).' })
      else if (r.v[2] <= N.Z) calcs.push({ title: 'a^b mod m', lines: [], error: 'Modulus m must be positive.' })
      else {
        const bits = r.v[1].toString(2)
        calcs.push({ title: `${r.v[0]}^${r.v[1]} mod ${r.v[2]}`, lines: [`Result: ${N.modPow(r.v[0], r.v[1], r.v[2])}`, `Square-and-multiply over the ${bits.length} binary digits of b (${short(bits, 40)}): square every step, multiply when the digit is 1, reduce mod m each time.`] })
      }
    }
    {
      const r = get(i.inv)
      if ('error' in r) calcs.push({ title: 'Modular inverse', lines: [], error: r.error })
      else if (r.v[1] <= N.Z) calcs.push({ title: 'Modular inverse', lines: [], error: 'Modulus m must be positive.' })
      else {
        const inv = N.modInv(r.v[0], r.v[1])
        const g = N.gcd(N.mod(r.v[0], r.v[1]), r.v[1])
        calcs.push({ title: `${r.v[0]}^-1 mod ${r.v[1]}`, lines: inv === null ? [`No inverse: gcd(${r.v[0]}, ${r.v[1]}) = ${g}, and an inverse exists only when the gcd is 1.`] : [`Result: ${inv}`, `Check: ${r.v[0]} x ${inv} = ${N.mod(r.v[0] * inv, r.v[1])} (mod ${r.v[1]})`] })
      }
    }
    {
      const r = get(i.dl)
      if ('error' in r) calcs.push({ title: 'Discrete log', lines: [], error: r.error })
      else if (r.v[2] <= N.ONE) calcs.push({ title: 'Discrete log', lines: [], error: 'Modulus m must be 2 or more.' })
      else {
        const x = N.discreteLog(r.v[0], r.v[1], r.v[2])
        calcs.push({ title: `Smallest x with ${r.v[0]}^x = ${r.v[1]} (mod ${r.v[2]})`, lines: x === 'cap' ? ['Stopped after 3 million tries: the modulus is too big for brute force. This tool does small cases only.'] : x === null ? ['No such x exists.'] : [`x = ${x}`, `Check: ${r.v[0]}^${x} mod ${r.v[2]} = ${N.modPow(r.v[0], x, r.v[2])}`] })
      }
    }
    const rows = i.crt.filter((c) => c.a.trim() || c.m.trim())
    let crt: N.CrtResult | null = null
    let crtError: string | undefined
    const cons: { a: bigint; m: bigint }[] = []
    for (const c of rows) {
      const a = one(c.a)
      const m = one(c.m)
      if (!a.ok || !m.ok) { crtError = 'Every remainder and modulus must be a whole number.'; break }
      cons.push({ a: a.value, m: m.value })
    }
    if (!crtError) {
      if (!cons.length) crtError = 'Add at least one congruence.'
      else { crt = N.crt(cons); if (!crt.ok) crtError = crt.error }
    }
    return { kind: 'mod', calcs, crt, crtError }
  }
  // sequences
  const p = one(i.text)
  if (!p.ok) return { kind: 'error', message: p.error }
  const n = p.value
  if (n < N.Z) return { kind: 'error', message: 'Use 0 or a positive whole number here.' }
  if (i.seq === 'fib' || i.seq === 'lucas') {
    if (n > BigInt(200000)) return { kind: 'error', message: 'n is capped at 200,000 here (about 42,000 digits).' }
    const v = (i.seq === 'fib' ? N.fib(n) : N.lucas(n)).toString()
    return { kind: 'seq', title: `${i.seq === 'fib' ? 'Fibonacci F' : 'Lucas L'}(${n})`, summary: short(v, 400), full: v, note: `${v.length} digits. Fast doubling: about log2(n) big multiplications, not n additions.` }
  }
  if (i.seq === 'collatz') {
    if (n < N.ONE) return { kind: 'error', message: 'Collatz needs a starting number of 1 or more.' }
    const c = N.collatz(n)
    return { kind: 'seq', title: `Collatz from ${short(n.toString(), 40)}`, summary: c.capped ? `Gave up after ${c.steps.toLocaleString()} steps (highest seen ${short(c.peak.toString(), 40)}).` : `${c.steps} steps to reach 1. Highest value ${c.peak}.`, full: `${c.steps}`, note: 'Rule: even -> halve, odd -> 3n + 1. Nobody has proved every start reaches 1.' }
  }
  const lim = Number(n > BigInt(1e9) ? BigInt(1e9) : n)
  if (i.seq === 'sieve') {
    if (lim > 5_000_000) return { kind: 'error', message: 'N is capped at 5,000,000 for the sieve.' }
    const s = N.sieve(lim)
    const list: number[] = []
    for (let k = 2; k <= lim; k++) if (s[k]) list.push(k)
    return { kind: 'seq', title: `Primes up to ${lim.toLocaleString()}`, summary: `${list.length.toLocaleString()} primes. Largest: ${list[list.length - 1] ?? 'none'}.\n${list.slice(0, 400).join(', ')}${list.length > 400 ? ', ...' : ''}`, full: list.join(', '), note: 'Sieve of Eratosthenes. Showing the first 400; Copy gives them all.' }
  }
  if (lim > 200_000) return { kind: 'error', message: 'N is capped at 200,000 for perfect and amicable searches.' }
  if (i.seq === 'perfect') {
    const l = N.perfectUpTo(lim)
    return { kind: 'seq', title: `Perfect numbers up to ${lim.toLocaleString()}`, summary: l.length ? l.join(', ') : 'None (the first perfect number is 6).', full: l.join(', '), note: 'Perfect: equals the sum of its proper divisors. Known ones: 6, 28, 496, 8128, 33550336.' }
  }
  const am = N.amicableUpTo(lim)
  return { kind: 'seq', title: `Amicable pairs up to ${lim.toLocaleString()}`, summary: am.length ? am.map(([a, b]) => `${a} and ${b}`).join('\n') : 'None (the first pair is 220 and 284).', full: am.map(([a, b]) => `${a},${b}`).join('\n'), note: 'Amicable: each number is the sum of the other\'s proper divisors.' }
}

function Tbl({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-d border border-d-border">
      <table className="w-full text-sm tabular-nums">
        <thead className="bg-d-surface text-left text-xs text-d-muted"><tr>{head.map((h) => <th key={h} scope="col" className="px-3 py-1.5 font-medium">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-d-border/70">{r.map((c, j) => <td key={j} className="break-all px-3 py-1.5 font-mono text-[13px]">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

function Working({ children }: { children: React.ReactNode }) {
  return (
    <details className="rounded-d border border-d-border bg-d-surface px-3 py-2 text-sm">
      <summary className="cursor-pointer font-medium">Show working</summary>
      <div className="mt-2 flex flex-col gap-2 text-d-muted">{children}</div>
    </details>
  )
}

export default function NumberTheoryLab({ onOutput, initialState }: ToolProps) {
  const [inp, setInp] = useState<Inputs>(() => restore(initialState))
  const [res, setRes] = useState<Res>(() => compute(restore(initialState)))
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<Inputs>) => setInp((p) => ({ ...p, ...patch }))

  const run = (next: Inputs = inp) => {
    setBusy(true)
    setTimeout(() => { setRes(compute(next)); setBusy(false) }, 15)
  }
  const go = (patch: Partial<Inputs>) => { const next = { ...inp, ...patch }; setInp(next); run(next) }

  useEffect(() => {
    onOutput({ ...inp }, { kind: res.kind })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inp.text, inp.tab, inp.seq, res])

  const examples: { label: string; patch: Partial<Inputs> }[] = [
    { label: '600851475143', patch: { text: '600851475143', tab: 'primes' } },
    { label: '2^61 - 1', patch: { text: '2305843009213693951', tab: 'primes' } },
    { label: '561 (Carmichael)', patch: { text: '561', tab: 'primes' } },
    { label: 'Fibonacci 100', patch: { text: '100', tab: 'seq', seq: 'fib' } },
    { label: 'Primes to 100', patch: { text: '100', tab: 'seq', seq: 'sieve' } },
    { label: 'CRT 2,3,2', patch: { tab: 'mod' } },
  ]

  const usesMain = inp.tab === 'primes' || inp.tab === 'seq'
  const seqLabel = inp.seq === 'fib' || inp.seq === 'lucas' ? 'n (which term)' : inp.seq === 'collatz' ? 'Starting number' : 'N (upper limit)'

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-1">
          <p className="text-sm">Test primes, factor big integers (up to {N.MAX_DIGITS} digits), run gcd, modular arithmetic, Chinese remainder, and number sequences. Exact BigInt maths in your browser.</p>
          <p className="text-sm text-d-muted">Does not do: factoring numbers whose smallest factor is over about 25 digits (it will say so), or elliptic-curve and lattice methods.</p>
        </header>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Examples">
          {examples.map((e) => <Chip key={e.label} on={false} onClick={() => go(e.patch)}>{e.label}</Chip>)}
        </div>

        <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4 max-lg:mb-6">
            <Seg<Tab> label="Mode" value={inp.tab} onChange={(tab) => go({ tab })} options={[
              { value: 'primes', label: 'Primes' }, { value: 'gcd', label: 'GCD' }, { value: 'mod', label: 'Modular' }, { value: 'seq', label: 'Sequences' },
            ]} />

            {usesMain && (
              <Field id="nt-n" label={inp.tab === 'seq' ? seqLabel : 'Whole number'} hint="Commas, spaces and underscores are ignored.">
                <TextInput id="nt-n" mono inputMode="numeric" value={inp.text} onChange={(e) => set({ text: e.target.value })}
                  onKeyDown={(e) => { if (e.key === 'Enter') run() }} spellCheck={false} autoComplete="off" />
              </Field>
            )}

            {inp.tab === 'seq' && (
              <Section title="Sequence">
                <Seg<SeqKind> label="Sequence" value={inp.seq} onChange={(seq) => go({ seq })} options={[
                  { value: 'fib', label: 'Fibonacci' }, { value: 'lucas', label: 'Lucas' }, { value: 'sieve', label: 'Primes' },
                ]} />
                <Seg<SeqKind> label="More sequences" value={inp.seq} onChange={(seq) => go({ seq })} options={[
                  { value: 'collatz', label: 'Collatz' }, { value: 'perfect', label: 'Perfect' }, { value: 'amicable', label: 'Amicable' },
                ]} />
              </Section>
            )}

            {inp.tab === 'gcd' && (
              <Field id="nt-gcd" label="Numbers" hint="Two to twenty, separated by spaces, commas or new lines.">
                <TextArea id="nt-gcd" mono rows={4} value={inp.gcdText} onChange={(e) => set({ gcdText: e.target.value })} spellCheck={false} />
              </Field>
            )}

            {inp.tab === 'mod' && (
              <div className="flex flex-col gap-4">
                <Section title="a^b mod m">
                  <div className="grid grid-cols-3 gap-2">
                    {(['a', 'b', 'm'] as const).map((l, k) => (
                      <Field key={l} id={`nt-pm${k}`} label={l}><TextInput id={`nt-pm${k}`} mono value={inp.pm[k]} onChange={(e) => set({ pm: inp.pm.map((v, j) => (j === k ? e.target.value : v)) as Inputs['pm'] })} /></Field>
                    ))}
                  </div>
                </Section>
                <Section title="Inverse of a mod m">
                  <div className="grid grid-cols-2 gap-2">
                    {(['a', 'm'] as const).map((l, k) => (
                      <Field key={l} id={`nt-iv${k}`} label={l}><TextInput id={`nt-iv${k}`} mono value={inp.inv[k]} onChange={(e) => set({ inv: inp.inv.map((v, j) => (j === k ? e.target.value : v)) as Inputs['inv'] })} /></Field>
                    ))}
                  </div>
                </Section>
                <Section title="Discrete log: g^x = h (mod m)">
                  <div className="grid grid-cols-3 gap-2">
                    {(['g', 'h', 'm'] as const).map((l, k) => (
                      <Field key={l} id={`nt-dl${k}`} label={l}><TextInput id={`nt-dl${k}`} mono value={inp.dl[k]} onChange={(e) => set({ dl: inp.dl.map((v, j) => (j === k ? e.target.value : v)) as Inputs['dl'] })} /></Field>
                    ))}
                  </div>
                </Section>
                <Section title="Chinese remainder: x = a (mod m)" actions={
                  <Btn size="sm" disabled={inp.crt.length >= 6} onClick={() => set({ crt: [...inp.crt, { a: '', m: '' }] })}><Plus className="h-3.5 w-3.5" aria-hidden />Add</Btn>
                }>
                  {inp.crt.map((c, k) => (
                    <div key={k} className="flex items-end gap-2">
                      <Field id={`nt-ca${k}`} label={`a${k + 1}`} className="flex-1"><TextInput id={`nt-ca${k}`} mono value={c.a} onChange={(e) => set({ crt: inp.crt.map((r, j) => (j === k ? { ...r, a: e.target.value } : r)) })} /></Field>
                      <Field id={`nt-cm${k}`} label={`m${k + 1}`} className="flex-1"><TextInput id={`nt-cm${k}`} mono value={c.m} onChange={(e) => set({ crt: inp.crt.map((r, j) => (j === k ? { ...r, m: e.target.value } : r)) })} /></Field>
                      <IconBtn label={`Remove congruence ${k + 1}`} disabled={inp.crt.length <= 1} onClick={() => set({ crt: inp.crt.filter((_, j) => j !== k) })}><X className="h-4 w-4" aria-hidden /></IconBtn>
                    </div>
                  ))}
                </Section>
              </div>
            )}

            <Btn variant="primary" onClick={() => run()} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
              {busy ? 'Working...' : 'Calculate (Enter)'}
            </Btn>
          </div>

          <div className="flex min-w-0 flex-col gap-4" aria-live="polite">
            {res.kind === 'error' && <Notice tone="error">{res.message}</Notice>}
            {res.kind === 'primes' && <PrimesView r={res} />}
            {res.kind === 'gcd' && <GcdView r={res} />}
            {res.kind === 'mod' && <ModView r={res} />}
            {res.kind === 'seq' && (
              <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-raised p-4">
                <div className="flex items-center justify-between gap-2"><h2 className="font-display text-base font-semibold">{res.title}</h2><CopyBtn value={res.full} label="Copy full result" /></div>
                <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-all font-mono text-[13px]">{res.summary}</pre>
                {res.note && <p className="text-xs text-d-muted">{res.note}</p>}
              </div>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}

function PrimesView({ r }: { r: Extract<Res, { kind: 'primes' }> }) {
  const { n, verdict, fact, ar } = r
  const factorLine = fact.factors.length ? N.factorString(fact.factors) + (fact.remaining.length ? ` x [composite, not split: ${fact.remaining.map((x) => short(x.toString(), 60)).join(' x ')}]` : '') : '1 (no prime factors)'
  const copy = [`n = ${n}`, `prime: ${verdict.prime}`, `factors: ${factorLine}`, ar ? `divisors: ${ar.divisorCount}, sum of divisors: ${ar.sigma}, phi: ${ar.phi}, mobius: ${ar.mobius}` : ''].filter(Boolean).join('\n')
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4 rounded-d border border-d-border bg-d-raised p-4 sm:grid-cols-3">
        <Stat label="Is it prime?" value={n === N.ONE ? 'Neither (unit)' : verdict.prime ? (verdict.deterministic ? 'Prime' : 'Probably prime') : 'Composite'} />
        <Stat label="Digits" value={n.toString().length} />
        <Stat label="Prime factors" value={fact.factors.reduce((s, f) => s + f.e, 0)} note="counting repeats" />
      </div>
      {verdict.prime && !verdict.deterministic && (
        <Notice>Above about 3.3 x 10^24 there is no short proof, so this uses 40 rounds of Miller-Rabin. The chance a composite passes is below 4^-40 (about 1 in 10^24). Not a certificate.</Notice>
      )}
      {verdict.prime && verdict.deterministic && n > BigInt(1) && <Notice tone="ok">Proven with deterministic Miller-Rabin (fixed bases are exact for numbers below 3.3 x 10^24).</Notice>}
      {!fact.complete && <Notice tone="error">Could not fully factor this number in the time budget. The leftover composite part is shown in brackets; the other factors are right. Numbers whose factors are all above about 25 digits need heavier methods than Pollard rho.</Notice>}
      {fact.complete && !fact.proven && <Notice>Some prime factors are only probable primes (above 3.3 x 10^24).</Notice>}

      <div className="flex flex-col gap-2 rounded-d border border-d-border bg-d-raised p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold">Prime factorisation</h2>
          <CopyBtn value={copy} label="Copy results" />
        </div>
        <p className="break-words font-mono text-base">{n.toString().length > 40 ? short(n.toString(), 60) : n.toString()} = {factorLine}</p>
        {ar && (
          <dl className="mt-2 grid grid-cols-1 gap-x-6 sm:grid-cols-2">
            {[
              ['Number of divisors', ar.divisorCount.toString()], ['Sum of divisors', ar.sigma.toString()],
              ['Euler totient phi(n)', ar.phi.toString()], ['Mobius mu(n)', String(ar.mobius)],
              ['Perfect number?', r.perfect ? 'Yes' : 'No'], ['Next prime above', r.next === null ? 'not found in range' : short(r.next.toString(), 60)],
              ['Previous prime below', r.prev === null ? (n <= BigInt(2) ? 'none' : 'not found in range') : short(r.prev.toString(), 60)],
            ].map(([k, v]) => (
              <div key={k} className="flex gap-3 border-b border-d-border/70 py-1.5 text-sm"><dt className="w-44 shrink-0 text-d-muted">{k}</dt><dd className="min-w-0 break-all font-mono text-[13px]">{v}</dd></div>
            ))}
          </dl>
        )}
      </div>
      {ar && (
        <Working>
          <p>phi(n) = n x product of (1 - 1/p) over each prime p. For each p^e it contributes (p - 1) x p^(e-1). Number of divisors = product of (e + 1). Sum of divisors = product of (p^(e+1) - 1)/(p - 1). Mobius is 0 if any exponent is above 1, else (-1)^k for k primes.</p>
          {r.divs && <p className="font-mono text-[13px] break-words text-d-ink">Divisors: {r.divs.join(', ')}</p>}
        </Working>
      )}
    </div>
  )
}

function GcdView({ r }: { r: Extract<Res, { kind: 'gcd' }> }) {
  const terms = r.nums.map((x, i) => `${r.r.bezout[i] < N.Z ? '(' + r.r.bezout[i] + ')' : r.r.bezout[i]} x ${x}`).join(' + ')
  const copy = `gcd = ${r.r.g}\nlcm = ${r.r.l}\n${terms} = ${r.r.g}`
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4 rounded-d border border-d-border bg-d-raised p-4">
        <Stat label="GCD" value={short(r.r.g.toString(), 30)} tone="mono" />
        <Stat label="LCM" value={short(r.r.l.toString(), 30)} tone="mono" />
      </div>
      <div className="flex flex-col gap-2 rounded-d border border-d-border bg-d-raised p-4">
        <div className="flex items-center justify-between gap-2"><h2 className="font-display text-sm font-semibold">Bezout identity</h2><CopyBtn value={copy} label="Copy results" /></div>
        <p className="break-words font-mono text-[13px]">{terms} = {r.r.g.toString()}</p>
        <p className="text-xs text-d-muted">Whole-number multipliers that combine the inputs into their gcd. Not unique: adding multiples of b/g to x and subtracting multiples of a/g from y gives more.</p>
      </div>
      <Working>
        {r.r.steps.map((s, k) => (
          <div key={k} className="flex flex-col gap-1">
            <p className="text-d-ink">Step {k + 1}: gcd({short(s.a.toString(), 30)}, {short(s.b.toString(), 30)}) = {short(s.g.toString(), 30)}, with {short(s.a.toString(), 20)} x ({short(s.x.toString(), 20)}) + {short(s.b.toString(), 20)} x ({short(s.y.toString(), 20)}) = {short(s.g.toString(), 20)}</p>
            <Tbl head={['quotient q', 'remainder r', 's', 't']} rows={s.rows.map((row) => [row.q === null ? '-' : row.q.toString(), row.r.toString(), row.s.toString(), row.t.toString()])} />
          </div>
        ))}
        <p>Each row follows r = previous r - q x r(two back), and the same recipe gives s and t, so every remainder equals a x s + b x t. The last non-zero remainder is the gcd. LCM = |a x b| / gcd, folded over the list.</p>
      </Working>
    </div>
  )
}

function ModView({ r }: { r: Extract<Res, { kind: 'mod' }> }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col divide-y divide-d-border/70 rounded-d border border-d-border bg-d-raised">
        {r.calcs.map((c) => (
          <div key={c.title} className="flex flex-col gap-1 p-4">
            <h2 className="font-display text-sm font-semibold break-words">{c.title}</h2>
            {c.error ? <Notice tone="error">{c.error}</Notice> : c.lines.map((l, i) => <p key={i} className={i === 0 ? 'break-all font-mono text-base' : 'text-xs text-d-muted'}>{l}</p>)}
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-raised p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold">Chinese remainder theorem</h2>
          {r.crt?.ok && <CopyBtn value={`x = ${r.crt.x} (mod ${r.crt.m})`} label="Copy result" />}
        </div>
        {r.crtError && <Notice tone="error">{r.crtError}</Notice>}
        {r.crt?.ok && (
          <>
            <p className="break-all font-mono text-base">x = {r.crt.x.toString()} (mod {r.crt.m.toString()})</p>
            <p className="text-xs text-d-muted">All solutions are x = {r.crt.x.toString()} + {r.crt.m.toString()} x k for any whole number k.</p>
            <Working>
              {r.crt.steps.map((s, i) => <p key={i} className="font-mono text-[13px] break-words text-d-ink">{i + 1}. {s.text}</p>)}
              <p>Merge two congruences x = a1 (mod m1) and x = a2 (mod m2): with g = gcd(m1, m2), a solution exists only if g divides a2 - a1. Then x = a1 + m1 x k where k = ((a2 - a1)/g) x inverse(m1/g) mod (m2/g), and the new modulus is lcm(m1, m2).</p>
            </Working>
          </>
        )}
      </div>
    </div>
  )
}
