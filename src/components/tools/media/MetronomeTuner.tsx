'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Mic, Play, Square } from 'lucide-react'
import { Scroll, Column, Section, Seg, Btn, Notice, Field, Select, Stat } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { useInlineText } from '@/lib/i18n/inline'
import { BPM_MIN, BPM_MAX, clampBpm, tickSeconds, tickInfo, tapBpm, tempoName, type Accent } from '@/lib/media/metronome'
import { detectPitch, describeFreq, nearestString, noteLabel, midiToFreq, TUNINGS, type NoteInfo } from '@/lib/media/pitch-detect'
import type { ToolProps } from '@/types'

type Sound = 'click' | 'wood' | 'beep'
const SIGS = [{ id: '2/4', beats: 2 }, { id: '3/4', beats: 3 }, { id: '4/4', beats: 4 }, { id: '5/4', beats: 5 }, { id: '6/8', beats: 6 }, { id: '7/8', beats: 7 }]

function playTick(ctx: AudioContext, when: number, accent: Accent, sound: Sound, volume: number) {
  const osc = ctx.createOscillator(), g = ctx.createGain()
  const level = (accent === 'bar' ? 1 : accent === 'beat' ? 0.7 : 0.4) * volume
  const freqs: Record<Sound, [number, number, number]> = { click: [1600, 1200, 900], wood: [900, 700, 550], beep: [1320, 990, 740] }
  osc.type = sound === 'wood' ? 'triangle' : sound === 'click' ? 'square' : 'sine'
  osc.frequency.value = freqs[sound][accent === 'bar' ? 0 : accent === 'beat' ? 1 : 2]
  const decay = sound === 'beep' ? 0.12 : sound === 'wood' ? 0.07 : 0.03
  g.gain.setValueAtTime(0.0001, when)
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), when + 0.002)
  g.gain.exponentialRampToValueAtTime(0.0001, when + decay)
  osc.connect(g).connect(ctx.destination)
  osc.start(when); osc.stop(when + decay + 0.02)
}

export default function MetronomeTuner({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const init = (initialState ?? {}) as Record<string, unknown>
  const [tab, setTab] = useState<'metronome' | 'tuner'>('metronome')
  const [bpm, setBpm] = useState(() => (typeof init.bpm === 'number' ? clampBpm(init.bpm) : 100))
  const [sig, setSig] = useState(() => (typeof init.sig === 'string' && SIGS.some((s) => s.id === init.sig) ? (init.sig as string) : '4/4'))
  const [sub, setSub] = useState(() => (typeof init.sub === 'number' && [1, 2, 3, 4].includes(init.sub) ? init.sub : 1))
  const [sound, setSound] = useState<Sound>(() => (init.sound === 'wood' || init.sound === 'beep' ? init.sound : 'click'))
  const [volume, setVolume] = useState(0.8)
  const [running, setRunning] = useState(false)
  const [beat, setBeat] = useState(-1)
  const [a4, setA4] = useState(() => (typeof init.a4 === 'number' && init.a4 >= 415 && init.a4 <= 466 ? init.a4 : 440))
  const [tuning, setTuning] = useState('guitar')
  const beats = SIGS.find((s) => s.id === sig)?.beats ?? 4

  useEffect(() => { onOutput({ bpm, sig, sub, sound, a4 }, { bpm, sig }) }, [bpm, sig, sub, sound, a4, onOutput])

  // --- metronome (look-ahead scheduler) ---
  const ctxRef = useRef<AudioContext | null>(null)
  const cfg = useRef({ bpm, beats, sub, sound, volume })
  useEffect(() => { cfg.current = { bpm, beats, sub, sound, volume } }, [bpm, beats, sub, sound, volume])
  const sched = useRef<{ next: number; n: number; queue: { t: number; beat: number }[]; id: ReturnType<typeof setInterval> | null }>({ next: 0, n: 0, queue: [], id: null })

  const stopMetro = useCallback(() => {
    const s = sched.current
    if (s.id) clearInterval(s.id)
    s.id = null; s.queue = []
    setRunning(false); setBeat(-1)
  }, [])
  const startMetro = () => {
    const ctx = ctxRef.current ?? (ctxRef.current = new AudioContext())
    void ctx.resume()
    const s = sched.current
    s.next = ctx.currentTime + 0.08; s.n = 0; s.queue = []
    s.id = setInterval(() => {
      const c = cfg.current
      while (s.next < ctx.currentTime + 0.12) {
        const info = tickInfo(s.n, c.beats, c.sub)
        playTick(ctx, s.next, info.accent, c.sound, c.volume)
        if (info.sub === 0) s.queue.push({ t: s.next, beat: info.beat })
        s.next += tickSeconds(c.bpm, c.sub)
        s.n++
      }
      while (s.queue.length && s.queue[0].t <= ctx.currentTime) setBeat(s.queue.shift()!.beat)
    }, 25)
    setRunning(true)
  }
  useEffect(() => () => { if (sched.current.id) clearInterval(sched.current.id); ctxRef.current?.close().catch(() => {}) }, [])
  // Ticks from a previous time signature would index past the new bar length.
  useEffect(() => { sched.current.n = 0 }, [beats, sub])

  const taps = useRef<number[]>([])
  const tap = () => {
    taps.current = [...taps.current.slice(-7), performance.now()]
    const b = tapBpm(taps.current)
    if (b) setBpm(b)
  }

  // --- tuner ---
  const [tuneOn, setTuneOn] = useState(false)
  const [tuneErr, setTuneErr] = useState<{ en: string; id: string } | null>(null)
  const [note, setNote] = useState<(NoteInfo & { freq: number }) | null>(null)
  const tuneRef = useRef<{ stream: MediaStream; ctx: AudioContext; id: ReturnType<typeof setInterval> } | null>(null)
  const a4Ref = useRef(a4)
  useEffect(() => { a4Ref.current = a4 }, [a4])
  const stopTuner = useCallback(() => {
    const t = tuneRef.current
    if (t) { clearInterval(t.id); t.stream.getTracks().forEach((x) => x.stop()); t.ctx.close().catch(() => {}) }
    tuneRef.current = null
    setTuneOn(false); setNote(null)
  }, [])
  useEffect(() => () => {
    const t = tuneRef.current
    if (t) { clearInterval(t.id); t.stream.getTracks().forEach((x) => x.stop()); t.ctx.close().catch(() => {}) }
  }, [])
  const startTuner = async () => {
    setTuneErr(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
      const ctx = new AudioContext()
      const an = ctx.createAnalyser()
      an.fftSize = 4096
      ctx.createMediaStreamSource(stream).connect(an)
      const buf = new Float32Array(an.fftSize)
      const recent: number[] = []
      const id = setInterval(() => {
        an.getFloatTimeDomainData(buf)
        const d = detectPitch(buf, ctx.sampleRate)
        if (!d || d.confidence < 0.85) { recent.length = 0; setNote(null); return }
        recent.push(d.freq); if (recent.length > 5) recent.shift()
        const med = [...recent].sort((x, y) => x - y)[Math.floor(recent.length / 2)]
        const info = describeFreq(med, a4Ref.current)
        setNote(info ? { ...info, freq: med } : null)
      }, 60)
      tuneRef.current = { stream, ctx, id }
      setTuneOn(true)
    } catch (e) {
      const denied = e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError')
      setTuneErr(denied
        ? { en: 'Microphone permission was denied. Allow it in the address bar and try again.', id: 'Izin mikrofon ditolak. Izinkan di bilah alamat lalu coba lagi.' }
        : { en: 'No microphone could be opened.', id: 'Mikrofon tidak bisa dibuka.' })
    }
  }

  const tun = TUNINGS.find((t) => t.id === tuning) ?? TUNINGS[0]
  const near = note ? nearestString(note.freq, tun.notes, a4) : null
  const needle = note ? Math.max(-50, Math.min(50, note.cents)) : 0
  const inTune = !!note && Math.abs(note.cents) <= 5

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx('A metronome with tap tempo and a microphone tuner for single notes. The tuner follows one note at a time; it does not read chords.', 'Metronom dengan tap tempo dan penala mikrofon untuk satu nada. Penala mengikuti satu nada sekali waktu; tidak membaca akor.')}
        </p>
        <Seg label={tx('Tool', 'Alat')} value={tab} onChange={(t) => { if (t === 'tuner') stopMetro(); else stopTuner(); setTab(t) }} options={[{ value: 'metronome', label: tx('Metronome', 'Metronom') }, { value: 'tuner', label: tx('Tuner', 'Penala') }]} />
        {tab === 'metronome' ? (
          <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6 lg:space-y-0">
            <Section title={tx('Tempo', 'Tempo')}>
              <NumberSlider showLabel label={tx('Beats per minute', 'Ketukan per menit')} value={bpm} onChange={(v) => setBpm(clampBpm(v))} min={BPM_MIN} max={BPM_MAX} step={1} unit="BPM" />
              <p className="text-sm text-d-muted">{tempoName(bpm)}</p>
              <div className="flex flex-wrap gap-2">
                <Btn onClick={tap}>{tx('Tap tempo', 'Ketuk tempo')}</Btn>
                <Btn size="sm" onClick={() => setBpm((b) => clampBpm(b - 1))}>-1</Btn>
                <Btn size="sm" onClick={() => setBpm((b) => clampBpm(b + 1))}>+1</Btn>
                <Btn size="sm" onClick={() => setBpm((b) => clampBpm(b / 2))}>{tx('Half', 'Setengah')}</Btn>
                <Btn size="sm" onClick={() => setBpm((b) => clampBpm(b * 2))}>{tx('Double', 'Ganda')}</Btn>
              </div>
              <p className="text-xs text-d-muted">{tx('Tap at least twice. The average of your last taps sets the tempo; a pause over 2 seconds starts over.', 'Ketuk minimal dua kali. Rata-rata ketukan terakhir menentukan tempo; jeda lebih dari 2 detik mengulang.')}</p>
            </Section>
            <Section title={tx('Beat', 'Ketukan')}>
              <Field id="mt-sig" label={tx('Time signature', 'Birama')} hint={tx('BPM counts the beats shown in the bar.', 'BPM menghitung ketukan yang tampil dalam birama.')}>
                <Select id="mt-sig" value={sig} onChange={(e) => setSig(e.target.value)}>{SIGS.map((s) => <option key={s.id} value={s.id}>{s.id}</option>)}</Select>
              </Field>
              <Field id="mt-sub" label={tx('Subdivision', 'Pembagian')}>
                <Seg label={tx('Subdivision', 'Pembagian')} value={String(sub)} onChange={(v) => setSub(Number(v))} options={[{ value: '1', label: tx('None', 'Tanpa') }, { value: '2', label: '1/2' }, { value: '3', label: tx('Triplet', 'Triol') }, { value: '4', label: '1/4' }]} />
              </Field>
              <Field id="mt-sound" label={tx('Sound', 'Suara')}>
                <Seg label={tx('Sound', 'Suara')} value={sound} onChange={setSound} options={[{ value: 'click', label: 'Click' }, { value: 'wood', label: tx('Wood', 'Kayu') }, { value: 'beep', label: 'Beep' }]} />
              </Field>
              <NumberSlider showLabel label={tx('Volume', 'Volume')} value={volume} onChange={setVolume} min={0} max={1} step={0.05} />
              <div className="flex gap-2" role="img" aria-label={tx(`Beat ${beat + 1} of ${beats}`, `Ketukan ${beat + 1} dari ${beats}`)}>
                {Array.from({ length: beats }, (_, i) => (
                  <span key={i} className={`h-6 min-w-6 flex-1 rounded-d border border-d-border ${beat === i ? (i === 0 ? 'bg-d-accent' : 'bg-d-ink') : 'bg-d-raised'}`} />
                ))}
              </div>
              <p className="text-xs text-d-muted">{tx('The beat indicator changes colour only; nothing flashes.', 'Penanda ketukan hanya berubah warna; tidak ada yang berkedip.')}</p>
              {!running
                ? <Btn variant="primary" size="lg" onClick={startMetro}><Play className="h-4 w-4" aria-hidden /> {tx('Start', 'Mulai')}</Btn>
                : <Btn variant="danger" size="lg" onClick={stopMetro}><Square className="h-4 w-4" aria-hidden /> {tx('Stop', 'Berhenti')}</Btn>}
            </Section>
          </div>
        ) : (
          <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6 lg:space-y-0">
            <Section title={tx('Settings', 'Pengaturan')}>
              <NumberSlider showLabel label={tx('Reference pitch A4 (Hz)', 'Nada acuan A4 (Hz)')} value={a4} onChange={setA4} min={415} max={466} step={1} unit="Hz" />
              <p className="text-xs text-d-muted">{tx('440 is standard; 415 to 466 supported.', '440 adalah standar; 415 sampai 466 didukung.')}</p>
              <Field id="mt-tune" label={tx('Instrument', 'Alat musik')}>
                <Select id="mt-tune" value={tuning} onChange={(e) => setTuning(e.target.value)}>{TUNINGS.map((t) => <option key={t.id} value={t.id}>{tx(t.en, t.id_)}</option>)}</Select>
              </Field>
              <div className="flex flex-wrap gap-2">
                {tun.notes.map((m) => <span key={m} className={`rounded-d border px-2 py-1 text-xs tabular-nums ${near?.midi === m ? 'border-d-accent bg-d-accent/15' : 'border-d-border'}`}>{noteLabel(m)} {midiToFreq(m, a4).toFixed(1)}</span>)}
              </div>
              {!tuneOn
                ? <Btn variant="primary" size="lg" onClick={startTuner}><Mic className="h-4 w-4" aria-hidden /> {tx('Start listening', 'Mulai mendengarkan')}</Btn>
                : <Btn variant="danger" size="lg" onClick={stopTuner}><Square className="h-4 w-4" aria-hidden /> {tx('Stop', 'Berhenti')}</Btn>}
              {tuneErr && <Notice tone="error">{tx(tuneErr.en, tuneErr.id)}</Notice>}
              <p className="text-xs text-d-muted">{tx('Audio is analysed on this device and never recorded or sent.', 'Audio dianalisis di perangkat ini dan tidak pernah direkam atau dikirim.')}</p>
            </Section>
            <Section title={tx('Reading', 'Pembacaan')}>
              <div aria-live="polite" className="text-center">
                <p className="text-6xl font-bold tabular-nums">{note ? `${note.name}${note.octave}` : '--'}</p>
                <p className="text-sm text-d-muted">{note ? `${note.freq.toFixed(2)} Hz · ${note.cents >= 0 ? '+' : ''}${note.cents.toFixed(0)} cents` : tuneOn ? tx('Play a single note.', 'Mainkan satu nada.') : tx('Press Start listening.', 'Tekan Mulai mendengarkan.')}</p>
              </div>
              <div className="relative h-10 rounded-d border border-d-border bg-d-raised" role="img" aria-label={note ? tx(`${needle.toFixed(0)} cents ${needle < -5 ? 'flat' : needle > 5 ? 'sharp' : 'in tune'}`, `${needle.toFixed(0)} sen ${needle < -5 ? 'rendah' : needle > 5 ? 'tinggi' : 'pas'}`) : tx('No note', 'Tidak ada nada')}>
                <span className="absolute inset-y-0 left-1/2 w-px bg-d-border" />
                <span className="absolute inset-y-1 left-[45%] w-[10%] rounded bg-d-accent/15" />
                {note && <span className={`absolute inset-y-0 w-1.5 -translate-x-1/2 rounded ${inTune ? 'bg-green-600' : 'bg-d-ink'}`} style={{ left: `${50 + needle}%` }} />}
              </div>
              <div className="flex justify-between text-xs text-d-muted"><span>{tx('Flat', 'Rendah')} -50</span><span>0</span><span>+50 {tx('Sharp', 'Tinggi')}</span></div>
              {note && <p className="text-center text-sm font-medium">{inTune ? tx('In tune', 'Pas') : note.cents < 0 ? tx('Too low: tighten', 'Terlalu rendah: kencangkan') : tx('Too high: loosen', 'Terlalu tinggi: kendurkan')}</p>}
              {near && <Stat label={tx('Nearest string', 'Senar terdekat')} value={noteLabel(near.midi)} note={`${near.cents >= 0 ? '+' : ''}${near.cents.toFixed(0)} cents`} />}
            </Section>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
