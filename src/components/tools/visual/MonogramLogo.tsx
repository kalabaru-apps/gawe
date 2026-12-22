'use client'

/** Monogram Logo Maker — Stage domain (category = visual). Builds an SVG badge; exports .svg. */
import { useMemo, useRef, useState } from 'react'
import { Scroll, Column, Page, Field, TextInput, Seg, Btn, Stage } from '@/components/domain'
import { downloadBlob } from '@/lib/imaging'

type Shape = 'circle' | 'rounded' | 'square' | 'hexagon'
type Font = 'sans' | 'serif' | 'mono'

const FONTS: Record<Font, string> = {
  sans: 'system-ui, sans-serif',
  serif: 'Georgia, serif',
  mono: 'ui-monospace, monospace',
}

export default function MonogramLogo() {
  const [text, setText] = useState('GW')
  const [shape, setShape] = useState<Shape>('rounded')
  const [font, setFont] = useState<Font>('sans')
  const [bg, setBg] = useState('#4f46e5')
  const [fg, setFg] = useState('#ffffff')
  const svgRef = useRef<SVGSVGElement>(null)

  const letters = text.trim().slice(0, 3).toUpperCase() || '?'
  const fontSize = letters.length === 1 ? 300 : letters.length === 2 ? 240 : 190

  const hexPoints = useMemo(
    () => Array.from({ length: 6 }, (_, i) => {
      const a = (Math.PI / 3) * i - Math.PI / 2
      return `${(256 + 240 * Math.cos(a)).toFixed(1)},${(256 + 240 * Math.sin(a)).toFixed(1)}`
    }).join(' '),
    [],
  )

  const exportSvg = () => {
    if (!svgRef.current) return
    const xml = new XMLSerializer().serializeToString(svgRef.current)
    downloadBlob(new Blob([xml], { type: 'image/svg+xml' }), `monogram-${letters}.svg`)
  }

  return (
    <Stage>
      <Scroll>
        <Column width="md">
          <header>
            <h1 className="font-serif text-3xl font-semibold">Monogram Logo Maker</h1>
            <p className="mt-1 text-sm text-d-muted">Design a letter badge in a shape. Exports clean SVG you can scale to any favicon size.</p>
          </header>
          <Page className="grid gap-4 sm:grid-cols-2">
            <Field id="logo-text" label="Letters (up to 3)"><TextInput id="logo-text" maxLength={3} value={text} onChange={(e) => setText(e.target.value)} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field id="logo-bg" label="Background"><TextInput id="logo-bg" type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="h-9 p-1" /></Field>
              <Field id="logo-fg" label="Letters"><TextInput id="logo-fg" type="color" value={fg} onChange={(e) => setFg(e.target.value)} className="h-9 p-1" /></Field>
            </div>
            <div className="sm:col-span-2 flex flex-wrap gap-3">
              <Seg label="Shape" value={shape} onChange={setShape} options={[{ value: 'circle', label: 'Circle' }, { value: 'rounded', label: 'Rounded' }, { value: 'square', label: 'Square' }, { value: 'hexagon', label: 'Hexagon' }]} />
              <Seg label="Typeface" value={font} onChange={setFont} options={[{ value: 'sans', label: 'Sans' }, { value: 'serif', label: 'Serif' }, { value: 'mono', label: 'Mono' }]} />
            </div>
          </Page>
          <Page className="flex flex-col items-center gap-4">
            <svg ref={svgRef} viewBox="0 0 512 512" width={256} height={256} xmlns="http://www.w3.org/2000/svg" role="img" aria-label={`Monogram ${letters}`}>
              {shape === 'circle' && <circle cx="256" cy="256" r="240" fill={bg} />}
              {shape === 'rounded' && <rect x="16" y="16" width="480" height="480" rx="110" fill={bg} />}
              {shape === 'square' && <rect x="16" y="16" width="480" height="480" fill={bg} />}
              {shape === 'hexagon' && <polygon points={hexPoints} fill={bg} />}
              <text x="256" y="256" textAnchor="middle" dominantBaseline="central" fontFamily={FONTS[font]} fontWeight="700" fontSize={fontSize} fill={fg}>
                {letters}
              </text>
            </svg>
            <Btn variant="primary" onClick={exportSvg}>Download SVG</Btn>
          </Page>
        </Column>
      </Scroll>
    </Stage>
  )
}
