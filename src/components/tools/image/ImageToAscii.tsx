'use client'

import { useEffect, useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Seg, Btn, Notice, Field, TextInput, Switch, CopyBtn } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from './shared/NumberSlider'
import { baseName, canvasToBlob, downloadBlob, loadImage } from '@/lib/image/util'
import { RAMPS, gridSize, toAscii, toBraille } from '@/lib/image/ascii'

type RampKey = 'classic' | 'blocks' | 'braille' | 'custom'

/** Built-in example so the screen is never empty: a shaded ball on a plain background. */
function sample(): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = 400; c.height = 300
  const x = c.getContext('2d')!
  x.fillStyle = '#fff'; x.fillRect(0, 0, 400, 300)
  const g = x.createRadialGradient(170, 120, 10, 200, 150, 120)
  g.addColorStop(0, '#fff'); g.addColorStop(1, '#000')
  x.fillStyle = g; x.beginPath(); x.arc(200, 150, 120, 0, Math.PI * 2); x.fill()
  return c
}

export default function ImageToAscii({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [src, setSrc] = useState<HTMLImageElement | null>(null)
  const [name, setName] = useState('ascii')
  const [ramp, setRamp] = useState<RampKey>(['classic', 'blocks', 'braille', 'custom'].includes(initialState?.ramp as string) ? initialState!.ramp as RampKey : 'classic')
  const [custom, setCustom] = useState('@#*+:. ')
  const [cols, setCols] = useState(typeof initialState?.cols === 'number' ? Math.min(200, Math.max(20, initialState.cols)) : 80)
  const [contrast, setContrast] = useState(1)
  const [gamma, setGamma] = useState(1)
  const [invert, setInvert] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { onOutput({ ramp, cols }, {}) }, [ramp, cols, onOutput])

  const text = useMemo(() => {
    if (typeof document === 'undefined') return ''
    const s: CanvasImageSource = src ?? sample()
    const w = src ? src.naturalWidth : 400, h = src ? src.naturalHeight : 300
    const { rows } = gridSize(w, h, cols, 0.5)
    const braille = ramp === 'braille'
    const cv = document.createElement('canvas')
    cv.width = braille ? cols * 2 : cols; cv.height = braille ? rows * 4 : rows
    const ctx = cv.getContext('2d', { willReadFrequently: true })!
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(s, 0, 0, cv.width, cv.height)
    const d = ctx.getImageData(0, 0, cv.width, cv.height).data
    const o = { contrast, gamma, invert }
    if (braille) return toBraille(d, cols, rows, o)
    return toAscii(d, cols, rows, { ...o, ramp: ramp === 'custom' ? custom : RAMPS[ramp] })
  }, [src, ramp, custom, cols, contrast, gamma, invert])

  const load = async (files: File[]) => {
    const f = files[0]; if (!f) return
    const url = URL.createObjectURL(f)
    try { setSrc(await loadImage(url)); setName(baseName(f.name)); setError('') }
    catch { setError(tx('This browser cannot open that image.', 'Browser tidak bisa membuka gambar itu.')) }
    URL.revokeObjectURL(url)
  }
  const txt = () => downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${name}.txt`)
  const png = async () => {
    const lines = text.split('\n'), px = 12
    const c = document.createElement('canvas'), ctx = c.getContext('2d')!
    ctx.font = `${px}px "Courier New", monospace`
    const cw = ctx.measureText('M').width
    c.width = Math.ceil(cw * (lines[0]?.length ?? 1)) + 20; c.height = Math.ceil(lines.length * px * 1.2) + 20
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
    ctx.fillStyle = '#000'; ctx.font = `${px}px "Courier New", monospace`; ctx.textBaseline = 'top'
    lines.forEach((l, i) => ctx.fillText(l, 10, 10 + i * px * 1.2))
    const b = await canvasToBlob(c, 'image/png')
    if (b) downloadBlob(b, `${name}-ascii.png`)
  }

  return (
    <Scroll>
      <Column width="xl">
        <section className="flex flex-col gap-2">
          <p className="text-sm text-d-muted">{tx('Turn an image into text characters you can paste anywhere.', 'Ubah gambar menjadi karakter teks yang bisa ditempel di mana saja.')} {tx('It does not add colour (plain text only) and works best on high-contrast images.', 'Alat ini tidak membawa warna (hanya teks polos) dan paling bagus untuk gambar berkontras tinggi.')}</p>
          <FilePicker accept="image/*" label={src ? tx('Change image', 'Ganti gambar') : tx('Choose an image', 'Pilih gambar')} hint={tx('A sample ball is shown until you pick one. Stays on your device.', 'Contoh bola ditampilkan sampai Anda memilih gambar. Tetap di perangkat Anda.')} onFiles={(f) => void load(f)} />
          {error && <Notice tone="error">{error}</Notice>}
        </section>
        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
          <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
            <Seg<RampKey> label={tx('Characters', 'Karakter')} value={ramp} onChange={setRamp} options={[{ value: 'classic', label: tx('Classic', 'Klasik') }, { value: 'blocks', label: tx('Blocks', 'Blok') }, { value: 'braille', label: 'Braille' }, { value: 'custom', label: tx('Custom', 'Kustom') }]} />
            {ramp === 'custom' && <Field id="asc-custom" label={tx('Characters, darkest to lightest', 'Karakter, dari tergelap ke terang')}><TextInput id="asc-custom" mono value={custom} onChange={(e) => setCustom(e.target.value)} /></Field>}
            <NumberSlider showLabel label={tx('Width (characters)', 'Lebar (karakter)')} value={cols} onChange={setCols} min={20} max={200} />
            <NumberSlider showLabel label={tx('Contrast', 'Kontras')} value={contrast} onChange={setContrast} min={0.5} max={3} step={0.1} />
            <NumberSlider showLabel label="Gamma" value={gamma} onChange={setGamma} min={0.3} max={3} step={0.1} />
            <Switch checked={invert} onChange={setInvert} label={tx('Invert (use for light text on a dark background)', 'Balik (untuk teks terang di latar gelap)')} />
            <p className="text-xs text-d-muted">{tx('Rows are halved so the picture is not stretched: characters are about twice as tall as wide.', 'Jumlah baris dikurangi setengah agar gambar tidak melar: karakter kira-kira dua kali lebih tinggi daripada lebarnya.')}</p>
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            <pre aria-label={tx('ASCII art preview', 'Pratinjau seni ASCII')} className="max-h-[60vh] overflow-auto rounded-d border border-d-border bg-d-raised p-3 font-mono text-[6px] leading-[1.2] text-d-ink sm:text-[8px]">{text}</pre>
            <div className="flex flex-wrap gap-2">
              <CopyBtn value={text} label={tx('Copy text', 'Salin teks')} size="md" />
              <Btn onClick={txt}><Download size={16} aria-hidden /> TXT</Btn>
              <Btn onClick={() => void png()}><Download size={16} aria-hidden /> PNG</Btn>
            </div>
            <p className="text-xs text-d-muted">{tx('The preview is shrunk to fit; pasted text needs a monospace font to look right.', 'Pratinjau dikecilkan agar muat; teks yang ditempel perlu huruf monospace agar tampak benar.')}</p>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
