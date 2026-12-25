'use client'

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Play, Pause, Square, SkipBack, SkipForward } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextArea, Select, Btn, IconBtn, Notice, Section, Chip } from '@/components/domain/kit'
import { splitForSpeech } from '@/lib/text/tts-split.ts'

const EN = 'Reading text aloud helps you catch awkward sentences. Paste an article, an email draft or study notes, press play, and follow the highlighted sentence. You can change the voice, speed and pitch at any time.'
const ID = 'Membaca teks dengan suara membantu menemukan kalimat yang janggal. Tempel artikel, draf surel, atau catatan belajar, tekan putar, lalu ikuti kalimat yang disorot. Suara, kecepatan, dan nada bisa diubah kapan saja.'

// getVoices() returns a fresh array each call, so keep one cached snapshot for useSyncExternalStore
let cache: SpeechSynthesisVoice[] = []
const NONE: SpeechSynthesisVoice[] = []
function voicesNow(): SpeechSynthesisVoice[] {
  const v = window.speechSynthesis.getVoices()
  if (v.length !== cache.length || v.some((x, i) => x.voiceURI !== cache[i].voiceURI)) cache = v
  return cache
}
function subVoices(cb: () => void) {
  if (!('speechSynthesis' in window)) return () => {}
  window.speechSynthesis.addEventListener('voiceschanged', cb)
  return () => window.speechSynthesis.removeEventListener('voiceschanged', cb)
}
const noop = () => () => {}

type Status = 'idle' | 'playing' | 'paused'
const clamp = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && v >= lo && v <= hi ? v : d)

function Slider({ id, label, value, min, max, step, onChange }: { id: string; label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <Field id={id} label={`${label}: ${value.toFixed(2)}`}>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-11 w-full cursor-pointer accent-[var(--d-accent)]" />
    </Field>
  )
}

export default function TtsReader({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const supported = useSyncExternalStore(noop, () => 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined', () => false)
  const voices = useSyncExternalStore(subVoices, () => ('speechSynthesis' in window ? voicesNow() : NONE), () => NONE)
  const [text, setText] = useState(EN)
  const [rate, setRate] = useState(clamp(initialState?.rate, 0.5, 2, 1))
  const [pitch, setPitch] = useState(clamp(initialState?.pitch, 0, 2, 1))
  const [volume, setVolume] = useState(clamp(initialState?.volume, 0, 1, 1))
  const [lang, setLang] = useState(typeof initialState?.lang === 'string' ? initialState.lang : 'all')
  const [voiceURI, setVoiceURI] = useState(typeof initialState?.voiceURI === 'string' ? initialState.voiceURI : '')
  const [status, setStatus] = useState<Status>('idle')
  const [index, setIndex] = useState(0)
  const [word, setWord] = useState<[number, number] | null>(null)
  const [err, setErr] = useState('')
  const run = useRef(0)

  const pieces = useMemo(() => splitForSpeech(text), [text])
  const langs = useMemo(() => [...new Set(voices.map((v) => v.lang.split(/[-_]/)[0].toLowerCase()))].sort(), [voices])
  const shown = useMemo(() => voices.filter((v) => lang === 'all' || v.lang.toLowerCase().startsWith(lang)), [voices, lang])
  const voice = shown.find((v) => v.voiceURI === voiceURI) ?? shown[0]
  const cfg = useRef({ pieces, voice, rate, pitch, volume })
  useEffect(() => { cfg.current = { pieces, voice, rate, pitch, volume } }, [pieces, voice, rate, pitch, volume])
  useEffect(() => { onOutput({ rate, pitch, volume, lang, voiceURI }, {}) }, [rate, pitch, volume, lang, voiceURI, onOutput])
  useEffect(() => () => { run.current++; if ('speechSynthesis' in window) window.speechSynthesis.cancel() }, [])
  useEffect(() => { document.getElementById(`tts-s-${index}`)?.scrollIntoView({ block: 'nearest' }) }, [index])

  function speak(i: number) {
    const synth = window.speechSynthesis
    const my = ++run.current
    synth.cancel()
    const c = cfg.current
    if (i >= c.pieces.length || i < 0) { setStatus('idle'); setIndex(0); setWord(null); return }
    const u = new SpeechSynthesisUtterance(c.pieces[i].text)
    if (c.voice) { u.voice = c.voice; u.lang = c.voice.lang }
    u.rate = c.rate; u.pitch = c.pitch; u.volume = c.volume
    u.onboundary = (e) => { if (run.current === my && e.name !== 'sentence') setWord([e.charIndex, e.charLength || 0]) }
    u.onend = () => { if (run.current === my) { setWord(null); speak(i + 1) } }
    u.onerror = (e) => {
      if (run.current !== my || e.error === 'canceled' || e.error === 'interrupted') return
      setErr(tx(`Speech stopped: ${e.error}. Try another voice.`, `Suara berhenti: ${e.error}. Coba suara lain.`))
      setStatus('idle')
    }
    setErr(''); setIndex(i); setWord(null); setStatus('playing')
    synth.speak(u)
  }
  function stop() { run.current++; window.speechSynthesis.cancel(); setStatus('idle'); setIndex(0); setWord(null) }
  function toggle() {
    const synth = window.speechSynthesis
    if (status === 'playing') { synth.pause(); setStatus('paused') } else if (status === 'paused') { synth.resume(); setStatus('playing') } else speak(0)
  }
  const edit = (t: string) => { if (status !== 'idle') stop(); setText(t) }
  const step = (d: number) => speak(Math.min(Math.max(index + d, 0), pieces.length - 1))

  if (!supported) {
    return (
      <Scroll><Column width="lg">
        <Notice tone="error">{tx('This browser has no speech synthesis (Web Speech API). Try a current Chrome, Edge, Safari or Firefox.', 'Peramban ini tidak punya sintesis suara (Web Speech API). Coba Chrome, Edge, Safari, atau Firefox versi terbaru.')}</Notice>
      </Column></Scroll>
    )
  }
  const remote = voice && voice.localService === false

  return (
    <Scroll>
      <Column width="xl">
        <header className="space-y-1">
          <p className="text-sm text-d-ink">{tx('Reads your text aloud with the voices built into your browser, one sentence at a time.', 'Membacakan teks Anda dengan suara bawaan peramban, satu kalimat demi satu kalimat.')}</p>
          <p className="text-xs text-d-muted">{tx('It cannot save audio: the Web Speech API only plays sound, it gives no audio file.', 'Tidak bisa menyimpan audio: Web Speech API hanya memutar suara, tanpa berkas audio.')}</p>
        </header>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-d-muted">{tx('Try an example', 'Coba contoh')}</span>
              <Chip on={text === EN} onClick={() => edit(EN)}>English</Chip>
              <Chip on={text === ID} onClick={() => edit(ID)}>Indonesia</Chip>
            </div>
            <Field id="tts-in" label={tx('Text to read', 'Teks yang dibaca')}>
              <TextArea id="tts-in" rows={10} value={text} onChange={(e) => edit(e.target.value)} />
            </Field>
            <Section title={tx('Voice', 'Suara')}>
              {voices.length === 0 && <Notice tone="info">{tx('No voices reported yet. Some browsers load them late; if the list stays empty, install a system voice.', 'Belum ada suara terdeteksi. Sebagian peramban memuatnya terlambat; jika daftar tetap kosong, pasang suara di sistem.')}</Notice>}
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="tts-lang" label={tx('Language', 'Bahasa')}>
                  <Select id="tts-lang" value={lang} onChange={(e) => setLang(e.target.value)}>
                    <option value="all">{tx('All languages', 'Semua bahasa')}</option>
                    {langs.map((l) => <option key={l} value={l}>{l}</option>)}
                  </Select>
                </Field>
                <Field id="tts-voice" label={tx('Voice', 'Suara')}>
                  <Select id="tts-voice" value={voice?.voiceURI ?? ''} onChange={(e) => setVoiceURI(e.target.value)} disabled={!shown.length}>
                    {shown.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang}, {v.localService ? tx('local', 'lokal') : tx('remote', 'jarak jauh')})</option>)}
                  </Select>
                </Field>
              </div>
              {remote && <Notice tone="info">{tx('This is a remote voice: your text may be sent to a speech service to be spoken. For private text pick a local voice, which also works offline.', 'Ini suara jarak jauh: teks Anda bisa dikirim ke layanan suara untuk dibacakan. Untuk teks pribadi pilih suara lokal, yang juga jalan tanpa internet.')}</Notice>}
              <div className="grid gap-x-4 sm:grid-cols-3">
                <Slider id="tts-rate" label={tx('Speed', 'Kecepatan')} value={rate} min={0.5} max={2} step={0.05} onChange={setRate} />
                <Slider id="tts-pitch" label={tx('Pitch', 'Nada')} value={pitch} min={0} max={2} step={0.05} onChange={setPitch} />
                <Slider id="tts-vol" label={tx('Volume', 'Volume')} value={volume} min={0} max={1} step={0.05} onChange={setVolume} />
              </div>
              <p className="text-xs text-d-muted">{tx('Speed, pitch and volume apply from the next sentence.', 'Kecepatan, nada, dan volume berlaku mulai kalimat berikutnya.')}</p>
            </Section>
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <IconBtn label={tx('Previous sentence', 'Kalimat sebelumnya')} onClick={() => step(-1)} disabled={status === 'idle' || index === 0} className="h-11 w-11"><SkipBack className="h-4 w-4" aria-hidden /></IconBtn>
              <Btn variant="primary" size="lg" onClick={toggle} disabled={!pieces.length}>
                {status === 'playing' ? <><Pause className="h-4 w-4" aria-hidden />{tx('Pause', 'Jeda')}</> : <><Play className="h-4 w-4" aria-hidden />{status === 'paused' ? tx('Resume', 'Lanjut') : tx('Play', 'Putar')}</>}
              </Btn>
              <IconBtn label={tx('Next sentence', 'Kalimat berikutnya')} onClick={() => step(1)} disabled={status === 'idle' || index >= pieces.length - 1} className="h-11 w-11"><SkipForward className="h-4 w-4" aria-hidden /></IconBtn>
              <IconBtn label={tx('Stop', 'Berhenti')} onClick={stop} disabled={status === 'idle'} className="h-11 w-11"><Square className="h-4 w-4" aria-hidden /></IconBtn>
              <span className="ml-auto text-xs text-d-muted" aria-live="polite">{pieces.length ? tx(`Sentence ${Math.min(index + 1, pieces.length)} of ${pieces.length}`, `Kalimat ${Math.min(index + 1, pieces.length)} dari ${pieces.length}`) : ''}</span>
            </div>
            {err && <Notice tone="error">{err}</Notice>}
            <Section title={tx('Follow along', 'Ikuti bacaan')}>
              {pieces.length === 0
                ? <p className="text-sm text-d-muted">{tx('Nothing to read yet.', 'Belum ada yang dibaca.')}</p>
                : <ol className="max-h-[32rem] space-y-1 overflow-auto rounded-d border border-d-border bg-d-raised p-3 text-sm">
                  {pieces.map((p, i) => {
                    const cur = i === index && status !== 'idle'
                    return (
                      <li key={p.start}>
                        <button
                          id={`tts-s-${i}`}
                          type="button"
                          onClick={() => speak(i)}
                          aria-current={cur ? 'true' : undefined}
                          className={`min-h-11 w-full cursor-pointer rounded-d px-2 py-1 text-left leading-relaxed focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-d-accent ${cur ? 'bg-d-accent/15 ring-1 ring-d-accent' : 'hover:bg-d-border/40'}`}
                        >
                          {cur && word && word[1] > 0
                            ? <>{p.text.slice(0, word[0])}<mark className="rounded-sm bg-amber-400/50 text-inherit">{p.text.slice(word[0], word[0] + word[1])}</mark>{p.text.slice(word[0] + word[1])}</>
                            : p.text}
                        </button>
                      </li>
                    )
                  })}
                </ol>}
              <p className="text-xs text-d-muted">{tx('Click a sentence to start from it. Word highlighting only appears in browsers that report word boundaries; otherwise the whole sentence is highlighted. Very long sentences are split so the browser does not cut speech off.', 'Klik kalimat untuk mulai dari situ. Sorotan kata hanya muncul di peramban yang melaporkan batas kata; jika tidak, seluruh kalimat disorot. Kalimat yang sangat panjang dipecah agar peramban tidak memotong suara.')}</p>
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
