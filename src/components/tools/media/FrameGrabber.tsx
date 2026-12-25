'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Scroll, Column, Section, Seg, Btn, Notice, Field } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { useInlineText } from '@/lib/i18n/inline'
import { evenTimes, gridPositions, gridSize, stamp, DEFAULT_FPS } from '@/lib/media/frames'
import { sizeCheck } from '@/lib/media/extract'
import { zipBlobs } from '@/lib/zip'
import { canvasToBlob, downloadBlob, formatBytes } from '@/lib/image/util'

type Fmt = 'png' | 'jpeg'

function seekTo(v: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((resolve) => {
    if (Math.abs(v.currentTime - t) < 0.001) { resolve(); return }
    v.addEventListener('seeked', () => resolve(), { once: true })
    v.currentTime = t
  })
}

function drawFrame(v: HTMLVideoElement, w?: number): HTMLCanvasElement {
  const scale = w ? w / v.videoWidth : 1
  const c = document.createElement('canvas')
  c.width = Math.round(v.videoWidth * scale)
  c.height = Math.round(v.videoHeight * scale)
  c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height)
  return c
}

export default function FrameGrabber() {
  const tx = useInlineText()
  const videoRef = useRef<HTMLVideoElement>(null)
  const urlRef = useRef<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [duration, setDuration] = useState(0)
  const [time, setTime] = useState(0)
  const [fmt, setFmt] = useState<Fmt>('png')
  const [count, setCount] = useState(12)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<{ en: string; id: string } | null>(null)

  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current) }, [])

  const size = file ? sizeCheck(file.size) : 'ok'
  const step = 1 / DEFAULT_FPS

  const onFile = (fs: File[]) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    const f = fs[0] ?? null
    const u = f && sizeCheck(f.size) !== 'refuse' ? URL.createObjectURL(f) : null
    urlRef.current = u
    setFile(f); setUrl(u); setDuration(0); setTime(0); setError(null)
  }

  const scrub = (t: number) => {
    const v = videoRef.current
    if (!v) return
    const c = Math.max(0, Math.min(duration, t))
    v.currentTime = c
    setTime(c)
  }

  const ready = () => {
    const v = videoRef.current
    if (!v || !v.videoWidth) { setError({ en: 'This browser cannot play that video. Try MP4 (H.264) or WebM.', id: 'Browser ini tidak bisa memutar video itu. Coba MP4 (H.264) atau WebM.' }); return false }
    return true
  }

  const grab = async () => {
    const v = videoRef.current
    if (!v || !ready()) return
    setError(null)
    const blob = await canvasToBlob(drawFrame(v), fmt === 'png' ? 'image/png' : 'image/jpeg', 0.92)
    if (blob && file) downloadBlob(blob, `${file.name.replace(/\.[^./\\]+$/, '') || 'video'}-${stamp(v.currentTime).replace(/[:.]/g, '-')}.${fmt === 'png' ? 'png' : 'jpg'}`)
  }

  const collect = async (cellW: number, sheet: boolean) => {
    const v = videoRef.current
    if (!v || !file || !ready()) return
    setWorking(true); setError(null)
    const back = v.currentTime
    v.pause()
    try {
      const times = evenTimes(duration, count)
      const base = file.name.replace(/\.[^./\\]+$/, '') || 'video'
      const frames: HTMLCanvasElement[] = []
      for (const t of times) { await seekTo(v, t); frames.push(drawFrame(v, cellW)) }
      if (sheet) {
        const cols = 4, gap = 8, cw = frames[0].width, ch = frames[0].height
        const { width, height } = gridSize(frames.length, cols, cw, ch, gap)
        const out = document.createElement('canvas')
        out.width = width; out.height = height
        const g = out.getContext('2d')
        if (!g) return
        g.fillStyle = '#111'; g.fillRect(0, 0, width, height)
        const pos = gridPositions(frames.length, cols, cw, ch, gap)
        g.font = `${Math.max(12, Math.round(cw / 16))}px sans-serif`; g.textBaseline = 'bottom'
        frames.forEach((f, i) => {
          g.drawImage(f, pos[i].x, pos[i].y)
          const label = stamp(times[i]), pad = 4, tw = g.measureText(label).width
          g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(pos[i].x, pos[i].y + ch - parseInt(g.font) - pad * 2, tw + pad * 2, parseInt(g.font) + pad * 2)
          g.fillStyle = '#fff'; g.fillText(label, pos[i].x + pad, pos[i].y + ch - pad)
        })
        const blob = await canvasToBlob(out, 'image/png')
        if (blob) downloadBlob(blob, `${base}-contact-sheet.png`)
      } else {
        const blobs = await Promise.all(frames.map((f) => canvasToBlob(f, 'image/png')))
        const files = blobs.flatMap((b, i) => (b ? [{ name: `${base}-${String(i + 1).padStart(2, '0')}-${stamp(times[i]).replace(/[:.]/g, '-')}.png`, blob: b }] : []))
        downloadBlob(await zipBlobs(files), `${base}-frames.zip`)
      }
    } catch {
      setError({ en: 'Could not capture frames from this video.', id: 'Gagal mengambil frame dari video ini.' })
    } finally {
      await seekTo(v, back)
      setWorking(false)
    }
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-muted-foreground">
          {tx('Saves still frames from a video as PNG or JPEG, or builds a contact sheet with timestamps. It does not edit or re-encode video.', 'Menyimpan frame diam dari video sebagai PNG atau JPEG, atau membuat contact sheet dengan penanda waktu. Tidak menyunting atau meng-encode ulang video.')}
        </p>
        <FilePicker accept="video/*" onFiles={onFile} label={tx('Choose a video', 'Pilih video')} hint={tx('Drop, click or paste. Stays on your device.', 'Seret, klik, atau tempel. Tetap di perangkat Anda.')} />
        {size === 'warn' && <Notice tone="info">{tx('This file is over 500 MB. It may be slow or fail on weaker devices.', 'File ini lebih dari 500 MB. Bisa lambat atau gagal di perangkat yang lemah.')}</Notice>}
        {size === 'refuse' && <Notice tone="error">{tx('This file is over 2 GB. It is too large to open in the browser.', 'File ini lebih dari 2 GB. Terlalu besar untuk dibuka di browser.')}</Notice>}
        {file && url && (
          <Section title={tx('Preview', 'Pratinjau')}>
            <p className="text-sm">{file.name} <span className="text-muted-foreground">({formatBytes(file.size)})</span></p>
            <video
              ref={videoRef} src={url} muted playsInline preload="metadata" className="max-h-96 w-full rounded bg-black"
              onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
              onSeeked={(e) => setTime(e.currentTarget.currentTime)}
              onError={() => setError({ en: 'This browser cannot play that video. Try MP4 (H.264) or WebM.', id: 'Browser ini tidak bisa memutar video itu. Coba MP4 (H.264) atau WebM.' })}
            />
            <Field id="fg-time" label={`${tx('Position', 'Posisi')}: ${stamp(time)} / ${stamp(duration)}`}>
              <input
                id="fg-time" type="range" min={0} max={duration || 1} step={step} value={time} disabled={!duration}
                onChange={(e) => scrub(Number(e.target.value))}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); scrub(time + (e.key === 'ArrowRight' ? step : -step)) }
                }}
                className="min-h-11 w-full"
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Btn variant="secondary" onClick={() => scrub(time - step)} disabled={!duration}>{tx('Previous frame', 'Frame sebelumnya')}</Btn>
              <Btn variant="secondary" onClick={() => scrub(time + step)} disabled={!duration}>{tx('Next frame', 'Frame berikutnya')}</Btn>
            </div>
            <p className="text-xs text-muted-foreground">{tx('Left and right arrows step one frame (assumes 30 fps).', 'Panah kiri dan kanan maju satu frame (anggap 30 fps).')}</p>
            <Field id="fg-fmt" label={tx('Image format', 'Format gambar')}>
              <Seg label={tx('Image format', 'Format gambar')} value={fmt} onChange={setFmt} options={[{ value: 'png', label: 'PNG' }, { value: 'jpeg', label: 'JPEG' }]} />
            </Field>
            <Btn variant="primary" onClick={grab} disabled={!duration || working}>{tx('Grab frame', 'Ambil frame')}</Btn>
          </Section>
        )}
        {file && url && duration > 0 && (
          <Section title={tx('Contact sheet and frame set', 'Contact sheet dan kumpulan frame')}>
            <NumberSlider showLabel label={tx('Number of frames', 'Jumlah frame')} value={count} onChange={setCount} min={4} max={24} />
            <div className="flex flex-wrap gap-2">
              <Btn variant="primary" onClick={() => collect(320, true)} disabled={working}>
                {working ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden /> : tx('Contact sheet (PNG)', 'Contact sheet (PNG)')}
              </Btn>
              <Btn variant="secondary" onClick={() => collect(0, false)} disabled={working}>{tx('Frames as ZIP', 'Frame sebagai ZIP')}</Btn>
            </div>
          </Section>
        )}
        {error && <Notice tone="error">{tx(error.en, error.id)}</Notice>}
      </Column>
    </Scroll>
  )
}
