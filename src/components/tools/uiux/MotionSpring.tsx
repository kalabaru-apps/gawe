'use client'

/**
 * Motion Spring Lab. Tunes a damped spring and gives CSS linear(), Framer Motion and SwiftUI values.
 * It does not animate your app and does not test browser support.
 */

import { useState } from 'react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { dampingRatio, overshoot, settleTime, springPosition, linearEasing, framerParams, swiftuiParams, swiftuiSnippet, type Spring } from '@/lib/uiux/spring'
import { Scroll, Column, Chip, Notice, Section, Row, Stat } from '@/components/domain/kit'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'

const PRESETS: { id: string; en: string; idn: string; s: Spring }[] = [
  { id: 'gentle', en: 'Gentle', idn: 'Lembut', s: { mass: 1, stiffness: 120, damping: 22 } },
  { id: 'bouncy', en: 'Bouncy', idn: 'Memantul', s: { mass: 1, stiffness: 300, damping: 12 } },
  { id: 'critical', en: 'Critically damped', idn: 'Redaman kritis', s: { mass: 1, stiffness: 100, damping: 20 } },
  { id: 'stiff', en: 'Stiff', idn: 'Kaku', s: { mass: 1, stiffness: 600, damping: 45 } },
]

const W = 320
const H = 160
const PAD = 12
const SAMPLES = 160

function readSpring(init: Record<string, unknown> | undefined): Spring {
  const n = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
  return { mass: n(init?.mass, 1), stiffness: n(init?.stiffness, 170), damping: n(init?.damping, 26) }
}

/** Polyline points for the response, scaled so 0 and 1 are always visible. */
function plot(spring: Spring, T: number): { points: string; y0: number; y1: number } {
  const vals = Array.from({ length: SAMPLES + 1 }, (_, i) => springPosition(spring, (i / SAMPLES) * T))
  const lo = Math.min(0, ...vals)
  const hi = Math.max(1, ...vals)
  const y = (v: number) => H - PAD - ((v - lo) / (hi - lo)) * (H - 2 * PAD)
  const points = vals.map((v, i) => `${(PAD + (i / SAMPLES) * (W - 2 * PAD)).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  return { points, y0: y(0), y1: y(1) }
}

export default function MotionSpring({ initialState }: ToolProps) {
  const tx = useInlineText()
  const start = readSpring(initialState)
  const [mass, setMass] = useState(start.mass)
  const [stiffness, setStiffness] = useState(start.stiffness)
  const [damping, setDamping] = useState(start.damping)

  const spring: Spring = { mass, stiffness, damping }
  // damping 0 never settles (settle time is infinite), so it is rejected here
  const valid = mass > 0 && stiffness > 0 && damping > 0
  const zeta = dampingRatio(spring)
  const over = overshoot(spring)
  const T = valid ? settleTime(spring) : 1
  const p = valid ? plot(spring, T) : null
  const linear = valid ? linearEasing(spring, 32) : ''
  const framer = valid ? framerParams(spring) : ''
  const swift = valid ? swiftuiSnippet(spring) : ''
  const sw = valid ? swiftuiParams(spring) : null
  const sameAs = (s: Spring) => mass === s.mass && stiffness === s.stiffness && damping === s.damping

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-semibold">{tx('Motion Spring Lab', 'Lab Pegas Animasi')}</h2>
          <p className="text-sm text-d-muted">{tx('Tunes a damped spring and converts it to CSS linear(), Framer Motion and SwiftUI values.', 'Mengatur pegas teredam dan mengubahnya ke nilai CSS linear(), Framer Motion, dan SwiftUI.')}</p>
          <p className="text-sm text-d-muted">{tx('It does not play the animation in your app and does not test browser support.', 'Tidak memutar animasi di aplikasi Anda dan tidak menguji dukungan browser.')}</p>
        </header>

        <div className="flex flex-wrap gap-2">
          <span className="self-center text-xs text-d-muted">{tx('Try an example', 'Coba contoh')}:</span>
          {PRESETS.map((pr) => (
            <Chip key={pr.id} on={sameAs(pr.s)} onClick={() => { setMass(pr.s.mass); setStiffness(pr.s.stiffness); setDamping(pr.s.damping) }}>
              {tx(pr.en, pr.idn)}
            </Chip>
          ))}
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <Section title={tx('Spring', 'Pegas')}>
            <NumberSlider label={tx('Mass', 'Massa')} value={mass} onChange={setMass} min={0.1} max={5} step={0.1} showLabel />
            <NumberSlider label={tx('Stiffness (k)', 'Kekakuan (k)')} value={stiffness} onChange={setStiffness} min={1} max={1000} step={1} showLabel />
            <NumberSlider label={tx('Damping (c)', 'Redaman (c)')} value={damping} onChange={setDamping} min={0} max={100} step={0.5} showLabel />
            {!valid && <Notice tone="error">{tx('Mass, stiffness and damping must all be above 0. Zero damping never settles.', 'Massa, kekakuan, dan redaman harus di atas 0. Redaman nol tidak pernah berhenti.')}</Notice>}
            {valid && (
              <div className="grid grid-cols-2 gap-3">
                <Stat label={tx('Damping ratio ζ', 'Rasio redaman ζ')} value={zeta.toFixed(3)} note={zeta < 1 ? tx('underdamped: overshoots', 'kurang redam: melewati target') : tx('critical or over: no overshoot', 'kritis atau lebih: tanpa lewat')} />
                <Stat label={tx('Overshoot', 'Lewat target')} value={`${(over * 100).toFixed(1)}%`} />
                <Stat label={tx('Settles in', 'Stabil dalam')} value={`${T.toFixed(2)} s`} note={tx('envelope under 0.1%', 'amplop di bawah 0,1%')} />
              </div>
            )}
            <p className="text-xs text-d-muted">{tx('Working: ζ = c / (2 √(k·m)). Overshoot = e^(−ζπ / √(1−ζ²)) when ζ < 1.', 'Rumus: ζ = c / (2 √(k·m)). Lewat target = e^(−ζπ / √(1−ζ²)) saat ζ < 1.')}</p>
          </Section>

          <div className="mt-6 flex flex-col gap-4 lg:mt-0">
            <Section title={tx('Response from 0 to 1', 'Respons dari 0 ke 1')}>
              {p && (
                <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tx('Spring response plot', 'Grafik respons pegas')} className="w-full rounded-d border border-d-border bg-d-raised text-d-muted">
                  <line x1={PAD} x2={W - PAD} y1={p.y1} y2={p.y1} stroke="currentColor" strokeOpacity=".4" strokeDasharray="4 4" />
                  <line x1={PAD} x2={W - PAD} y1={p.y0} y2={p.y0} stroke="currentColor" strokeOpacity=".4" />
                  <polyline points={p.points} fill="none" stroke="currentColor" strokeWidth="2" className="text-d-accent" />
                </svg>
              )}
            </Section>

            <Section title={tx('Code', 'Kode')}>
              <Row label={tx('CSS easing', 'Easing CSS')} value={linear} copy mono />
              <Row label="Framer Motion" value={framer} copy mono />
              <Row label="SwiftUI" value={swift} copy mono />
              {sw && <p className="text-xs text-d-muted">{tx(`SwiftUI response ${sw.response.toFixed(3)} s. SwiftUI has no mass setting, so these values assume the mass-normalised form.`, `Respons SwiftUI ${sw.response.toFixed(3)} dtk. SwiftUI tidak punya pengaturan massa, jadi nilainya memakai bentuk massa-ternormalisasi.`)}</p>}
              <p className="text-xs text-d-muted">{tx('CSS use: transition-timing-function with the linear() value, duration about the settle time.', 'Pemakaian CSS: transition-timing-function dengan nilai linear(), durasi sekitar waktu stabil.')}</p>
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
