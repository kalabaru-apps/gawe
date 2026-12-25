'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { DataStamp } from '@/components/domain/DataStamp'
import { Scroll, Column, Field, TextArea, TextInput, Select, Seg, Section, Stat, Row, Notice } from '@/components/domain/kit'
import { estimateTokens, contextUse, cost } from '@/lib/dev/llm-tokens'
import { data } from '@/data/llm-models'

const SAMPLE = 'Summarise the following meeting notes in three bullet points. Keep names and dates exactly as written.\n\nNotes: On 12 March the team agreed to move the launch to April. Budi owns the vendor contract.'
const num = (s: string) => { const n = Number(s); return s.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : null }
const nf = (n: number) => n.toLocaleString('en-US')

export default function LlmTokens({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [text, setText] = useState(SAMPLE)
  const [preset, setPreset] = useState(Number(initialState?.preset ?? 2))
  const [ctx, setCtx] = useState(String(initialState?.ctx ?? data.values[2].context))
  const [pIn, setPIn] = useState(String(initialState?.pIn ?? ''))
  const [pOut, setPOut] = useState(String(initialState?.pOut ?? ''))
  const [outTok, setOutTok] = useState(String(initialState?.outTok ?? '500'))
  const [reqs, setReqs] = useState(String(initialState?.reqs ?? '1'))
  const [cur, setCur] = useState<'USD' | 'IDR'>(initialState?.cur === 'IDR' ? 'IDR' : 'USD')
  const [fx, setFx] = useState(String(initialState?.fx ?? ''))

  useEffect(() => { onOutput({ preset, ctx, pIn, pOut, outTok, reqs, cur, fx }, {}) }, [preset, ctx, pIn, pOut, outTok, reqs, cur, fx, onOutput])

  const est = useMemo(() => estimateTokens(text), [text])
  const win = num(ctx) ?? 0
  const use = contextUse(est.mid, win)
  const rate = cur === 'IDR' ? num(fx) : 1
  const priceIn = num(pIn), priceOut = num(pOut), outN = num(outTok), n = num(reqs)
  const ready = priceIn !== null && priceOut !== null && outN !== null && n !== null && rate !== null && rate > 0
  const c = ready ? cost({ inTokens: est.mid, outTokens: outN, priceIn, priceOut, requests: n }) : null
  const money = (usd: number) => cur === 'IDR' ? `Rp ${Math.round(usd * (rate as number)).toLocaleString('id-ID')}` : `$${usd.toFixed(usd < 0.01 ? 6 : 4)}`

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Estimate how many tokens a prompt uses, whether it fits a context window, and what it costs. ', 'Perkirakan jumlah token sebuah prompt, apakah muat di jendela konteks, dan biayanya. ')}
          {tx('It does not run a real tokenizer: counts are approximate and differ by model.', 'Tidak menjalankan tokenizer asli: hitungan hanya perkiraan dan berbeda tiap model.')}
        </p>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-4">
            <Field id="lt-text" label={tx('Prompt text', 'Teks prompt')}>
              <TextArea id="lt-text" mono rows={12} value={text} onChange={(e) => setText(e.target.value)} />
            </Field>
            <Field id="lt-preset" label={tx('Model preset (starting point, edit below)', 'Preset model (titik awal, ubah di bawah)')}>
              <Select id="lt-preset" value={preset} onChange={(e) => { const i = Number(e.target.value); setPreset(i); const p = data.values[i]; setCtx(String(p.context)); setPIn(p.inUsd === null ? '' : String(p.inUsd)); setPOut(p.outUsd === null ? '' : String(p.outUsd)) }}>
                {data.values.map((p, i) => <option key={p.name} value={i}>{p.name}</option>)}
              </Select>
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field id="lt-ctx" label={tx('Context window (tokens)', 'Jendela konteks (token)')}><TextInput id="lt-ctx" inputMode="numeric" value={ctx} onChange={(e) => setCtx(e.target.value)} /></Field>
              <Field id="lt-out" label={tx('Expected output tokens', 'Perkiraan token keluaran')}><TextInput id="lt-out" inputMode="numeric" value={outTok} onChange={(e) => setOutTok(e.target.value)} /></Field>
              <Field id="lt-pin" label={tx('Input price / 1M tokens (USD)', 'Harga input / 1 juta token (USD)')}><TextInput id="lt-pin" inputMode="decimal" value={pIn} onChange={(e) => setPIn(e.target.value)} placeholder={tx('enter from price page', 'isi dari halaman harga')} /></Field>
              <Field id="lt-pout" label={tx('Output price / 1M tokens (USD)', 'Harga output / 1 juta token (USD)')}><TextInput id="lt-pout" inputMode="decimal" value={pOut} onChange={(e) => setPOut(e.target.value)} placeholder={tx('enter from price page', 'isi dari halaman harga')} /></Field>
              <Field id="lt-n" label={tx('Number of requests', 'Jumlah permintaan')}><TextInput id="lt-n" inputMode="numeric" value={reqs} onChange={(e) => setReqs(e.target.value)} /></Field>
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-d-ink">{tx('Currency', 'Mata uang')}</span>
                <Seg label={tx('Currency', 'Mata uang')} value={cur} onChange={setCur} options={[{ value: 'USD', label: 'USD' }, { value: 'IDR', label: 'IDR' }]} />
              </div>
              {cur === 'IDR' && <Field id="lt-fx" label={tx('IDR per 1 USD', 'IDR per 1 USD')} hint={tx("Enter today's rate", 'Isi kurs hari ini')}><TextInput id="lt-fx" inputMode="decimal" value={fx} onChange={(e) => setFx(e.target.value)} /></Field>}
            </div>
            <DataStamp data={data} />
          </div>
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label={tx('Tokens (est.)', 'Token (perk.)')} value={nf(est.mid)} note={`${nf(est.low)} - ${nf(est.high)}`} />
              <Stat label={tx('Characters', 'Karakter')} value={nf(est.chars)} />
              <Stat label={tx('Words', 'Kata')} value={nf(est.words)} />
              <Stat label={tx('Lines', 'Baris')} value={nf(est.lines)} />
            </div>
            <Notice tone="info">{tx('Approximate: about 4 characters per token for English, fewer for digits, symbols, code and non-Latin text; range is +-15%. Real tokenizers differ by model.', 'Perkiraan: sekitar 4 karakter per token untuk bahasa Inggris, lebih sedikit untuk angka, simbol, kode, dan aksara non-Latin; rentang +-15%. Tokenizer asli berbeda tiap model.')}</Notice>
            <Section title={tx('Context window fit', 'Kecocokan jendela konteks')}>
              {win > 0 ? (
                <>
                  <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(use * 100))} aria-label={tx('Context used', 'Konteks terpakai')} className="h-3 w-full overflow-hidden rounded-full bg-d-border/50">
                    <div className={`h-full ${use > 1 ? 'bg-red-600' : use > 0.8 ? 'bg-amber-500' : 'bg-d-accent'}`} style={{ width: `${Math.min(100, use * 100)}%` }} />
                  </div>
                  <p className="mt-2 text-sm">{(use * 100).toFixed(1)}% {tx('of', 'dari')} {nf(win)} {tx('tokens', 'token')}{use > 1 ? ` - ${tx('does not fit', 'tidak muat')}` : ''}</p>
                  {outN !== null && <p className="text-xs text-d-muted">{tx('With expected output:', 'Dengan keluaran:')} {(((est.mid + outN) / win) * 100).toFixed(1)}%</p>}
                </>
              ) : <p className="text-sm text-d-muted">{tx('Enter a context window size.', 'Isi ukuran jendela konteks.')}</p>}
            </Section>
            <Section title={tx('Cost estimate', 'Perkiraan biaya')}>
              {c ? (
                <div className="flex flex-col gap-1">
                  <Row label={tx('Input', 'Input')} value={money(c.input)} />
                  <Row label={tx('Output', 'Output')} value={money(c.output)} />
                  <Row label={tx('Total', 'Total')} value={money(c.total)} copy />
                  <p className="text-xs text-d-muted">{nf(est.mid)} x {pIn} / 1M + {nf(outN as number)} x {pOut} / 1M, x {n}</p>
                </div>
              ) : <Notice tone="info">{tx('Enter both prices (and the exchange rate for IDR) to see the cost. Prices are not prefilled because they change often.', 'Isi kedua harga (dan kurs untuk IDR) untuk melihat biaya. Harga tidak diisi otomatis karena sering berubah.')}</Notice>}
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
