'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, Redo2, Undo2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, Notice, Field, TextInput, Switch } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { useInlineText } from '@/lib/i18n/inline'
import { canvasToBlob, downloadBlob, loadImage } from '@/lib/image/util'
import { penWidth, trimBounds, stampSvg, STAMP_W, STAMP_H } from '@/lib/image/signature'

// Logical pad size. Strokes are stored in these units so the export is resolution independent.
const LW = 600
const LH = 240
const PAD_MARGIN = 8
const INKS = { black: '#111827', blue: '#1d3b8b', red: '#9f1d1d' } as const
type Ink = keyof typeof INKS
interface Pt { x: number; y: number; w: number }
interface Stroke { color: string; pts: Pt[] }

function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke, k: number) {
  const p = s.pts
  ctx.strokeStyle = s.color
  ctx.fillStyle = s.color
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (p.length === 1) {
    ctx.beginPath()
    ctx.arc(p[0].x * k, p[0].y * k, (p[0].w * k) / 2, 0, Math.PI * 2)
    ctx.fill()
    return
  }
  for (let i = 1; i < p.length; i++) {
    ctx.beginPath()
    ctx.lineWidth = ((p[i - 1].w + p[i].w) / 2) * k
    ctx.moveTo(p[i - 1].x * k, p[i - 1].y * k)
    ctx.lineTo(p[i].x * k, p[i].y * k)
    ctx.stroke()
  }
}

function newCanvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

/** Stamp as a transparent PNG at `scale` times its SVG size. */
async function stampCanvas(o: { company: string; date: string; color: string }, scale: number) {
  const url = URL.createObjectURL(new Blob([stampSvg(o)], { type: 'image/svg+xml' }))
  try {
    const img = await loadImage(url)
    const c = newCanvas(STAMP_W * scale, STAMP_H * scale)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return c
  } finally {
    URL.revokeObjectURL(url)
  }
}

export default function SignaturePad({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [undone, setUndone] = useState<Stroke[]>([])
  const [live, setLive] = useState<Stroke | null>(null)
  const [ink, setInk] = useState<Ink>(initialState?.ink === 'blue' || initialState?.ink === 'red' ? initialState.ink : 'black')
  const [base, setBase] = useState(typeof initialState?.width === 'number' ? Math.min(8, Math.max(1, initialState.width)) : 3)
  const [company, setCompany] = useState('')
  // Local calendar date (toISOString would give yesterday for early-morning users in UTC+).
  const [date, setDate] = useState(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10))
  const [withStamp, setWithStamp] = useState(false)
  const [size, setSize] = useState('')
  const [notice, setNotice] = useState('')

  // Redraw the pad whenever strokes change. Canvas backing store follows devicePixelRatio.
  useEffect(() => {
    const c = canvasRef.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    const dpr = window.devicePixelRatio || 1
    c.width = LW * dpr
    c.height = LH * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, LW, LH)
    for (const s of strokes) drawStroke(ctx, s, 1)
    if (live) drawStroke(ctx, live, 1)
  }, [strokes, live])

  const toPad = (e: React.PointerEvent<HTMLCanvasElement>): Pt => {
    const r = e.currentTarget.getBoundingClientRect()
    return {
      x: ((e.clientX - r.left) * LW) / r.width,
      y: ((e.clientY - r.top) * LH) / r.height,
      w: penWidth(base, e.pressure, e.pointerType),
    }
  }

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    e.currentTarget.setPointerCapture(e.pointerId)
    drawing.current = true
    setUndone([])
    setLive({ color: INKS[ink], pts: [toPad(e)] })
  }
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return
    const p = toPad(e)
    setLive((s) => (s ? { ...s, pts: [...s.pts, p] } : s))
  }
  const finish = () => {
    if (!drawing.current) return
    drawing.current = false
    if (live && live.pts.length) setStrokes((list) => [...list, live])
    setLive(null)
  }

  const undo = () => {
    const last = strokes[strokes.length - 1]
    if (!last) return
    setStrokes((s) => s.slice(0, -1))
    setUndone((u) => [last, ...u])
  }
  const redo = () => {
    const [first, ...rest] = undone
    if (!first) return
    setUndone(rest)
    setStrokes((s) => [...s, first])
  }
  const clear = () => { setStrokes([]); setUndone([]) }

  /** Build the export canvas: ink trimmed to its content, optional stamp to the right. */
  const render = async (scale: number, stamp: boolean): Promise<HTMLCanvasElement | null> => {
    const ink0 = newCanvas(LW * scale, LH * scale)
    const ictx = ink0.getContext('2d')!
    for (const s of strokes) drawStroke(ictx, s, scale)
    const box = trimBounds(ictx.getImageData(0, 0, ink0.width, ink0.height).data, ink0.width, ink0.height, Math.round(PAD_MARGIN * scale))
    if (!box) return null
    const useStamp = stamp && (company.trim() !== '' || date !== '')
    const st = useStamp ? await stampCanvas({ company: company.trim(), date, color: INKS[ink] }, scale) : null
    const sw = st ? st.width * 0.5 : 0
    const sh = st ? st.height * 0.5 : 0
    const gap = st ? 12 * scale : 0
    const out = newCanvas(box.w + (st ? gap + sw : 0), Math.max(box.h, sh))
    const octx = out.getContext('2d')!
    octx.drawImage(ink0, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h)
    if (st) octx.drawImage(st, box.w + gap, (out.height - sh) / 2, sw, sh)
    return out
  }

  const exportSig = async (scale: number) => {
    const c = await render(scale, withStamp)
    if (!c) { setNotice(tx('Draw a signature first.', 'Buat tanda tangan dulu.')); return }
    const blob = await canvasToBlob(c, 'image/png')
    if (!blob) return
    setNotice('')
    setSize(`${c.width} × ${c.height} px`)
    downloadBlob(blob, `signature-${scale}x.png`)
    onOutput({ ink, width: base }, { exported: `${scale}x`, stamp: withStamp })
  }

  const exportStamp = async () => {
    if (!company.trim() && !date) { setNotice(tx('Enter a company name or date for the stamp.', 'Isi nama perusahaan atau tanggal untuk cap.')); return }
    const c = await stampCanvas({ company: company.trim(), date, color: INKS[ink] }, 2)
    const blob = await canvasToBlob(c, 'image/png')
    if (!blob) return
    setNotice('')
    downloadBlob(blob, 'stamp-2x.png')
    onOutput({ ink }, { exported: 'stamp-2x' })
  }

  return (
    <Scroll>
      <Column width="lg">
        <section className="flex flex-col gap-2">
          <p className="text-sm text-d-muted">
            {tx(
              'Draw a signature with a mouse, finger or pen, then save it as a transparent PNG. You can also make a text stamp with a company name and date.',
              'Buat tanda tangan dengan mouse, jari, atau pena, lalu simpan sebagai PNG transparan. Anda juga bisa membuat cap teks dengan nama perusahaan dan tanggal.',
            )}
          </p>
          <p className="text-sm text-d-muted">
            {tx(
              'It does not verify identity and is not a certified electronic signature. The drawing never leaves your device.',
              'Ini tidak memverifikasi identitas dan bukan tanda tangan elektronik tersertifikasi. Gambar tidak pernah meninggalkan perangkat Anda.',
            )}
          </p>
        </section>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-4">
            <div className="relative w-full overflow-hidden rounded-d border border-d-border bg-d-raised" style={{ aspectRatio: `${LW} / ${LH}` }}>
              <canvas
                ref={canvasRef}
                role="img"
                aria-label={tx('Signature area. Draw with a pointer.', 'Area tanda tangan. Gambar dengan penunjuk.')}
                className="touch-none block h-full w-full cursor-crosshair"
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={finish}
                onPointerCancel={finish}
                onPointerLeave={finish}
              />
              {strokes.length === 0 && !live && (
                <span className="pointer-events-none absolute inset-x-6 bottom-6 border-b border-dashed border-d-muted/60 pb-1 text-center text-sm text-d-muted">
                  {tx('Sign here', 'Tanda tangan di sini')}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Btn size="md" onClick={undo} disabled={strokes.length === 0}><Undo2 className="h-4 w-4" aria-hidden />{tx('Undo', 'Batalkan')}</Btn>
              <Btn size="md" onClick={redo} disabled={undone.length === 0}><Redo2 className="h-4 w-4" aria-hidden />{tx('Redo', 'Ulangi')}</Btn>
              <Btn size="md" variant="quiet" onClick={clear} disabled={strokes.length === 0}>{tx('Clear', 'Hapus')}</Btn>
            </div>
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">{tx('Pen colour', 'Warna pena')}</span>
                <Seg<Ink>
                  label={tx('Pen colour', 'Warna pena')}
                  value={ink}
                  onChange={setInk}
                  options={[
                    { value: 'black', label: tx('Black', 'Hitam') },
                    { value: 'blue', label: tx('Blue', 'Biru') },
                    { value: 'red', label: tx('Red', 'Merah') },
                  ]}
                />
              </div>
              <NumberSlider label={tx('Pen width', 'Ketebalan pena')} showLabel value={base} onChange={setBase} min={1} max={8} step={0.5} unit="px" />
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <Section title={tx('Stamp (optional)', 'Cap (opsional)')}>
              <Field id="stamp-company" label={tx('Company name', 'Nama perusahaan')} hint={tx('Shown in the top half of the stamp.', 'Ditampilkan di bagian atas cap.')}>
                <TextInput id="stamp-company" value={company} onChange={(e) => setCompany(e.target.value)} maxLength={60} placeholder={tx('PT Contoh Maju', 'PT Contoh Maju')} />
              </Field>
              <Field id="stamp-date" label={tx('Date', 'Tanggal')}>
                <TextInput id="stamp-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Switch checked={withStamp} onChange={setWithStamp} label={tx('Place stamp next to signature in the export', 'Letakkan cap di samping tanda tangan saat ekspor')} />
              <div>
                <Btn size="md" onClick={() => void exportStamp()}><Download className="h-4 w-4" aria-hidden />{tx('Download stamp PNG', 'Unduh cap PNG')}</Btn>
              </div>
            </Section>

            <Section title={tx('Export signature', 'Ekspor tanda tangan')}>
              <div className="flex flex-wrap gap-2">
                <Btn variant="primary" size="md" onClick={() => void exportSig(1)} disabled={strokes.length === 0}>
                  <Download className="h-4 w-4" aria-hidden />PNG 1x
                </Btn>
                <Btn variant="primary" size="md" onClick={() => void exportSig(2)} disabled={strokes.length === 0}>
                  <Download className="h-4 w-4" aria-hidden />PNG 2x
                </Btn>
              </div>
              {size && <p className="text-sm text-d-muted">{tx('Last export', 'Ekspor terakhir')}: {size}</p>}
            </Section>
          </div>
        </div>

        {notice && <Notice tone="error">{notice}</Notice>}
      </Column>
    </Scroll>
  )
}
