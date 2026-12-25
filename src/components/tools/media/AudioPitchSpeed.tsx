'use client'

import { useEffect, useRef, useState } from 'react'
import { Scroll, Column, Section, Seg, Btn, Notice, Field, Chip } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { EngineGate } from './shared/EngineGate'
import { useInlineText } from '@/lib/i18n/inline'
import { runFfmpeg, explainFailure, FfmpegError, disposeEngine } from '@/lib/media/ffmpeg'
import { AUDIO_EXT, AUDIO_MIME, hasBitrate, type AudioFormat } from '@/lib/media/audioconv'
import { buildFilter, pitchArgs, pitchOutputName, semitoneRatio, speedRange, semitoneRange, type PitchMode } from '@/lib/media/pitch'
import { sizeCheck } from '@/lib/media/extract'
import { downloadBlob, formatBytes } from '@/lib/image/util'

export default function AudioPitchSpeed() {
  const tx = useInlineText()
  const [file, setFile] = useState<File | null>(null)
  const [mode, setMode] = useState<PitchMode>('pitch')
  const [semi, setSemi] = useState(2)
  const [speed, setSpeed] = useState(1.25)
  const [format, setFormat] = useState<AudioFormat>('mp3')
  const [progress, setProgress] = useState<number | null>(null)
  const [result, setResult] = useState<{ blob: Blob; name: string; url: string } | null>(null)
  const [error, setError] = useState<{ en: string; id: string } | null>(null)
  const busy = useRef(false)

  useEffect(() => () => disposeEngine(), [])
  useEffect(() => { const u = result?.url; return () => { if (u) URL.revokeObjectURL(u) } }, [result])

  const value = mode === 'pitch' ? semi : speed
  const filter = buildFilter(mode, value)
  const size = file ? sizeCheck(file.size) : 'ok'

  const run = async () => {
    if (!file || busy.current || size === 'refuse') return
    busy.current = true
    setError(null); setResult(null); setProgress(0)
    try {
      const ext = (file.name.match(/\.([a-z0-9]+)$/i)?.[1] ?? 'mp3').toLowerCase()
      const input = `input.${ext}`, output = `output.${AUDIO_EXT[format]}`
      const [out] = await runFfmpeg({
        inputs: [{ name: input, data: new Uint8Array(await file.arrayBuffer()) }],
        args: pitchArgs(input, output, format, 192, filter),
        outputs: [output],
        onProgress: setProgress,
      })
      const blob = new Blob([out.data as BlobPart], { type: AUDIO_MIME[format] })
      setResult({ blob, name: pitchOutputName(file.name, mode, value, AUDIO_EXT[format]), url: URL.createObjectURL(blob) })
    } catch (e) {
      setError(explainFailure(e instanceof FfmpegError ? e.log : String(e)))
    } finally { busy.current = false; setProgress(null) }
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx('Changes the speed of audio without changing pitch, the pitch without changing speed, or both together like a tape. It does not fix timing or remove noise.', 'Mengubah kecepatan audio tanpa mengubah nada, nada tanpa mengubah kecepatan, atau keduanya seperti pita kaset. Tidak memperbaiki ketukan atau menghapus noise.')}
        </p>
        <EngineGate>
          <FilePicker accept="audio/*,video/*,.flac,.m4a,.ogg,.opus" onFiles={(fs) => { setFile(fs[0] ?? null); setResult(null); setError(null) }} label={tx('Choose an audio file', 'Pilih file audio')} hint={tx('Drop, click or paste. Stays on your device.', 'Seret, klik, atau tempel. Tetap di perangkat Anda.')} />
          <Section title={tx('Change', 'Ubah')}>
            <Seg label={tx('What to change', 'Yang diubah')} value={mode} onChange={setMode} options={[{ value: 'pitch', label: tx('Pitch only', 'Nada saja') }, { value: 'speed', label: tx('Speed only', 'Kecepatan saja') }, { value: 'vari', label: tx('Both (tape)', 'Keduanya (kaset)') }]} />
            {mode === 'pitch' ? (
              <>
                <NumberSlider showLabel label={tx('Semitones', 'Semiton')} value={semi} onChange={setSemi} min={semitoneRange.min} max={semitoneRange.max} step={1} />
                <p className="text-sm">{tx('Frequency ratio', 'Rasio frekuensi')}: {semitoneRatio(semi).toFixed(4)} ({tx('12 semitones = 1 octave', '12 semiton = 1 oktaf')})</p>
              </>
            ) : (
              <>
                <NumberSlider showLabel label={mode === 'speed' ? tx('Speed factor', 'Faktor kecepatan') : tx('Tape factor (speed and pitch)', 'Faktor kaset (kecepatan dan nada)')} value={speed} onChange={setSpeed} min={speedRange.min} max={speedRange.max} step={0.05} unit="x" />
                <div className="flex flex-wrap gap-2">
                  {[0.5, 0.75, 1.25, 1.5, 2].map((v) => <Chip key={v} on={speed === v} onClick={() => setSpeed(v)}>{v}x</Chip>)}
                </div>
                {mode === 'vari' && <p className="text-sm">{tx('Pitch shift', 'Pergeseran nada')}: {(12 * Math.log2(speed)).toFixed(2)} {tx('semitones', 'semiton')}</p>}
              </>
            )}
            <Field id="aps-filter" label={tx('ffmpeg filter (read only)', 'Filter ffmpeg (hanya baca)')} hint={mode === 'speed' ? tx('atempo takes 0.5 to 2 per stage, so larger changes are chained.', 'atempo hanya menerima 0,5 sampai 2 per tahap, jadi perubahan besar dirantai.') : tx('The audio is first resampled to 44100 Hz so the maths is exact.', 'Audio lebih dulu di-resample ke 44100 Hz agar hitungannya tepat.')}>
              <code id="aps-filter" className="block break-all rounded-d border border-d-border bg-d-raised px-3 py-2 font-mono text-xs">-af {filter}</code>
            </Field>
            <Field id="aps-fmt" label={tx('Output format', 'Format keluaran')}>
              <Seg label={tx('Output format', 'Format keluaran')} value={format} onChange={setFormat} options={[{ value: 'mp3', label: 'MP3' }, { value: 'wav', label: 'WAV' }, { value: 'm4a', label: 'M4A' }, { value: 'ogg', label: 'OGG' }]} />
            </Field>
            {hasBitrate(format) && <p className="text-xs text-d-muted">{tx('Lossy formats use 192 kbps.', 'Format lossy memakai 192 kbps.')}</p>}
            {file && <p className="text-sm">{file.name} <span className="text-d-muted">({formatBytes(file.size)})</span></p>}
            {size === 'warn' && <Notice tone="info">{tx('This file is over 500 MB. It is processed in memory and may be slow.', 'File ini lebih dari 500 MB. Diproses di memori dan bisa lambat.')}</Notice>}
            {size === 'refuse' && <Notice tone="error">{tx('This file is over 2 GB. It is too large to process in the browser.', 'File ini lebih dari 2 GB. Terlalu besar untuk diproses di browser.')}</Notice>}
            <Btn variant="primary" onClick={run} disabled={!file || progress !== null || size === 'refuse'}>
              {progress !== null ? `${Math.round(progress * 100)}%` : tx('Apply', 'Terapkan')}
            </Btn>
            {progress !== null && <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} className="h-2 w-full overflow-hidden rounded bg-d-border"><div className="h-full bg-d-accent" style={{ width: `${Math.round(progress * 100)}%` }} /></div>}
          </Section>
          {error && <Notice tone="error">{tx(error.en, error.id)}</Notice>}
          {result && (
            <Section title={tx('Done', 'Selesai')}>
              <audio src={result.url} controls className="w-full" />
              <p className="text-sm">{formatBytes(result.blob.size)}</p>
              <Btn variant="primary" onClick={() => downloadBlob(result.blob, result.name)}>{tx('Download', 'Unduh')} {result.name}</Btn>
            </Section>
          )}
        </EngineGate>
      </Column>
    </Scroll>
  )
}
