'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Play, Pause, Maximize, Minimize } from 'lucide-react'
import { Scroll, Column, Section, Seg, Btn, Notice, Field, TextArea, Switch } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { useInlineText } from '@/lib/i18n/inline'
import { scrollSpeedPxPerSec, estimatedReadTime, countWords, wordsPerLine, formatDuration } from '@/lib/media/teleprompter'

const SAMPLE = `Welcome to the show. Today I want to talk about three simple ideas that will make your videos easier to watch.

First, look at the lens, not at the screen. It feels odd at first, but viewers feel the eye contact.

Second, keep your pace steady. A teleprompter helps, but you still need to breathe and pause between sentences.

Third, end with one clear action. Tell people exactly what to do next. Thank you for watching.`

export default function Teleprompter() {
  const tx = useInlineText()
  const [script, setScript] = useState(SAMPLE)
  const [wpm, setWpm] = useState(150)
  const [fontSize, setFontSize] = useState(40)
  const [spacing, setSpacing] = useState(1.5)
  const [mirror, setMirror] = useState(false)
  const [marker, setMarker] = useState(true)
  const [dark, setDark] = useState(true)
  const [running, setRunning] = useState(false)
  const [count, setCount] = useState(0)
  const [full, setFull] = useState(false)
  const [width, setWidth] = useState(600)
  const [reduced, setReduced] = useState(false)

  const wrap = useRef<HTMLDivElement>(null)
  const view = useRef<HTMLDivElement>(null)
  const pos = useRef(0)
  const speed = useRef(0)

  const words = countWords(script)
  const lineH = fontSize * spacing
  const px = scrollSpeedPxPerSec(wpm, wordsPerLine(width, fontSize), lineH)
  useEffect(() => { speed.current = px }, [px])

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const set = () => setReduced(mq.matches)
    set()
    mq.addEventListener('change', set)
    return () => mq.removeEventListener('change', set)
  }, [])

  useEffect(() => {
    const el = view.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === wrap.current)
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])

  // Delta-time scroll: speed is px per second, independent of frame rate.
  useEffect(() => {
    if (!running) return
    const el = view.current
    if (!el) return
    let raf = 0
    let last = performance.now()
    pos.current = el.scrollTop
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      if (Math.abs(el.scrollTop - pos.current) > 1.5) pos.current = el.scrollTop // user scrolled by hand
      pos.current += speed.current * dt
      el.scrollTop = pos.current
      if (el.scrollTop >= el.scrollHeight - el.clientHeight - 1 && pos.current > 0) { setRunning(false); return }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [running])

  useEffect(() => {
    if (count <= 0) return
    const t = setTimeout(() => { if (count === 1) setRunning(true); setCount(count - 1) }, 1000)
    return () => clearTimeout(t)
  }, [count])

  const toggle = useCallback(() => {
    if (running) setRunning(false)
    else setCount((c) => (c > 0 ? 0 : 3))
  }, [running])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return
      if (e.code === 'Space') { e.preventDefault(); toggle() }
      else if (e.code === 'ArrowUp') { e.preventDefault(); setWpm((w) => Math.min(220, w + 5)) }
      else if (e.code === 'ArrowDown') { e.preventDefault(); setWpm((w) => Math.max(80, w - 5)) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggle])

  const restart = () => { setCount(0); setRunning(false); pos.current = 0; if (view.current) view.current.scrollTop = 0 }
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void wrap.current?.requestFullscreen?.()
  }
  const canFull = typeof document !== 'undefined' && !!document.documentElement.requestFullscreen

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Scrolls your script at a steady reading pace. It does not record video or listen to your voice, so the speed is fixed, not voice-following.', 'Menggulir naskah Anda dengan kecepatan baca yang stabil. Tidak merekam video atau mendengar suara Anda, jadi kecepatannya tetap, tidak mengikuti suara.')}
        </p>
        {reduced && <Notice>{tx('Reduced motion is on, so scrolling never starts by itself. Press Start or scroll by hand.', 'Gerak dikurangi aktif, jadi gulir tidak mulai otomatis. Tekan Mulai atau gulir manual.')}</Notice>}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
          <div className="flex flex-col gap-4">
            <Field id="tp-script" label={tx('Script', 'Naskah')} hint={tx(`${words} words, about ${formatDuration(estimatedReadTime(words, wpm))} at ${wpm} wpm`, `${words} kata, sekitar ${formatDuration(estimatedReadTime(words, wpm))} pada ${wpm} kpm`)}>
              <TextArea id="tp-script" rows={8} value={script} onChange={(e) => setScript(e.target.value)} />
            </Field>
            <Section title={tx('Settings', 'Pengaturan')}>
              <NumberSlider showLabel label={tx('Speed (words per minute)', 'Kecepatan (kata per menit)')} value={wpm} onChange={setWpm} min={80} max={220} step={5} />
              <p className="text-xs text-d-muted">{tx(`Scroll rate about ${px.toFixed(1)} px per second. Arrow up and down change speed.`, `Laju gulir sekitar ${px.toFixed(1)} px per detik. Panah atas dan bawah mengubah kecepatan.`)}</p>
              <NumberSlider showLabel label={tx('Font size', 'Ukuran huruf')} value={fontSize} onChange={setFontSize} min={20} max={96} unit="px" />
              <NumberSlider showLabel label={tx('Line spacing', 'Jarak baris')} value={spacing} onChange={setSpacing} min={1} max={2.4} step={0.1} />
              <Switch checked={mirror} onChange={setMirror} label={tx('Mirror horizontally (glass rigs)', 'Cermin horizontal (rig kaca)')} />
              <Switch checked={marker} onChange={setMarker} label={tx('Reading line marker', 'Penanda baris baca')} />
              <Seg label={tx('Theme', 'Tema')} value={dark ? 'dark' : 'light'} onChange={(v) => setDark(v === 'dark')} options={[{ value: 'dark', label: tx('Dark', 'Gelap') }, { value: 'light', label: tx('Light', 'Terang') }]} />
            </Section>
          </div>

          <div ref={wrap} className={`relative flex flex-col ${dark ? 'bg-black text-white' : 'bg-white text-black'} ${full ? 'h-screen' : 'h-[70vh] min-h-80 rounded-d border border-d-border'}`}>
            <div ref={view} tabIndex={0} aria-label={tx('Prompter text', 'Teks prompter')} className="relative min-h-0 flex-1 overflow-y-auto px-6">
              <div style={{ fontSize, lineHeight: spacing, transform: mirror ? 'scaleX(-1)' : undefined }} className="whitespace-pre-wrap py-[35vh] font-semibold">{script}</div>
            </div>
            {marker && <div aria-hidden className="pointer-events-none absolute inset-x-0 top-[35%] border-t-2 border-red-500/80" />}
            {count > 0 && !running && <div role="status" className="pointer-events-none absolute inset-0 flex items-center justify-center text-9xl font-bold opacity-80">{count}</div>}
            <div className={`flex flex-wrap items-center gap-2 p-2 ${dark ? 'bg-white/10' : 'bg-black/10'}`}>
              <Btn variant="primary" onClick={toggle}>
                {running ? <><Pause className="h-4 w-4" aria-hidden />{tx('Pause', 'Jeda')}</> : <><Play className="h-4 w-4" aria-hidden />{tx('Start', 'Mulai')}</>}
              </Btn>
              <Btn onClick={restart}>{tx('Restart', 'Ulang')}</Btn>
              {canFull && <Btn onClick={toggleFull}>{full ? <Minimize className="h-4 w-4" aria-hidden /> : <Maximize className="h-4 w-4" aria-hidden />}{full ? tx('Exit fullscreen', 'Keluar layar penuh') : tx('Fullscreen', 'Layar penuh')}</Btn>}
              <span className="ml-auto text-xs opacity-70">{tx('Space = start/pause', 'Spasi = mulai/jeda')}</span>
            </div>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
