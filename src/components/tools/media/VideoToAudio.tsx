'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Scroll, Column, Section, Seg, Btn, Notice, Field } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { EngineGate } from './shared/EngineGate'
import { useInlineText } from '@/lib/i18n/inline'
import { runFfmpeg, explainFailure, FfmpegError, disposeEngine } from '@/lib/media/ffmpeg'
import { extractArgs, extractName, noAudioInLog, sizeCheck, EXTRACT_EXT, EXTRACT_MIME, type Bitrate, type ExtractFormat } from '@/lib/media/extract'
import { downloadBlob, formatBytes } from '@/lib/image/util'

const BITRATES: Bitrate[] = [128, 192, 256, 320]

export default function VideoToAudio() {
  const tx = useInlineText()
  const [file, setFile] = useState<File | null>(null)
  const [format, setFormat] = useState<ExtractFormat>('mp3')
  const [kbps, setKbps] = useState('192')
  const [progress, setProgress] = useState<number | null>(null)
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null)
  const [error, setError] = useState<{ en: string; id: string } | null>(null)
  const busy = useRef(false)

  useEffect(() => () => disposeEngine(), [])

  const size = file ? sizeCheck(file.size) : 'ok'

  const run = async () => {
    if (!file || busy.current || size === 'refuse') return
    busy.current = true
    setError(null); setResult(null); setProgress(0)
    try {
      const ext = (file.name.match(/\.([a-z0-9]+)$/i)?.[1] ?? 'mp4').toLowerCase()
      const input = `input.${ext}`
      const output = `output.${EXTRACT_EXT[format]}`
      const [out] = await runFfmpeg({
        inputs: [{ name: input, data: new Uint8Array(await file.arrayBuffer()) }],
        args: extractArgs(input, output, format, Number(kbps) as Bitrate),
        outputs: [output],
        onProgress: setProgress,
      })
      setResult({ blob: new Blob([out.data as BlobPart], { type: EXTRACT_MIME[format] }), name: extractName(file.name, format) })
    } catch (e) {
      const log = e instanceof FfmpegError ? e.log : String(e)
      setError(noAudioInLog(log)
        ? { en: 'This file has no audio track to extract.', id: 'File ini tidak punya trek audio untuk diekstrak.' }
        : explainFailure(log))
    } finally {
      busy.current = false
      setProgress(null)
    }
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-muted-foreground">
          {tx('Pulls the audio track out of a video as MP3, WAV, M4A or Opus. It does not edit the audio (use Audio Trimmer for that).', 'Mengambil trek audio dari video sebagai MP3, WAV, M4A, atau Opus. Tidak menyunting audio (pakai Pemotong Audio).')}
        </p>
        <EngineGate>
          <FilePicker accept="video/*,audio/*,.mkv,.avi,.mov" onFiles={(fs) => { setFile(fs[0] ?? null); setResult(null); setError(null) }} label={tx('Choose a video', 'Pilih video')} hint={tx('Drop, click or paste. Stays on your device.', 'Seret, klik, atau tempel. Tetap di perangkat Anda.')} />
          {file && (
            <Section title={tx('Options', 'Opsi')}>
              <p className="text-sm">{file.name} <span className="text-muted-foreground">({formatBytes(file.size)})</span></p>
              {size === 'warn' && <Notice tone="info">{tx('This file is over 500 MB. It is processed in memory, so it may be slow or fail on weaker devices.', 'File ini lebih dari 500 MB. Diproses di memori, jadi bisa lambat atau gagal di perangkat yang lemah.')}</Notice>}
              {size === 'refuse' && <Notice tone="error">{tx('This file is over 2 GB. It is too large to process in the browser.', 'File ini lebih dari 2 GB. Terlalu besar untuk diproses di browser.')}</Notice>}
              <Field id="v2a-format" label={tx('Format', 'Format')}>
                <Seg label={tx('Format', 'Format')} value={format} onChange={setFormat} options={[{ value: 'mp3', label: 'MP3' }, { value: 'wav', label: 'WAV' }, { value: 'm4a', label: 'M4A (AAC)' }, { value: 'opus', label: 'Opus (.ogg)' }]} />
              </Field>
              {(format === 'mp3' || format === 'm4a' || format === 'opus') && (
                <Field id="v2a-kbps" label={tx('Bitrate (kbps)', 'Bitrate (kbps)')}>
                  <Seg label={tx('Bitrate', 'Bitrate')} value={kbps} onChange={setKbps} options={BITRATES.map((b) => ({ value: String(b), label: String(b) }))} />
                </Field>
              )}
              <Btn variant="primary" onClick={run} disabled={progress !== null || size === 'refuse'}>
                {progress !== null ? <><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden /> {Math.round(progress * 100)}%</> : tx('Extract audio', 'Ekstrak audio')}
              </Btn>
            </Section>
          )}
          {error && <Notice tone="error">{tx(error.en, error.id)}</Notice>}
          {result && (
            <Section title={tx('Done', 'Selesai')}>
              <p className="text-sm">{formatBytes(result.blob.size)}</p>
              <Btn variant="primary" onClick={() => downloadBlob(result.blob, result.name)}>{tx('Download', 'Unduh')} {result.name}</Btn>
            </Section>
          )}
        </EngineGate>
      </Column>
    </Scroll>
  )
}
