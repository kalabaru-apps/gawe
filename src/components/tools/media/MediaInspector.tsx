'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Scroll, Column, Section, Btn, Notice } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { EngineGate } from './shared/EngineGate'
import { useInlineText } from '@/lib/i18n/inline'
import { disposeEngine } from '@/lib/media/ffmpeg'
import { probeFile, type ProbeResult } from '@/lib/media/probe'
import { sizeCheck } from '@/lib/media/extract'
import { formatBytes } from '@/lib/image/util'

function fmtDuration(s?: number): string {
  if (s === undefined) return '-'
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s - h * 3600 - m * 60
  return `${h > 0 ? `${h}:${String(m).padStart(2, '0')}` : m}:${r.toFixed(1).padStart(4, '0')}`
}

export default function MediaInspector() {
  const tx = useInlineText()
  const [file, setFile] = useState<File | null>(null)
  const [info, setInfo] = useState<ProbeResult | null>(null)
  const [log, setLog] = useState('')
  const [working, setWorking] = useState(false)
  const [failed, setFailed] = useState(false)
  const busy = useRef(false)

  useEffect(() => () => disposeEngine(), [])

  const size = file ? sizeCheck(file.size) : 'ok'

  const run = async () => {
    if (!file || busy.current || size === 'refuse') return
    busy.current = true
    setWorking(true); setFailed(false); setInfo(null)
    try {
      const ext = (file.name.match(/\.([a-z0-9]+)$/i)?.[1] ?? 'bin').toLowerCase()
      const r = await probeFile(new Uint8Array(await file.arrayBuffer()), ext)
      setLog(r.log)
      if (r.info.streams.length === 0 && r.info.duration === undefined) setFailed(true)
      else setInfo(r.info)
    } catch {
      setFailed(true)
    } finally {
      busy.current = false
      setWorking(false)
    }
  }

  const v = info?.streams.find((s) => s.type === 'video')
  const a = info?.streams.find((s) => s.type === 'audio')
  const summary = info && [
    v ? tx(`Video: ${v.codec.toUpperCase()}${v.width ? `, ${v.width}x${v.height}` : ''}${v.fps ? `, ${v.fps} fps` : ''}.`, `Video: ${v.codec.toUpperCase()}${v.width ? `, ${v.width}x${v.height}` : ''}${v.fps ? `, ${v.fps} fps` : ''}.`) : tx('No video track.', 'Tidak ada trek video.'),
    a ? tx(`Audio: ${a.codec.toUpperCase()}${a.sampleRate ? `, ${a.sampleRate} Hz` : ''}${a.channels ? `, ${a.channels}` : ''}.`, `Audio: ${a.codec.toUpperCase()}${a.sampleRate ? `, ${a.sampleRate} Hz` : ''}${a.channels ? `, ${a.channels}` : ''}.`) : tx('No audio track.', 'Tidak ada trek audio.'),
    tx(`Length ${fmtDuration(info.duration)}${info.kbps ? `, about ${info.kbps} kb/s overall` : ''}.`, `Durasi ${fmtDuration(info.duration)}${info.kbps ? `, sekitar ${info.kbps} kb/s total` : ''}.`),
  ].join(' ')

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-muted-foreground">
          {tx('Shows what is inside a video or audio file: container, length, codecs, size and bitrate of each track. It does not change the file.', 'Menampilkan isi file video atau audio: kontainer, durasi, codec, ukuran, dan bitrate tiap trek. Tidak mengubah file.')}
        </p>
        <EngineGate>
          <FilePicker accept="video/*,audio/*,.mkv,.avi,.mov,.flac,.opus" onFiles={(fs) => { setFile(fs[0] ?? null); setInfo(null); setFailed(false) }} label={tx('Choose a media file', 'Pilih file media')} hint={tx('Drop, click or paste. Stays on your device.', 'Seret, klik, atau tempel. Tetap di perangkat Anda.')} />
          {file && (
            <Section title={tx('File', 'File')}>
              <p className="text-sm">{file.name} <span className="text-muted-foreground">({formatBytes(file.size)})</span></p>
              {size === 'warn' && <Notice tone="info">{tx('This file is over 500 MB. It is loaded into memory, so it may be slow or fail on weaker devices.', 'File ini lebih dari 500 MB. Dimuat ke memori, jadi bisa lambat atau gagal di perangkat yang lemah.')}</Notice>}
              {size === 'refuse' && <Notice tone="error">{tx('This file is over 2 GB. It is too large to inspect in the browser.', 'File ini lebih dari 2 GB. Terlalu besar untuk diperiksa di browser.')}</Notice>}
              <Btn variant="primary" onClick={run} disabled={working || size === 'refuse'}>
                {working ? <><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden /> {tx('Reading…', 'Membaca…')}</> : tx('Inspect', 'Periksa')}
              </Btn>
            </Section>
          )}
          {failed && <Notice tone="error">{tx('Could not read this file. It may be damaged or not a media file.', 'File ini tidak bisa dibaca. Mungkin rusak atau bukan file media.')}</Notice>}
          {info && (
            <Section title={tx('Result', 'Hasil')}>
              <p className="text-sm">{summary}</p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted-foreground">{tx('Container', 'Kontainer')}</dt><dd>{info.container || '-'}</dd>
                <dt className="text-muted-foreground">{tx('Duration', 'Durasi')}</dt><dd>{fmtDuration(info.duration)}</dd>
                <dt className="text-muted-foreground">{tx('Overall bitrate', 'Bitrate total')}</dt><dd>{info.kbps ? `${info.kbps} kb/s` : '-'}</dd>
              </dl>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">{tx('Streams', 'Trek')}</caption>
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th scope="col" className="py-1 pr-3">#</th>
                      <th scope="col" className="py-1 pr-3">{tx('Type', 'Jenis')}</th>
                      <th scope="col" className="py-1 pr-3">Codec</th>
                      <th scope="col" className="py-1 pr-3">{tx('Resolution', 'Resolusi')}</th>
                      <th scope="col" className="py-1 pr-3">FPS</th>
                      <th scope="col" className="py-1 pr-3">{tx('Sample rate', 'Sample rate')}</th>
                      <th scope="col" className="py-1 pr-3">{tx('Channels', 'Kanal')}</th>
                      <th scope="col" className="py-1">{tx('Bitrate', 'Bitrate')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {info.streams.map((s) => (
                      <tr key={s.index} className="border-b border-border/50">
                        <td className="py-1 pr-3">{s.index}</td>
                        <td className="py-1 pr-3">{s.type}</td>
                        <td className="py-1 pr-3">{s.codec}</td>
                        <td className="py-1 pr-3">{s.width ? `${s.width}x${s.height}` : '-'}</td>
                        <td className="py-1 pr-3">{s.fps ?? '-'}</td>
                        <td className="py-1 pr-3">{s.sampleRate ? `${s.sampleRate} Hz` : '-'}</td>
                        <td className="py-1 pr-3">{s.channels ?? '-'}</td>
                        <td className="py-1">{s.kbps ? `${s.kbps} kb/s` : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <details className="text-xs text-muted-foreground">
                <summary className="cursor-pointer">{tx('Raw engine log', 'Log mentah mesin')}</summary>
                <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap">{log}</pre>
              </details>
            </Section>
          )}
        </EngineGate>
      </Column>
    </Scroll>
  )
}
