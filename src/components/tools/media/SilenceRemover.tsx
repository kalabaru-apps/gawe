'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Scroll, Column, Section, Seg, Btn, Notice, Stat, CopyBtn } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { useInlineText } from '@/lib/i18n/inline'
import { computePeaks } from '@/lib/media/peaks'
import { encodeWav } from '@/lib/media/wav'
import { detectSilences, cutRanges, keepRanges, applyKeep, silencesCsv } from '@/lib/media/silence'
import { baseName, downloadBlob, formatBytes } from '@/lib/image/util'

const COLS = 1000, H = 120
const MAX_REFUSE = 2 * 1024 * 1024 * 1024
const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`

export default function SilenceRemover() {
  const tx = useInlineText()
  const [file, setFile] = useState<File | null>(null)
  const [data, setData] = useState<{ channels: Float32Array[]; sr: number } | null>(null)
  const [error, setError] = useState<{ en: string; id: string } | null>(null)
  const [thresh, setThresh] = useState(-45)
  const [minDur, setMinDur] = useState(0.5)
  const [pad, setPad] = useState(0.1)
  const [gap, setGap] = useState(0.3)
  const [mode, setMode] = useState<'remove' | 'shorten'>('remove')
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const len = data?.channels[0].length ?? 0
  const peaks = useMemo(() => (data ? computePeaks(data.channels[0], COLS) : null), [data])
  const silences = useMemo(() => (data ? detectSilences(data.channels, data.sr, thresh, minDur) : []), [data, thresh, minDur])
  const cuts = useMemo(() => (data ? cutRanges(silences, data.sr, mode, pad, gap) : []), [data, silences, mode, pad, gap])
  const removed = cuts.reduce((s, r) => s + r.end - r.start, 0)
  const sr = data?.sr ?? 1

  useEffect(() => {
    const c = canvasRef.current
    if (!c || !peaks || !len) return
    const g = c.getContext('2d')
    if (!g) return
    g.clearRect(0, 0, c.width, c.height)
    g.fillStyle = 'rgba(220, 38, 38, 0.22)'
    for (const r of silences) g.fillRect((r.start / len) * COLS, 0, Math.max(1, ((r.end - r.start) / len) * COLS), H)
    g.fillStyle = 'rgba(220, 38, 38, 0.35)'
    for (const r of cuts) g.fillRect((r.start / len) * COLS, 0, Math.max(1, ((r.end - r.start) / len) * COLS), H)
    g.fillStyle = getComputedStyle(c).color || '#888'
    const mid = H / 2
    for (let i = 0; i < COLS; i++) g.fillRect(i, mid - peaks.max[i] * mid, 1, Math.max(1, (peaks.max[i] - peaks.min[i]) * mid))
  }, [peaks, silences, cuts, len])

  const load = async (f: File | undefined) => {
    setData(null); setError(null); setFile(f ?? null)
    if (!f) return
    if (f.size > MAX_REFUSE) { setError({ en: 'This file is over 2 GB. It is too big to decode in the browser.', id: 'File ini lebih dari 2 GB. Terlalu besar untuk didekode di browser.' }); return }
    try {
      const ctx = new AudioContext()
      const b = await ctx.decodeAudioData(await f.arrayBuffer())
      await ctx.close()
      setData({ channels: Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i).slice()), sr: b.sampleRate })
    } catch {
      setError({ en: 'Could not read this audio. Try MP3, WAV, OGG, M4A or FLAC.', id: 'Audio tidak bisa dibaca. Coba MP3, WAV, OGG, M4A, atau FLAC.' })
    }
  }

  const exportWav = () => {
    if (!data || !file) return
    const out = applyKeep(data.channels, keepRanges(cuts, len))
    downloadBlob(new Blob([encodeWav(out, data.sr) as BlobPart], { type: 'audio/wav' }), `${baseName(file.name)}-trimmed.wav`)
  }
  const csv = silencesCsv(silences, sr)

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Finds quiet stretches in a recording, shows them on the waveform, and cuts them out or shortens them. It does not remove background noise, and exports WAV only.', 'Menemukan bagian sunyi dalam rekaman, menampilkannya pada gelombang, lalu memotong atau memendekkannya. Tidak menghapus noise latar, dan hanya ekspor WAV.')}
        </p>
        <FilePicker accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac" onFiles={(fs) => load(fs[0])} label={tx('Choose an audio file', 'Pilih file audio')} hint={tx('Drop, click or paste. Stays on your device.', 'Seret, klik, atau tempel. Tetap di perangkat Anda.')} />
        {error && <Notice tone="error">{tx(error.en, error.id)}</Notice>}
        {!data && !error && <Notice tone="info">{tx('Pick a recording (a podcast, lecture or voice memo works well) to see where the silences are.', 'Pilih rekaman (podcast, kuliah, atau memo suara cocok) untuk melihat letak bagian sunyi.')}</Notice>}
        {data && file && (
          <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6 lg:space-y-0">
            <div className="space-y-4">
              <Section title={tx('Detection', 'Deteksi')}>
                <p className="text-sm">{file.name} <span className="text-d-muted">({formatBytes(file.size)}, {fmt(len / sr)}, {sr} Hz)</span></p>
                <NumberSlider showLabel label={tx('Silence threshold (dBFS)', 'Ambang sunyi (dBFS)')} value={thresh} onChange={setThresh} min={-80} max={-10} step={1} unit="dB" />
                <NumberSlider showLabel label={tx('Minimum silence length', 'Panjang sunyi minimum')} value={minDur} onChange={setMinDur} min={0.1} max={5} step={0.1} unit="s" />
                <p className="text-xs text-d-muted">{tx('Level is measured as RMS in 10 ms windows. Raise the threshold if too little is found; lower it if speech is being cut.', 'Level diukur sebagai RMS pada jendela 10 md. Naikkan ambang jika terlalu sedikit ditemukan; turunkan jika ucapan ikut terpotong.')}</p>
              </Section>
              <Section title={tx('Cutting', 'Pemotongan')}>
                <Seg label={tx('Mode', 'Mode')} value={mode} onChange={setMode} options={[{ value: 'remove', label: tx('Remove silence', 'Hapus sunyi') }, { value: 'shorten', label: tx('Shorten to a gap', 'Pendekkan jadi jeda') }]} />
                <NumberSlider showLabel label={tx('Padding kept around speech', 'Bantalan di sekitar ucapan')} value={pad} onChange={setPad} min={0} max={1} step={0.05} unit="s" />
                {mode === 'shorten' && <NumberSlider showLabel label={tx('Gap left in place of each silence', 'Jeda pengganti tiap bagian sunyi')} value={gap} onChange={setGap} min={0} max={2} step={0.05} unit="s" />}
                <p className="text-xs text-d-muted">{tx('Cuts are hard joins. If you hear clicks, increase padding.', 'Pemotongan berupa sambungan keras. Jika terdengar klik, tambah bantalan.')}</p>
              </Section>
            </div>
            <div className="space-y-4">
              <Section title={tx('Waveform', 'Gelombang')}>
                <div className="h-[120px] w-full rounded-d border border-d-border bg-d-raised text-d-muted">
                  <canvas ref={canvasRef} width={COLS} height={H} className="h-full w-full" role="img" aria-label={tx(`Waveform with ${silences.length} silent regions shaded`, `Gelombang dengan ${silences.length} bagian sunyi diarsir`)} />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <Stat label={tx('Silences', 'Bagian sunyi')} value={String(silences.length)} />
                  <Stat label={tx('Time saved', 'Waktu terhemat')} value={fmt(removed / sr)} note={len ? `${((removed / len) * 100).toFixed(1)}%` : ''} />
                  <Stat label={tx('New length', 'Durasi baru')} value={fmt((len - removed) / sr)} />
                </div>
                <Btn variant="primary" onClick={exportWav} disabled={!cuts.length}>{tx('Download WAV', 'Unduh WAV')}</Btn>
                {!cuts.length && <p className="text-xs text-d-muted">{tx('Nothing to cut with these settings.', 'Tidak ada yang dipotong dengan pengaturan ini.')}</p>}
              </Section>
              <Section title={tx('Detected silences', 'Bagian sunyi terdeteksi')} actions={silences.length ? <CopyBtn value={csv} label={tx('Copy CSV', 'Salin CSV')} /> : undefined}>
                {silences.length === 0 ? <p className="text-sm text-d-muted">{tx('None found.', 'Tidak ditemukan.')}</p> : (
                  <div className="max-h-72 overflow-auto rounded-d border border-d-border">
                    <table className="w-full text-left text-sm tabular-nums">
                      <thead className="sticky top-0 bg-d-raised"><tr><th className="p-2">{tx('Start', 'Mulai')}</th><th className="p-2">{tx('End', 'Selesai')}</th><th className="p-2">{tx('Length', 'Panjang')}</th></tr></thead>
                      <tbody>{silences.map((r, i) => <tr key={i} className="border-t border-d-border"><td className="p-2">{fmt(r.start / sr)}</td><td className="p-2">{fmt(r.end / sr)}</td><td className="p-2">{((r.end - r.start) / sr).toFixed(2)} s</td></tr>)}</tbody>
                    </table>
                  </div>
                )}
              </Section>
            </div>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
