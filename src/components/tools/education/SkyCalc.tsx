'use client'

import { useEffect, useRef, useState } from 'react'
import { LocateFixed } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Select, Btn, CopyBtn, Section, Notice, Chip } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import PlotArea from '@/components/tools/education/shared/PlotArea'
import {
  CITIES, fmtClock, fmtDur, gmstHours, julianDay, dateFromJD, moonEvents, moonPhase, nextPhase, solarEvents, sunAltAz, sunPosition,
} from '@/lib/education/sky.ts'

interface St { city: string; lat: number; lon: number; tz: number; date: string; time: number; pole: number }
const D0: St = { city: 'Jakarta', lat: -6.2088, lon: 106.8456, tz: 7, date: '2024-03-20', time: 12 * 60, pole: 1 }
const sig = (v: number, n = 4) => (!isFinite(v) ? '-' : String(+v.toPrecision(n)))
const R = Math.PI / 180
const DEG = (v: number) => `${sig(v, 4)}\u00b0`
const compass = (az: number) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(az / 45) % 8]

function parseDate(s: string): { y: number; mo: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return null
  const y = +m[1], mo = +m[2], d = +m[3]
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null
  return { y, mo, d }
}

function moonPath(r: number, illum: number, waxing: boolean): string {
  if (illum < 0.005) return ''
  if (illum > 0.995) return `M ${-r} 0 A ${r} ${r} 0 1 1 ${r} 0 A ${r} ${r} 0 1 1 ${-r} 0`
  const rx = Math.abs(1 - 2 * illum) * r
  const first = waxing ? 1 : 0
  const crescent = illum < 0.5
  const term = waxing ? (crescent ? 0 : 1) : (crescent ? 1 : 0)
  return `M 0 ${-r} A ${r} ${r} 0 0 ${first} 0 ${r} A ${rx} ${r} 0 0 ${term} 0 ${-r}`
}

export default function SkyCalc({ onOutput, initialState }: ToolProps) {
  const [st, setSt] = useState<St>(() => {
    const s = initialState?.st as Partial<St> | undefined
    if (!s || typeof s !== 'object') return D0
    const n = (v: unknown, f: number) => (typeof v === 'number' && isFinite(v) ? v : f)
    return { city: typeof s.city === 'string' ? s.city : D0.city, lat: n(s.lat, D0.lat), lon: n(s.lon, D0.lon), tz: n(s.tz, D0.tz), date: typeof s.date === 'string' && parseDate(s.date) ? s.date : D0.date, time: n(s.time, D0.time), pole: n(s.pole, 1) }
  })
  const up = (p: Partial<St>) => setSt((s) => ({ ...s, ...p }))
  const [geoMsg, setGeoMsg] = useState('')
  const stKey = JSON.stringify(st)
  useEffect(() => { onOutput({ st }, {}) }, [stKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const dp = parseDate(st.date)
  const latOK = st.lat >= -90 && st.lat <= 90, lonOK = st.lon >= -180 && st.lon <= 180
  const valid = !!dp && latOK && lonOK && isFinite(st.tz)
  const pickCity = (name: string) => { const c = CITIES.find((x) => x.name === name); if (c) up({ city: name, lat: c.lat, lon: c.lon, tz: c.tz }); else up({ city: 'Custom' }) }
  const locate = () => {
    if (!navigator.geolocation) { setGeoMsg('This browser has no location support.'); return }
    setGeoMsg('Asking the browser for your location...')
    navigator.geolocation.getCurrentPosition(
      (p) => { up({ city: 'Custom', lat: +p.coords.latitude.toFixed(4), lon: +p.coords.longitude.toFixed(4), tz: Math.round((-new Date().getTimezoneOffset() / 60) * 2) / 2 }); setGeoMsg('Location used locally and never sent anywhere.') },
      () => setGeoMsg('Location was blocked or unavailable. Type coordinates instead.'), { timeout: 8000 })
  }

  const jd0Local = dp ? julianDay(dp.y, dp.mo, dp.d, 0) - st.tz / 24 : 0
  const jdAt = (minLocal: number) => jd0Local + minLocal / 1440
  const toLocal = (utcMin: number | null) => (utcMin === null ? null : utcMin + st.tz * 60)
  const ev = (z: number) => (dp ? solarEvents(dp.y, dp.mo, dp.d, st.lat, st.lon, z) : null)
  const main = ev(90.833), civ = ev(96), nau = ev(102), ast = ev(108), gold = ev(84)
  const jdNow = jdAt(st.time)
  const pos = valid ? sunAltAz(jdNow, st.lat, st.lon) : { alt: 0, az: 0 }
  const sunP = valid ? sunPosition(jdNow) : { decl: 0, eqTime: 0, ra: 0, appLong: 0 }
  const mp = valid ? moonPhase(jdNow) : null
  const mev = valid ? moonEvents(jd0Local, st.lat, st.lon) : { rise: null, set: null }
  const nextNew = valid ? nextPhase(jdNow, 0) : 0, nextFull = valid ? nextPhase(jdNow, 180) : 0
  const fmtJd = (jd: number | null) => { if (jd === null) return 'none today'; const d = dateFromJD(jd + st.tz / 24); return `${d.y}-${String(d.mo).padStart(2, '0')}-${String(d.d).padStart(2, '0')} ${String(d.h).padStart(2, '0')}:${String(d.mi).padStart(2, '0')}` }
  const fmtMoon = (jd: number | null) => (jd === null ? 'none today' : fmtJd(jd).slice(11))
  const len = main && main.rise !== null && main.set !== null ? main.set - main.rise : null
  const shadow = pos.alt > 0.5 ? st.pole / Math.tan(pos.alt * R) : null

  const row = (label: string, e: ReturnType<typeof ev>, kind: 'rise' | 'set') => (e ? (e.polar ? (e.polar === 'day' ? 'sun stays above' : 'sun stays below') : fmtClock(toLocal(kind === 'rise' ? e.rise : e.set))) : '-')
  const lines: [string, string][] = main ? [
    ['Astronomical dawn', row('', ast, 'rise')], ['Nautical dawn', row('', nau, 'rise')], ['Civil dawn', row('', civ, 'rise')],
    ['Sunrise', row('', main, 'rise')], ['Morning golden hour ends', row('', gold, 'rise')],
    ['Solar noon', fmtClock(toLocal(main.noon))], ['Evening golden hour starts', row('', gold, 'set')],
    ['Sunset', row('', main, 'set')], ['Civil dusk', row('', civ, 'set')], ['Nautical dusk', row('', nau, 'set')], ['Astronomical dusk', row('', ast, 'set')],
    ['Day length', main.polar ? (main.polar === 'day' ? '24 h (polar day)' : '0 h (polar night)') : fmtDur(len)],
  ] : []
  const summary = valid ? [`${st.city} ${st.lat}, ${st.lon}, UTC${st.tz >= 0 ? '+' : ''}${st.tz}, ${st.date}`, ...lines.map(([a, b]) => `${a}: ${b}`), `Sun altitude at ${fmtClock(st.time)}: ${sig(pos.alt)} deg, azimuth ${sig(pos.az)} deg`, mp ? `Moon: ${mp.name}, ${sig(mp.illum * 100, 3)}% lit` : ''].join('\n') : ''

  // sun path series
  const altSeries = (y: number, mo: number, d: number) => {
    const out: [number, number][] = []
    const j0 = julianDay(y, mo, d, 0) - st.tz / 24
    for (let h = 0; h <= 24.001; h += 0.1) out.push([h, sunAltAz(j0 + h / 24, st.lat, st.lon).alt])
    return out
  }
  const plotDraw = (p: import('@/components/tools/education/shared/PlotArea').PlotCtx) => {
    if (!dp) return
    const { ctx } = p
    const series: { pts: [number, number][]; dash: number[]; lw: number; col: string; label: string }[] = [
      { pts: altSeries(dp.y, 6, 21), dash: [8, 5], lw: 1.5, col: '#c2410c', label: 'Jun 21' },
      { pts: altSeries(dp.y, 12, 21), dash: [2, 4], lw: 1.5, col: '#4338ca', label: 'Dec 21' },
      { pts: altSeries(dp.y, dp.mo, dp.d), dash: [], lw: 3, col: '#0f766e', label: `${st.date}` },
    ]
    series.forEach((s, i) => {
      ctx.strokeStyle = s.col; ctx.lineWidth = s.lw; ctx.setLineDash(s.dash); ctx.beginPath()
      s.pts.forEach(([h, a], k) => (k ? ctx.lineTo(p.px(h), p.py(a)) : ctx.moveTo(p.px(h), p.py(a)))); ctx.stroke(); ctx.setLineDash([])
      ctx.fillStyle = s.col; ctx.fillText(s.label, 8, 16 + i * 14)
    })
    ctx.strokeStyle = p.colors.fg; ctx.lineWidth = 1; ctx.setLineDash([3, 3])
    ctx.beginPath(); ctx.moveTo(p.px(st.time / 60), 0); ctx.lineTo(p.px(st.time / 60), p.h); ctx.stroke(); ctx.setLineDash([])
    ctx.fillStyle = p.colors.fg; ctx.beginPath(); ctx.arc(p.px(st.time / 60), p.py(pos.alt), 5, 0, 7); ctx.fill()
  }

  // dome
  const domeRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = domeRef.current
    if (!c || !dp) return
    const S = 320, dpr = Math.min(devicePixelRatio || 1, 2)
    c.width = S * dpr; c.height = S * dpr
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, S, S)
    const fg = getComputedStyle(c).color, cx = S / 2, rad = S / 2 - 26
    const xy = (alt: number, az: number): [number, number] => { const r = ((90 - alt) / 90) * rad; return [cx + r * Math.sin(az * R), cx - r * Math.cos(az * R)] }
    ctx.font = '12px ui-sans-serif, system-ui, sans-serif'; ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(120,120,130,0.6)'
    for (const a of [0, 30, 60]) { ctx.beginPath(); ctx.arc(cx, cx, ((90 - a) / 90) * rad, 0, 7); ctx.stroke() }
    ctx.beginPath(); ctx.moveTo(cx, cx - rad); ctx.lineTo(cx, cx + rad); ctx.moveTo(cx - rad, cx); ctx.lineTo(cx + rad, cx); ctx.stroke()
    ctx.fillStyle = fg; ctx.textAlign = 'center'
    ctx.fillText('N', cx, 14); ctx.fillText('S', cx, S - 6); ctx.fillText('E', S - 10, cx + 4); ctx.fillText('W', 10, cx + 4)
    ctx.strokeStyle = '#0f766e'; ctx.lineWidth = 3; ctx.beginPath()
    let pen = false
    for (let h = 0; h <= 24; h += 0.1) {
      const a = sunAltAz(jdAt(h * 60), st.lat, st.lon)
      if (a.alt < 0) { pen = false; continue }
      const [x, y] = xy(a.alt, a.az); if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y); pen = true
    }
    ctx.stroke()
    for (let h = 0; h < 24; h += 3) { const a = sunAltAz(jdAt(h * 60), st.lat, st.lon); if (a.alt >= 0) { const [x, y] = xy(a.alt, a.az); ctx.fillStyle = fg; ctx.fillRect(x - 2, y - 2, 4, 4); ctx.textAlign = 'left'; ctx.fillText(String(h), x + 5, y - 4) } }
    if (pos.alt >= 0) { const [x, y] = xy(pos.alt, pos.az); ctx.fillStyle = '#f59e0b'; ctx.strokeStyle = fg; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill(); ctx.stroke() }
  })

  // month calendar
  const month = dp ? (() => {
    const days = new Date(dp.y, dp.mo, 0).getDate()
    const first = new Date(dp.y, dp.mo - 1, 1).getDay()
    const cells = Array.from({ length: days }, (_, i) => { const m = moonPhase(julianDay(dp.y, dp.mo, i + 1, 12) - st.tz / 24); return { d: i + 1, illum: m.illum, waxing: m.waxing, name: m.name } })
    const jdStart = julianDay(dp.y, dp.mo, 1, 0) - st.tz / 24, jdEnd = jdStart + days
    const events: string[] = []
    for (const [t, nm] of [[0, 'New moon'], [90, 'First quarter'], [180, 'Full moon'], [270, 'Last quarter']] as const) {
      for (let j = nextPhase(jdStart, t); j < jdEnd; j = nextPhase(j + 20, t)) events.push(`${nm}: ${fmtJd(j)}`)
    }
    return { cells, first, events: events.sort((a, b) => a.slice(a.indexOf(': ') + 2).localeCompare(b.slice(b.indexOf(': ') + 2))) }
  })() : null

  const Setting = (
    <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
      <Section title="Place">
        <Field id="sk-city" label="City preset"><Select id="sk-city" value={st.city} onChange={(e) => pickCity(e.target.value)}>
          {CITIES.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}<option value="Custom">Custom</option></Select></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field id="sk-lat" label="Latitude (deg, N +)" error={latOK ? undefined : 'Between -90 and 90.'}><TextInput id="sk-lat" type="number" step="any" value={st.lat} onChange={(e) => up({ lat: Number(e.target.value), city: 'Custom' })} /></Field>
          <Field id="sk-lon" label="Longitude (deg, E +)" error={lonOK ? undefined : 'Between -180 and 180.'}><TextInput id="sk-lon" type="number" step="any" value={st.lon} onChange={(e) => up({ lon: Number(e.target.value), city: 'Custom' })} /></Field>
        </div>
        <Btn size="sm" onClick={locate}><LocateFixed className="h-3.5 w-3.5" aria-hidden />Use my location (optional)</Btn>
        {geoMsg && <p className="text-xs text-d-muted" role="status">{geoMsg}</p>}
        <p className="text-xs text-d-muted">Your position is read only in this browser and is not sent anywhere.</p>
      </Section>
      <Section title="Time">
        <div className="grid grid-cols-2 gap-2">
          <Field id="sk-date" label="Date" error={dp ? undefined : 'Use YYYY-MM-DD.'}><TextInput id="sk-date" type="date" value={st.date} onChange={(e) => up({ date: e.target.value })} /></Field>
          <Field id="sk-tz" label="UTC offset (hours)" hint="Standard time, no daylight saving."><TextInput id="sk-tz" type="number" step="0.5" min={-12} max={14} value={st.tz} onChange={(e) => up({ tz: Number(e.target.value) })} /></Field>
        </div>
        <div className="flex gap-2">
          <Btn size="sm" onClick={() => { const n = new Date(); up({ date: `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`, time: n.getHours() * 60 + n.getMinutes(), tz: Math.round((-n.getTimezoneOffset() / 60) * 2) / 2 }) }}>Use now (this device)</Btn>
        </div>
        <NumberSlider showLabel label={`Time of day (${fmtClock(st.time)})`} value={st.time} min={0} max={1439} step={5} unit="min" onChange={(v) => up({ time: v })} />
        <Field id="sk-pole" label="Pole height for shadow (m)"><TextInput id="sk-pole" type="number" min={0} step="any" value={st.pole} onChange={(e) => up({ pole: Number(e.target.value) })} /></Field>
      </Section>
    </div>
  )

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          Sunrise, sunset, twilight, sun position, moon phase and moonrise for any place and date, using NOAA and Meeus formulas (sun within about 1 minute). It does not model weather, hills or daylight saving, and moon times are good to roughly 5 minutes.
        </p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Examples">
          <span className="self-center text-xs text-d-muted">Try:</span>
          <Chip on={false} onClick={() => up({ city: 'Quito (equator)', lat: -0.1807, lon: -78.4678, tz: -5, date: '2024-03-20' })}>Equinox at the equator</Chip>
          <Chip on={false} onClick={() => up({ city: 'London', lat: 51.5074, lon: -0.1278, tz: 0, date: '2024-06-21' })}>London midsummer</Chip>
          <Chip on={false} onClick={() => up({ city: 'Tromso (arctic)', lat: 69.6492, lon: 18.9553, tz: 1, date: '2024-06-21' })}>Midnight sun, Tromso</Chip>
          <Chip on={false} onClick={() => up({ city: 'Tromso (arctic)', lat: 69.6492, lon: 18.9553, tz: 1, date: '2024-12-21' })}>Polar night</Chip>
          <Chip on={false} onClick={() => up({ city: 'Sydney', lat: -33.8688, lon: 151.2093, tz: 10, date: '2024-12-21' })}>Sydney summer</Chip>
        </div>
        <div className="lg:grid lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start lg:gap-6">
          {Setting}
          <div className="mt-4 flex min-w-0 flex-col gap-4 lg:mt-0">
            {!valid ? <Notice tone="error">Check the date, latitude (-90 to 90) and longitude (-180 to 180).</Notice> : (<>
              {main?.polar && <Notice tone="info">{main.polar === 'day' ? 'Polar day: the sun does not set on this date at this latitude.' : 'Polar night: the sun does not rise on this date at this latitude.'}</Notice>}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[['Sunrise', row('', main, 'rise')], ['Solar noon', fmtClock(toLocal(main?.noon ?? null))], ['Sunset', row('', main, 'set')], ['Day length', main?.polar ? (main.polar === 'day' ? '24 h' : '0 h') : fmtDur(len)]].map(([k, v]) => (
                  <div key={k} className="rounded-d border border-d-border bg-d-surface p-2"><p className="text-xs text-d-muted">{k}</p><p className="font-display text-lg font-semibold tabular-nums">{v}</p></div>))}
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-d border border-d-border bg-d-surface p-3">
                  <h2 className="mb-2 font-display text-sm font-semibold">Day timetable (local time)</h2>
                  <dl className="text-sm">{lines.map(([k, v]) => <div key={k} className="flex justify-between border-b border-d-border/60 py-1 last:border-0"><dt className="text-d-muted">{k}</dt><dd className="tabular-nums">{v}</dd></div>)}</dl>
                </div>
                <div className="rounded-d border border-d-border bg-d-surface p-3">
                  <h2 className="mb-2 font-display text-sm font-semibold">At {fmtClock(st.time)} local</h2>
                  <dl className="text-sm">{[
                    ['Sun altitude', `${DEG(pos.alt)}${pos.alt < 0 ? ' (below horizon)' : ''}`], ['Sun azimuth', `${DEG(pos.az)} ${compass(pos.az)}`], ['Declination', DEG(sunP.decl)],
                    ['Equation of time', `${sig(sunP.eqTime, 3)} min`], ['Julian Day', sig(jdNow, 10)], ['Sidereal time (GMST)', `${sig(gmstHours(jdNow), 5)} h`],
                    [`Shadow of ${st.pole} m pole`, shadow === null ? 'none (sun low or down)' : `${sig(shadow)} m`],
                  ].map(([k, v]) => <div key={k} className="flex justify-between border-b border-d-border/60 py-1 last:border-0"><dt className="text-d-muted">{k}</dt><dd className="tabular-nums">{v}</dd></div>)}</dl>
                </div>
              </div>
              <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_20rem]">
                <div>
                  <h2 className="mb-1 font-display text-sm font-semibold">Sun altitude through the day (degrees vs local hour)</h2>
                  <PlotArea initial={{ x0: 0, x1: 24, y0: -40, y1: 90 }} height={300} ariaLabel="Sun altitude by hour for the chosen date and both solstices" deps={[stKey]} draw={plotDraw} />
                </div>
                <div>
                  <h2 className="mb-1 font-display text-sm font-semibold">Sky dome (looking up, hours marked)</h2>
                  <canvas ref={domeRef} role="img" aria-label="Sun path across the sky dome" style={{ width: 320, height: 320 }} className="max-w-full rounded-d border border-d-border bg-d-surface text-d-ink" />
                </div>
              </div>
              <div className="rounded-d border border-d-border bg-d-surface p-3 text-sm">
                <h2 className="mb-2 font-display text-sm font-semibold">Moon</h2>
                {mp && <p>{mp.name}, {sig(mp.illum * 100, 3)}% lit, age about {sig(mp.age, 3)} days. Moonrise {fmtMoon(mev.rise)}, moonset {fmtMoon(mev.set)} (local, {mev.rise === null || mev.set === null ? 'one may fall on the next day' : 'this date'}). Next new moon {fmtJd(nextNew)}, next full moon {fmtJd(nextFull)}.</p>}
                {month && <>
                  <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs" role="table" aria-label="Moon phases this month">
                    {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => <div key={d} className="text-d-muted" role="columnheader">{d}</div>)}
                    {Array.from({ length: month.first }, (_, i) => <div key={`e${i}`} />)}
                    {month.cells.map((c) => (
                      <div key={c.d} role="cell" className={`flex flex-col items-center rounded-d border p-1 ${c.d === dp?.d ? 'border-d-accent' : 'border-d-border'}`} title={`${c.name}, ${Math.round(c.illum * 100)}% lit`}>
                        <svg viewBox="-12 -12 24 24" width="28" height="28" aria-hidden><circle r="10" fill="#374151" stroke="currentColor" strokeWidth="0.8" /><path d={moonPath(10, c.illum, c.waxing)} fill="#fde68a" /></svg>
                        <span className="tabular-nums">{c.d}</span><span className="text-d-muted tabular-nums">{Math.round(c.illum * 100)}%</span>
                      </div>))}
                  </div>
                  <ul className="mt-2 text-xs text-d-muted">{month.events.map((e) => <li key={e}>{e}</li>)}</ul></>}
              </div>
              <div className="flex gap-2"><CopyBtn value={summary} label="Copy results" /></div>
              <details className="rounded-d border border-d-border bg-d-surface p-3 text-sm"><summary className="cursor-pointer font-medium">Show working</summary>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-d-muted">
                  <li>Sun declination and equation of time from NOAA&apos;s Julian-century series. Solar noon = 720 - 4 x longitude - EoT (minutes, UTC).</li>
                  <li>Sunrise/sunset hour angle: cos H = (cos 90.833 - sin lat sin dec) / (cos lat cos dec). The 90.833 degrees includes refraction and the sun&apos;s radius. Twilights use 96, 102, 108 degrees; golden hour uses 84 degrees (sun 6 degrees up).</li>
                  <li>Moon: 16-term longitude series for position, elongation from the sun for the phase, altitude scan every 10 minutes for rise and set.</li>
                  <li>Phase names split the 360 degrees of elongation into eight equal parts. Illuminated fraction = (1 - cos elongation) / 2.</li>
                </ul></details>
            </>)}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
