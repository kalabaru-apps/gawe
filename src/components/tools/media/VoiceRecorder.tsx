'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Mic, Pause, Play, Square } from 'lucide-react'
import { Scroll, Column, Section, Btn, Notice } from '@/components/domain'
import { useInlineText } from '@/lib/i18n/inline'
import { pickMimeType, formatElapsed, VOICE_MIME_TYPES } from '@/lib/media/recorder'
import { encodeWav } from '@/lib/media/wav'
import { downloadBlob, formatBytes } from '@/lib/image/util'

type State = 'idle' | 'recording' | 'paused'

export default function VoiceRecorder() {
  const tx = useInlineText()
  const [state, setState] = useState<State>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState<{ en: string; id: string } | null>(null)
  const [result, setResult] = useState<{ blob: Blob; url: string } | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const recRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const ctxRef = useRef<AudioContext | null>(null)
  const rafRef = useRef(0)
  const chunksRef = useRef<Blob[]>([])
  const bankedRef = useRef(0)
  const runStartRef = useRef(0)
  const supported = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'

  const cleanup = useCallback(() => {
    cancelAnimationFrame(rafRef.current)
    streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null
    ctxRef.current?.close().catch(() => {}); ctxRef.current = null
  }, [])

  useEffect(() => () => { if (recRef.current && recRef.current.state !== 'inactive') recRef.current.stop(); cleanup() }, [cleanup])
  useEffect(() => { const u = result?.url; return () => { if (u) URL.revokeObjectURL(u) } }, [result])
  useEffect(() => {
    if (state !== 'recording') return
    const id = setInterval(() => setElapsed((bankedRef.current + Date.now() - runStartRef.current) / 1000), 250)
    return () => clearInterval(id)
  }, [state])

  const drawMeter = (analyser: AnalyserNode) => {
    const data = new Uint8Array(analyser.fftSize)
    const loop = () => {
      const c = canvasRef.current
      if (!c) return
      analyser.getByteTimeDomainData(data)
      let peak = 0
      for (const v of data) peak = Math.max(peak, Math.abs(v - 128) / 128)
      const g = c.getContext('2d')
      if (g) {
        const cs = getComputedStyle(c)
        g.clearRect(0, 0, c.width, c.height)
        g.fillStyle = cs.getPropertyValue('--color-d-border') || '#ccc'
        g.fillRect(0, 0, c.width, c.height)
        g.fillStyle = peak > 0.9 ? '#dc2626' : cs.getPropertyValue('--color-d-accent') || '#2563eb'
        g.fillRect(0, 0, c.width * Math.min(1, peak), c.height)
      }
      rafRef.current = requestAnimationFrame(loop)
    }
    loop()
  }

  const start = async () => {
    setError(null); setResult(null); setElapsed(0)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const ctx = new AudioContext(); ctxRef.current = ctx
      const analyser = ctx.createAnalyser(); analyser.fftSize = 1024
      ctx.createMediaStreamSource(stream).connect(analyser)
      const mimeType = pickMimeType((t) => MediaRecorder.isTypeSupported(t), VOICE_MIME_TYPES)
      const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      chunksRef.current = []
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data) }
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' })
        setResult({ blob, url: URL.createObjectURL(blob) })
        setState('idle'); cleanup()
      }
      recRef.current = rec
      bankedRef.current = 0; runStartRef.current = Date.now()
      rec.start(1000)
      setState('recording')
      drawMeter(analyser)
    } catch (e) {
      cleanup()
      const name = e instanceof DOMException ? e.name : ''
      setError(name === 'NotAllowedError' || name === 'SecurityError'
        ? { en: 'Microphone permission was denied. Allow it in the address bar, then try again.', id: 'Izin mikrofon ditolak. Izinkan di bilah alamat, lalu coba lagi.' }
        : name === 'NotFoundError'
          ? { en: 'No microphone found.', id: 'Mikrofon tidak ditemukan.' }
          : { en: 'Could not start recording: ' + String(e), id: 'Gagal memulai rekaman: ' + String(e) })
    }
  }
  const pause = () => { const r = recRef.current; if (r?.state === 'recording') { r.pause(); bankedRef.current += Date.now() - runStartRef.current; setElapsed(bankedRef.current / 1000); setState('paused') } }
  const resume = () => { const r = recRef.current; if (r?.state === 'paused') { r.resume(); runStartRef.current = Date.now(); setState('recording') } }
  const stop = () => { const r = recRef.current; if (r && r.state !== 'inactive') r.stop() }

  const downloadWav = async () => {
    if (!result) return
    setError(null)
    try {
      const ctx = new AudioContext()
      const buf = await ctx.decodeAudioData(await result.blob.arrayBuffer())
      await ctx.close()
      const chans = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i))
      downloadBlob(new Blob([encodeWav(chans, buf.sampleRate) as BlobPart], { type: 'audio/wav' }), 'voice-recording.wav')
    } catch {
      setError({ en: 'Could not convert this recording to WAV. Download the WebM instead.', id: 'Rekaman tidak bisa diubah ke WAV. Unduh WebM saja.' })
    }
  }

  const ext = result?.blob.type.includes('ogg') ? 'ogg' : result?.blob.type.includes('mp4') ? 'm4a' : 'webm'

  return (
    <Scroll>
      <Column width="md">
        <p className="text-sm text-muted-foreground">
          {tx('Records your microphone with a live level meter, then plays it back and saves it as WebM or WAV. It does not remove noise or edit (use Audio Trimmer to cut).', 'Merekam mikrofon dengan meter level langsung, lalu memutar ulang dan menyimpan sebagai WebM atau WAV. Tidak menghilangkan noise atau menyunting (pakai Pemotong Audio untuk memotong).')}
        </p>
        {!supported && <Notice tone="error">{tx('This browser cannot record audio. Try a current Chrome, Edge, Firefox or Safari over HTTPS.', 'Browser ini tidak bisa merekam audio. Coba Chrome, Edge, Firefox, atau Safari terbaru lewat HTTPS.')}</Notice>}
        <Section title={tx('Record', 'Rekam')}>
          <canvas ref={canvasRef} width={480} height={16} className="h-4 w-full rounded-d" role="img" aria-label={tx('Live input level', 'Level input langsung')} />
          <div className="flex flex-wrap items-center gap-2">
            {state === 'idle' && <Btn variant="primary" onClick={start} disabled={!supported}><Mic className="h-4 w-4" aria-hidden /> {tx('Start', 'Mulai')}</Btn>}
            {state === 'recording' && <Btn onClick={pause}><Pause className="h-4 w-4" aria-hidden /> {tx('Pause', 'Jeda')}</Btn>}
            {state === 'paused' && <Btn onClick={resume}><Play className="h-4 w-4" aria-hidden /> {tx('Resume', 'Lanjut')}</Btn>}
            {state !== 'idle' && <Btn variant="danger" onClick={stop}><Square className="h-4 w-4" aria-hidden /> {tx('Stop', 'Berhenti')}</Btn>}
            <span className="font-mono text-lg tabular-nums" role="timer" aria-label={tx('Elapsed time', 'Waktu berjalan')}>{formatElapsed(elapsed)}</span>
          </div>
        </Section>
        {error && <Notice tone="error">{tx(error.en, error.id)}</Notice>}
        {result && (
          <Section title={tx('Recording', 'Rekaman')}>
            <audio src={result.url} controls className="w-full" />
            <p className="text-sm">{formatBytes(result.blob.size)}</p>
            <div className="flex flex-wrap gap-2">
              <Btn variant="primary" onClick={() => downloadBlob(result.blob, `voice-recording.${ext}`)}>{tx('Download', 'Unduh')} {ext.toUpperCase()}</Btn>
              <Btn onClick={downloadWav}>{tx('Download WAV', 'Unduh WAV')}</Btn>
            </div>
          </Section>
        )}
      </Column>
    </Scroll>
  )
}
