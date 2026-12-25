'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, Circle, Pause, Play, Square, Video } from 'lucide-react'
import { Scroll, Column, Section, Seg, Btn, Notice, Field, Select, Switch } from '@/components/domain'
import { useInlineText } from '@/lib/i18n/inline'
import { WEBCAM_MIME_TYPES, MIC_MIME_TYPES, RESOLUTIONS, supportedMimes, mimeLabel, extForMime, webcamFilename, formatTimer, buildConstraints, explainMediaError } from '@/lib/media/webcam'
import { downloadBlob, formatBytes } from '@/lib/image/util'

type Mode = 'camera' | 'mic'
type Rec = 'idle' | 'counting' | 'recording' | 'paused'
type Msg = { en: string; id: string }

export default function WebcamRecorder() {
  const tx = useInlineText()
  const [mode, setMode] = useState<Mode>('camera')
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [videos, setVideos] = useState<MediaDeviceInfo[]>([])
  const [mics, setMics] = useState<MediaDeviceInfo[]>([])
  const [videoId, setVideoId] = useState('')
  const [audioId, setAudioId] = useState('')
  const [res, setRes] = useState('720')
  const [withAudio, setWithAudio] = useState(true)
  const [mirror, setMirror] = useState(true)
  const [mime, setMime] = useState('')
  const [delay, setDelay] = useState('0')
  const [rec, setRec] = useState<Rec>('idle')
  const [count, setCount] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState<Msg | null>(null)
  const [result, setResult] = useState<{ blob: Blob; url: string; name: string; video: boolean } | null>(null)
  const [snap, setSnap] = useState<{ url: string; name: string } | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const meterRef = useRef<HTMLDivElement>(null)
  const recRef = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const banked = useRef(0)
  const runStart = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const supported = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'
  const mimes = supported ? supportedMimes((t) => MediaRecorder.isTypeSupported(t), mode === 'camera' ? WEBCAM_MIME_TYPES : MIC_MIME_TYPES) : []
  const activeMime = mimes.includes(mime) ? mime : (mimes[0] ?? '')

  const stopTracks = useCallback((s: MediaStream | null) => s?.getTracks().forEach((t) => t.stop()), [])
  const streamRef = useRef<MediaStream | null>(null)
  useEffect(() => { streamRef.current = stream }, [stream])
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
    if (recRef.current && recRef.current.state !== 'inactive') { recRef.current.onstop = null; recRef.current.stop() }
    stopTracks(streamRef.current)
  }, [stopTracks])
  useEffect(() => { const u = result?.url; return () => { if (u) URL.revokeObjectURL(u) } }, [result])
  useEffect(() => { const u = snap?.url; return () => { if (u) URL.revokeObjectURL(u) } }, [snap])
  useEffect(() => { if (videoRef.current) videoRef.current.srcObject = stream }, [stream, result])

  // Elapsed clock
  useEffect(() => {
    if (rec !== 'recording') return
    const id = setInterval(() => setElapsed((banked.current + Date.now() - runStart.current) / 1000), 250)
    return () => clearInterval(id)
  }, [rec])

  // Mic level meter
  useEffect(() => {
    if (!stream || !stream.getAudioTracks().length) return
    const ctx = new AudioContext()
    const an = ctx.createAnalyser()
    an.fftSize = 1024
    ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(an)
    const data = new Float32Array(an.fftSize)
    let raf = 0
    const tick = () => {
      an.getFloatTimeDomainData(data)
      let s = 0
      for (let i = 0; i < data.length; i++) s += data[i] * data[i]
      const db = 20 * Math.log10(Math.sqrt(s / data.length) || 1e-6)
      if (meterRef.current) meterRef.current.style.width = `${Math.max(0, Math.min(100, ((db + 60) / 60) * 100))}%`
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); ctx.close().catch(() => {}) }
  }, [stream])

  const refreshDevices = async () => {
    try {
      const all = await navigator.mediaDevices.enumerateDevices()
      setVideos(all.filter((d) => d.kind === 'videoinput'))
      setMics(all.filter((d) => d.kind === 'audioinput'))
    } catch { /* labels stay generic */ }
  }

  const startDevice = async () => {
    setError(null); setResult(null)
    stopTracks(stream); setStream(null)
    const r = RESOLUTIONS.find((x) => x.id === res) ?? RESOLUTIONS[1]
    try {
      const s = await navigator.mediaDevices.getUserMedia(buildConstraints({ video: mode === 'camera', audio: mode === 'mic' || withAudio, videoId, audioId, width: r.w, height: r.h }))
      setStream(s)
      await refreshDevices()
    } catch (e) {
      setError(explainMediaError(e instanceof DOMException ? e.name : ''))
    }
  }
  const stopDevice = () => {
    if (recRef.current && recRef.current.state !== 'inactive') recRef.current.stop()
    stopTracks(stream); setStream(null); setRec('idle')
  }

  const takeSnapshot = () => {
    const v = videoRef.current
    if (!v || !v.videoWidth) return
    const c = document.createElement('canvas')
    c.width = v.videoWidth; c.height = v.videoHeight
    const g = c.getContext('2d')
    if (!g) return
    if (mirror) { g.translate(c.width, 0); g.scale(-1, 1) }
    g.drawImage(v, 0, 0)
    c.toBlob((b) => { if (b) setSnap({ url: URL.createObjectURL(b), name: webcamFilename('snapshot', new Date(), 'png') }) }, 'image/png')
  }

  const beginRecording = (s: MediaStream) => {
    const r = new MediaRecorder(s, activeMime ? { mimeType: activeMime } : undefined)
    chunks.current = []
    r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data) }
    r.onstop = () => {
      const type = r.mimeType || activeMime || (mode === 'camera' ? 'video/webm' : 'audio/webm')
      const blob = new Blob(chunks.current, { type })
      setResult({ blob, url: URL.createObjectURL(blob), name: webcamFilename(mode === 'camera' ? 'video' : 'audio', new Date(), extForMime(type)), video: mode === 'camera' })
      setRec('idle')
    }
    recRef.current = r
    banked.current = 0; runStart.current = Date.now(); setElapsed(0)
    r.start(1000)
    setRec('recording')
  }

  const startRecording = () => {
    if (!stream) return
    setResult(null); setError(null)
    const n = Number(delay)
    if (!n) { beginRecording(stream); return }
    setRec('counting'); setCount(n)
    const step = (left: number) => {
      if (left <= 0) { beginRecording(stream); return }
      setCount(left)
      timer.current = setTimeout(() => step(left - 1), 1000)
    }
    step(n)
  }
  const cancelCount = () => { if (timer.current) clearTimeout(timer.current); setRec('idle') }
  const pause = () => { const r = recRef.current; if (r?.state === 'recording') { r.pause(); banked.current += Date.now() - runStart.current; setElapsed(banked.current / 1000); setRec('paused') } }
  const resume = () => { const r = recRef.current; if (r?.state === 'paused') { r.resume(); runStart.current = Date.now(); setRec('recording') } }
  const stopRecording = () => { const r = recRef.current; if (r && r.state !== 'inactive') r.stop() }

  const live = !!stream
  const busy = rec !== 'idle'

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Records your camera and microphone, or just the microphone, and takes snapshots. Everything stays in this browser tab; it does not upload or edit video.', 'Merekam kamera dan mikrofon, atau mikrofon saja, dan mengambil foto. Semua tetap di tab browser ini; tidak mengunggah dan tidak menyunting video.')}
        </p>
        {!supported && <Notice tone="error">{tx('Camera recording is not available in this browser. Try a current Chrome, Edge, Firefox or Safari over HTTPS.', 'Perekaman kamera tidak tersedia di browser ini. Coba Chrome, Edge, Firefox, atau Safari terbaru lewat HTTPS.')}</Notice>}
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6 space-y-4 lg:space-y-0">
          <div className="space-y-4">
            <Section title={tx('Device', 'Perangkat')}>
              <Seg label={tx('Source', 'Sumber')} value={mode} onChange={(m) => { if (!busy) { if (stream) stopDevice(); setMode(m) } }} options={[{ value: 'camera', label: tx('Camera', 'Kamera') }, { value: 'mic', label: tx('Microphone only', 'Mikrofon saja') }]} />
              {mode === 'camera' && (
                <>
                  <Field id="wc-cam" label={tx('Camera', 'Kamera')}>
                    <Select id="wc-cam" value={videoId} onChange={(e) => setVideoId(e.target.value)} disabled={live}>
                      <option value="">{tx('Default camera', 'Kamera bawaan')}</option>
                      {videos.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `${tx('Camera', 'Kamera')} ${i + 1}`}</option>)}
                    </Select>
                  </Field>
                  <Field id="wc-res" label={tx('Resolution', 'Resolusi')} hint={tx('A request; the camera may give less.', 'Permintaan; kamera bisa memberi lebih rendah.')}>
                    <Select id="wc-res" value={res} onChange={(e) => setRes(e.target.value)} disabled={live}>
                      {RESOLUTIONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                    </Select>
                  </Field>
                  <Switch checked={withAudio} onChange={setWithAudio} label={tx('Record microphone sound too', 'Rekam suara mikrofon juga')} />
                  <Switch checked={mirror} onChange={setMirror} label={tx('Mirror preview (and snapshots)', 'Cerminkan pratinjau (dan foto)')} />
                </>
              )}
              {(mode === 'mic' || withAudio) && (
                <Field id="wc-mic" label={tx('Microphone', 'Mikrofon')}>
                  <Select id="wc-mic" value={audioId} onChange={(e) => setAudioId(e.target.value)} disabled={live}>
                    <option value="">{tx('Default microphone', 'Mikrofon bawaan')}</option>
                    {mics.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `${tx('Microphone', 'Mikrofon')} ${i + 1}`}</option>)}
                  </Select>
                </Field>
              )}
              <Field id="wc-fmt" label={tx('File format', 'Format file')} hint={mimes.length ? undefined : tx('This browser did not list a format; it will pick one.', 'Browser ini tidak mencantumkan format; browser akan memilih sendiri.')}>
                <Select id="wc-fmt" value={activeMime} onChange={(e) => setMime(e.target.value)} disabled={busy}>
                  {mimes.length === 0 && <option value="">{tx('Browser default', 'Bawaan browser')}</option>}
                  {mimes.map((m) => <option key={m} value={m}>{mimeLabel(m)}</option>)}
                </Select>
              </Field>
              <Field id="wc-delay" label={tx('Countdown before recording', 'Hitung mundur sebelum merekam')}>
                <Select id="wc-delay" value={delay} onChange={(e) => setDelay(e.target.value)} disabled={busy}>
                  <option value="0">{tx('None', 'Tanpa')}</option>
                  <option value="3">3 s</option><option value="5">5 s</option><option value="10">10 s</option>
                </Select>
              </Field>
              <div className="flex flex-wrap gap-2">
                {!live
                  ? <Btn variant="primary" onClick={startDevice} disabled={!supported}><Video className="h-4 w-4" aria-hidden /> {tx('Start camera', 'Nyalakan kamera')}</Btn>
                  : <Btn variant="secondary" onClick={stopDevice}><Square className="h-4 w-4" aria-hidden /> {tx('Turn off', 'Matikan')}</Btn>}
              </div>
            </Section>
            {error && <Notice tone="error">{tx(error.en, error.id)}</Notice>}
          </div>
          <div className="space-y-4">
            <Section title={tx('Preview', 'Pratinjau')}>
              {mode === 'camera' && (
                <div className="relative overflow-hidden rounded-d bg-black">
                  <video ref={videoRef} autoPlay muted playsInline className={`aspect-video w-full object-contain ${mirror ? '-scale-x-100' : ''}`} aria-label={tx('Camera preview', 'Pratinjau kamera')} />
                  {!live && <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-white/80">{tx('Press Start camera and allow access.', 'Tekan Nyalakan kamera lalu izinkan akses.')}</p>}
                  {rec === 'counting' && <p className="absolute inset-0 flex items-center justify-center text-7xl font-bold text-white" aria-live="assertive">{count}</p>}
                </div>
              )}
              {live && stream.getAudioTracks().length > 0 && (
                <div>
                  <p className="mb-1 text-xs text-d-muted">{tx('Microphone level', 'Level mikrofon')}</p>
                  <div className="h-2 w-full overflow-hidden rounded bg-d-border" role="img" aria-label={tx('Microphone level meter', 'Meter level mikrofon')}>
                    <div ref={meterRef} className="h-full w-0 bg-d-accent" />
                  </div>
                </div>
              )}
              {mode === 'mic' && !live && <p className="text-sm text-d-muted">{tx('Press Start camera to open the microphone.', 'Tekan Nyalakan kamera untuk membuka mikrofon.')}</p>}
              <div className="flex flex-wrap items-center gap-2">
                {rec === 'idle' && <Btn variant="primary" onClick={startRecording} disabled={!live}><Circle className="h-4 w-4" aria-hidden /> {tx('Record', 'Rekam')}</Btn>}
                {rec === 'counting' && <Btn onClick={cancelCount}>{tx('Cancel', 'Batal')}</Btn>}
                {rec === 'recording' && <Btn onClick={pause}><Pause className="h-4 w-4" aria-hidden /> {tx('Pause', 'Jeda')}</Btn>}
                {rec === 'paused' && <Btn onClick={resume}><Play className="h-4 w-4" aria-hidden /> {tx('Resume', 'Lanjut')}</Btn>}
                {(rec === 'recording' || rec === 'paused') && <Btn variant="danger" onClick={stopRecording}><Square className="h-4 w-4" aria-hidden /> {tx('Stop', 'Berhenti')}</Btn>}
                {mode === 'camera' && <Btn onClick={takeSnapshot} disabled={!live}><Camera className="h-4 w-4" aria-hidden /> {tx('Snapshot', 'Foto')}</Btn>}
                <span className="font-mono text-lg tabular-nums" role="timer" aria-label={tx('Elapsed time', 'Waktu berjalan')}>{formatTimer(elapsed)}</span>
                {rec !== 'idle' && rec !== 'counting' && <span className="text-xs text-d-muted" aria-live="polite">{rec === 'paused' ? tx('Paused', 'Dijeda') : tx('Recording', 'Merekam')}</span>}
              </div>
            </Section>
            {snap && (
              <Section title={tx('Snapshot', 'Foto')}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={snap.url} alt={tx('Snapshot from the camera', 'Foto dari kamera')} className="w-full rounded-d" />
                <Btn variant="primary" onClick={() => fetch(snap.url).then((r) => r.blob()).then((b) => downloadBlob(b, snap.name))}>{tx('Download PNG', 'Unduh PNG')}</Btn>
              </Section>
            )}
            {result && (
              <Section title={tx('Recording', 'Rekaman')}>
                {result.video
                  ? <video src={result.url} controls className="w-full rounded-d bg-black" />
                  : <audio src={result.url} controls className="w-full" />}
                <p className="text-sm">{formatBytes(result.blob.size)} · {formatTimer(elapsed)} · {result.name.split('.').pop()?.toUpperCase()}</p>
                <Btn variant="primary" onClick={() => downloadBlob(result.blob, result.name)}>{tx('Download', 'Unduh')}</Btn>
              </Section>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
