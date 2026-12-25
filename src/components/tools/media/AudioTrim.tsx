'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Play, Square } from 'lucide-react'
import { Scroll, Column, Section, Btn, Notice, Field, TextInput } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { useInlineText } from '@/lib/i18n/inline'
import { computePeaks, cutWithFade } from '@/lib/media/peaks'
import { encodeWav } from '@/lib/media/wav'
import { baseName, downloadBlob, formatBytes } from '@/lib/image/util'

const MAX_WARN = 500 * 1024 * 1024
const MAX_REFUSE = 2 * 1024 * 1024 * 1024
const COLS = 1000
const H = 120
const r2 = (n: number) => Math.round(n * 100) / 100

export default function AudioTrim() {
  const tx = useInlineText()
  const [file, setFile] = useState<File | null>(null)
  const [buf, setBuf] = useState<AudioBuffer | null>(null)
  const [error, setError] = useState<{ en: string; id: string } | null>(null)
  const [start, setStart] = useState(0)
  const [end, setEnd] = useState(0)
  const [fadeIn, setFadeIn] = useState(0)
  const [fadeOut, setFadeOut] = useState(0)
  const [playing, setPlaying] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const ctxRef = useRef<AudioContext | null>(null)
  const srcRef = useRef<AudioBufferSourceNode | null>(null)
  const dragRef = useRef<'start' | 'end' | null>(null)
  const dur = buf?.duration ?? 0

  const peaks = useMemo(() => (buf ? computePeaks(buf.getChannelData(0), COLS) : null), [buf])

  const stopPlay = useCallback(() => { try { srcRef.current?.stop() } catch { /* already stopped */ } srcRef.current = null; setPlaying(false) }, [])
  useEffect(() => () => { try { srcRef.current?.stop() } catch { /* ignore */ } ctxRef.current?.close().catch(() => {}) }, [])

  useEffect(() => {
    const c = canvasRef.current
    if (!c || !peaks) return
    const g = c.getContext('2d')
    if (!g) return
    g.clearRect(0, 0, c.width, c.height)
    g.fillStyle = getComputedStyle(c).color || '#888'
    const mid = c.height / 2
    for (let i = 0; i < COLS; i++) {
      const y1 = mid - peaks.max[i] * mid, y2 = mid - peaks.min[i] * mid
      g.fillRect(i, y1, 1, Math.max(1, y2 - y1))
    }
  }, [peaks])

  const load = async (f: File | undefined) => {
    stopPlay(); setBuf(null); setError(null); setFile(f ?? null)
    if (!f) return
    if (f.size > MAX_REFUSE) { setError({ en: 'This file is over 2 GB. It is too big to decode in the browser.', id: 'File ini lebih dari 2 GB. Terlalu besar untuk didekode di browser.' }); return }
    try {
      const ctx = new AudioContext()
      const b = await ctx.decodeAudioData(await f.arrayBuffer())
      await ctx.close()
      setBuf(b); setStart(0); setEnd(r2(b.duration))
    } catch {
      setError({ en: 'Could not read this audio. Try MP3, WAV, OGG, M4A or FLAC.', id: 'Audio tidak bisa dibaca. Coba MP3, WAV, OGG, M4A, atau FLAC.' })
    }
  }

  const clampStart = (v: number) => setStart(r2(Math.max(0, Math.min(v, end - 0.01))))
  const clampEnd = (v: number) => setEnd(r2(Math.min(dur, Math.max(v, start + 0.01))))
  const timeAt = (e: React.PointerEvent) => {
    const r = boxRef.current!.getBoundingClientRect()
    return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * dur
  }
  const onDown = (e: React.PointerEvent) => {
    if (!dur) return
    const t = timeAt(e)
    dragRef.current = Math.abs(t - start) <= Math.abs(t - end) ? 'start' : 'end'
    e.currentTarget.setPointerCapture(e.pointerId)
    onMove(e)
  }
  const onMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return
    const t = timeAt(e)
    if (dragRef.current === 'start') clampStart(t); else clampEnd(t)
  }
  const nudge = (which: 'start' | 'end') => (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 1 : 0.1
    const d = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -step : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? step : 0
    if (!d) return
    e.preventDefault()
    if (which === 'start') clampStart(start + d); else clampEnd(end + d)
  }

  const cut = () => {
    if (!buf) return null
    return cutWithFade(Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i)), buf.sampleRate, start, end, fadeIn, fadeOut)
  }

  const preview = () => {
    if (playing) { stopPlay(); return }
    const parts = cut()
    if (!buf || !parts) return
    const ctx = ctxRef.current ?? (ctxRef.current = new AudioContext())
    void ctx.resume()
    const out = ctx.createBuffer(parts.length, Math.max(1, parts[0].length), buf.sampleRate)
    parts.forEach((p, i) => out.copyToChannel(p as Float32Array<ArrayBuffer>, i))
    const s = ctx.createBufferSource()
    s.buffer = out; s.connect(ctx.destination)
    s.onended = () => { if (srcRef.current === s) { srcRef.current = null; setPlaying(false) } }
    srcRef.current = s; s.start(); setPlaying(true)
  }

  const exportWav = () => {
    const parts = cut()
    if (!buf || !parts || !file) return
    downloadBlob(new Blob([encodeWav(parts, buf.sampleRate) as BlobPart], { type: 'audio/wav' }), `${baseName(file.name)}-cut.wav`)
  }

  const len = Math.max(0, end - start)
  const pct = (t: number) => (dur ? `${(t / dur) * 100}%` : '0%')
  const handle = 'absolute top-0 h-full w-3 -translate-x-1/2 cursor-ew-resize rounded-sm bg-d-accent focus-visible:outline-2 focus-visible:outline-d-ink'

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-muted-foreground">
          {tx('Cuts a part out of an audio file, with optional fades, and saves it as WAV. It does not export MP3 or edit in several tracks.', 'Memotong bagian dari file audio, dengan fade opsional, lalu menyimpan sebagai WAV. Tidak mengekspor MP3 dan tidak menyunting banyak trek.')}
        </p>
        <FilePicker accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac" onFiles={(fs) => load(fs[0])} label={tx('Choose an audio file', 'Pilih file audio')} hint={tx('Drop, click or paste. Stays on your device.', 'Seret, klik, atau tempel. Tetap di perangkat Anda.')} />
        {file && file.size > MAX_WARN && file.size <= MAX_REFUSE && (
          <Notice tone="info">{tx('Large file (over 500 MB). It is decoded in memory, so the tab may slow down or run out of memory.', 'File besar (lebih dari 500 MB). Didekode di memori, jadi tab bisa melambat atau kehabisan memori.')}</Notice>
        )}
        {error && <Notice tone="error">{tx(error.en, error.id)}</Notice>}
        {buf && file && (
          <>
            <Section title={tx('Waveform', 'Gelombang')}>
              <p className="text-sm">{file.name} <span className="text-muted-foreground">({formatBytes(file.size)}, {r2(dur)} s, {buf.sampleRate} Hz, {buf.numberOfChannels} ch)</span></p>
              <div
                ref={boxRef}
                className="relative h-[120px] w-full touch-none select-none rounded-d border border-d-border bg-d-raised text-d-muted"
                onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => { dragRef.current = null }} onPointerCancel={() => { dragRef.current = null }}
              >
                <canvas ref={canvasRef} width={COLS} height={H} className="h-full w-full" role="img" aria-label={tx('Audio waveform', 'Gelombang audio')} />
                <div className="pointer-events-none absolute inset-y-0 bg-d-accent/20" style={{ left: pct(start), width: pct(len) }} />
                <div role="slider" tabIndex={0} aria-label={tx('Start handle', 'Gagang awal')} aria-valuemin={0} aria-valuemax={r2(dur)} aria-valuenow={start} aria-valuetext={`${start} s`} className={handle} style={{ left: pct(start) }} onKeyDown={nudge('start')} />
                <div role="slider" tabIndex={0} aria-label={tx('End handle', 'Gagang akhir')} aria-valuemin={0} aria-valuemax={r2(dur)} aria-valuenow={end} aria-valuetext={`${end} s`} className={handle} style={{ left: pct(end) }} onKeyDown={nudge('end')} />
              </div>
              <p className="text-xs text-muted-foreground">{tx('Drag on the waveform, or focus a handle and use the arrow keys (0.1 s, hold Shift for 1 s).', 'Seret pada gelombang, atau fokus ke gagang dan pakai tombol panah (0,1 detik, tahan Shift untuk 1 detik).')}</p>
            </Section>
            <Section title={tx('Selection', 'Pilihan')}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="at-start" label={tx('Start (seconds)', 'Mulai (detik)')}>
                  <TextInput id="at-start" type="number" inputMode="decimal" min={0} step={0.01} value={start} onChange={(e) => clampStart(Number(e.target.value) || 0)} />
                </Field>
                <Field id="at-end" label={tx('End (seconds)', 'Selesai (detik)')}>
                  <TextInput id="at-end" type="number" inputMode="decimal" min={0} step={0.01} value={end} onChange={(e) => clampEnd(Number(e.target.value) || 0)} />
                </Field>
              </div>
              <p className="text-sm">{tx('Length', 'Panjang')}: {r2(len)} s</p>
              <NumberSlider showLabel label={tx('Fade in', 'Fade in')} value={fadeIn} onChange={setFadeIn} min={0} max={Math.max(0.1, Math.min(10, r2(len / 2)))} step={0.1} unit="s" />
              <NumberSlider showLabel label={tx('Fade out', 'Fade out')} value={fadeOut} onChange={setFadeOut} min={0} max={Math.max(0.1, Math.min(10, r2(len / 2)))} step={0.1} unit="s" />
              <div className="flex flex-wrap gap-2">
                <Btn onClick={preview}>{playing ? <><Square className="h-4 w-4" aria-hidden /> {tx('Stop', 'Berhenti')}</> : <><Play className="h-4 w-4" aria-hidden /> {tx('Preview selection', 'Putar pilihan')}</>}</Btn>
                <Btn variant="primary" onClick={exportWav} disabled={len <= 0}>{tx('Download WAV', 'Unduh WAV')}</Btn>
              </div>
            </Section>
          </>
        )}
      </Column>
    </Scroll>
  )
}
