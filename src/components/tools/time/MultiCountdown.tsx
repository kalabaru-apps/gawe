'use client'

// Multi-event countdown. Events stay in this browser (local storage 'gawe-countdown').
import { useEffect, useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Btn, IconBtn, Switch, Notice, Section } from '@/components/domain/kit'
import { DataStamp } from '@/components/domain/DataStamp'
import { useInlineText } from '@/lib/i18n/inline'
import { holidaysId } from '@/data/holidays-id'
import { loadJson, saveJson, uid } from '@/lib/time/local'
import { breakdown, businessDaysUntil, isoOf, nextOccurrence, parseLocal } from '@/lib/time/countdown'

interface Ev { id: string; name: string; at: string; yearly: boolean }
const KEY = 'gawe-countdown'
const HOL = holidaysId.values.holidays.map((h) => h.date)
const EXAMPLE: Ev[] = [
  { id: 'c1', name: 'New Year 2027', at: '2027-01-01T00:00', yearly: true },
  { id: 'c2', name: 'Independence Day', at: '2027-08-17T08:00', yearly: true },
]
const clean = (raw: unknown): Ev[] => (Array.isArray(raw) ? raw.filter((e): e is Ev => !!e && typeof e.id === 'string' && typeof e.name === 'string' && typeof e.at === 'string' && !!parseLocal(e.at)).map((e) => ({ id: e.id, name: e.name, at: e.at, yearly: e.yearly === true })) : [])
const p2 = (n: number) => String(n).padStart(2, '0')

export default function MultiCountdown({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [events, setEvents] = useState<Ev[]>(() => {
    const raw = loadJson<unknown>(KEY, null)
    if (Array.isArray(raw)) return clean(raw)
    const shared = clean(initialState?.events)
    return shared.length ? shared : EXAMPLE
  })
  const [now, setNow] = useState(() => Date.now())
  const [biz, setBiz] = useState(() => initialState?.biz === true)
  const [name, setName] = useState('')
  const [at, setAt] = useState('')
  const [yearly, setYearly] = useState(false)

  useEffect(() => { saveJson(KEY, events) }, [events])
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  useEffect(() => { emit.current({ events, biz }, { count: events.length }) }, [events, biz])

  // One interval for all events; paused while the tab is hidden, recomputed on return.
  useEffect(() => {
    let id: ReturnType<typeof setInterval> | null = null
    const start = () => { if (id === null) id = setInterval(() => setNow(Date.now()), 1000) }
    const stop = () => { if (id !== null) { clearInterval(id); id = null } }
    const vis = () => { if (document.hidden) stop(); else { setNow(Date.now()); start() } }
    if (!document.hidden) start()
    document.addEventListener('visibilitychange', vis)
    return () => { stop(); document.removeEventListener('visibilitychange', vis) }
  }, [])

  const nowD = new Date(now)
  const rows = events.map((e) => {
    const t = nextOccurrence(e.at, e.yearly, nowD)
    return { e, t, ms: t ? t.getTime() - now : NaN }
  }).sort((a, b) => (a.ms >= 0 ? a.ms : Infinity) - (b.ms >= 0 ? b.ms : Infinity) || b.ms - a.ms)

  const add = () => {
    if (!name.trim() || !parseLocal(at)) return
    setEvents((p) => [...p, { id: uid(), name: name.trim(), at, yearly }])
    setName(''); setAt(''); setYearly(false)
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx('Count down to several dates at once, with an optional business-day view. It does not send reminders; events stay in this browser.',
            'Hitung mundur ke beberapa tanggal sekaligus, dengan pilihan hari kerja. Tidak mengirim pengingat; acara tersimpan di peramban ini.')}
        </p>
        <Section title={tx('Add event', 'Tambah acara')}>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_auto_auto] sm:items-end">
            <Field id="cd-name" label={tx('Name', 'Nama')}><TextInput id="cd-name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add() }} /></Field>
            <Field id="cd-at" label={tx('Date and time', 'Tanggal dan jam')}><TextInput id="cd-at" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} /></Field>
            <Switch checked={yearly} onChange={setYearly} label={tx('Repeat yearly', 'Ulang tiap tahun')} />
            <Btn variant="primary" className="h-11 sm:h-9" onClick={add} disabled={!name.trim() || !parseLocal(at)}>{tx('Add', 'Tambah')}</Btn>
          </div>
        </Section>
        <Switch checked={biz} onChange={setBiz} label={tx('Also show business days (Mon-Fri minus listed Indonesian holidays)', 'Tampilkan juga hari kerja (Sen-Jum dikurangi libur nasional yang terdaftar)')} />
        {biz && <><DataStamp data={holidaysId} /><Notice tone="info">{tx('Only fixed-date holidays are listed, so business days can be too high. Check the official holiday decree.', 'Hanya libur tanggal tetap yang terdaftar, sehingga hari kerja bisa terlalu tinggi. Periksa SKB hari libur resmi.')}</Notice></>}
        {rows.length === 0 && <Notice tone="info">{tx('No events yet. Add one above.', 'Belum ada acara. Tambahkan di atas.')}</Notice>}
        <ul className="flex flex-col gap-3">
          {rows.map(({ e, t, ms }) => {
            const b = breakdown(ms)
            const target = t ? isoOf(t) : ''
            const bd = biz && t && ms > 0 ? businessDaysUntil(isoOf(nowD), target, HOL) : null
            return (
              <li key={e.id} className="flex flex-wrap items-center gap-3 rounded-d border border-d-border bg-d-raised p-3">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-semibold text-d-ink">{e.name}</p>
                  <p className="text-xs text-d-muted">{t ? `${target} ${p2(t.getHours())}:${p2(t.getMinutes())}` : ''}{e.yearly ? ` · ${tx('yearly', 'tahunan')}` : ''}</p>
                </div>
                <p className="font-mono text-lg tabular-nums text-d-ink" aria-label={`${b.days} ${tx('days', 'hari')} ${b.hours} ${tx('hours', 'jam')} ${b.minutes} ${tx('minutes', 'menit')}`}>
                  {b.negative ? '- ' : ''}{b.days}{tx('d', 'h')} {p2(b.hours)}:{p2(b.minutes)}:{p2(b.seconds)}
                </p>
                <span className="w-full text-xs text-d-muted sm:w-auto">{b.negative ? tx('elapsed since the event', 'sudah berlalu') : tx('until the event', 'lagi')}{bd !== null ? ` · ${bd} ${tx('business days', 'hari kerja')}` : ''}</span>
                <IconBtn label={tx(`Delete ${e.name}`, `Hapus ${e.name}`)} className="h-11 w-11 sm:h-8 sm:w-8" onClick={() => setEvents((p) => p.filter((x) => x.id !== e.id))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
              </li>
            )
          })}
        </ul>
        <p className="text-xs text-d-muted">{tx('Yearly events on 29 Feb fall on 28 Feb in non-leap years. Times use your device clock and time zone.', 'Acara tahunan 29 Feb jatuh pada 28 Feb di tahun bukan kabisat. Waktu memakai jam dan zona waktu perangkat Anda.')}</p>
      </Column>
    </Scroll>
  )
}
