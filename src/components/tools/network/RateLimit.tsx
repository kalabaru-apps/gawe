'use client'

/**
 * Rate-Limit Headers & Backoff Planner. Reads rate-limit headers you paste and plans a backoff schedule.
 * Does not send requests and does not know the server's real policy beyond what the headers say.
 */

import { useMemo, useState } from 'react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, TextArea, Btn, Chip, Section, Notice, Row, Empty, Switch } from '@/components/domain/kit'
import { parseRateHeaders, nextAllowed, backoffSchedule, backoffError } from '@/lib/network/ratelimit'

const EXAMPLES = {
  retry: 'HTTP/1.1 429 Too Many Requests\nRetry-After: 120',
  epoch: 'X-RateLimit-Limit: 60\nX-RateLimit-Remaining: 0\nX-RateLimit-Reset: 1798761600',
  draft: 'RateLimit-Policy: 100;w=60\nRateLimit: limit=100, remaining=0, reset=42',
}

const fmtSec = (s: number) => (s >= 60 ? `${(s / 60).toFixed(1)} min` : `${Number(s.toFixed(2))} s`)

// Nothing persisted: pasted headers can carry tokens or cookies.
export default function RateLimit() {
  const tx = useInlineText()
  const [headers, setHeaders] = useState(EXAMPLES.retry)
  const [now, setNow] = useState(() => Date.now())
  const [base, setBase] = useState(1)
  const [cap, setCap] = useState(30)
  const [attempts, setAttempts] = useState(6)
  const [jitter, setJitter] = useState(false)
  const [seed, setSeed] = useState(42)

  const info = useMemo(() => (headers.trim() ? parseRateHeaders(headers, now) : null), [headers, now])
  const next = info ? nextAllowed(info) : null
  const schedErr = backoffError(base, cap, attempts)
  const schedule = useMemo(
    () => (schedErr ? [] : backoffSchedule({ base, cap, attempts, jitter, seed })),
    [schedErr, base, cap, attempts, jitter, seed],
  )

  return (
    <Scroll>
      <Column width="lg">
        <header className="space-y-2">
          <h1 className="text-2xl font-semibold text-d-ink">{tx('Rate-Limit Headers & Backoff Planner', 'Header Rate-Limit & Perencana Backoff')}</h1>
          <p className="text-sm text-d-muted">
            {tx(
              'Reads Retry-After, X-RateLimit-* and the IETF RateLimit draft headers, shows when the next request is allowed, and builds a backoff schedule.',
              'Membaca Retry-After, X-RateLimit-* dan header draft IETF RateLimit, menampilkan kapan permintaan berikutnya diizinkan, lalu membuat jadwal backoff.',
            )}
          </p>
          <p className="text-sm text-d-muted">
            {tx('It does not send requests or measure the real server. The result is only as good as the headers you paste.', 'Tool ini tidak mengirim permintaan atau mengukur server sungguhan. Hasilnya hanya sebaik header yang Anda tempel.')}
          </p>
        </header>

        <div className="flex flex-wrap gap-2">
          <Chip on={false} onClick={() => setHeaders(EXAMPLES.retry)}>{tx('Retry-After: 120', 'Retry-After: 120')}</Chip>
          <Chip on={false} onClick={() => setHeaders(EXAMPLES.epoch)}>{tx('Epoch reset (X-RateLimit)', 'Reset epoch (X-RateLimit)')}</Chip>
          <Chip on={false} onClick={() => setHeaders(EXAMPLES.draft)}>{tx('IETF RateLimit draft', 'Draf IETF RateLimit')}</Chip>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6 space-y-6 lg:space-y-0">
          <Section title={tx('Headers', 'Header')} className="space-y-4">
            <Field id="rl-headers" label={tx('Response headers', 'Header respons')} hint={tx('One header per line', 'Satu header per baris')}>
              <TextArea id="rl-headers" mono rows={7} value={headers} onChange={(e) => setHeaders(e.target.value)} />
            </Field>
            <Btn variant="secondary" onClick={() => setNow(Date.now())}>{tx('Use current time', 'Pakai waktu sekarang')}</Btn>

            <Section title={tx('Backoff plan', 'Rencana backoff')} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field id="rl-base" label={tx('Base (s)', 'Dasar (dtk)')}>
                  <TextInput id="rl-base" type="number" min={0} step="any" value={base} onChange={(e) => setBase(Number(e.target.value))} />
                </Field>
                <Field id="rl-cap" label={tx('Cap (s)', 'Batas maks (dtk)')}>
                  <TextInput id="rl-cap" type="number" min={0} step="any" value={cap} onChange={(e) => setCap(Number(e.target.value))} />
                </Field>
                <Field id="rl-attempts" label={tx('Attempts', 'Percobaan')}>
                  <TextInput id="rl-attempts" type="number" min={1} max={50} value={attempts} onChange={(e) => setAttempts(Number(e.target.value))} />
                </Field>
              </div>
              <Switch checked={jitter} onChange={setJitter} label={tx('Full jitter (random 0 to ceiling)', 'Jitter penuh (acak 0 sampai batas)')} />
              {jitter && (
                <Field id="rl-seed" label={tx('Seed', 'Seed')} hint={tx('Same seed gives the same schedule', 'Seed sama menghasilkan jadwal sama')}>
                  <TextInput id="rl-seed" type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value))} />
                </Field>
              )}
              {schedErr && <Notice tone="error">{schedErr}</Notice>}
              {!schedErr && (
                <ol className="space-y-1 font-mono text-sm">
                  {schedule.map((d, i) => (
                    <li key={i} className="flex justify-between gap-4 border-b border-d-border py-1">
                      <span>{tx('Attempt', 'Percobaan')} {i + 1}</span>
                      <span>
                        {jitter ? `min(${cap}, ${base}·2^${i}) × rand = ` : `min(${cap}, ${base}·2^${i}) = `}
                        {Number(d.toFixed(3))} s
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </Section>
          </Section>

          <Section title={tx('Result', 'Hasil')} className="space-y-4">
            {!info && <Empty title={tx('Paste headers', 'Tempel header')}>{tx('The wait time appears here.', 'Waktu tunggu akan tampil di sini.')}</Empty>}
            {info && next && (
              <>
                {next.waitSeconds === null && <Notice tone="info">{tx('The headers do not say when the next request is allowed.', 'Header tidak menyebut kapan permintaan berikutnya diizinkan.')}</Notice>}
                {next.waitSeconds === 0 && <Notice tone="ok">{tx('Allowed now: quota left.', 'Diizinkan sekarang: kuota masih tersisa.')}</Notice>}
                {next.waitSeconds !== null && next.waitSeconds > 0 && (
                  <>
                    <Row label={tx('Wait', 'Tunggu')} value={`${fmtSec(next.waitSeconds)} (${Math.ceil(next.waitSeconds)} s)`} mono />
                    <Row label={tx('Next request allowed at', 'Permintaan berikutnya diizinkan pada')} value={new Date(now + next.waitSeconds * 1000).toLocaleString()} />
                  </>
                )}
                <Row label={tx('Source', 'Sumber')} value={next.source} />
                <Row label={tx('Limit', 'Batas')} value={info.limit !== undefined ? String(info.limit) : '-'} mono />
                <Row label={tx('Remaining', 'Sisa')} value={info.remaining !== undefined ? String(info.remaining) : '-'} mono />
                {info.policies.length > 0 && (
                  <Row
                    label={tx('RateLimit-Policy (IETF draft)', 'RateLimit-Policy (draf IETF)')}
                    value={info.policies.map((p) => `${p.quota} / ${p.windowSeconds ?? '?'} s`).join(', ')}
                    mono
                  />
                )}
                {info.notes.map((n) => (
                  <Notice key={n} tone="info">{n}</Notice>
                ))}
              </>
            )}
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
