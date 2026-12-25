'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, TextArea, Btn, CopyBtn, Chip, Notice, Section, Switch } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { parsePath, transformSegs, serialize, anchorsAndHandles, bounds, IDENTITY, type Transform, type Seg } from '@/lib/design/svgpath'

const DEFAULT_D = 'M20 20 h60 a20 20 0 0 1 20 20 v40 q0 20 -20 20 H20 Z'

const EXAMPLES: { label: string; d: string }[] = [
  { label: 'Arc and quad', d: DEFAULT_D },
  { label: 'Cubic and smooth S', d: 'M10 80 C40 10 65 10 95 80 S150 150 180 80' },
  { label: 'Relative moves', d: 'm10 10 l40 0 l0 40 c-10 10 -30 10 -40 0 z' },
  { label: 'Broken path', d: 'M10 10 L20 X' },
]

function readTransform(v: unknown): Transform {
  const o = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>
  const n = (k: keyof Transform, fallback: number) => (typeof o[k] === 'number' && Number.isFinite(o[k] as number) ? (o[k] as number) : fallback)
  const b = (k: keyof Transform) => o[k] === true
  return {
    tx: n('tx', 0), ty: n('ty', 0), sx: n('sx', 1), sy: n('sy', 1), rotate: n('rotate', 0),
    flipX: b('flipX'), flipY: b('flipY'),
  }
}

const numOf = (s: string) => { const n = Number(s); return Number.isFinite(n) ? n : 0 }

export default function SvgPath({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [d, setD] = useState(() => (typeof initialState?.d === 'string' ? initialState.d : DEFAULT_D))
  const [t, setT] = useState<Transform>(() => readTransform(initialState?.transform))

  const parsed = useMemo(() => parsePath(d), [d])
  const moved = useMemo(() => transformSegs(parsed.segs, t), [parsed, t])
  const out = parsed.error ? '' : serialize(moved)

  // Debounced so typing does not write one history entry per keystroke.
  useEffect(() => {
    if (!out) return
    const id = setTimeout(() => onOutput({ d, transform: t }, { d: out }), 600)
    return () => clearTimeout(id)
  }, [d, t, out, onOutput])

  const view = useMemo(() => {
    const b = bounds(moved)
    if (!b) return null
    const w = b.maxX - b.minX
    const h = b.maxY - b.minY
    const pad = Math.max(w, h, 1) * 0.1
    const r = Math.max(w, h, 1) / 120
    return { x: b.minX - pad, y: b.minY - pad, w: w + pad * 2, h: h + pad * 2, r }
  }, [moved])

  const handles = useMemo(() => anchorsAndHandles(moved), [moved])
  const original = useMemo(() => (parsed.error ? '' : serialize(parsed.segs)), [parsed])
  const set = (patch: Partial<Transform>) => setT((prev) => ({ ...prev, ...patch }))

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-1">
          <h1 className="font-display text-2xl font-semibold">{tx('SVG Path Visualizer & Transformer', 'Visualisasi & Transformasi Path SVG')}</h1>
          <p className="text-sm text-d-muted">{tx(
            'Parse an SVG path d attribute, see its anchors and control handles, then move, scale, rotate or flip it.',
            'Baca atribut path d pada SVG, lihat titik jangkar dan handle kontrol, lalu pindahkan, skalakan, putar, atau balik.',
          )}</p>
          <p className="text-sm text-d-muted">{tx(
            'It does not open SVG files or edit shapes by mouse; it works on path data only.',
            'Tidak membuka file SVG dan tidak mengedit bentuk dengan mouse; hanya bekerja pada data path.',
          )}</p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <div className="flex flex-col gap-6">
            <Section title={tx('Path data', 'Data path')}>
              <Field id="svgpath-d" label={tx('Path d attribute', 'Atribut path d')} hint={tx('Absolute and relative commands: M L H V C S Q T A Z', 'Perintah absolut dan relatif: M L H V C S Q T A Z')}>
                <TextArea id="svgpath-d" mono rows={4} value={d} onChange={(e) => setD(e.target.value)} spellCheck={false} />
              </Field>
              <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Try an example', 'Coba contoh')}>
                {EXAMPLES.map((ex) => (
                  <Chip key={ex.label} on={d === ex.d} onClick={() => setD(ex.d)}>{ex.label}</Chip>
                ))}
              </div>
            </Section>

            <Section title={tx('Transform', 'Transformasi')} actions={<Btn size="sm" variant="quiet" onClick={() => setT(IDENTITY)}>{tx('Reset', 'Atur ulang')}</Btn>}>
              <div className="grid grid-cols-2 gap-3">
                <Field id="svgpath-tx" label={tx('Move x', 'Geser x')}><TextInput id="svgpath-tx" type="number" step="any" mono value={t.tx} onChange={(e) => set({ tx: numOf(e.target.value) })} /></Field>
                <Field id="svgpath-ty" label={tx('Move y', 'Geser y')}><TextInput id="svgpath-ty" type="number" step="any" mono value={t.ty} onChange={(e) => set({ ty: numOf(e.target.value) })} /></Field>
                <Field id="svgpath-sx" label={tx('Scale x', 'Skala x')}><TextInput id="svgpath-sx" type="number" step="any" mono value={t.sx} onChange={(e) => set({ sx: numOf(e.target.value) })} /></Field>
                <Field id="svgpath-sy" label={tx('Scale y', 'Skala y')}><TextInput id="svgpath-sy" type="number" step="any" mono value={t.sy} onChange={(e) => set({ sy: numOf(e.target.value) })} /></Field>
                <Field id="svgpath-rot" label={tx('Rotate (degrees)', 'Putar (derajat)')} className="col-span-2"><TextInput id="svgpath-rot" type="number" step="any" mono value={t.rotate} onChange={(e) => set({ rotate: numOf(e.target.value) })} /></Field>
              </div>
              <div className="flex flex-wrap gap-6">
                <Switch checked={t.flipX} onChange={(v) => set({ flipX: v })} label={tx('Flip horizontal', 'Balik horizontal')} />
                <Switch checked={t.flipY} onChange={(v) => set({ flipY: v })} label={tx('Flip vertical', 'Balik vertikal')} />
              </div>
            </Section>
          </div>

          <div className="mt-6 flex flex-col gap-6 lg:mt-0">
            {parsed.error && (
              <Notice tone="error">{tx('Path error: ', 'Kesalahan path: ')}{parsed.error}</Notice>
            )}
            {!parsed.error && !view && <Notice tone="info">{tx('The path has no points yet. Add a command starting with M.', 'Path belum punya titik. Tambahkan perintah yang diawali M.')}</Notice>}

            {view && (
              <Section title={tx('Preview', 'Pratinjau')}>
                <svg
                  role="img"
                  aria-label={tx('Path preview: grey is original, blue is transformed', 'Pratinjau path: abu-abu asli, biru hasil transformasi')}
                  viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
                  className="h-auto max-h-96 w-full rounded-d border border-d-border bg-d-surface"
                >
                  <path d={original} fill="none" stroke="currentColor" strokeDasharray={`${view.r * 4} ${view.r * 3}`} strokeWidth={view.r} className="text-d-muted" />
                  <path d={out} fill="none" stroke="currentColor" strokeWidth={view.r * 1.6} className="text-d-accent" />
                  {handles.handles.map(([a, b], i) => (
                    <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="currentColor" strokeWidth={view.r * 0.6} className="text-d-muted" />
                  ))}
                  {handles.handles.map(([, b], i) => (
                    <circle key={`c${i}`} cx={b.x} cy={b.y} r={view.r * 1.2} fill="currentColor" className="text-d-muted" />
                  ))}
                  {handles.anchors.map((p, i) => (
                    <circle key={`a${i}`} cx={p.x} cy={p.y} r={view.r * 1.8} fill="currentColor" className="text-d-ink" />
                  ))}
                </svg>
                <p className="text-xs text-d-muted">{tx('Dark dots: anchors. Grey dots: control points.', 'Titik gelap: jangkar. Titik abu-abu: titik kontrol.')}</p>
              </Section>
            )}

            {!parsed.error && out && (
              <Section title={tx('Result', 'Hasil')} actions={<CopyBtn value={out} label={tx('Copy d', 'Salin d')} />}>
                <TextArea id="svgpath-out" mono readOnly rows={4} value={out} aria-label={tx('Transformed path d', 'Path d hasil')} />
                <p className="text-xs text-d-muted">{tx(`${parsed.segs.length} commands, written as absolute coordinates, 3 decimals.`, `${parsed.segs.length} perintah, ditulis sebagai koordinat absolut, 3 desimal.`)}</p>
              </Section>
            )}

            {parsed.segs.length > 0 && (
              <Section title={tx('Command list', 'Daftar perintah')}>
                <ol className="flex flex-col divide-y divide-d-border/70 rounded-d border border-d-border bg-d-raised text-sm">
                  {parsed.segs.map((s: Seg, i) => (
                    <li key={i} className="flex min-w-0 gap-3 px-3 py-2">
                      <span className="w-8 shrink-0 font-mono text-d-muted">{i + 1}</span>
                      <span className="w-6 shrink-0 font-mono font-semibold">{s.cmd}</span>
                      <span className="min-w-0 break-all font-mono text-[13px]">{serialize([moved[i]])}</span>
                    </li>
                  ))}
                </ol>
              </Section>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
