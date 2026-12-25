'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, Select, Btn, Seg, Notice, Section } from '@/components/domain/kit'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob, loadImage, canvasToBlob } from '@/lib/image/util'
import { PATTERN_KINDS, tileSvg, type PatternKind } from '@/lib/design/pattern'

const KINDS = new Set<string>(PATTERN_KINDS.map((k) => k.value))

export default function SeamlessPattern({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const init = initialState ?? {}
  const [kind, setKind] = useState<PatternKind>(() => (typeof init.kind === 'string' && KINDS.has(init.kind) ? (init.kind as PatternKind) : 'dots'))
  const [size, setSize] = useState(() => (typeof init.size === 'number' ? Math.min(240, Math.max(16, init.size)) : 64))
  const [fg, setFg] = useState(() => (typeof init.fg === 'string' ? init.fg : '#4f46e5'))
  const [bg, setBg] = useState(() => (typeof init.bg === 'string' ? init.bg : '#ffffff'))
  const [turns, setTurns] = useState(() => (typeof init.turns === 'number' && [0, 1, 2, 3].includes(init.turns) ? init.turns : 0))
  const [error, setError] = useState('')

  const svg = useMemo(() => tileSvg(kind, size, fg, bg, turns), [kind, size, fg, bg, turns])
  const dataUrl = useMemo(() => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, [svg])

  useEffect(() => {
    const id = setTimeout(() => onOutput({ kind, size, fg, bg, turns }, { svg: `pattern-${kind}-${size}.svg` }), 600)
    return () => clearTimeout(id)
  }, [kind, size, fg, bg, turns, onOutput])

  const exportSvg = () => {
    setError('')
    downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `pattern-${kind}-${size}.svg`)
  }

  const exportPng = async () => {
    setError('')
    // Export at least 512 px per tile so the PNG is usable; the tile edges still match.
    const scale = Math.max(1, Math.ceil(512 / size))
    const px = size * scale
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
    try {
      const img = await loadImage(url)
      const canvas = document.createElement('canvas')
      canvas.width = px
      canvas.height = px
      canvas.getContext('2d')?.drawImage(img, 0, 0, px, px)
      const blob = await canvasToBlob(canvas, 'image/png')
      if (!blob) throw new Error('empty')
      downloadBlob(blob, `pattern-${kind}-${size}.png`)
    } catch {
      setError(tx('Could not make the PNG in this browser. Try the SVG export.', 'PNG tidak bisa dibuat di browser ini. Coba ekspor SVG.'))
    } finally {
      URL.revokeObjectURL(url)
    }
  }

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-1">
          <h1 className="font-display text-2xl font-semibold">{tx('Seamless Pattern Maker', 'Pembuat Pola Mulus')}</h1>
          <p className="text-sm text-d-muted">{tx(
            'Make a repeat tile from one shape type with size, colours and quarter-turn rotation, then export SVG or PNG.',
            'Buat ubin pola berulang dari satu jenis bentuk dengan ukuran, warna, dan putaran 90 derajat, lalu ekspor SVG atau PNG.',
          )}</p>
          <p className="text-sm text-d-muted">{tx(
            'It does not make random or noise patterns. Rotation is in 90 degree steps so the repeat stays seamless.',
            'Tidak membuat pola acak atau noise. Putaran hanya kelipatan 90 derajat agar pola tetap mulus.',
          )}</p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <div className="flex flex-col gap-6">
            <Section title={tx('Tile', 'Ubin')}>
              <Field id="pattern-kind" label={tx('Tile type', 'Jenis ubin')}>
                <Select id="pattern-kind" value={kind} onChange={(e) => setKind(e.target.value as PatternKind)}>
                  {PATTERN_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                </Select>
              </Field>
              <NumberSlider showLabel label={tx('Tile size', 'Ukuran ubin')} value={size} onChange={setSize} min={16} max={240} unit="px" />
              <div className="flex flex-col gap-2">
                <span className="text-sm font-medium">{tx('Rotation', 'Putaran')}</span>
                <Seg label={tx('Rotation', 'Putaran')} value={String(turns)} onChange={(v) => setTurns(Number(v))}
                  options={[{ value: '0', label: '0°' }, { value: '1', label: '90°' }, { value: '2', label: '180°' }, { value: '3', label: '270°' }]} />
              </div>
            </Section>
            <Section title={tx('Colours', 'Warna')}>
              <div className="flex flex-wrap gap-6">
                <label className="flex items-center gap-3 text-sm">
                  <span>{tx('Shape', 'Bentuk')}</span>
                  <input type="color" value={fg} onChange={(e) => setFg(e.target.value)} className="h-11 w-14 cursor-pointer rounded-d border border-d-border bg-transparent p-1" />
                  <span className="font-mono text-xs text-d-muted">{fg}</span>
                </label>
                <label className="flex items-center gap-3 text-sm">
                  <span>{tx('Background', 'Latar')}</span>
                  <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="h-11 w-14 cursor-pointer rounded-d border border-d-border bg-transparent p-1" />
                  <span className="font-mono text-xs text-d-muted">{bg}</span>
                </label>
              </div>
            </Section>
          </div>

          <div className="mt-6 flex flex-col gap-6 lg:mt-0">
            <Section title={tx('Preview: 3 by 3 repeat', 'Pratinjau: pengulangan 3 x 3')}>
              <div className="grid w-full grid-cols-3 overflow-hidden rounded-d border border-d-border">
                {Array.from({ length: 9 }, (_, i) => (
                  <img key={i} src={dataUrl} alt="" className="block h-auto w-full" />
                ))}
              </div>
              <p className="text-xs text-d-muted">{tx(`Tile ${size} px. Edges match, so the repeat has no seams.`, `Ubin ${size} px. Tepinya cocok, jadi pengulangan tanpa sambungan.`)}</p>
            </Section>

            <Section title={tx('Export', 'Ekspor')}>
              <div className="flex flex-wrap gap-2">
                <Btn variant="primary" onClick={exportSvg}>{tx('Download SVG', 'Unduh SVG')}</Btn>
                <Btn onClick={exportPng}>{tx('Download PNG', 'Unduh PNG')}</Btn>
              </div>
              {error && <Notice tone="error">{error}</Notice>}
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
