'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Scroll, Column, Section, Seg, Btn, Notice, Field } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { EngineGate } from './shared/EngineGate'
import { useInlineText } from '@/lib/i18n/inline'
import { runFfmpeg, explainFailure, FfmpegError, disposeEngine } from '@/lib/media/ffmpeg'
import { audioConvArgs, audioOutputName, hasBitrate, AUDIO_EXT, AUDIO_MIME, type AudioFormat, type Channels, type SampleRate } from '@/lib/media/audioconv'
import { sizeCheck } from '@/lib/media/extract'
import { downloadBlob, formatBytes } from '@/lib/image/util'

export default function AudioConvert() {
  const tx = useInlineText()
  const [file, setFile] = useState<File | null>(null)
  const [format, setFormat] = useState<AudioFormat>('mp3')
  const [kbps, setKbps] = useState('192')
  const [rate, setRate] = useState('original')
  const [channels, setChannels] = useState('original')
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
      const ext = (file.name.match(/\.([a-z0-9]+)$/i)?.[1] ?? 'mp3').toLowerCase()
      const input = `input.${ext}`
      const output = `output.${AUDIO_EXT[format]}`
      const [out] = await runFfmpeg({
        inputs: [{ name: input, data: new Uint8Array(await file.arrayBuffer()) }],
        args: audioConvArgs(input, output, format, Number(kbps), rate === 'original' ? 'original' : (Number(rate) as SampleRate), channels === 'original' ? 'original' : (Number(channels) as Channels)),
        outputs: [output],
        onProgress: setProgress,
      })
      setResult({ blob: new Blob([out.data as BlobPart], { type: AUDIO_MIME[format] }), name: audioOutputName(file.name, format) })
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
          {tx('Converts audio between MP3, WAV, OGG, M4A and FLAC, with bitrate, sample rate and channel options. It does not trim or clean the sound.', 'Mengubah audio antara MP3, WAV, OGG, M4A, dan FLAC, dengan opsi bitrate, sample rate, dan kanal. Tidak memotong atau membersihkan suara.')}
        </p>
        <EngineGate>
          <FilePicker accept="audio/*,video/*,.flac,.m4a,.ogg,.opus" onFiles={(fs) => { setFile(fs[0] ?? null); setResult(null); setError(null) }} label={tx('Choose an audio file', 'Pilih file audio')} hint={tx('Drop, click or paste. Stays on your device.', 'Seret, klik, atau tempel. Tetap di perangkat Anda.')} />
          {file && (
            <Section title={tx('Options', 'Opsi')}>
              <p className="text-sm">{file.name} <span className="text-muted-foreground">({formatBytes(file.size)})</span></p>
              {size === 'warn' && <Notice tone="info">{tx('This file is over 500 MB. It is processed in memory, so it may be slow or fail on weaker devices.', 'File ini lebih dari 500 MB. Diproses di memori, jadi bisa lambat atau gagal di perangkat yang lemah.')}</Notice>}
              {size === 'refuse' && <Notice tone="error">{tx('This file is over 2 GB. It is too large to process in the browser.', 'File ini lebih dari 2 GB. Terlalu besar untuk diproses di browser.')}</Notice>}
              <Field id="ac-format" label={tx('Convert to', 'Ubah ke')}>
                <Seg label={tx('Convert to', 'Ubah ke')} value={format} onChange={setFormat} options={[{ value: 'mp3', label: 'MP3' }, { value: 'wav', label: 'WAV' }, { value: 'ogg', label: 'OGG' }, { value: 'm4a', label: 'M4A' }, { value: 'flac', label: 'FLAC' }]} />
              </Field>
              {hasBitrate(format) ? (
                <Field id="ac-kbps" label={tx('Bitrate (kbps)', 'Bitrate (kbps)')}>
                  <Seg label={tx('Bitrate', 'Bitrate')} value={kbps} onChange={setKbps} options={['96', '128', '192', '256', '320'].map((b) => ({ value: b, label: b }))} />
                </Field>
              ) : (
                <p className="text-xs text-muted-foreground">{tx('Lossless format: no bitrate setting.', 'Format lossless: tanpa pengaturan bitrate.')}</p>
              )}
              <Field id="ac-rate" label={tx('Sample rate', 'Sample rate')}>
                <Seg label={tx('Sample rate', 'Sample rate')} value={rate} onChange={setRate} options={[{ value: 'original', label: tx('Original', 'Asli') }, { value: '22050', label: '22.05 kHz' }, { value: '44100', label: '44.1 kHz' }, { value: '48000', label: '48 kHz' }]} />
              </Field>
              <Field id="ac-ch" label={tx('Channels', 'Kanal')}>
                <Seg label={tx('Channels', 'Kanal')} value={channels} onChange={setChannels} options={[{ value: 'original', label: tx('Original', 'Asli') }, { value: '1', label: 'Mono' }, { value: '2', label: 'Stereo' }]} />
              </Field>
              <Btn variant="primary" onClick={run} disabled={progress !== null || size === 'refuse'}>
                {progress !== null ? <><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden /> {Math.round(progress * 100)}%</> : tx('Convert', 'Konversi')}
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
