'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Circle, Pause, Play, Square } from 'lucide-react'
import { Scroll, Column, Section, Btn, Notice, Switch } from '@/components/domain'
import { useInlineText } from '@/lib/i18n/inline'
import { pickMimeType, formatElapsed } from '@/lib/media/recorder'
import { downloadBlob, formatBytes } from '@/lib/image/util'

type State = 'idle' | 'recording' | 'paused'

export default function ScreenRecorder() {
  const tx = useInlineText()
  const [mic, setMic] = useState(false)
  const [state, setState] = useState<State>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState<{ en: string; id: string } | null>(null)
  const [result, setResult] = useState<{ blob: Blob; url: string } | null>(null)
  const recRef = useRef<MediaRecorder | null>(null)
  const streamsRef = useRef<MediaStream[]>([])
  const ctxRef = useRef<AudioContext | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const startedRef = useRef(0) // ms of recorded time before the current run
  const runStartRef = useRef(0)
  const supported = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia && typeof MediaRecorder !== 'undefined'

  const cleanup = useCallback(() => {
    streamsRef.current.forEach((s) => s.getTracks().forEach((t) => t.stop()))
    streamsRef.current = []
    ctxRef.current?.close().catch(() => {})
    ctxRef.current = null
  }, [])

  useEffect(() => () => { if (recRef.current && recRef.current.state !== 'inactive') recRef.current.stop(); cleanup() }, [cleanup])
  useEffect(() => { const u = result?.url; return () => { if (u) URL.revokeObjectURL(u) } }, [result])

  useEffect(() => {
    if (state !== 'recording') return
    const id = setInterval(() => setElapsed((startedRef.current + Date.now() - runStartRef.current) / 1000), 250)
    return () => clearInterval(id)
  }, [state])

  const start = async () => {
    setError(null); setResult(null); setElapsed(0)
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
      streamsRef.current = [display]
      let stream = display
      if (mic) {
        try {
          const micStream = await navigator.mediaDevices.getUserMedia({ audio: true })
          streamsRef.current.push(micStream)
          const ctx = new AudioContext()
          ctxRef.current = ctx
          const dest = ctx.createMediaStreamDestination()
          ctx.createMediaStreamSource(micStream).connect(dest)
          if (display.getAudioTracks().length) ctx.createMediaStreamSource(new MediaStream(display.getAudioTracks())).connect(dest)
          stream = new MediaStream([...display.getVideoTracks(), ...dest.stream.getAudioTracks()])
        } catch {
          setError({ en: 'Microphone was blocked, so recording continues without it.', id: 'Mikrofon diblokir, jadi rekaman berjalan tanpa mikrofon.' })
        }
      }
      const mimeType = pickMimeType((t) => MediaRecorder.isTypeSupported(t))
      const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      chunksRef.current = []
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data) }
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'video/webm' })
        setResult({ blob, url: URL.createObjectURL(blob) })
        setState('idle'); cleanup()
      }
      // User ends sharing from the browser bar.
      display.getVideoTracks()[0]?.addEventListener('ended', () => { if (rec.state !== 'inactive') rec.stop() })
      recRef.current = rec
      startedRef.current = 0; runStartRef.current = Date.now()
      rec.start(1000)
      setState('recording')
    } catch (e) {
      cleanup()
      const denied = e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError')
      setError(denied
        ? { en: 'Permission denied or the picker was cancelled. Click Start and choose a screen, window or tab.', id: 'Izin ditolak atau pemilih dibatalkan. Klik Mulai lalu pilih layar, jendela, atau tab.' }
        : { en: 'Could not start recording: ' + String(e), id: 'Gagal memulai rekaman: ' + String(e) })
    }
  }
  const pause = () => { const r = recRef.current; if (r?.state === 'recording') { r.pause(); startedRef.current += Date.now() - runStartRef.current; setElapsed(startedRef.current / 1000); setState('paused') } }
  const resume = () => { const r = recRef.current; if (r?.state === 'paused') { r.resume(); runStartRef.current = Date.now(); setState('recording') } }
  const stop = () => { const r = recRef.current; if (r && r.state !== 'inactive') r.stop() }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-muted-foreground">
          {tx('Records your screen, a window or a browser tab to a WebM file, optionally with your microphone. It does not edit video or record in MP4.', 'Merekam layar, jendela, atau tab browser ke file WebM, bisa ditambah mikrofon. Tidak menyunting video dan tidak merekam ke MP4.')}
        </p>
        {!supported && (
          <Notice tone="error">{tx('Screen capture is not available in this browser. Most phones cannot record the screen from a web page; use a desktop Chrome, Edge or Firefox.', 'Perekaman layar tidak tersedia di browser ini. Kebanyakan ponsel tidak bisa merekam layar dari halaman web; pakai Chrome, Edge, atau Firefox di komputer.')}</Notice>
        )}
        <Section title={tx('Record', 'Rekam')}>
          <Switch checked={mic} onChange={setMic} label={tx('Also record my microphone', 'Rekam juga mikrofon saya')} />
          <p className="text-xs text-muted-foreground">{tx('Tab or system audio is only captured when the browser offers a "share audio" tick in its picker.', 'Audio tab atau sistem hanya terekam jika browser menyediakan opsi "bagikan audio" di pemilihnya.')}</p>
          <div className="flex flex-wrap items-center gap-2">
            {state === 'idle' && <Btn variant="primary" onClick={start} disabled={!supported}><Circle className="h-4 w-4" aria-hidden /> {tx('Start', 'Mulai')}</Btn>}
            {state === 'recording' && <Btn onClick={pause}><Pause className="h-4 w-4" aria-hidden /> {tx('Pause', 'Jeda')}</Btn>}
            {state === 'paused' && <Btn onClick={resume}><Play className="h-4 w-4" aria-hidden /> {tx('Resume', 'Lanjut')}</Btn>}
            {state !== 'idle' && <Btn variant="danger" onClick={stop}><Square className="h-4 w-4" aria-hidden /> {tx('Stop', 'Berhenti')}</Btn>}
            <span className="font-mono text-lg tabular-nums" role="timer" aria-label={tx('Elapsed time', 'Waktu berjalan')}>{formatElapsed(elapsed)}</span>
            {state !== 'idle' && <span className="text-xs text-muted-foreground" aria-live="polite">{state === 'paused' ? tx('Paused', 'Dijeda') : tx('Recording', 'Merekam')}</span>}
          </div>
        </Section>
        {error && <Notice tone="error">{tx(error.en, error.id)}</Notice>}
        {result && (
          <Section title={tx('Recording', 'Rekaman')}>
            <video src={result.url} controls className="w-full rounded-d bg-black" />
            <p className="text-sm">{formatBytes(result.blob.size)} · {formatElapsed(elapsed)}</p>
            <Btn variant="primary" onClick={() => downloadBlob(result.blob, 'screen-recording.webm')}>{tx('Download WebM', 'Unduh WebM')}</Btn>
          </Section>
        )}
      </Column>
    </Scroll>
  )
}
