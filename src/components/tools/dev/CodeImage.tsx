'use client'

/** Code snippet to PNG. Text is drawn on canvas with system monospace fonts; nothing is uploaded. */
import { useEffect, useRef, useState } from 'react'
import { Download, Copy } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, TextArea, Select, Btn, Notice, Section, Switch } from '@/components/domain/kit'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { downloadBlob, canvasToBlob } from '@/lib/image/util'
import { useInlineText } from '@/lib/i18n/inline'
import {
  THEMES, CHROME_H, FONT_PX, LINE_H, layoutRows, canvasSize, fitsCanvas, type CanvasOpts,
} from '@/lib/dev/codeimage'

const MONO = 'ui-monospace, "Cascadia Code", Consolas, "Liberation Mono", Menlo, monospace'

const SAMPLE = `function greet(name: string): string {
\treturn \`Halo, \${name}!\`
}

console.log(greet('Dunia'))`

interface Settings { code: string; lang: string; theme: string; chrome: boolean; lineNumbers: boolean; padding: number }

function readSettings(init: Record<string, unknown> | undefined): Settings {
  const s = init ?? {}
  return {
    code: typeof s.code === 'string' ? s.code : SAMPLE,
    lang: typeof s.lang === 'string' ? s.lang : 'ts',
    theme: THEMES.some((t) => t.id === s.theme) ? (s.theme as string) : 'slate',
    chrome: typeof s.chrome === 'boolean' ? s.chrome : true,
    lineNumbers: typeof s.lineNumbers === 'boolean' ? s.lineNumbers : true,
    padding: typeof s.padding === 'number' && s.padding >= 16 && s.padding <= 96 ? s.padding : 32,
  }
}

/** Draw the snippet at the given scale. Returns the logical size. */
function render(canvas: HTMLCanvasElement, s: Settings, scale: number) {
  const rows = layoutRows(s.code)
  const opts: CanvasOpts = { padding: s.padding, lineNumbers: s.lineNumbers, chrome: s.chrome }
  const { width, height, gutter } = canvasSize(rows, opts)
  const theme = THEMES.find((t) => t.id === s.theme) ?? THEMES[3]
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) return { width, height }
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.fillStyle = theme.bg
  ctx.fillRect(0, 0, width, height)
  let top = s.padding
  if (s.chrome) {
    ctx.fillStyle = theme.chrome
    ctx.fillRect(0, 0, width, CHROME_H)
    ctx.fillStyle = theme.muted
    for (let i = 0; i < 3; i++) {
      ctx.beginPath()
      ctx.arc(18 + i * 18, CHROME_H / 2, 5, 0, Math.PI * 2)
      ctx.fill()
    }
    if (s.lang.trim()) {
      ctx.font = `12px ${MONO}`
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      ctx.fillText(s.lang.trim(), width / 2, CHROME_H / 2)
      ctx.textAlign = 'left'
    }
    top = CHROME_H + s.padding
  }
  ctx.font = `${FONT_PX}px ${MONO}`
  ctx.textBaseline = 'top'
  const digits = String(rows.reduce((m, r) => Math.max(m, r.no ?? 0), 1)).length
  rows.forEach((row, i) => {
    const y = top + i * LINE_H
    if (s.lineNumbers && row.no !== null) {
      ctx.fillStyle = theme.muted
      ctx.fillText(String(row.no).padStart(digits, ' '), s.padding, y)
    }
    ctx.fillStyle = theme.fg
    ctx.fillText(row.text, s.padding + gutter, y)
  })
  return { width, height }
}

export default function CodeImage({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [s, setS] = useState<Settings>(() => readSettings(initialState))
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((cur) => ({ ...cur, [k]: v }))
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const preview = useRef<HTMLCanvasElement>(null)

  const hasCode = s.code.trim().length > 0
  const size = hasCode ? canvasSize(layoutRows(s.code), { padding: s.padding, lineNumbers: s.lineNumbers, chrome: s.chrome }) : null
  const fits2x = size ? fitsCanvas(size.width, size.height, 2) : true

  useEffect(() => {
    if (preview.current && hasCode) render(preview.current, s, 1)
  }, [s, hasCode])

  useEffect(() => {
    // Code is not saved: it may contain secrets. Only the look is remembered.
    onOutput({ lang: s.lang, theme: s.theme, chrome: s.chrome, lineNumbers: s.lineNumbers, padding: s.padding }, {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.lang, s.theme, s.chrome, s.lineNumbers, s.padding])

  const exportPng = async (scale: 1 | 2) => {
    if (!size) return
    if (!fitsCanvas(size.width, size.height, scale)) {
      return setMsg({ tone: 'error', text: tx('Too large at this scale. Use 1x or shorten the code.', 'Terlalu besar untuk skala ini. Gunakan 1x atau persingkat kode.') })
    }
    const c = document.createElement('canvas')
    render(c, s, scale)
    const blob = await canvasToBlob(c, 'image/png')
    if (!blob) return setMsg({ tone: 'error', text: tx('The image could not be created in this browser.', 'Gambar tidak dapat dibuat di browser ini.') })
    downloadBlob(blob, `snippet-${scale}x.png`)
    setMsg({ tone: 'ok', text: tx(`Saved snippet-${scale}x.png`, `Tersimpan snippet-${scale}x.png`) })
  }

  const copyPng = async () => {
    if (!hasCode) return
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
      return setMsg({ tone: 'error', text: tx('This browser cannot copy images. Use Download PNG.', 'Browser ini tidak bisa menyalin gambar. Gunakan Unduh PNG.') })
    }
    const c = document.createElement('canvas')
    render(c, s, 2)
    const blob = await canvasToBlob(c, 'image/png')
    if (!blob) return setMsg({ tone: 'error', text: tx('The image could not be created in this browser.', 'Gambar tidak dapat dibuat di browser ini.') })
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      setMsg({ tone: 'ok', text: tx('Image copied (2x).', 'Gambar disalin (2x).') })
    } catch {
      setMsg({ tone: 'error', text: tx('The browser blocked the copy. Use Download PNG.', 'Browser memblokir penyalinan. Gunakan Unduh PNG.') })
    }
  }

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx(
            'Turns a code snippet into a PNG with an optional window bar, line numbers and padding, for slides and posts.',
            'Mengubah cuplikan kode menjadi PNG dengan bilah jendela, nomor baris, dan jarak tepi opsional, untuk slide dan postingan.',
          )}
        </p>
        <p className="text-xs text-d-muted">
          {tx(
            'It does not add syntax colours or upload the code. Only the look is remembered; the code is not saved.',
            'Tidak menambah warna sintaks dan tidak mengunggah kode. Hanya tampilan yang diingat; kode tidak disimpan.',
          )}
        </p>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Section title={tx('Code', 'Kode')}>
            <Field id="ci-code" label={tx('Snippet', 'Cuplikan')} hint={tx('Tabs become 4 spaces. Lines longer than 100 characters wrap.', 'Tab menjadi 4 spasi. Baris lebih dari 100 karakter dipotong.')}>
              <TextArea id="ci-code" mono rows={10} value={s.code} onChange={(e) => set('code', e.target.value)} spellCheck={false} />
            </Field>
            <Field id="ci-lang" label={tx('Language label', 'Label bahasa')} hint={tx('Shown in the window bar', 'Ditampilkan di bilah jendela')}>
              <TextInput id="ci-lang" value={s.lang} onChange={(e) => set('lang', e.target.value)} maxLength={24} />
            </Field>
            <Field id="ci-theme" label={tx('Theme', 'Tema')} hint={tx('Three light and three dark. Meaning is in the text, not the colour.', 'Tiga terang dan tiga gelap. Makna ada di teks, bukan warna.')}>
              <Select id="ci-theme" value={s.theme} onChange={(e) => set('theme', e.target.value)}>
                {THEMES.map((t) => <option key={t.id} value={t.id}>{tx(t.name, t.nameId)}</option>)}
              </Select>
            </Field>
          </Section>

          <Section title={tx('Look', 'Tampilan')}>
            <Switch checked={s.chrome} onChange={(v) => set('chrome', v)} label={tx('Window bar', 'Bilah jendela')} />
            <Switch checked={s.lineNumbers} onChange={(v) => set('lineNumbers', v)} label={tx('Line numbers', 'Nomor baris')} />
            <NumberSlider label={tx('Padding', 'Jarak tepi')} value={s.padding} onChange={(v) => set('padding', v)} min={16} max={96} step={8} unit="px" showLabel />
          </Section>
        </div>

        {!hasCode && <Notice tone="info">{tx('Paste a snippet to see the image.', 'Tempel cuplikan untuk melihat gambarnya.')}</Notice>}
        {hasCode && (
          <div className="overflow-auto rounded-d border border-d-border p-3">
            <canvas ref={preview} aria-label={tx('Preview of the code image', 'Pratinjau gambar kode')} className="mx-auto h-auto max-w-full" />
          </div>
        )}
        {hasCode && size && <p className="text-xs text-d-muted">{size.width} x {size.height} px (1x)</p>}

        <div className="flex flex-wrap gap-2">
          <Btn variant="primary" disabled={!hasCode} onClick={() => exportPng(1)}>
            <Download className="h-4 w-4" aria-hidden /> {tx('Download PNG 1x', 'Unduh PNG 1x')}
          </Btn>
          <Btn disabled={!hasCode || !fits2x} onClick={() => exportPng(2)}>
            <Download className="h-4 w-4" aria-hidden /> {tx('Download PNG 2x', 'Unduh PNG 2x')}
          </Btn>
          <Btn disabled={!hasCode} onClick={copyPng}>
            <Copy className="h-4 w-4" aria-hidden /> {tx('Copy image (2x)', 'Salin gambar (2x)')}
          </Btn>
        </div>
        {!fits2x && <Notice tone="error">{tx('This snippet is too large for a 2x PNG. Use 1x or shorten the code.', 'Cuplikan ini terlalu besar untuk PNG 2x. Gunakan 1x atau persingkat kode.')}</Notice>}
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      </Column>
    </Scroll>
  )
}
