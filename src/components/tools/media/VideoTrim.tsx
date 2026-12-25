'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Scroll, Column, Section, Seg, Btn, Notice, Field, TextInput } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { EngineGate } from './shared/EngineGate'
import { useInlineText } from '@/lib/i18n/inline'
import { runFfmpeg, explainFailure, FfmpegError, disposeEngine } from '@/lib/media/ffmpeg'
import { parseTime, formatTime, trimArgs, outExt, type Crop } from '@/lib/media/trim'
import { sizeState, suffixName } from '@/lib/media/compress'
import { downloadBlob, formatBytes } from '@/lib/image/util'

const MIME: Record<string, string> = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska' }

export default function VideoTrim() {
  const tx = useInlineText()
  const videoRef = useRef<HTMLVideoElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [dims, setDims] = useState<{ w: number; h: number; dur: number } | null>(null)
  const [startS, setStartS] = useState('0:00')
  const [endS, setEndS] = useState('')
  const [mode, setMode] = useState<'fast' | 'precise'>('fast')
  const [useCrop, setUseCrop] = useState(false)
  const [crop, setCrop] = useState({ x: '0', y: '0', w: '', h: '' })
  const [progress, setProgress] = useState<number | null>(null)
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null)
  const [error, setError] = useState<{ en: string; id: string } | null>(null)
  const busy = useRef(false)

  useEffect(() => () => disposeEngine(), [])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  const pick = (fs: File[]) => {
    const f = fs[0] ?? null
    const refuse = f && sizeState(f.size) === 'refuse'
    setFile(refuse ? null : f)
    setUrl(f && !refuse ? URL.createObjectURL(f) : null)
    setDims(null); setResult(null); setStartS('0:00'); setEndS(''); setUseCrop(false)
    setError(refuse ? { en: 'This file is over 2 GB. The browser cannot process it in memory. Use a smaller file.', id: 'File ini lebih dari 2 GB. Browser tidak bisa memprosesnya di memori. Pakai file yang lebih kecil.' } : null)
  }

  const onMeta = (v: HTMLVideoElement) => {
    setDims({ w: v.videoWidth, h: v.videoHeight, dur: v.duration })
    setEndS(formatTime(v.duration))
    setCrop({ x: '0', y: '0', w: String(v.videoWidth), h: String(v.videoHeight) })
  }

  const start = parseTime(startS), end = parseTime(endS)
  const cropNum: Crop = { x: Number(crop.x), y: Number(crop.y), w: Number(crop.w), h: Number(crop.h) }
  const cropOk = !!dims && cropNum.w >= 2 && cropNum.h >= 2 && cropNum.x >= 0 && cropNum.y >= 0 && cropNum.x + cropNum.w <= dims.w && cropNum.y + cropNum.h <= dims.h
  const timeErr = start === null || end === null ? tx('Use the format mm:ss.s, for example 1:05.5.', 'Pakai format mm:ss.s, contoh 1:05.5.')
    : end <= start ? tx('End must be after start.', 'Akhir harus setelah mulai.')
    : dims && start >= dims.dur ? tx('Start is past the end of the video.', 'Mulai melewati akhir video.') : null
  const cropErr = useCrop && !cropOk ? tx('Crop box must be at least 2×2 and fit inside the video.', 'Kotak potong minimal 2×2 dan harus muat di dalam video.') : null
  const canRun = !timeErr && !cropErr && !!file && progress === null

  const setNow = (which: 'start' | 'end') => {
    const t = videoRef.current?.currentTime
    if (t === undefined) return
    if (which === 'start') setStartS(formatTime(t)); else setEndS(formatTime(t))
  }

  const run = async () => {
    if (!file || start === null || end === null || busy.current) return
    busy.current = true
    setError(null); setResult(null); setProgress(0)
    try {
      const precise = mode === 'precise' || useCrop
      const inExt = (file.name.match(/\.([a-z0-9]+)$/i)?.[1] ?? 'mp4').toLowerCase()
      const input = `input.${inExt}`
      const ext = outExt(file.name, precise)
      const output = `output.${ext}`
      const [out] = await runFfmpeg({
        inputs: [{ name: input, data: new Uint8Array(await file.arrayBuffer()) }],
        args: trimArgs(input, output, start, end, precise ? 'precise' : 'fast', useCrop ? cropNum : null),
        outputs: [output],
        onProgress: setProgress,
      })
      setResult({ blob: new Blob([out.data as BlobPart], { type: MIME[ext] ?? 'video/mp4' }), name: suffixName(file.name, useCrop ? 'cropped' : 'trimmed', ext) })
    } catch (e) {
      setError(explainFailure(e instanceof FfmpegError ? e.log : String(e)))
    } finally {
      busy.current = false
      setProgress(null)
    }
  }

  const pct = (n: number, of: number) => `${(n / of) * 100}%`

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-muted-foreground">
          {tx('Cuts a video to a start and end time, and can crop the frame. It does not add effects, text or sound.', 'Memotong video ke waktu mulai dan akhir, dan bisa memotong bingkai. Tidak menambah efek, teks, atau suara.')}
        </p>
        <EngineGate>
          <FilePicker accept="video/*,.mkv,.avi,.mov" onFiles={pick} label={tx('Choose a video', 'Pilih video')} hint={tx('Drop, click or paste. Stays on your device.', 'Seret, klik, atau tempel. Tetap di perangkat Anda.')} />
          {file && sizeState(file.size) === 'warn' && (
            <Notice tone="info">{tx('This file is over 500 MB. It is processed in memory, so it may be slow or fail on weaker devices.', 'File ini lebih dari 500 MB. Diproses di memori, jadi bisa lambat atau gagal di perangkat yang lemah.')}</Notice>
          )}
          {file && url && (
            <Section title={tx('Options', 'Opsi')}>
              <p className="text-sm">{file.name} <span className="text-muted-foreground">({formatBytes(file.size)})</span></p>
              <div className="relative inline-block max-w-full">
                <video ref={videoRef} src={url} controls preload="metadata" className="block max-h-80 max-w-full rounded border border-border" onLoadedMetadata={(e) => onMeta(e.currentTarget)} onError={() => setError({ en: 'This browser cannot preview this video. Trimming may still work.', id: 'Browser ini tidak bisa menampilkan video ini. Pemotongan mungkin tetap bisa.' })} />
                {useCrop && dims && cropOk && (
                  <div aria-hidden className="pointer-events-none absolute border-2 border-dashed border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" style={{ left: pct(cropNum.x, dims.w), top: pct(cropNum.y, dims.h), width: pct(cropNum.w, dims.w), height: pct(cropNum.h, dims.h) }} />
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field id="vt-start" label={tx('Start (mm:ss.s)', 'Mulai (mm:ss.s)')}>
                  <TextInput id="vt-start" mono value={startS} onChange={(e) => setStartS(e.target.value)} />
                  <Btn size="sm" variant="quiet" onClick={() => setNow('start')}>{tx('Use current time', 'Pakai waktu saat ini')}</Btn>
                </Field>
                <Field id="vt-end" label={tx('End (mm:ss.s)', 'Akhir (mm:ss.s)')}>
                  <TextInput id="vt-end" mono value={endS} onChange={(e) => setEndS(e.target.value)} />
                  <Btn size="sm" variant="quiet" onClick={() => setNow('end')}>{tx('Use current time', 'Pakai waktu saat ini')}</Btn>
                </Field>
              </div>
              {timeErr && <Notice tone="error">{timeErr}</Notice>}
              <Field id="vt-mode" label={tx('Mode', 'Mode')}>
                <Seg label={tx('Mode', 'Mode')} value={mode} onChange={setMode} options={[
                  { value: 'fast', label: tx('Fast (no re-encode, cuts at keyframes)', 'Cepat (tanpa encode ulang, potong di keyframe)') },
                  { value: 'precise', label: tx('Precise (re-encode)', 'Presisi (encode ulang)') },
                ]} />
              </Field>
              {mode === 'fast' && !useCrop && <p className="text-xs text-muted-foreground">{tx('Fast mode may start a little earlier than you asked, at the nearest keyframe.', 'Mode cepat bisa mulai sedikit lebih awal dari yang diminta, di keyframe terdekat.')}</p>}
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" checked={useCrop} onChange={(e) => setUseCrop(e.target.checked)} className="h-4 w-4" />
                {tx('Crop the frame (forces re-encode)', 'Potong bingkai (memaksa encode ulang)')}
              </label>
              {useCrop && dims && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {(['x', 'y', 'w', 'h'] as const).map((k) => (
                    <Field key={k} id={`vt-c${k}`} label={{ x: 'X', y: 'Y', w: tx('Width', 'Lebar'), h: tx('Height', 'Tinggi') }[k]}>
                      <TextInput id={`vt-c${k}`} type="number" inputMode="numeric" min={0} value={crop[k]} onChange={(e) => setCrop({ ...crop, [k]: e.target.value })} />
                    </Field>
                  ))}
                  <p className="col-span-full text-xs text-muted-foreground">{tx(`Video is ${dims.w}×${dims.h} px. Width and height are rounded down to even numbers.`, `Video berukuran ${dims.w}×${dims.h} px. Lebar dan tinggi dibulatkan ke bawah ke angka genap.`)}</p>
                </div>
              )}
              {cropErr && <Notice tone="error">{cropErr}</Notice>}
              <Btn variant="primary" onClick={run} disabled={!canRun}>
                {progress !== null ? <><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden /> {Math.round(progress * 100)}%</> : tx('Trim', 'Potong')}
              </Btn>
            </Section>
          )}
          {error && <Notice tone="error">{tx(error.en, error.id)}</Notice>}
          {result && file && (
            <Section title={tx('Done', 'Selesai')}>
              <p className="text-sm">{formatBytes(file.size)} → {formatBytes(result.blob.size)}</p>
              <Btn variant="primary" onClick={() => downloadBlob(result.blob, result.name)}>{tx('Download', 'Unduh')} {result.name}</Btn>
            </Section>
          )}
        </EngineGate>
      </Column>
    </Scroll>
  )
}
