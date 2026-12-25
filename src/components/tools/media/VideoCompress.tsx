'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Scroll, Column, Section, Btn, Notice, Field, TextInput } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { EngineGate } from './shared/EngineGate'
import { useInlineText } from '@/lib/i18n/inline'
import { runFfmpeg, explainFailure, FfmpegError, disposeEngine } from '@/lib/media/ffmpeg'
import { compressArgs, videoBitrate, sizeState, suffixName, MIN_VIDEO_BPS } from '@/lib/media/compress'
import { downloadBlob, formatBytes } from '@/lib/image/util'

export default function VideoCompress() {
  const tx = useInlineText()
  const [file, setFile] = useState<File | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [duration, setDuration] = useState<number | null>(null)
  const [targetMB, setTargetMB] = useState('10')
  const [progress, setProgress] = useState<number | null>(null)
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null)
  const [error, setError] = useState<{ en: string; id: string } | null>(null)
  const busy = useRef(false)

  useEffect(() => () => disposeEngine(), [])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  const pick = (fs: File[]) => {
    const f = fs[0] ?? null
    setFile(f && sizeState(f.size) !== 'refuse' ? f : null)
    setUrl(f && sizeState(f.size) !== 'refuse' ? URL.createObjectURL(f) : null)
    setDuration(null); setResult(null); setError(null)
    if (f && sizeState(f.size) === 'refuse') setError({ en: 'This file is over 2 GB. The browser cannot process it in memory. Use a smaller file.', id: 'File ini lebih dari 2 GB. Browser tidak bisa memprosesnya di memori. Pakai file yang lebih kecil.' })
  }

  const target = Number(targetMB)
  const bps = duration && target > 0 ? videoBitrate(target, duration) : 0
  const tooLow = duration !== null && target > 0 && bps < MIN_VIDEO_BPS
  const alreadySmall = file && target > 0 && file.size <= target * 1024 * 1024

  const run = async () => {
    if (!file || !duration || !(target > 0) || busy.current) return
    busy.current = true
    setError(null); setResult(null); setProgress(0)
    try {
      const ext = (file.name.match(/\.([a-z0-9]+)$/i)?.[1] ?? 'mp4').toLowerCase()
      const input = `input.${ext}`
      const [out] = await runFfmpeg({
        inputs: [{ name: input, data: new Uint8Array(await file.arrayBuffer()) }],
        args: compressArgs(input, 'output.mp4', Math.max(bps, 8000)),
        outputs: ['output.mp4'],
        onProgress: setProgress,
      })
      setResult({ blob: new Blob([out.data as BlobPart], { type: 'video/mp4' }), name: suffixName(file.name, 'compressed', 'mp4') })
    } catch (e) {
      setError(explainFailure(e instanceof FfmpegError ? e.log : String(e)))
    } finally {
      busy.current = false
      setProgress(null)
    }
  }

  const targetBytes = target * 1024 * 1024

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-muted-foreground">
          {tx('Shrinks a video to a size you choose (for email or chat limits) by setting the bitrate from its length. It does not trim or resize; the size is an estimate, not a guarantee.', 'Memperkecil video ke ukuran pilihan Anda (untuk batas email atau chat) dengan mengatur bitrate dari durasinya. Tidak memotong atau mengubah resolusi; ukuran hanya perkiraan, bukan jaminan.')}
        </p>
        <EngineGate>
          <FilePicker accept="video/*,.mkv,.avi,.mov" onFiles={pick} label={tx('Choose a video', 'Pilih video')} hint={tx('Drop, click or paste. Stays on your device.', 'Seret, klik, atau tempel. Tetap di perangkat Anda.')} />
          {file && sizeState(file.size) === 'warn' && (
            <Notice tone="info">{tx('This file is over 500 MB. It is processed in memory, so it may be slow or fail on weaker devices.', 'File ini lebih dari 500 MB. Diproses di memori, jadi bisa lambat atau gagal di perangkat yang lemah.')}</Notice>
          )}
          {file && url && (
            <Section title={tx('Options', 'Opsi')}>
              <p className="text-sm">{file.name} <span className="text-muted-foreground">({formatBytes(file.size)}{duration !== null ? `, ${duration.toFixed(1)} s` : ''})</span></p>
              <video src={url} className="hidden" preload="metadata" onLoadedMetadata={(e) => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : null)} onError={() => setError({ en: 'This browser cannot read the length of this video.', id: 'Browser ini tidak bisa membaca durasi video ini.' })} />
              <Field id="vcmp-target" label={tx('Target size (MB)', 'Ukuran target (MB)')}>
                <TextInput id="vcmp-target" type="number" inputMode="decimal" min={0.1} step={0.5} value={targetMB} onChange={(e) => setTargetMB(e.target.value)} />
              </Field>
              {duration === null && !error && <p className="text-xs text-muted-foreground">{tx('Reading video length…', 'Membaca durasi video…')}</p>}
              {duration !== null && target > 0 && (
                <div className="space-y-1 text-sm">
                  <p>{tx('Video bitrate', 'Bitrate video')}: {(bps / 1000).toFixed(0)} kbps + {tx('audio', 'audio')} 128 kbps</p>
                  <p className="text-xs text-muted-foreground">{`(${target} MB × 8 × 0.95) / ${duration.toFixed(1)} s − 128 kbps`}</p>
                </div>
              )}
              {tooLow && <Notice tone="error">{tx('The target is too small for this length: video bitrate is under 100 kbps, so it will look poor or may fail. Raise the target size.', 'Target terlalu kecil untuk durasi ini: bitrate video di bawah 100 kbps, hasilnya akan buruk atau bisa gagal. Naikkan ukuran target.')}</Notice>}
              {alreadySmall && <Notice tone="info">{tx('The file is already smaller than the target. Compressing will only lower quality.', 'File sudah lebih kecil dari target. Kompresi hanya menurunkan kualitas.')}</Notice>}
              <Btn variant="primary" onClick={run} disabled={progress !== null || !duration || !(target > 0)}>
                {progress !== null ? <><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden /> {Math.round(progress * 100)}%</> : tx('Compress', 'Kompres')}
              </Btn>
              <p className="text-xs text-muted-foreground">{tx('Runs in your browser, so long videos take a while.', 'Berjalan di browser Anda, jadi video panjang butuh waktu.')}</p>
            </Section>
          )}
          {error && <Notice tone="error">{tx(error.en, error.id)}</Notice>}
          {result && file && (
            <Section title={tx('Done', 'Selesai')}>
              <p className="text-sm">{formatBytes(file.size)} → {formatBytes(result.blob.size)} ({tx('target', 'target')} {formatBytes(targetBytes)})</p>
              {result.blob.size > targetBytes
                ? <Notice tone="error">{tx(`The result is ${formatBytes(result.blob.size - targetBytes)} over the target. Lower the target size and try again.`, `Hasil ${formatBytes(result.blob.size - targetBytes)} di atas target. Turunkan ukuran target lalu coba lagi.`)}</Notice>
                : <Notice tone="ok">{tx('Within the target size.', 'Sesuai ukuran target.')}</Notice>}
              <Btn variant="primary" onClick={() => downloadBlob(result.blob, result.name)}>{tx('Download', 'Unduh')} {result.name}</Btn>
            </Section>
          )}
        </EngineGate>
      </Column>
    </Scroll>
  )
}
