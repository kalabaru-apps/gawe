'use client'

// Calculated prayer times and qibla bearing. Astronomical, not the official jadwal.
import { useEffect, useRef, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Select, Seg, Section, Stat, Notice, Chip } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { parseIso } from '@/lib/time/jdn'
import { CITIES, KEMENAG, prayerTimes, fmtMinutes, qiblaBearing, kaabaDistanceKm, type PrayerParams } from '@/lib/time/prayer'

const JAKARTA = CITIES[0]
const CUSTOM = 'Custom'
const pick = (v: unknown, fallback: string) => (typeof v === 'string' && v.length > 0 ? v : fallback)
const num = (s: string) => (s.trim() === '' ? NaN : Number(s))

export default function PrayerTimes({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  // Custom coordinates are never stored; only the preset name goes to history.
  const restoredCity = pick(initialState?.city, JAKARTA.name)
  const startCity = CITIES.find((c) => c.name === restoredCity) ?? (restoredCity === CUSTOM ? null : JAKARTA)
  const [city, setCity] = useState(startCity ? startCity.name : CUSTOM)
  const [lat, setLat] = useState(() => String((startCity ?? JAKARTA).lat))
  const [lng, setLng] = useState(() => String((startCity ?? JAKARTA).lng))
  const [tz, setTz] = useState(() => String((startCity ?? JAKARTA).tz))
  const [date, setDate] = useState(() => pick(initialState?.date, '2026-12-25'))
  const [fajr, setFajr] = useState(() => pick(initialState?.fajrAngle, String(KEMENAG.fajrAngle)))
  const [isha, setIsha] = useState(() => pick(initialState?.ishaAngle, String(KEMENAG.ishaAngle)))
  const [shadow, setShadow] = useState<'1' | '2'>(() => (initialState?.asrShadow === 2 ? '2' : '1'))

  const pickCity = (name: string) => {
    setCity(name)
    const c = CITIES.find((x) => x.name === name)
    if (c) { setLat(String(c.lat)); setLng(String(c.lng)); setTz(String(c.tz)) }
  }

  const jdn = parseIso(date)
  const params: PrayerParams = {
    lat: num(lat), lng: num(lng), tz: num(tz),
    fajrAngle: num(fajr), ishaAngle: num(isha), asrShadow: shadow === '2' ? 2 : 1,
  }
  const errors = [
    jdn === null && tx('Date is not valid.', 'Tanggal tidak valid.'),
    !(Number.isFinite(params.lat) && Math.abs(params.lat) <= 90) && tx('Latitude must be between -90 and 90.', 'Lintang harus antara -90 dan 90.'),
    !(Number.isFinite(params.lng) && Math.abs(params.lng) <= 180) && tx('Longitude must be between -180 and 180.', 'Bujur harus antara -180 dan 180.'),
    !(Number.isFinite(params.tz) && params.tz >= -12 && params.tz <= 14) && tx('Time zone offset must be between -12 and 14 hours.', 'Zona waktu harus antara -12 dan 14 jam.'),
    !(params.fajrAngle >= 10 && params.fajrAngle <= 25) && tx('Fajr angle must be between 10 and 25.', 'Sudut Subuh harus antara 10 dan 25.'),
    !(params.ishaAngle >= 10 && params.ishaAngle <= 25) && tx('Isha angle must be between 10 and 25.', 'Sudut Isya harus antara 10 dan 25.'),
  ].filter(Boolean) as string[]

  const ok = errors.length === 0 && jdn !== null
  const [y, m, d] = ok ? date.split('-').map(Number) : [0, 0, 0]
  const times = ok ? prayerTimes(y, m, d, params) : null
  const qibla = ok ? qiblaBearing(params.lat, params.lng) : null
  const km = ok ? kaabaDistanceKm(params.lat, params.lng) : null
  const dhuhrKey = times ? times.dhuhr : null

  // Small settings only, no coordinates. Refs keep onOutput out of the effect deps.
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  useEffect(() => {
    if (dhuhrKey !== null) {
      emit.current(
        { city, date, fajrAngle: fajr, ishaAngle: isha, asrShadow: Number(shadow) },
        { dhuhr: fmtMinutes(dhuhrKey) },
      )
    }
  }, [city, date, fajr, isha, shadow, dhuhrKey])

  const rows: [string, number | null | undefined][] = [
    [tx('Fajr (Subuh)', 'Subuh (Fajr)'), times?.fajr],
    [tx('Sunrise (Terbit)', 'Terbit (Sunrise)'), times?.sunrise],
    [tx('Dhuhr (Zuhur)', 'Zuhur (Dhuhr)'), times?.dhuhr],
    [tx('Asr (Ashar)', 'Ashar (Asr)'), times?.asr],
    [tx('Maghrib', 'Maghrib'), times?.maghrib],
    [tx('Isha (Isya)', 'Isya (Isha)'), times?.isha],
  ]

  return (
    <Scroll>
      <Column width="lg">
        <div className="flex flex-col gap-2">
          <p className="text-sm">
            {tx(
              'Calculates the five daily prayer times and the qibla bearing for any place from its coordinates.',
              'Menghitung waktu salat lima waktu dan arah kiblat untuk lokasi mana pun dari koordinatnya.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx(
              'Not the official jadwal. Local mosque or Kemenag timetables can differ by a few minutes.',
              'Bukan jadwal resmi. Jadwal masjid atau Kemenag setempat bisa berbeda beberapa menit.',
            )}
          </p>
        </div>

        <div role="group" aria-label={tx('Try an example', 'Coba contoh')} className="flex flex-wrap gap-2">
          {CITIES.slice(0, 5).map((c) => (
            <Chip key={c.name} on={city === c.name} onClick={() => pickCity(c.name)}>{c.name}</Chip>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Section title={tx('Place and date', 'Lokasi dan tanggal')}>
            <div className="grid grid-cols-2 gap-3">
              <Field id="pt-city" label={tx('City preset', 'Kota')} className="col-span-2">
                <Select id="pt-city" value={city} onChange={(e) => pickCity(e.target.value)}>
                  {CITIES.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                  <option value={CUSTOM}>{tx('Custom coordinates', 'Koordinat sendiri')}</option>
                </Select>
              </Field>
              <Field id="pt-lat" label={tx('Latitude', 'Lintang')} hint={tx('North positive', 'Utara positif')}>
                <TextInput id="pt-lat" inputMode="decimal" value={lat} onChange={(e) => { setLat(e.target.value); setCity(CUSTOM) }} />
              </Field>
              <Field id="pt-lng" label={tx('Longitude', 'Bujur')} hint={tx('East positive', 'Timur positif')}>
                <TextInput id="pt-lng" inputMode="decimal" value={lng} onChange={(e) => { setLng(e.target.value); setCity(CUSTOM) }} />
              </Field>
              <Field id="pt-tz" label={tx('UTC offset (hours)', 'Selisih UTC (jam)')} hint={tx('WIB 7, WITA 8, WIT 9', 'WIB 7, WITA 8, WIT 9')}>
                <TextInput id="pt-tz" inputMode="decimal" value={tz} onChange={(e) => { setTz(e.target.value); setCity(CUSTOM) }} />
              </Field>
              <Field id="pt-date" label={tx('Date', 'Tanggal')}>
                <TextInput id="pt-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>
            </div>
            <details className="rounded-d border border-d-border px-3 py-2 text-sm">
              <summary className="cursor-pointer select-none">{tx('Method settings', 'Pengaturan metode')}</summary>
              <div className="mt-3 flex flex-col gap-3">
                <Field id="pt-fajr" label={tx('Fajr sun angle (degrees)', 'Sudut matahari Subuh (derajat)')} hint={tx('Kemenag style: 20', 'Gaya Kemenag: 20')}>
                  <TextInput id="pt-fajr" inputMode="decimal" value={fajr} onChange={(e) => setFajr(e.target.value)} />
                </Field>
                <Field id="pt-isha" label={tx('Isha sun angle (degrees)', 'Sudut matahari Isya (derajat)')} hint={tx('Kemenag style: 18', 'Gaya Kemenag: 18')}>
                  <TextInput id="pt-isha" inputMode="decimal" value={isha} onChange={(e) => setIsha(e.target.value)} />
                </Field>
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium">{tx('Asr method', 'Metode Ashar')}</span>
                  <Seg
                    label={tx('Asr method', 'Metode Ashar')}
                    value={shadow}
                    onChange={setShadow}
                    options={[
                      { value: '1', label: tx("Shafi'i (1x)", 'Syafi\'i (1x)') },
                      { value: '2', label: tx('Hanafi (2x)', 'Hanafi (2x)') },
                    ]}
                  />
                </div>
              </div>
            </details>
            {errors.map((e) => <Notice key={e} tone="error">{e}</Notice>)}
          </Section>

          <div className="flex flex-col gap-6">
            <Section title={tx('Prayer times', 'Waktu salat')}>
              {times ? (
                <dl className="rounded-d border border-d-border">
                  {rows.map(([label, v]) => (
                    <div key={label} className="flex items-center justify-between gap-3 border-b border-d-border/70 px-3 py-2 last:border-b-0">
                      <dt className="text-sm text-d-muted">{label}</dt>
                      <dd className="font-mono text-base tabular-nums">{fmtMinutes(v ?? null)}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <Notice>{tx('Fix the highlighted inputs to see times.', 'Perbaiki isian yang ditandai untuk melihat waktu.')}</Notice>
              )}
              {times && times.fajr === null && (
                <Notice>{tx('Fajr or Isha does not occur on this date at this latitude.', 'Subuh atau Isya tidak terjadi pada tanggal dan lintang ini.')}</Notice>
              )}
            </Section>

            {qibla !== null && km !== null && (
              <Section title={tx('Qibla', 'Kiblat')}>
                <div className="flex flex-col gap-2 rounded-d border border-d-border p-4">
                  <Stat
                    label={tx('Bearing from true north, clockwise', 'Arah dari utara sejati, searah jarum jam')}
                    value={`${qibla.toFixed(1)}°`}
                    note={tx(`About ${Math.round(km).toLocaleString('en-US')} km to the Kaaba, Makkah`, `Sekitar ${Math.round(km).toLocaleString('id-ID')} km ke Ka'bah, Makkah`)}
                  />
                </div>
              </Section>
            )}
          </div>
        </div>

        <Notice>
          {tx(
            'Method: solar noon from longitude and the equation of time. Fajr at sun altitude -' + params.fajrAngle + '°, Isha at -' + params.ishaAngle + '°, Maghrib and sunrise at -0.833°, Asr from shadow factor ' + shadow + '.',
            'Metode: zuhur dari bujur dan persamaan waktu. Subuh pada ketinggian matahari -' + params.fajrAngle + '°, Isya -' + params.ishaAngle + '°, Maghrib dan terbit -0,833°, Ashar dari faktor bayangan ' + shadow + '.',
          )}
        </Notice>
      </Column>
    </Scroll>
  )
}
