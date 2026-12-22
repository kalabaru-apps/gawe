'use client'

/** Precision Billiards & Elastic Physics. Drag the cue ball back to aim, see ghost-ball and bank-shot rays. */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Btn, Seg, Notice, Section } from '@/components/domain'
import {
  aimFromPull, bankPath, BALL_R, collideEqualMass, cutAngle, cutLabel, degFromDir, dirFromDeg, firstHit,
  rack, TABLE, type RackKind, type V,
} from '@/lib/lifestyle/billiards'

const SCALE = 300 // canvas px per table unit; canvas is 2:1
const CUE_START: V = [0.5, 0.5]
const RAILS = 2

interface Aim { dir: V; power: number }

export default function BilliardsLab({ onOutput }: ToolProps) {
  const [kind, setKind] = useState<RackKind>('triangle')
  const [count, setCount] = useState(3)
  const [balls, setBalls] = useState<V[]>(() => [CUE_START, ...rack('triangle', 3).map((p) => [p[0], p[1]] as V)])
  const [aim, setAim] = useState<Aim>({ dir: dirFromDeg(0), power: 0.5 })
  const [pull, setPull] = useState<V | null>(null)
  const [shots, setShots] = useState(0)
  const [lastCut, setLastCut] = useState<number | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  const cue = balls[0]
  const objects = balls.slice(1)

  // Prediction for the current aim (not while a drag is in progress; the drag shows its own pull line).
  const pred = useMemo(() => {
    const hit = firstHit(cue, aim.dir, objects)
    if (!hit) return { hit: null, bank: bankPath(cue, aim.dir, RAILS), angle: null as number | null, label: '' }
    const angle = cutAngle(aim.dir, hit.normal)
    return { hit, bank: null, angle, label: cutLabel(angle) }
  }, [cue, objects, aim.dir])

  function resetRack(k: RackKind = kind, c: number = count) {
    const objs = rack(k, c).map((p) => [p[0], p[1]] as V)
    setBalls([CUE_START, ...objs])
    setShots(0)
    setLastCut(null)
    setPull(null)
  }

  /** Shoot along `a`. Illustrative only: balls move to contact, object ball nudged along its line. */
  function shoot(a: Aim) {
    const hit = firstHit(cue, a.dir, objects)
    if (!hit) {
      // No object ball in line: cue travels to the first rail.
      const end = bankPath(cue, a.dir, 1)[1]
      setBalls((b) => [end, ...b.slice(1)])
      setLastCut(null)
    } else {
      // Cue stops at contact. Object ball takes the line of centres (equal-mass elastic).
      const v: V = [a.dir[0] * a.power, a.dir[1] * a.power]
      const { obj } = collideEqualMass(v, hit.normal)
      const speed = Math.hypot(obj[0], obj[1])
      const travel = speed * 0.25 // illustration only, not a speed model
      const o = objects[hit.index]
      const oTo: V = speed > 0 ? [o[0] + (obj[0] / speed) * travel, o[1] + (obj[1] / speed) * travel] : o
      setBalls((b) => b.map((p, i) => (i === 0 ? hit.ghost : i === hit.index + 1 ? oTo : p)))
      setLastCut(Math.round(cutAngle(a.dir, hit.normal)))
    }
    setAim(a)
    setPull(null)
    setShots((s) => s + 1)
  }

  useEffect(() => {
    if (shots === 0) return
    onOutput({ rack: kind, balls: count }, { shots, cutAngle: lastCut })
  }, [shots]) // eslint-disable-line react-hooks/exhaustive-deps

  // Drawing
  useEffect(() => {
    const c = canvas.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const W = TABLE.w * SCALE
    const H = TABLE.h * SCALE
    const s = (p: V): [number, number] => [p[0] * SCALE, p[1] * SCALE]
    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = '#17693f'
    ctx.fillRect(0, 0, W, H)
    ctx.strokeStyle = '#6b3f1d'
    ctx.lineWidth = 14
    ctx.strokeRect(0, 0, W, H)
    ctx.lineWidth = 1

    // Cue path / bank rays
    ctx.setLineDash([6, 4])
    ctx.strokeStyle = '#f5f5f5'
    if (pred.hit) {
      const [gx, gy] = s(pred.hit.ghost)
      ctx.beginPath(); ctx.moveTo(...s(cue)); ctx.lineTo(gx, gy); ctx.stroke()
      ctx.beginPath(); ctx.arc(gx, gy, BALL_R * SCALE, 0, Math.PI * 2); ctx.stroke() // ghost ball
      const o = objects[pred.hit.index]
      const n = pred.hit.normal
      ctx.strokeStyle = '#ffd166'
      ctx.beginPath(); ctx.moveTo(...s(o)); ctx.lineTo(...s([o[0] + n[0] * 0.3, o[1] + n[1] * 0.3])); ctx.stroke()
      const tangent: V = [aim.dir[0] - n[0] * (aim.dir[0] * n[0] + aim.dir[1] * n[1]), aim.dir[1] - n[1] * (aim.dir[0] * n[0] + aim.dir[1] * n[1])]
      const tl = Math.hypot(tangent[0], tangent[1]) || 1
      ctx.strokeStyle = '#9ad1ff'
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + (tangent[0] / tl) * 0.3 * SCALE, gy + (tangent[1] / tl) * 0.3 * SCALE); ctx.stroke()
    } else {
      ctx.beginPath()
      ;(pred.bank ?? []).forEach((p, i) => (i === 0 ? ctx.moveTo(...s(p)) : ctx.lineTo(...s(p))))
      ctx.stroke()
    }
    ctx.setLineDash([])

    // Balls
    balls.forEach((p, i) => {
      const [x, y] = s(p)
      ctx.beginPath(); ctx.arc(x, y, BALL_R * SCALE, 0, Math.PI * 2)
      ctx.fillStyle = i === 0 ? '#ffffff' : ['#f2d02b', '#2f6fd6', '#d7262d', '#7b2cbf'][(i - 1) % 4]
      ctx.fill()
      ctx.strokeStyle = '#111'; ctx.stroke()
    })

    // Cue stick while dragging
    if (pull) {
      const [cx, cy] = s(cue)
      const [px, py] = s(pull)
      ctx.strokeStyle = '#c99a5b'; ctx.lineWidth = 4
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(px, py); ctx.stroke()
      ctx.lineWidth = 1
    }
  }, [balls, aim, pull, pred, cue, objects])

  function toTable(e: PointerEvent<HTMLCanvasElement>): V {
    const r = e.currentTarget.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * TABLE.w, ((e.clientY - r.top) / r.height) * TABLE.h]
  }

  function onDown(e: PointerEvent<HTMLCanvasElement>) {
    const p = toTable(e)
    if (Math.hypot(p[0] - cue[0], p[1] - cue[1]) > 0.08) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setPull(p)
  }
  function onMove(e: PointerEvent<HTMLCanvasElement>) {
    if (pull) setPull(toTable(e))
  }
  function onUp(e: PointerEvent<HTMLCanvasElement>) {
    if (!pull) return
    const p = toTable(e)
    const a = aimFromPull(cue, p)
    if (a) shoot({ dir: a.dir, power: a.power })
    else setPull(null)
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const key = e.key
    if (key === 'ArrowLeft' || key === 'ArrowUp') { e.preventDefault(); setAim((a) => ({ ...a, dir: dirFromDeg(degFromDir(a.dir) - (e.shiftKey ? 5 : 1)) })) }
    else if (key === 'ArrowRight' || key === 'ArrowDown') { e.preventDefault(); setAim((a) => ({ ...a, dir: dirFromDeg(degFromDir(a.dir) + (e.shiftKey ? 5 : 1)) })) }
    else if (key === '+' || key === '=') { e.preventDefault(); setAim((a) => ({ ...a, power: Math.min(1, +(a.power + 0.05).toFixed(2)) })) }
    else if (key === '-' || key === '_') { e.preventDefault(); setAim((a) => ({ ...a, power: Math.max(0.05, +(a.power - 0.05).toFixed(2)) })) }
    else if (key === ' ') { e.preventDefault(); shoot(aim) }
  }

  return (
    <Scroll>
      <Column width="md">
        <div tabIndex={0} onKeyDown={onKey} aria-label="Table area. Arrows aim, plus and minus set power, Space shoots."
          className="flex flex-col gap-6 rounded-d outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent">
          <Page>
            <canvas
              ref={canvas}
              width={TABLE.w * SCALE}
              height={TABLE.h * SCALE}
              role="img"
              aria-label={`Billiards table. Cue ball at ${cue[0].toFixed(2)}, ${cue[1].toFixed(2)}. ${pred.hit ? `First object ball ${pred.hit.index + 1}, cut ${Math.round(pred.angle ?? 0)} degrees.` : 'No object ball in line; bank path shown.'}`}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={() => setPull(null)}
              className="touch-none aspect-[2/1] w-full cursor-crosshair rounded-d"
            />
            <p className="text-xs text-d-muted">Drag from the cue ball back, then release to shoot. Keyboard: arrows aim, + and - set power, Space shoots.</p>
          </Page>

          <Page>
            <Section title="Rack">
              <div className="flex flex-wrap items-center gap-3">
                <Seg label="Rack type" value={kind} className="self-start" onChange={(k) => { setKind(k); resetRack(k, count) }}
                  options={[{ value: 'triangle', label: 'Triangle (8-Ball)' }, { value: 'diamond', label: 'Diamond (9-Ball)' }, { value: 'free', label: 'Free' }]} />
                <Seg label="Object balls" value={String(count) as '1' | '2' | '3'} className="self-start" onChange={(v) => { const c = Number(v); setCount(c); resetRack(kind, c) }}
                  options={[{ value: '1', label: '1' }, { value: '2', label: '2' }, { value: '3', label: '3' }]} />
              </div>
              <div className="flex flex-wrap gap-2">
                <Btn size="lg" className="min-h-11" onClick={() => resetRack()}>Reset rack</Btn>
                <Btn size="lg" className="min-h-11" variant="primary" onClick={() => shoot(aim)}>Shoot</Btn>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span>Power: {Math.round(aim.power * 100)}%</span>
                <Btn size="lg" className="min-h-11" aria-label="Less power" onClick={() => setAim((a) => ({ ...a, power: Math.max(0.05, +(a.power - 0.05).toFixed(2)) }))}>-</Btn>
                <Btn size="lg" className="min-h-11" aria-label="More power" onClick={() => setAim((a) => ({ ...a, power: Math.min(1, +(a.power + 0.05).toFixed(2)) }))}>+</Btn>
                <span className="text-d-muted">Aim {Math.round(degFromDir(aim.dir))} degrees</span>
              </div>
            </Section>
          </Page>

          {pred.hit
            ? <Notice tone="info">Cut angle about {Math.round(pred.angle ?? 0)} degrees: {pred.label}. Rule of thumb only, not a physics result.</Notice>
            : <Notice tone="info">No object ball in line. Bank path shown with {RAILS} rail bounces.</Notice>}
        </div>
      </Column>
    </Scroll>
  )
}
