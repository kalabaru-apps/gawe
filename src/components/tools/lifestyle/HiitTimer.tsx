'use client'

import { useEffect, useState } from 'react'
import type { ToolProps } from '@/types'
import { Btn, Column, Field, Notice, Scroll, Seg, Section, Stat, Switch, TextInput } from '@/components/domain'
import { Droplets, Footprints, Pause, Play, RotateCcw, Timer } from 'lucide-react'
import { addWater, fmtHms, intervalState, paceFromRun, parseHms, waterProgress } from '@/lib/lifestyle/wellness'

type Mode = 'timer' | 'water' | 'pace'
const card = 'flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4'
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)

// ponytail: plain sine blip, add a sample sound when users want something richer.
function beep(ctx: AudioContext) {
  try {
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.frequency.value = 880
    g.gain.value = 0.2
    o.connect(g)
    g.connect(ctx.destination)
    o.start()
    o.stop(ctx.currentTime + 0.2)
  } catch {
    // Audio unavailable: stay silent.
  }
}

export default function HiitTimer({ onOutput, initialState }: ToolProps) {
  const [mode, setMode] = useState<Mode>((initialState?.mode as Mode) ?? 'timer')

  // Interval timer. Elapsed time comes from Date.now(), so it stays right even if ticks are late.
  const [work, setWork] = useState(num(initialState?.work, 30))
  const [rest, setRest] = useState(num(initialState?.rest, 10))
  const [rounds, setRounds] = useState(num(initialState?.rounds, 8))
  const [beepOn, setBeepOn] = useState(false)
  const [audio, setAudio] = useState<AudioContext | null>(null)
  const [running, setRunning] = useState(false)
  const [baseMs, setBaseMs] = useState(0)
  const [startedAt, setStartedAt] = useState(0)
  const [now, setNow] = useState(0)

  const validTimer = work >= 1 && rest >= 0 && rounds >= 1 && Number.isInteger(rounds)
  const rawMs = running ? baseMs + (now - startedAt) : baseMs
  const st = intervalState(rawMs / 1000, validTimer ? work : 0, rest, validTimer ? rounds : 0)
  // Past the last round the session is finished: derived here, not stored, so no effect is needed.
  const finished = running && st.phase === 'done'
  const isRunning = running && !finished
  const phaseKey = `${st.phase}-${st.round}`

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [running])

  // Beep when the phase changes while running.
  useEffect(() => {
    if (running && beepOn && audio && st.phase !== 'done') beep(audio)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phaseKey])

  // Water and pace results go to history.
  const water = num(initialState?.water, 0)
  const [waterMl, setWaterMl] = useState(water)
  const [goal, setGoal] = useState(num(initialState?.goal, 2500))
  const [distance, setDistance] = useState(num(initialState?.distance, 5))
  const [time, setTime] = useState(typeof initialState?.time === 'string' ? initialState.time : '25:00')
  const pace = paceFromRun(distance, parseHms(time) ?? 0)

  useEffect(() => {
    if (mode === 'water') onOutput({ mode, goal }, { water: waterMl })
    else if (mode === 'pace' && pace) onOutput({ mode, distance, time }, { minPerKm: pace.minPerKm })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, waterMl, goal, distance, time])

  // Audio context must be created inside a user gesture (click), so it is made here.
  function ensureAudio() {
    if (audio) return
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (AC) setAudio(new AC())
    } catch {
      setBeepOn(false)
    }
  }

  function start() {
    if (beepOn) ensureAudio()
    const t = Date.now()
    setBaseMs(st.phase === 'done' ? 0 : baseMs)
    setStartedAt(t)
    setNow(t)
    setRunning(true)
  }

  function pause() {
    setBaseMs(st.phase === 'done' ? st.totalSec * 1000 : rawMs)
    setRunning(false)
  }

  function reset() {
    setRunning(false)
    setBaseMs(0)
    setStartedAt(0)
    setNow(0)
  }


  const phaseLabel = st.phase === 'work' ? 'Work' : st.phase === 'rest' ? 'Rest' : 'Finished'
  const remainingLabel = st.phase === 'done' ? '0:00' : fmtHms(st.remainingSec)
  const waterPct = Math.round(waterProgress(waterMl, goal) * 100)

  return (
    <Scroll>
      <Column width="md">
        <Seg
          label="Tool mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'timer', label: 'Interval timer' },
            { value: 'water', label: 'Water' },
            { value: 'pace', label: 'Running pace' },
          ]}
        />

        {mode === 'timer' && (
          <Section title="Interval timer">
            <div className={card}>
              <div className="grid grid-cols-3 gap-3">
                <Field label="Work (s)" id="hiit-work">
                  <TextInput id="hiit-work" type="number" inputMode="numeric" min={1} value={work} disabled={running}
                    onChange={(e) => setWork(Number(e.target.value))} />
                </Field>
                <Field label="Rest (s)" id="hiit-rest">
                  <TextInput id="hiit-rest" type="number" inputMode="numeric" min={0} value={rest} disabled={running}
                    onChange={(e) => setRest(Number(e.target.value))} />
                </Field>
                <Field label="Rounds" id="hiit-rounds">
                  <TextInput id="hiit-rounds" type="number" inputMode="numeric" min={1} value={rounds} disabled={running}
                    onChange={(e) => setRounds(Number(e.target.value))} />
                </Field>
              </div>

              {!validTimer && (
                <Notice tone="error">Work must be at least 1 second and rounds at least 1 whole number.</Notice>
              )}

              <div className="flex flex-col items-center gap-1 py-2 text-center" aria-live="polite">
                <p className="text-sm font-medium text-d-muted">
                  {phaseLabel} · Round {Math.min(st.round, rounds)} of {rounds}
                </p>
                <p className="font-display text-6xl font-semibold tabular-nums">{validTimer ? remainingLabel : '-'}</p>
                <p className="text-xs text-d-muted">Session {fmtHms(st.totalSec)} total</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {isRunning ? (
                  <Btn size="lg" variant="primary" onClick={pause}><Pause className="h-5 w-5" aria-hidden />Pause</Btn>
                ) : (
                  <Btn size="lg" variant="primary" disabled={!validTimer} onClick={start}>
                    <Play className="h-5 w-5" aria-hidden />{baseMs > 0 && !finished ? 'Resume' : 'Start'}
                  </Btn>
                )}
                <Btn size="lg" onClick={reset}><RotateCcw className="h-5 w-5" aria-hidden />Reset</Btn>
              </div>

              <Switch
                checked={beepOn}
                onChange={(v) => { setBeepOn(v); if (v) ensureAudio() }}
                label="Beep at each phase change"
              />
              <p className="text-xs text-d-muted">Rest runs between rounds, not after the last one.</p>
            </div>
          </Section>
        )}

        {mode === 'water' && (
          <Section title="Water today">
            <div className={card}>
              <Stat label="Drunk" value={`${waterMl} ml`} note={`${waterPct}% of ${goal} ml goal`} />
              <div
                role="progressbar"
                aria-label="Water progress"
                aria-valuemin={0}
                aria-valuemax={goal}
                aria-valuenow={waterMl}
                className="h-3 overflow-hidden rounded-full bg-d-border"
              >
                <div className="h-full bg-d-accent transition-[width]" style={{ width: `${waterPct}%` }} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Btn size="lg" variant="primary" onClick={() => setWaterMl((w) => addWater(w, 250))}>
                  <Droplets className="h-5 w-5" aria-hidden />+250 ml
                </Btn>
                <Btn size="lg" onClick={() => setWaterMl((w) => addWater(w, -250))} disabled={waterMl === 0}>
                  -250 ml
                </Btn>
              </div>
              <Field label="Daily goal (ml)" id="water-goal">
                <TextInput id="water-goal" type="number" inputMode="numeric" min={1} value={goal}
                  onChange={(e) => setGoal(Number(e.target.value))} />
              </Field>
            </div>
          </Section>
        )}

        {mode === 'pace' && (
          <Section title="Running pace">
            <div className={card}>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Distance (km)" id="pace-dist">
                  <TextInput id="pace-dist" type="number" inputMode="decimal" min={0} step="any" value={distance}
                    onChange={(e) => setDistance(Number(e.target.value))} />
                </Field>
                <Field label="Time" id="pace-time" hint="h:mm:ss or m:ss">
                  <TextInput id="pace-time" mono inputMode="numeric" value={time} onChange={(e) => setTime(e.target.value)} />
                </Field>
              </div>
              {parseHms(time) === null ? (
                <Notice tone="error">Time must look like 25:00 or 1:02:03.</Notice>
              ) : !pace ? (
                <Notice>Enter a distance above 0 and a time above 0.</Notice>
              ) : (
                <div className="grid grid-cols-3 gap-3">
                  <Stat label="Per km" value={pace.minPerKm} tone="mono" />
                  <Stat label="Per mile" value={pace.minPerMi} tone="mono" />
                  <Stat label="Speed" value={`${pace.kmh} km/h`} tone="mono" />
                </div>
              )}
            </div>
          </Section>
        )}

        <p className="text-xs text-d-muted">
          <Timer className="mr-1 inline h-3.5 w-3.5" aria-hidden />
          Training and water targets are rough guides. Check with a coach or doctor before a hard program.
          <Footprints className="ml-2 inline h-3.5 w-3.5" aria-hidden />
        </p>
      </Column>
    </Scroll>
  )
}
