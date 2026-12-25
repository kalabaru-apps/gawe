'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Play, Square, Trash2 } from 'lucide-react'
import { Scroll, Column, Section, Seg, Btn, Notice, Field, Select, Stat, IconBtn, TextInput } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { mixClips, type Clip, type Join } from '@/lib/media/mix'
import { integratedLufs, samplePeakDb, truePeakDb, normaliseGainDb, dbToGain, applyGain } from '@/lib/media/loudness'
import { encodeWav } from '@/lib/media/wav'
import { downloadBlob, formatBytes } from '@/lib/image/util'

interface Item { id: number; name: string; size: number; clip: Clip }
interface Built { channels: Float32Array[]; sampleRate: number; lufs: number; peak: number; tp: number }
const MAX_FILE = 300 * 1024 * 1024
const fmtDb = (v: number, unit: string) => (Number.isFinite(v) ? `${v.toFixed(1)} ${unit}` : '-inf')
const fmtTime = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`

export default function AudioMerge() {
  const tx = useInlineText()
  const [items, setItems] = useState<Item[]>([])
  const [joins, setJoins] = useState<Record<number, Join>>({})
  const [target, setTarget] = useState('off')
  const [built, setBuilt] = useState<Built | null>(null)
  const [busy, setBusy] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState<{ en: string; id: string } | null>(null)
  const nextId = useRef(1)
  const ctxRef = useRef<AudioContext | null>(null)
  const srcRef = useRef<AudioBufferSourceNode | null>(null)

  useEffect(() => () => { try { srcRef.current?.stop() } catch { /* stopped */ } ctxRef.current?.close().catch(() => {}) }, [])
  const getCtx = () => ctxRef.current ?? (ctxRef.current = new AudioContext())
  const stopPlay = () => { try { srcRef.current?.stop() } catch { /* stopped */ } srcRef.current = null; setPlaying(false) }

  const add = async (files: File[]) => {
    setError(null); setBusy(true); stopPlay(); setBuilt(null)
    const ctx = getCtx()
    const added: Item[] = []
    for (const f of files) {
      if (f.size > MAX_FILE) { setError({ en: `${f.name} is over 300 MB and was skipped.`, id: `${f.name} lebih dari 300 MB dan dilewati.` }); continue }
      try {
        const b = await ctx.decodeAudioData(await f.arrayBuffer())
        added.push({ id: nextId.current++, name: f.name, size: f.size, clip: { channels: Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, i) => b.getChannelData(i).slice()), sampleRate: b.sampleRate } })
      } catch {
        setError({ en: `Could not read ${f.name}. Try MP3, WAV, OGG, M4A or FLAC.`, id: `${f.name} tidak bisa dibaca. Coba MP3, WAV, OGG, M4A, atau FLAC.` })
      }
    }
    setItems((cur) => [...cur, ...added])
    setBusy(false)
  }

  const move = (i: number, d: number) => { stopPlay(); setBuilt(null); setItems((cur) => { const a = [...cur], j = i + d; if (j < 0 || j >= a.length) return cur; [a[i], a[j]] = [a[j], a[i]]; return a }) }
  const remove = (id: number) => { stopPlay(); setBuilt(null); setItems((cur) => cur.filter((x) => x.id !== id)) }
  const joinOf = (id: number): Join => joins[id] ?? { mode: 'gap', seconds: 0 }
  const setJoin = (id: number, j: Partial<Join>) => { setBuilt(null); setJoins((cur) => ({ ...cur, [id]: { ...joinOf(id), ...j } })) }
  const applyAll = (mode: 'gap' | 'crossfade', seconds: number) => { setBuilt(null); setJoins(Object.fromEntries(items.slice(1).map((it) => [it.id, { mode, seconds }]))) }

  const build = async () => {
    if (!items.length) return
    stopPlay(); setBusy(true)
    await new Promise((r) => setTimeout(r, 30)) // let the busy state paint
    const sr = getCtx().sampleRate
    const channels = mixClips(items.map((i) => i.clip), items.slice(1).map((it) => joinOf(it.id)), sr)
    setBuilt({ channels, sampleRate: sr, lufs: integratedLufs(channels, sr), peak: samplePeakDb(channels), tp: truePeakDb(channels) })
    setBusy(false)
  }

  const gainDb = built && target !== 'off' ? normaliseGainDb(built.lufs, Number(target)) : 0
  const afterTp = built ? built.tp + gainDb : -Infinity
  const finalChannels = () => (built ? (gainDb ? applyGain(built.channels, dbToGain(gainDb)) : built.channels) : [])

  const preview = () => {
    if (playing) { stopPlay(); return }
    if (!built) return
    const ctx = getCtx()
    void ctx.resume()
    const ch = finalChannels()
    const b = ctx.createBuffer(2, Math.max(1, ch[0].length), built.sampleRate)
    ch.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i))
    const s = ctx.createBufferSource()
    s.buffer = b; s.connect(ctx.destination)
    s.onended = () => { if (srcRef.current === s) { srcRef.current = null; setPlaying(false) } }
    srcRef.current = s; s.start(); setPlaying(true)
  }
  const exportWav = () => { if (built) downloadBlob(new Blob([encodeWav(finalChannels(), built.sampleRate) as BlobPart], { type: 'audio/wav' }), 'merged.wav') }
  const total = built ? built.channels[0].length / built.sampleRate : 0

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Joins several audio files into one with a gap or crossfade between them, measures loudness (LUFS) and can level it to a target. It exports WAV only; use Audio Converter for MP3 or M4A.', 'Menggabungkan beberapa file audio menjadi satu dengan jeda atau crossfade, mengukur kenyaringan (LUFS), dan bisa menyamakannya ke target. Hanya ekspor WAV; pakai Konverter Audio untuk MP3 atau M4A.')}
        </p>
        <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6 lg:space-y-0">
          <div className="space-y-4">
            <FilePicker multiple accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac" onFiles={add} disabled={busy} label={tx('Add audio files', 'Tambah file audio')} hint={tx('Drop, click or paste. Stays on your device.', 'Seret, klik, atau tempel. Tetap di perangkat Anda.')} />
            {error && <Notice tone="error">{tx(error.en, error.id)}</Notice>}
            {items.length === 0 && <Notice tone="info">{tx('Add two or more files to start. The order below is the order of the result.', 'Tambahkan dua file atau lebih. Urutan di bawah adalah urutan hasil.')}</Notice>}
            {items.length > 1 && (
              <Section title={tx('Set all joins', 'Atur semua sambungan')}>
                <div className="flex flex-wrap gap-2">
                  <Btn size="sm" onClick={() => applyAll('gap', 0)}>{tx('No gap', 'Tanpa jeda')}</Btn>
                  <Btn size="sm" onClick={() => applyAll('gap', 1)}>{tx('1 s gap', 'Jeda 1 d')}</Btn>
                  <Btn size="sm" onClick={() => applyAll('crossfade', 2)}>{tx('2 s crossfade', 'Crossfade 2 d')}</Btn>
                </div>
              </Section>
            )}
            {items.length > 0 && (
              <Section title={tx('Order', 'Urutan')}>
                <ol className="space-y-2">
                  {items.map((it, i) => (
                    <li key={it.id} className="space-y-2">
                      {i > 0 && (
                        <div className="flex flex-wrap items-center gap-2 rounded-d border border-dashed border-d-border p-2">
                          <Seg label={tx('Join type', 'Jenis sambungan')} value={joinOf(it.id).mode} onChange={(m) => setJoin(it.id, { mode: m })} options={[{ value: 'gap', label: tx('Gap', 'Jeda') }, { value: 'crossfade', label: 'Crossfade' }]} />
                          <TextInput type="number" min={0} max={30} step={0.1} inputMode="decimal" className="!w-24" aria-label={tx('Join seconds', 'Detik sambungan')} value={joinOf(it.id).seconds} onChange={(e) => setJoin(it.id, { seconds: Math.max(0, Math.min(30, Number(e.target.value) || 0)) })} />
                          <span className="text-xs text-d-muted">{tx('seconds', 'detik')}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-2 rounded-d border border-d-border bg-d-raised p-2">
                        <span className="w-6 text-center font-mono text-xs text-d-muted">{i + 1}</span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm">{it.name}</p>
                          <p className="text-xs text-d-muted">{fmtTime(it.clip.channels[0].length / it.clip.sampleRate)} · {formatBytes(it.size)}</p>
                        </div>
                        <IconBtn label={tx('Move up', 'Naik')} onClick={() => move(i, -1)} disabled={i === 0}><ArrowUp className="h-4 w-4" aria-hidden /></IconBtn>
                        <IconBtn label={tx('Move down', 'Turun')} onClick={() => move(i, 1)} disabled={i === items.length - 1}><ArrowDown className="h-4 w-4" aria-hidden /></IconBtn>
                        <IconBtn label={tx('Remove', 'Hapus')} onClick={() => remove(it.id)}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                      </div>
                    </li>
                  ))}
                </ol>
              </Section>
            )}
            <Btn variant="primary" onClick={build} disabled={!items.length || busy}>{busy ? tx('Working...', 'Memproses...') : tx('Build mix and measure', 'Buat gabungan dan ukur')}</Btn>
          </div>
          <div className="space-y-4">
            {!built && <Notice tone="info">{tx('Press "Build mix and measure" to see loudness and export.', 'Tekan "Buat gabungan dan ukur" untuk melihat kenyaringan dan mengekspor.')}</Notice>}
            {built && (
              <>
                <Section title={tx('Loudness', 'Kenyaringan')}>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Stat label={tx('Integrated', 'Terintegrasi')} value={fmtDb(built.lufs, 'LUFS')} />
                    <Stat label={tx('Sample peak', 'Puncak sampel')} value={fmtDb(built.peak, 'dBFS')} />
                    <Stat label={tx('True peak (approx.)', 'Puncak sejati (perkiraan)')} value={fmtDb(built.tp, 'dBTP')} />
                    <Stat label={tx('Length', 'Durasi')} value={fmtTime(total)} />
                  </div>
                  <p className="text-xs text-d-muted">{tx('ITU-R BS.1770 K-weighting with gating. Useful for levelling; the true peak uses a short 4x filter, so treat it as an estimate, not a certified reading.', 'Pembobotan-K ITU-R BS.1770 dengan gating. Berguna untuk menyamakan level; puncak sejati memakai filter 4x pendek, jadi anggap sebagai perkiraan, bukan hasil bersertifikat.')}</p>
                </Section>
                <Section title={tx('Level to a target', 'Samakan ke target')}>
                  <Field id="am-target" label={tx('Target loudness', 'Target kenyaringan')}>
                    <Select id="am-target" value={target} onChange={(e) => setTarget(e.target.value)}>
                      <option value="off">{tx('No change', 'Tanpa perubahan')}</option>
                      <option value="-14">-14 LUFS ({tx('streaming', 'streaming')})</option>
                      <option value="-16">-16 LUFS ({tx('podcast', 'podcast')})</option>
                      <option value="-23">-23 LUFS ({tx('broadcast', 'siaran')})</option>
                    </Select>
                  </Field>
                  {target !== 'off' && Number.isFinite(built.lufs) && <p className="text-sm">{tx('Gain applied', 'Penguatan')}: {gainDb >= 0 ? '+' : ''}{gainDb.toFixed(1)} dB</p>}
                  {afterTp > 0 && <Notice tone="error">{tx('This gain pushes peaks above 0 dBFS, so the WAV will clip. Pick a lower target.', 'Penguatan ini membuat puncak melewati 0 dBFS, sehingga WAV akan pecah. Pilih target lebih rendah.')}</Notice>}
                  {afterTp > -1 && afterTp <= 0 && <Notice tone="info">{tx('Peaks end above -1 dBTP. Some platforms prefer more headroom.', 'Puncak berakhir di atas -1 dBTP. Sebagian platform menginginkan ruang lebih.')}</Notice>}
                  <div className="flex flex-wrap gap-2">
                    <Btn onClick={preview}>{playing ? <><Square className="h-4 w-4" aria-hidden /> {tx('Stop', 'Berhenti')}</> : <><Play className="h-4 w-4" aria-hidden /> {tx('Preview', 'Putar')}</>}</Btn>
                    <Btn variant="primary" onClick={exportWav}>{tx('Download WAV', 'Unduh WAV')}</Btn>
                  </div>
                  <p className="text-xs text-d-muted">{tx('Need MP3 or M4A? Open the result in Audio Converter.', 'Butuh MP3 atau M4A? Buka hasilnya di Konverter Audio.')}</p>
                </Section>
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
