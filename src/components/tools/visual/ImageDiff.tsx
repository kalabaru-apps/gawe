'use client'

/** Visual Image Diff — Stage domain (category = visual). Pixel comparison via @/lib/imaging. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Scroll, Column, Page, Field, Stat, Notice, Section, Stage } from '@/components/domain'
import { diffImages, pixelsOf } from '@/lib/imaging'
import { ImagePick, capSize } from './shared'

export default function ImageDiff() {
  const [a, setA] = useState<HTMLImageElement | null>(null)
  const [b, setB] = useState<HTMLImageElement | null>(null)
  const [threshold, setThreshold] = useState('16')
  const ref = useRef<HTMLCanvasElement>(null)

  const diff = useMemo(() => {
    if (!a || !b) return null
    const { w, h } = capSize(a.naturalWidth, a.naturalHeight)
    // B is stretched to A's size. Different aspect ratios will show as a diff.
    return diffImages(pixelsOf(a, w, h), pixelsOf(b, w, h), Math.max(0, Number(threshold) || 0))
  }, [a, b, threshold])

  useEffect(() => {
    const c = ref.current
    if (!c || !diff || !a) return
    const { w, h } = capSize(a.naturalWidth, a.naturalHeight)
    c.width = w
    c.height = h
    const id = c.getContext('2d')!.createImageData(w, h)
    id.data.set(diff.out)
    c.getContext('2d')!.putImageData(id, 0, 0)
  }, [diff, a])

  return (
    <Stage>
      <Scroll>
        <Column width="lg">
          <header>
            <h1 className="font-serif text-3xl font-semibold">Visual Image Diff</h1>
            <p className="mt-1 text-sm text-d-muted">Compare two images. Changed pixels turn red; the rest fade to gray.</p>
          </header>
          <Page>
            <div className="grid gap-4 sm:grid-cols-3">
              <ImagePick id="diff-a" label="Image A (before)" onPick={setA} />
              <ImagePick id="diff-b" label="Image B (after)" onPick={setB} />
              <Field id="diff-t" label="Sensitivity (0–255)" hint="Lower = flags tiny changes">
                <input id="diff-t" type="range" min={0} max={255} value={threshold} onChange={(e) => setThreshold(e.target.value)} className="accent-d-accent" />
              </Field>
            </div>
          </Page>
          {diff ? (
            <>
              <Page>
                <div className="grid grid-cols-2 gap-x-4 gap-y-5">
                  <Stat label="Changed pixels" value={`${diff.changedPct.toFixed(2)}%`} tone="serif" />
                  <Stat label="RMS difference" value={`${diff.rmsePct.toFixed(2)}%`} tone="serif" />
                </div>
              </Page>
              <Page>
                <Section title="Diff map">
                  <canvas ref={ref} className="h-auto w-full rounded-d" aria-label="Pixel difference map" />
                </Section>
              </Page>
            </>
          ) : <Notice tone="info">Choose both images to compare them.</Notice>}
        </Column>
      </Scroll>
    </Stage>
  )
}
