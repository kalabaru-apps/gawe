'use client'

/** QR Code — generate with a live preview and simple styling options, or read a QR from an image. */
import { useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { analytics } from '@/lib/analytics'
import { Scroll, Column, Page, Field, TextArea, TextInput, Seg, Btn, CopyBtn, Notice, Switch } from '@/components/domain'

type Dots = 'square' | 'dots' | 'rounded' | 'classy' | 'classy-rounded' | 'extra-rounded'
type Level = 'L' | 'M' | 'Q' | 'H'
type Tab = 'generate' | 'read'

const DOT_OPTIONS: { value: Dots; label: string }[] = [
  { value: 'square', label: 'Square' }, { value: 'dots', label: 'Dots' }, { value: 'rounded', label: 'Rounded' },
  { value: 'classy', label: 'Classy' }, { value: 'classy-rounded', label: 'Classy rounded' }, { value: 'extra-rounded', label: 'Extra rounded' },
]

export default function QrCode({ onOutput, initialState }: ToolProps) {
  const [tab, setTab] = useState<Tab>('generate')
  const [input, setInput] = useState((initialState?.input as string) ?? 'https://example.com')
  const [dotColor, setDotColor] = useState('#111111')
  const [bgColor, setBgColor] = useState('#ffffff')
  const [transparent, setTransparent] = useState(false)
  const [dots, setDots] = useState<Dots>('square')
  const [level, setLevel] = useState<Level>('M')
  const [size, setSize] = useState(280)
  const [margin, setMargin] = useState(2)
  const [logo, setLogo] = useState('')
  const [logoSize, setLogoSize] = useState(20)
  const [decoded, setDecoded] = useState('')
  const [readError, setReadError] = useState('')

  const preview = useRef<HTMLDivElement>(null)
  const qr = useRef<{ update: (c: object) => void; append: (el: HTMLElement) => void; download: (o: object) => Promise<void> } | null>(null)

  // Generate: draw/update the styled QR whenever an option changes.
  useEffect(() => {
    if (tab !== 'generate') return
    let cancelled = false
    ;(async () => {
      const { default: QRCodeStyling } = await import('qr-code-styling')
      if (cancelled || !preview.current) return
      const config = {
        width: size, height: size, data: input.trim() || ' ', margin,
        qrOptions: { errorCorrectionLevel: level },
        dotsOptions: { type: dots, color: dotColor },
        backgroundOptions: { color: transparent ? '#00000000' : bgColor },
        cornersSquareOptions: { type: 'square' as const, color: dotColor },
        cornersDotOptions: { type: 'square' as const, color: dotColor },
        ...(logo ? { image: logo, imageOptions: { crossOrigin: 'anonymous' as const, margin: 4, imageSize: logoSize / 100 } } : {}),
      }
      if (!qr.current) {
        const made = new QRCodeStyling(config)
        preview.current.innerHTML = ''
        made.append(preview.current)
        qr.current = made as unknown as typeof qr.current
      } else {
        qr.current.update(config)
      }
      onOutput({ length: input.length }, {})
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input, dotColor, bgColor, transparent, dots, level, size, margin, logo, logoSize, tab])

  const download = (extension: 'png' | 'svg') => {
    void qr.current?.download({ name: 'qrcode', extension })
    analytics.buttonClick('qr-code', `download-${extension}`)
  }

  const onLogoFile = (file: File | undefined) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => setLogo(String(reader.result))
    reader.readAsDataURL(file)
  }

  const onReadFile = (file: File | undefined) => {
    if (!file) return
    setReadError(''); setDecoded('')
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = img.width
        canvas.height = img.height
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) return
        ctx.drawImage(img, 0, 0)
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
        const found = jsQR(data.data, data.width, data.height)
        if (found) {
          setDecoded(found.data)
          onOutput({ action: 'read' }, { decoded: found.data })
        } else {
          setReadError('No QR code found in this image. Try a sharper or larger image.')
        }
      }
      img.onerror = () => setReadError('Could not open this image.')
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  }

  return (
    <Scroll>
      <Column width="lg">
        <Seg
          label="Mode"
          value={tab}
          onChange={setTab}
          options={[{ value: 'generate', label: 'Generate' }, { value: 'read', label: 'Read from image' }]}
          className="self-start"
        />

        {tab === 'generate' ? (
          <div className="grid gap-4 md:grid-cols-[1fr_auto]">
            <div className="flex flex-col gap-4">
              <Page className="p-4">
                <Field id="qr-input" label="Text or URL">
                  <TextArea id="qr-input" mono spellCheck={false} className="min-h-[72px]" value={input} onChange={(e) => setInput(e.target.value)} />
                </Field>
              </Page>

              <Page className="grid gap-4 p-4 sm:grid-cols-2">
                <Field id="qr-dots" label="Style">
                  <select id="qr-dots" value={dots} onChange={(e) => setDots(e.target.value as Dots)} className="w-full rounded-d border border-d-border bg-d-surface px-2 py-1.5 text-sm">
                    {DOT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </Field>
                <Field id="qr-level" label="Error correction">
                  <Seg label="Error correction" value={level} onChange={setLevel} options={(['L', 'M', 'Q', 'H'] as Level[]).map((l) => ({ value: l, label: l }))} />
                </Field>
                <Field id="qr-fg" label="Foreground">
                  <div className="flex items-center gap-2">
                    <TextInput id="qr-fg" type="color" value={dotColor} onChange={(e) => setDotColor(e.target.value)} className="h-9 w-12 p-1" />
                    <TextInput mono value={dotColor} onChange={(e) => setDotColor(e.target.value)} aria-label="Foreground hex" className="w-28" />
                  </div>
                </Field>
                <Field id="qr-bg" label="Background">
                  <div className="flex items-center gap-2">
                    <TextInput id="qr-bg" type="color" value={bgColor} disabled={transparent} onChange={(e) => setBgColor(e.target.value)} className="h-9 w-12 p-1" />
                    <Switch checked={transparent} onChange={setTransparent} label="Transparent" />
                  </div>
                </Field>
                <Field id="qr-size" label={`Size: ${size}px`}>
                  <input id="qr-size" type="range" min={120} max={600} step={20} value={size} onChange={(e) => setSize(Number(e.target.value))} className="w-full accent-d-accent" />
                </Field>
                <Field id="qr-margin" label={`Quiet zone: ${margin}`}>
                  <input id="qr-margin" type="range" min={0} max={8} value={margin} onChange={(e) => setMargin(Number(e.target.value))} className="w-full accent-d-accent" />
                </Field>
              </Page>

              <Page className="flex flex-col gap-3 p-4">
                <Field id="qr-logo" label="Center logo (optional)" hint={logo ? 'Use error correction H with a logo.' : 'PNG with transparency works best.'}>
                  <input id="qr-logo" type="file" accept="image/*" onChange={(e) => onLogoFile(e.target.files?.[0])} className="block w-full text-sm file:mr-3 file:rounded-d file:border file:border-d-border file:bg-d-raised file:px-3 file:py-1.5" />
                </Field>
                {logo && (
                  <div className="flex items-center gap-3">
                    <label className="flex flex-1 items-center gap-2 text-xs text-d-muted">
                      Logo size {logoSize}%
                      <input type="range" min={10} max={35} value={logoSize} onChange={(e) => setLogoSize(Number(e.target.value))} className="flex-1 accent-d-accent" />
                    </label>
                    <Btn size="sm" variant="quiet" onClick={() => setLogo('')}>Remove logo</Btn>
                  </div>
                )}
              </Page>
            </div>

            <div className="flex w-full flex-col items-center gap-3 md:w-72">
              <div
                ref={preview}
                role="img"
                aria-label={`QR code for ${input.slice(0, 60)}`}
                className="flex w-full max-w-[280px] items-center justify-center overflow-hidden rounded-d border border-d-border bg-white p-2"
                style={{ aspectRatio: '1 / 1' }}
              />
              <div className="grid w-full grid-cols-2 gap-2">
                <Btn onClick={() => download('png')}><Download className="h-3.5 w-3.5" aria-hidden /> PNG</Btn>
                <Btn onClick={() => download('svg')}><Download className="h-3.5 w-3.5" aria-hidden /> SVG</Btn>
              </div>
            </div>
          </div>
        ) : (
          <>
            <Page className="p-4">
              <Field id="qr-read" label="QR image" hint="Drop or choose a photo or screenshot that contains a QR code.">
                <input id="qr-read" type="file" accept="image/*" onChange={(e) => onReadFile(e.target.files?.[0])} className="block w-full text-sm file:mr-3 file:rounded-d file:border file:border-d-border file:bg-d-raised file:px-3 file:py-1.5" />
              </Field>
            </Page>
            {readError && <Notice tone="error">{readError}</Notice>}
            {decoded && (
              <Page className="flex flex-col gap-2 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Decoded</span>
                  <CopyBtn value={decoded} />
                </div>
                <output className="break-all rounded-d bg-d-surface px-3 py-2 font-mono text-sm">{decoded}</output>
              </Page>
            )}
          </>
        )}
      </Column>
    </Scroll>
  )
}
