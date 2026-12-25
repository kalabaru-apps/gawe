'use client'

import { useEffect, useRef, useState } from 'react'
import { Play, Square } from 'lucide-react'
import { Scroll, Column, Section, Btn, Chip, Field, Select, Notice } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { useInlineText } from '@/lib/i18n/inline'
import { fillWhite, fillPink, fillBrown, dropletTimes, sleepGain, formatCountdown } from '@/lib/media/ambient'
import type { ToolProps } from '@/types'

const LAYERS = [
  { id: 'white', en: 'White noise', id_: 'Noise putih' },
  { id: 'pink', en: 'Pink noise', id_: 'Noise merah muda' },
  { id: 'brown', en: 'Brown noise', id_: 'Noise cokelat' },
  { id: 'rain', en: 'Rain', id_: 'Hujan' },
  { id: 'wind', en: 'Wind', id_: 'Angin' },
  { id: 'waves', en: 'Ocean waves', id_: 'Ombak laut' },
  { id: 'fan', en: 'Fan', id_: 'Kipas angin' },
  { id: 'hum', en: 'Focus hum', id_: 'Dengung fokus' },
] as const
type LayerId = (typeof LAYERS)[number]['id']
type Levels = Record<LayerId, number>
const ZERO: Levels = { white: 0, pink: 0, brown: 0, rain: 0, wind: 0, waves: 0, fan: 0, hum: 0 }
const PRESETS: { id: string; en: string; id_: string; levels: Partial<Levels> }[] = [
  { id: 'focus', en: 'Deep focus', id_: 'Fokus dalam', levels: { pink: 0.35, hum: 0.25 } },
  { id: 'rain', en: 'Rainy day', id_: 'Hari hujan', levels: { rain: 0.7, wind: 0.15 } },
  { id: 'ocean', en: 'Seaside', id_: 'Tepi pantai', levels: { waves: 0.7, wind: 0.12 } },
  { id: 'sleep', en: 'Sleep', id_: 'Tidur', levels: { brown: 0.5, fan: 0.25 } },
  { id: 'office', en: 'Quiet office', id_: 'Kantor tenang', levels: { pink: 0.2, fan: 0.35 } },
]
const FADE = 20

interface Engine { ctx: AudioContext; master: GainNode; layers: Record<LayerId, GainNode>; stops: (() => void)[]; timers: ReturnType<typeof setInterval>[] }

function noiseBuffer(ctx: AudioContext, fill: (o: Float32Array) => Float32Array, sec: number) {
  const b = ctx.createBuffer(1, Math.round(ctx.sampleRate * sec), ctx.sampleRate)
  fill(b.getChannelData(0))
  return b
}

function buildEngine(ctx: AudioContext): Engine {
  const master = ctx.createGain()
  master.connect(ctx.destination)
  const stops: (() => void)[] = []
  const timers: ReturnType<typeof setInterval>[] = []
  const layers = {} as Record<LayerId, GainNode>
  for (const l of LAYERS) { layers[l.id] = ctx.createGain(); layers[l.id].gain.value = 0; layers[l.id].connect(master) }
  const bufs = { white: noiseBuffer(ctx, fillWhite, 8), pink: noiseBuffer(ctx, fillPink, 8), brown: noiseBuffer(ctx, fillBrown, 8) }
  const src = (b: AudioBuffer) => { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.start(); stops.push(() => { try { s.stop() } catch { /* stopped */ } }); return s }
  const filt = (type: BiquadFilterType, f: number, q = 0.7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n }
  const lfo = (hz: number, depth: number, target: AudioParam) => {
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.frequency.value = hz; g.gain.value = depth
    o.connect(g).connect(target); o.start(); stops.push(() => { try { o.stop() } catch { /* stopped */ } })
  }

  src(bufs.white).connect(layers.white)
  src(bufs.pink).connect(layers.pink)
  src(bufs.brown).connect(layers.brown)
  // rain: hissing pink noise plus random droplets
  src(bufs.pink).connect(filt('highpass', 900)).connect(filt('lowpass', 7000)).connect(layers.rain)
  const drop = noiseBuffer(ctx, fillWhite, 0.05)
  const rng = Math.random
  timers.push(setInterval(() => {
    if (layers.rain.gain.value < 0.01) return
    for (const t of dropletTimes(rng, 0.25, 14)) {
      const s = ctx.createBufferSource(), bp = filt('bandpass', 1800 + rng() * 3500, 2), g = ctx.createGain()
      s.buffer = drop
      const at = ctx.currentTime + t
      g.gain.setValueAtTime(0.5 * (0.3 + rng() * 0.7), at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.04)
      s.connect(bp).connect(g).connect(layers.rain); s.start(at)
    }
  }, 250))
  // wind: band-passed pink noise whose centre and loudness drift slowly
  const windF = filt('bandpass', 450, 0.8), windG = ctx.createGain()
  windG.gain.value = 0.7
  src(bufs.pink).connect(windF).connect(windG).connect(layers.wind)
  lfo(0.11, 250, windF.frequency); lfo(0.07, 0.3, windG.gain)
  // waves: brown noise swelling every ~9 s
  const waveG = ctx.createGain()
  waveG.gain.value = 0.55
  src(bufs.brown).connect(filt('lowpass', 1100)).connect(waveG).connect(layers.waves)
  lfo(0.11, 0.45, waveG.gain)
  // fan: low steady rumble
  src(bufs.brown).connect(filt('lowpass', 500)).connect(layers.fan)
  // hum: soft chord with slow tremolo
  const humG = ctx.createGain()
  humG.gain.value = 0.18
  humG.connect(layers.hum)
  for (const f of [110, 164.8, 220.4]) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(humG); o.start(); stops.push(() => { try { o.stop() } catch { /* stopped */ } }) }
  lfo(0.2, 0.06, humG.gain)
  return { ctx, master, layers, stops, timers }
}

export default function AmbientMixer({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const init = (initialState ?? {}) as Record<string, unknown>
  const [levels, setLevels] = useState<Levels>(() => {
    const l = (init.levels ?? {}) as Record<string, unknown>
    const out = { ...ZERO }
    for (const k of Object.keys(ZERO) as LayerId[]) if (typeof l[k] === 'number') out[k] = Math.max(0, Math.min(1, l[k] as number))
    if (!Object.values(out).some((v) => v > 0)) Object.assign(out, PRESETS[0].levels)
    return out
  })
  const [master, setMaster] = useState(() => (typeof init.master === 'number' ? Math.max(0, Math.min(1, init.master)) : 0.7))
  const [minutes, setMinutes] = useState(() => (typeof init.minutes === 'number' ? init.minutes : 0))
  const [playing, setPlaying] = useState(false)
  const [left, setLeft] = useState(0)
  const [unsupported] = useState(() => typeof window !== 'undefined' && typeof AudioContext === 'undefined')
  const eng = useRef<Engine | null>(null)
  const sleep = useRef({ start: 0, total: 0 })
  const masterRef = useRef(master)
  const sleepId = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => { onOutput({ levels, master, minutes }, { playing }) }, [levels, master, minutes, playing, onOutput])

  const teardown = () => {
    if (sleepId.current) clearInterval(sleepId.current)
    sleepId.current = null
    const e = eng.current
    if (e) { e.timers.forEach(clearInterval); e.stops.forEach((f) => f()); e.ctx.close().catch(() => {}) }
    eng.current = null
  }
  useEffect(() => teardown, [])

  useEffect(() => {
    masterRef.current = master
    const e = eng.current
    if (e && !sleep.current.total) e.master.gain.setTargetAtTime(master, e.ctx.currentTime, 0.05)
  }, [master])
  useEffect(() => {
    const e = eng.current
    if (!e) return
    for (const l of LAYERS) e.layers[l.id].gain.setTargetAtTime(levels[l.id], e.ctx.currentTime, 0.08)
  }, [levels, playing])

  const stop = () => { teardown(); sleep.current = { start: 0, total: 0 }; setPlaying(false); setLeft(0) }
  const play = async () => {
    if (unsupported) return
    const ctx = new AudioContext()
    await ctx.resume()
    const e = buildEngine(ctx)
    e.master.gain.value = masterRef.current
    eng.current = e
    sleep.current = minutes ? { start: Date.now(), total: minutes * 60 } : { start: 0, total: 0 }
    if (minutes) {
      setLeft(minutes * 60)
      sleepId.current = setInterval(() => {
        const el = (Date.now() - sleep.current.start) / 1000
        const g = sleepGain(el, sleep.current.total, Math.min(FADE, sleep.current.total / 2))
        const cur = eng.current
        if (cur) cur.master.gain.setTargetAtTime(masterRef.current * g, cur.ctx.currentTime, 0.1)
        setLeft(sleep.current.total - el)
        if (g === 0) stop()
      }, 500)
    }
    setPlaying(true)
  }

  const setLevel = (id: LayerId, v: number) => setLevels((cur) => ({ ...cur, [id]: v }))
  const preset = (p: Partial<Levels>) => setLevels({ ...ZERO, ...p })

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx('Mixes background sounds made live in your browser, such as noise, rain, wind and waves, to help you focus or sleep. It does not play recorded files, and nothing is downloaded.', 'Mencampur suara latar yang dibuat langsung di browser, seperti noise, hujan, angin, dan ombak, untuk membantu fokus atau tidur. Tidak memutar file rekaman, dan tidak ada yang diunduh.')}
        </p>
        {unsupported && <Notice tone="error">{tx('This browser has no Web Audio support.', 'Browser ini tidak mendukung Web Audio.')}</Notice>}
        <div className="flex flex-wrap items-center gap-2">
          {!playing
            ? <Btn variant="primary" size="lg" onClick={play} disabled={unsupported}><Play className="h-4 w-4" aria-hidden /> {tx('Play', 'Putar')}</Btn>
            : <Btn variant="danger" size="lg" onClick={stop}><Square className="h-4 w-4" aria-hidden /> {tx('Stop', 'Berhenti')}</Btn>}
          {playing && minutes > 0 && <span className="font-mono tabular-nums" role="timer" aria-label={tx('Sleep timer remaining', 'Sisa timer tidur')}>{formatCountdown(left)}</span>}
        </div>
        <Section title={tx('Preset mixes', 'Campuran siap pakai')}>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => <Chip key={p.id} on={LAYERS.every((l) => (levels[l.id] || 0) === (p.levels[l.id] ?? 0))} onClick={() => preset(p.levels)}>{tx(p.en, p.id_)}</Chip>)}
          </div>
        </Section>
        <Section title={tx('Sounds', 'Suara')}>
          {LAYERS.map((l) => <NumberSlider key={l.id} showLabel label={tx(l.en, l.id_)} value={levels[l.id]} onChange={(v) => setLevel(l.id, v)} min={0} max={1} step={0.05} />)}
        </Section>
        <Section title={tx('Master and sleep timer', 'Master dan timer tidur')}>
          <NumberSlider showLabel label={tx('Master volume', 'Volume master')} value={master} onChange={setMaster} min={0} max={1} step={0.05} />
          <Field id="am-timer" label={tx('Sleep timer', 'Timer tidur')} hint={tx(`Fades out over the last ${FADE} seconds, then stops. Set before pressing Play.`, `Memudar selama ${FADE} detik terakhir, lalu berhenti. Atur sebelum menekan Putar.`)}>
            <Select id="am-timer" value={String(minutes)} onChange={(e) => setMinutes(Number(e.target.value))} disabled={playing}>
              <option value="0">{tx('Off', 'Mati')}</option>
              {[15, 30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} {tx('minutes', 'menit')}</option>)}
            </Select>
          </Field>
        </Section>
        <p className="text-xs text-d-muted">{tx('Keep the volume low enough to hear your surroundings. Sound starts only after you press Play, as browsers require.', 'Jaga volume cukup pelan agar tetap mendengar sekitar. Suara baru mulai setelah Anda menekan Putar, sesuai aturan browser.')}</p>
      </Column>
    </Scroll>
  )
}
