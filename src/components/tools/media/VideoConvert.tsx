'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Scroll, Column, Section, Seg, Btn, Notice, Field } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { EngineGate } from './shared/EngineGate'
import { useInlineText } from '@/lib/i18n/inline'
import { runFfmpeg, explainFailure, FfmpegError, disposeEngine } from '@/lib/media/ffmpeg'
import { convertArgs, outputName, type Height, type VideoFormat } from '@/lib/media/convert'
import { downloadBlob, formatBytes } from '@/lib/image/util'

const HEIGHTS: { value: Height; label: string }[] = [
  { value: 'original', label: 'Original' }, { value: '1080', label: '1080p' }, { value: '720', label: '720p' }, { value: '480', label: '480p' }, { value: '360', label: '360p' },
]

export default function VideoConvert() {
  const tx = useInlineText()
  const [file, setFile] = useState<File | null>(null)
  const [format, setFormat] = useState<VideoFormat>('mp4')
  const [height, setHeight] = useState<Height>('720')
  const [quality, setQuality] = useState(28)
  const [progress, setProgress] = useState<number | null>(null)
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null)
  const [error, setError] = useState<{ en: string; id: string } | null>(null)
  const busy = useRef(false)

  // Free the engine's memory when leaving the tool.
  useEffect(() => () => disposeEngine(), [])

  const run = async () => {
    if (!file || busy.current) return
    busy.current = true
    setError(null); setResult(null); setProgress(0)
    try {
      const ext = (file.name.match(/\.([a-z0-9]+)$/i)?.[1] ?? 'mp4').toLowerCase()
      const input = `input.${ext}`
      const output = `output.${format}`
      const [out] = await runFfmpeg({
        inputs: [{ name: input, data: new Uint8Array(await file.arrayBuffer()) }],
        args: convertArgs(input, output, format, height, quality),
        outputs: [output],
        onProgress: setProgress,
      })
      const blob = new Blob([out.data as BlobPart], { type: format === 'mp4' ? 'video/mp4' : 'video/webm' })
      setResult({ blob, name: outputName(file.name, format) })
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
          {tx('Converts a video to MP4 or WebM, with optional downscaling. It does not edit or trim (use Video Trimmer for that).', 'Mengubah video ke MP4 atau WebM, dengan opsi perkecil resolusi. Tidak menyunting atau memotong (pakai Pemotong Video).')}
        </p>
        <EngineGate>
          <FilePicker accept="video/*,audio/*,.mkv,.avi,.mov" onFiles={(fs) => { setFile(fs[0] ?? null); setResult(null); setError(null) }} label={tx('Choose a video', 'Pilih video')} hint={tx('Drop, click or paste. Stays on your device.', 'Seret, klik, atau tempel. Tetap di perangkat Anda.')} />
          {file && (
            <Section title={tx('Options', 'Opsi')}>
              <p className="text-sm">{file.name} <span className="text-muted-foreground">({formatBytes(file.size)})</span></p>
              <Field id="vc-format" label={tx('Format', 'Format')}>
                <Seg label={tx('Format', 'Format')} value={format} onChange={setFormat} options={[{ value: 'mp4', label: 'MP4 (H.264)' }, { value: 'webm', label: 'WebM (VP9)' }]} />
              </Field>
              <Field id="vc-height" label={tx('Resolution', 'Resolusi')}>
                <Seg label={tx('Resolution', 'Resolusi')} value={height} onChange={setHeight} options={HEIGHTS} />
              </Field>
              <NumberSlider showLabel label={tx('Quality (lower number is better quality, bigger file)', 'Kualitas (angka lebih kecil = kualitas lebih baik, file lebih besar)')} value={quality} onChange={setQuality} min={18} max={36} />
              <Btn variant="primary" onClick={run} disabled={progress !== null}>
                {progress !== null ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> {Math.round(progress * 100)}%</> : tx('Convert', 'Konversi')}
              </Btn>
              <p className="text-xs text-muted-foreground">{tx('Runs in your browser, so long videos take a while.', 'Berjalan di browser Anda, jadi video panjang butuh waktu.')}</p>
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
