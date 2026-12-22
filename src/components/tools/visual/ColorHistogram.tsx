'use client'

/** RGB Histogram — Stage domain (category = visual). Distribution of an image's channels and luma. */
import { useMemo, useState } from 'react'
import { Scroll, Column, Page, Stat, Notice, Section, Stage } from '@/components/domain'
import { histogram, pixelsOf } from '@/lib/imaging'
import { ImagePick, capSize } from './shared'

const W = 512, H = 180
const CHANNELS = [
  { key: 'r', color: '#ef4444' },
  { key: 'g', color: '#22c55e' },
  { key: 'b', color: '#3b82f6' },
  { key: 'luma', color: '#a1a1aa' },
] as const

export default function ColorHistogram() {
  const [img, setImg] = useState<HTMLImageElement | null>(null)

  const hist = useMemo(() => {
    if (!img) return null
    const { w, h } = capSize(img.naturalWidth, img.naturalHeight, 800)
    return histogram(pixelsOf(img, w, h))
  }, [img])

  const lines = useMemo(() => {
    if (!hist) return null
    const max = Math.max(1, ...CHANNELS.flatMap((c) => Array.from(hist[c.key])))
    return CHANNELS.map((c) => ({
      ...c,
      points: Array.from(hist[c.key], (v, i) => `${((i / 255) * W).toFixed(1)},${(H - (v / max) * H).toFixed(1)}`).join(' '),
    }))
  }, [hist])

  const clipped = hist ? ((hist.r[0] + hist.g[0] + hist.b[0] + hist.r[255] + hist.g[255] + hist.b[255]) / (hist.pixels * 3)) * 100 : 0

  return (
    <Stage>
      <Scroll>
        <Column width="lg">
          <header>
            <h1 className="font-serif text-3xl font-semibold">RGB Histogram</h1>
            <p className="mt-1 text-sm text-d-muted">See how tones spread across red, green, blue, and brightness. Spikes at the edges mean clipped detail.</p>
          </header>
          <Page>
            <ImagePick id="hist-file" label="Image" onPick={setImg} />
          </Page>
          {hist && lines ? (
            <>
              <Page>
                <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
                  <Stat label="Mean brightness" value={hist.meanLuma.toFixed(1)} tone="serif" note="0–255" />
                  <Stat label="Darkest / brightest" value={`${hist.minLuma} / ${hist.maxLuma}`} tone="serif" />
                  <Stat label="Clipped pixels" value={`${clipped.toFixed(2)}%`} tone="serif" note="pure black or white" />
                  <Stat label="Pixels sampled" value={hist.pixels.toLocaleString('en-US')} tone="serif" />
                </div>
              </Page>
              <Page>
                <Section title="Distribution">
                  <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full rounded-d bg-d-surface" role="img" aria-label="Histogram of red, green, blue and luma">
                    {lines.map((l) => (
                      <polyline key={l.key} points={l.points} fill="none" stroke={l.color} strokeWidth={1.5} strokeOpacity={0.9} />
                    ))}
                  </svg>
                  <ul className="flex gap-4 text-xs text-d-muted">
                    {CHANNELS.map((c) => <li key={c.key} className="flex items-center gap-1.5"><span className="inline-block h-2 w-3 rounded-sm" style={{ background: c.color }} />{c.key === 'luma' ? 'Luma' : c.key.toUpperCase()}</li>)}
                  </ul>
                </Section>
              </Page>
            </>
          ) : <Notice tone="info">Choose an image to analyze its color distribution.</Notice>}
        </Column>
      </Scroll>
    </Stage>
  )
}
