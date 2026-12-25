'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, Select, Seg, Switch, Btn, TextArea, Notice, Stat, Section, Empty } from '@/components/domain'
import * as T from '@/lib/education/typing'

type TimeMode = '30' | '60' | '120' | 'free'
interface Result { summary: T.Summary; problems: ReturnType<typeof T.problemKeys>; mode: TimeMode; set: string }

const MAX_CUSTOM = 5000
const FILL_LEN = 2400 // ponytail: ~240 wpm for 120 s, add longer fill when needed

export default function TypingTrainer({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [setId, setSetId] = useState(typeof initialState?.setId === 'string' ? initialState.setId : 'en-home')
  const [timeMode, setTimeMode] = useState<TimeMode>(['30', '60', '120', 'free'].includes(String(initialState?.timeMode)) ? (initialState!.timeMode as TimeMode) : 'free')
  const [allowBack, setAllowBack] = useState(initialState?.allowBack !== false)
  const [custom, setCustom] = useState('')
  const [stats, setStats] = useState(T.initStats)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [now, setNow] = useState(0)
  const [result, setResult] = useState<Result | null>(null)
  const [history, setHistory] = useState<Result[]>([])
  const taRef = useRef<HTMLTextAreaElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const composing = useRef(false)
  const live = useRef({ stats, target: '', timeMode, setId, startedAt })
  const finishRef = useRef<(s: T.Stats, ms: number) => void>(() => {})

  const preset = T.PRACTICE_SETS.find((s) => s.id === setId)
  const base = setId === 'custom' ? T.normalizeText(custom).slice(0, MAX_CUSTOM) : (preset ?? T.PRACTICE_SETS[0]).text
  const target = useMemo(() => (timeMode === 'free' ? base : T.fillTarget(base, FILL_LEN)), [base, timeMode])
  const limitMs = timeMode === 'free' ? Infinity : Number(timeMode) * 1000
  const running = startedAt !== null && !result
  const elapsed = running ? Math.min(limitMs, Math.max(0, now - startedAt!)) : 0
  const cmp = T.compare(target, stats.typed)
  const liveWpm = running ? T.wpm(cmp.correct, elapsed) : 0
  const liveAcc = T.accuracy(stats.presses - stats.errors, stats.presses)

  useEffect(() => { live.current = { stats, target, timeMode, setId, startedAt } })
  useEffect(() => {
    finishRef.current = (s, ms) => {
      const l = live.current
      const r: Result = { summary: T.summarize(l.target, s.typed, s, ms), problems: T.problemKeys(s), mode: l.timeMode, set: l.setId }
      setResult(r)
      setHistory((h) => [r, ...h].slice(0, 10))
    }
  })
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => {
      const t = Date.now()
      setNow(t)
      const l = live.current
      if (l.startedAt !== null && l.timeMode !== 'free' && t - l.startedAt >= Number(l.timeMode) * 1000) finishRef.current(l.stats, Number(l.timeMode) * 1000)
    }, 200)
    return () => clearInterval(id)
  }, [running])
  useEffect(() => {
    const t = setTimeout(() => onOutput({ setId, timeMode, allowBack }, {}), 800)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setId, timeMode, allowBack])
  // keep the current character in view (no animation)
  useEffect(() => {
    const box = boxRef.current
    const cur = box?.querySelector<HTMLElement>('[data-cur]')
    if (box && cur) box.scrollTop = Math.max(0, cur.offsetTop - box.clientHeight / 2)
  }, [stats.typed.length])

  const reset = () => { setStats(T.initStats()); setStartedAt(null); setResult(null); taRef.current?.focus() }
  const change = <V,>(set: (v: V) => void) => (v: V) => { set(v); setStats(T.initStats()); setStartedAt(null); setResult(null) }

  const handle = (v: string) => {
    if (result || !target) return
    const next = T.applyInput(stats, target, v, allowBack)
    if (next === stats) return
    const t = Date.now()
    const start = startedAt ?? t
    if (startedAt === null) { setStartedAt(t); setNow(t) }
    setStats(next)
    if (next.typed.length >= target.length) finishRef.current(next, Math.max(1, Math.min(limitMs, t - start)))
  }

  const timeLeft = timeMode === 'free' ? null : Math.max(0, Math.ceil((limitMs - elapsed) / 1000))
  const wrongNote = !allowBack && cmp.wrong > 0

  return (
    <Scroll>
      <Column width="lg">
        <div className="flex flex-col gap-1">
          <p className="text-sm">{tx('Practise typing with live speed, accuracy and a map of the keys you miss.', 'Latihan mengetik dengan kecepatan, akurasi dan peta tombol yang sering salah, langsung terlihat.')}</p>
          <p className="text-xs text-d-muted">{tx('It does not send your text anywhere and keeps results only until you close the tab.', 'Teks tidak dikirim ke mana pun dan hasil hanya ada sampai tab ditutup.')}</p>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <div className="flex flex-col gap-4">
            <Field label={tx('Practice text', 'Teks latihan')} id="tt-set">
              <Select id="tt-set" value={setId} onChange={(e) => change(setSetId)(e.target.value)}>
                {T.PRACTICE_SETS.map((s) => <option key={s.id} value={s.id}>{tx(s.en, s.idn)}</option>)}
                <option value="custom">{tx('My own text (paste)', 'Teks sendiri (tempel)')}</option>
              </Select>
            </Field>
            {setId === 'custom' && (
              <Field label={tx('Paste text', 'Tempel teks')} hint={tx(`Whitespace becomes single spaces. Up to ${MAX_CUSTOM} characters.`, `Spasi dan baris baru jadi satu spasi. Maksimal ${MAX_CUSTOM} karakter.`)} id="tt-custom">
                <TextArea id="tt-custom" rows={4} value={custom} onChange={(e) => { setCustom(e.target.value); setStats(T.initStats()); setStartedAt(null); setResult(null) }} />
              </Field>
            )}
            <div className="flex flex-wrap items-center gap-4">
              <Seg<TimeMode> label={tx('Mode', 'Mode')} value={timeMode} onChange={change(setTimeMode)}
                options={[{ value: 'free', label: tx('Free', 'Bebas') }, { value: '30', label: '30 s' }, { value: '60', label: '60 s' }, { value: '120', label: '120 s' }]} />
              <Switch checked={allowBack} onChange={change(setAllowBack)} label={tx('Allow backspace', 'Izinkan backspace')} />
            </div>

            {!target ? <Empty title={tx('Nothing to type yet', 'Belum ada teks')}>{tx('Paste some text above.', 'Tempel teks di atas.')}</Empty> : (
              <>
                <div ref={boxRef} className="relative max-h-40 overflow-y-auto rounded-d border border-d-border bg-d-raised p-3 font-mono text-lg leading-8 whitespace-pre-wrap" aria-hidden>
                  {target.split('').map((ch, i) => {
                    const st = cmp.states[i]
                    const cls = st === 'correct' ? 'text-d-ink' : st === 'wrong' ? 'bg-red-200 text-red-900 underline' : st === 'current' ? 'bg-d-accent/25 text-d-ink underline decoration-2' : 'text-d-muted'
                    return <span key={i} data-cur={st === 'current' ? '' : undefined} className={cls}>{ch}</span>
                  })}
                </div>
                <Field label={tx('Type here (timer starts on your first key; Esc restarts)', 'Ketik di sini (timer mulai saat tombol pertama; Esc mengulang)')} id="tt-in">
                  <textarea
                    id="tt-in" ref={taRef} rows={2} value={stats.typed} disabled={!!result}
                    autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
                    onChange={(e) => { if (!composing.current) handle(e.target.value) }}
                    onCompositionStart={() => { composing.current = true }}
                    onCompositionEnd={(e) => { composing.current = false; handle(e.currentTarget.value) }}
                    onPaste={(e) => e.preventDefault()}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') { e.preventDefault(); reset() }
                      else if (!allowBack && (e.key === 'Backspace' || e.key === 'Delete')) e.preventDefault()
                    }}
                    className="w-full rounded-d border border-d-border bg-d-raised p-3 font-mono text-base focus-visible:outline-2 focus-visible:outline-d-accent"
                  />
                </Field>
                {wrongNote && <Notice tone="info">{tx('Backspace is off: wrong characters stay. Keep going.', 'Backspace mati: karakter salah tetap. Lanjutkan saja.')}</Notice>}
                <div className="flex flex-wrap items-center gap-2">
                  <Btn size="md" onClick={reset}><RotateCcw size={14} aria-hidden /> {tx('Restart', 'Ulangi')}</Btn>
                  <Btn size="md" variant="quiet" onClick={() => taRef.current?.focus()}>{tx('Focus typing box', 'Fokus ke kotak ketik')}</Btn>
                </div>
              </>
            )}
          </div>

          <div className="mt-6 flex flex-col gap-4 lg:mt-0" aria-live="off">
            <Section title={result ? tx('Result', 'Hasil') : tx('Live', 'Langsung')}>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Stat label="WPM" value={Math.round(result ? result.summary.wpm : liveWpm)} note={tx('net, 5 chars = 1 word', 'bersih, 5 karakter = 1 kata')} />
                <Stat label={tx('Accuracy', 'Akurasi')} value={`${(result ? result.summary.accuracy : liveAcc).toFixed(1)}%`} />
                <Stat label={tx('Errors', 'Salah')} value={result ? result.summary.errors : stats.errors} note={tx('incl. fixed ones', 'termasuk yang diperbaiki')} />
                <Stat label={timeLeft === null || result ? tx('Time', 'Waktu') : tx('Left', 'Sisa')} value={result ? `${result.summary.seconds.toFixed(0)} s` : timeLeft === null ? `${(elapsed / 1000).toFixed(0)} s` : `${timeLeft} s`} />
              </div>
              {result && <p className="text-xs text-d-muted">{tx('Gross speed', 'Kecepatan kotor')}: {Math.round(result.summary.gross)} WPM. {tx('Net counts only correct characters.', 'Bersih hanya menghitung karakter benar.')}</p>}
            </Section>

            <Section title={tx('Problem keys', 'Tombol bermasalah')}>
              {(() => {
                const list = result ? result.problems : T.problemKeys(stats)
                if (!list.length) return <p className="text-sm text-d-muted">{result ? tx('No missed keys. Clean run.', 'Tidak ada tombol salah. Bersih.') : tx('Keys you miss will show up here.', 'Tombol yang sering salah akan muncul di sini.')}</p>
                return (
                  <ul className="flex flex-wrap gap-2">
                    {list.map((k) => (
                      <li key={k.key} className="rounded-d border border-d-border px-2 py-1 text-sm" style={{ background: `rgba(220,38,38,${Math.min(0.45, 0.08 + k.rate * 0.5)})` }}>
                        <span className="font-mono font-semibold">{k.key}</span> <span className="tabular-nums">{k.misses} / {k.hits + k.misses}</span>
                      </li>
                    ))}
                  </ul>
                )
              })()}
              <p className="text-xs text-d-muted">{tx('Missed presses out of all presses of that key. Darker means a higher miss rate.', 'Salah tekan dari semua tekanan tombol itu. Lebih gelap berarti lebih sering salah.')}</p>
            </Section>

            <Section title={tx('This session', 'Sesi ini')}>
              {history.length === 0 ? <p className="text-sm text-d-muted">{tx('Finish a run to see it here.', 'Selesaikan satu sesi agar muncul di sini.')}</p> : (
                <ol className="flex flex-col gap-1 text-sm tabular-nums">
                  {history.map((r, i) => (
                    <li key={i} className="flex justify-between gap-2 border-b border-d-border py-1">
                      <span>{Math.round(r.summary.wpm)} WPM</span>
                      <span>{r.summary.accuracy.toFixed(1)}%</span>
                      <span className="text-d-muted">{r.mode === 'free' ? tx('free', 'bebas') : `${r.mode} s`}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
