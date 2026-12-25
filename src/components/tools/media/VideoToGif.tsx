'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Scroll, Column, Section, Btn, Notice, Field, TextInput } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { EngineGate } from './shared/EngineGate'
import { useInlineText } from '@/lib/i18n/inline'
import { runFfmpeg, explainFailure, FfmpegError, disposeEngine } from '@/lib/media/ffmpeg'
import { gifArgs, GIF_MAX_SEC, GIF_WARN_BYTES } from '@/lib/media/gif'
import { sizeState, suffixName } from '@/lib/media/compress'
import { downloadBlob, formatBytes } from '@/lib/image/util'

export default function VideoToGif() {
  const tx = useInlineText()
  const [file, setFile] = useState<File | null>(null)
  const [start, setStart] = useState('0')
  const [dur, setDur] = useState('5')
  const [fps, setFps] = useState(12)
  const [width, setWidth] = useState(480)
  const [progress, setProgress] = useState<number | null>(null)
  const [result, setResult] = useState<{ blob: Blob; name: string; url: string } | null>(null)
  const [error, setError] = useState<{ en: string; id: string } | null>(null)
  const busy = useRef(false)

  useEffect(() => () => disposeEngine(), [])
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url) }, [result])

  const pick = (fs: File[]) => {
    const f = fs[0] ?? null
    const refuse = f && sizeState(f.size) === 'refuse'
    setFile(refuse ? null : f); setResult(null)
    setError(refuse ? { en: 'This file is over 2 GB. The browser cannot process it in memory. Use a smaller file.', id: 'File ini lebih dari 2 GB. Browser tidak bisa memprosesnya di memori. Pakai file yang lebih kecil.' } : null)
  }

  const s = Number(start), d = Number(dur)
  const valid = s >= 0 && d > 0 && Number.isFinite(s) && Number.isFinite(d)
  const tooLong = d > GIF_MAX_SEC

  const run = async () => {
    if (!file || !valid || busy.current) return
    busy.current = true
    setError(null); setResult(null); setProgress(0)
    try {
      const ext = (file.name.match(/\.([a-z0-9]+)$/i)?.[1] ?? 'mp4').toLowerCase()
      const input = `input.${ext}`
      const [out] = await runFfmpeg({
        inputs: [{ name: input, data: new Uint8Array(await file.arrayBuffer()) }],
        args: gifArgs(input, 'output.gif', s, d, fps, width),
        outputs: ['output.gif'],
        onProgress: setProgress,
      })
      const blob = new Blob([out.data as BlobPart], { type: 'image/gif' })
      setResult({ blob, name: suffixName(file.name, 'gif', 'gif'), url: URL.createObjectURL(blob) })
    } catch (e) {
      setError(explainFailure(e instanceof FfmpegError ? e.log : String(e)))
    } finally {
      busy.current = false
      setProgress(null)
    }
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-muted-foreground">
          {tx(`Turns a clip of up to ${GIF_MAX_SEC} seconds into an animated GIF with a custom colour palette for better quality. It does not add sound or text.`, `Mengubah klip hingga ${GIF_MAX_SEC} detik menjadi GIF animasi dengan palet warna khusus agar lebih bagus. Tidak menambah suara atau teks.`)}
        </p>
        <EngineGate>
          <FilePicker accept="video/*,.mkv,.avi,.mov" onFiles={pick} label={tx('Choose a video', 'Pilih video')} hint={tx('Drop, click or paste. Stays on your device.', 'Seret, klik, atau tempel. Tetap di perangkat Anda.')} />
          {file && sizeState(file.size) === 'warn' && (
            <Notice tone="info">{tx('This file is over 500 MB. It is processed in memory, so it may be slow or fail on weaker devices.', 'File ini lebih dari 500 MB. Diproses di memori, jadi bisa lambat atau gagal di perangkat yang lemah.')}</Notice>
          )}
          {file && (
            <Section title={tx('Options', 'Opsi')}>
              <p className="text-sm">{file.name} <span className="text-muted-foreground">({formatBytes(file.size)})</span></p>
              <div className="grid grid-cols-2 gap-3">
                <Field id="vg-start" label={tx('Start (seconds)', 'Mulai (detik)')}>
                  <TextInput id="vg-start" type="number" inputMode="decimal" min={0} step={0.5} value={start} onChange={(e) => setStart(e.target.value)} />
                </Field>
                <Field id="vg-dur" label={tx(`Length (seconds, max ${GIF_MAX_SEC})`, `Durasi (detik, maks ${GIF_MAX_SEC})`)}>
                  <TextInput id="vg-dur" type="number" inputMode="decimal" min={0.5} max={GIF_MAX_SEC} step={0.5} value={dur} onChange={(e) => setDur(e.target.value)} />
                </Field>
              </div>
              {tooLong && <Notice tone="info">{tx(`Length will be capped at ${GIF_MAX_SEC} seconds.`, `Durasi akan dibatasi ${GIF_MAX_SEC} detik.`)}</Notice>}
              {!valid && <Notice tone="error">{tx('Enter a start of 0 or more and a length above 0.', 'Isi mulai 0 atau lebih dan durasi lebih dari 0.')}</Notice>}
              <NumberSlider showLabel label={tx('Frames per second', 'Frame per detik')} value={fps} onChange={setFps} min={5} max={20} />
              <NumberSlider showLabel label={tx('Width (px)', 'Lebar (px)')} value={width} onChange={setWidth} min={160} max={640} step={20} unit="px" />
              <Btn variant="primary" onClick={run} disabled={progress !== null || !valid}>
                {progress !== null ? <><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden /> {Math.round(progress * 100)}%</> : tx('Make GIF', 'Buat GIF')}
              </Btn>
            </Section>
          )}
          {error && <Notice tone="error">{tx(error.en, error.id)}</Notice>}
          {result && (
            <Section title={tx('Done', 'Selesai')}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={result.url} alt={tx('GIF preview', 'Pratinjau GIF')} className="max-h-72 max-w-full rounded border border-border" />
              <p className="text-sm">{formatBytes(result.blob.size)}</p>
              {result.blob.size > GIF_WARN_BYTES && <Notice tone="info">{tx('This GIF is over 15 MB. Lower the width, frame rate or length to make it lighter.', 'GIF ini lebih dari 15 MB. Kecilkan lebar, frame rate, atau durasi agar lebih ringan.')}</Notice>}
              <Btn variant="primary" onClick={() => downloadBlob(result.blob, result.name)}>{tx('Download', 'Unduh')} {result.name}</Btn>
            </Section>
          )}
        </EngineGate>
      </Column>
    </Scroll>
  )
}
