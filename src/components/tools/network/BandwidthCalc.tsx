'use client'

// Bandwidth & download-time calculator. Units are explicit (bits vs bytes, MB vs MiB); overhead is an estimate.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Select, Section, Stat, Notice, Row, Seg, Chip } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import {
  SIZE_UNITS, SPEED_UNITS, COMMON_SIZES, COMMON_SPEEDS, sizeToBits, speedToBps, bitsToSize, bpsToSpeed,
  transferSeconds, speedNeeded, sizeIn, formatDuration, sizeForms, type SizeUnit, type SpeedUnit,
} from '@/lib/network/bandwidth'

type Mode = 'time' | 'speed' | 'size'
const num = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(',', '.')))
const fmt = (n: number) => (Number.isFinite(n) ? (Number.isInteger(n) && Math.abs(n) < 2 ** 53 ? String(n) : String(+n.toPrecision(6))) : '-')

export default function BandwidthCalc({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [mode, setMode] = useState<Mode>((initialState?.mode as Mode) ?? 'time')
  const [size, setSize] = useState('1')
  const [sizeUnit, setSizeUnit] = useState<SizeUnit>('GiB')
  const [speed, setSpeed] = useState('100')
  const [speedUnit, setSpeedUnit] = useState<SpeedUnit>('Mbps')
  const [overhead, setOverhead] = useState('90')
  const [mins, setMins] = useState('10')

  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  useEffect(() => { emit.current({ mode }, {}) }, [mode])

  const ov = num(overhead) / 100
  const ovOk = ov > 0 && ov <= 1
  const bits = sizeToBits(num(size), sizeUnit)
  const bps = speedToBps(num(speed), speedUnit)
  const secs = num(mins) * 60

  const r = useMemo(() => {
    if (!ovOk) return null
    if (mode === 'time') { const s = transferSeconds(bits, bps, ov); return Number.isFinite(s) ? { kind: 'time' as const, s } : null }
    if (mode === 'speed') { const v = speedNeeded(bits, secs, ov); return Number.isFinite(v) ? { kind: 'speed' as const, v } : null }
    const v = sizeIn(bps, secs, ov)
    return Number.isFinite(v) ? { kind: 'size' as const, v } : null
  }, [mode, bits, bps, secs, ov, ovOk])

  const sizeLabel = tx('File size', 'Ukuran berkas')
  const grid = useMemo(() => COMMON_SIZES.map((s) => ({ s, cells: COMMON_SPEEDS.map((sp) => formatDuration(transferSeconds(s.bytes * 8, sp.bps, ov > 0 && ov <= 1 ? ov : 1))) })), [ov])

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-2">
          <p className="text-sm">{tx('Estimates how long a transfer takes, or what speed or size fits a time, with bits and bytes kept apart.', 'Memperkirakan lama transfer, atau kecepatan dan ukuran yang muat dalam waktu tertentu, dengan bit dan byte dipisahkan.')}</p>
          <p className="text-xs text-d-muted">{tx('It is an estimate. Real speed varies with the server, Wi-Fi, protocol and congestion; it does not measure your connection.', 'Ini perkiraan. Kecepatan nyata berbeda menurut server, Wi-Fi, protokol, dan kepadatan jaringan; alat ini tidak mengukur koneksi Anda.')}</p>
        </div>

        <div role="group" aria-label={tx('Try an example', 'Coba contoh')} className="flex flex-wrap gap-2">
          <Chip on={false} onClick={() => { setMode('time'); setSize('1'); setSizeUnit('GiB'); setSpeed('100'); setSpeedUnit('Mbps'); setOverhead('100') }}>{tx('1 GiB at 100 Mbps', '1 GiB di 100 Mbps')}</Chip>
          <Chip on={false} onClick={() => { setMode('time'); setSize('4'); setSizeUnit('GB'); setSpeed('20'); setSpeedUnit('Mbps'); setOverhead('90') }}>{tx('4 GB film on 4G', 'Film 4 GB di 4G')}</Chip>
          <Chip on={false} onClick={() => { setMode('speed'); setSize('50'); setSizeUnit('GB'); setMins('30'); setOverhead('90') }}>{tx('50 GB in 30 min', '50 GB dalam 30 menit')}</Chip>
          <Chip on={false} onClick={() => { setMode('size'); setSpeed('1'); setSpeedUnit('Gbps'); setMins('60'); setOverhead('90') }}>{tx('1 Gbps for an hour', '1 Gbps selama sejam')}</Chip>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Section title={tx('Inputs', 'Masukan')}>
            <Seg label={tx('What to find', 'Yang dicari')} value={mode} onChange={setMode} options={[
              { value: 'time', label: tx('Time', 'Waktu') }, { value: 'speed', label: tx('Speed needed', 'Kecepatan') }, { value: 'size', label: tx('Size that fits', 'Ukuran muat') },
            ]} />
            {mode !== 'size' && (
              <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2">
                <Field id="bw-size" label={sizeLabel}><TextInput id="bw-size" inputMode="decimal" value={size} onChange={(e) => setSize(e.target.value)} /></Field>
                <Field id="bw-su" label={tx('Unit', 'Satuan')}>
                  <Select id="bw-su" value={sizeUnit} onChange={(e) => setSizeUnit(e.target.value as SizeUnit)}>{SIZE_UNITS.map((u) => <option key={u}>{u}</option>)}</Select>
                </Field>
              </div>
            )}
            {mode !== 'speed' && (
              <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2">
                <Field id="bw-speed" label={tx('Line speed', 'Kecepatan jalur')}><TextInput id="bw-speed" inputMode="decimal" value={speed} onChange={(e) => setSpeed(e.target.value)} /></Field>
                <Field id="bw-spu" label={tx('Unit', 'Satuan')}>
                  <Select id="bw-spu" value={speedUnit} onChange={(e) => setSpeedUnit(e.target.value as SpeedUnit)}>{SPEED_UNITS.map((u) => <option key={u}>{u}</option>)}</Select>
                </Field>
              </div>
            )}
            {mode !== 'time' && (
              <Field id="bw-min" label={tx('Time available (minutes)', 'Waktu tersedia (menit)')}><TextInput id="bw-min" inputMode="decimal" value={mins} onChange={(e) => setMins(e.target.value)} /></Field>
            )}
            <Field id="bw-ov" label={tx('Usable share of line speed (%)', 'Porsi kecepatan yang terpakai (%)')} hint={tx('Estimate for protocol overhead. 90 is a common guess; 100 gives the ideal case.', 'Perkiraan beban protokol. 90 tebakan umum; 100 untuk kasus ideal.')} error={ovOk ? undefined : tx('Enter a value above 0 and up to 100.', 'Isi nilai di atas 0 sampai 100.')}>
              <TextInput id="bw-ov" inputMode="decimal" value={overhead} onChange={(e) => setOverhead(e.target.value)} />
            </Field>
            <Notice>{tx('Mbps = megabits per second. MB/s = megabytes per second = 8 Mbps. 1 MiB is 1,048,576 bytes; 1 MB is 1,000,000.', 'Mbps = megabit per detik. MB/s = megabyte per detik = 8 Mbps. 1 MiB = 1.048.576 byte; 1 MB = 1.000.000.')}</Notice>
          </Section>

          <Section title={tx('Result', 'Hasil')}>
            {!r && <Notice tone="error">{tx('Fill in positive numbers for every field shown.', 'Isi angka positif pada setiap kolom yang tampil.')}</Notice>}
            {r?.kind === 'time' && (
              <>
                <Stat label={tx('Transfer time', 'Lama transfer')} value={formatDuration(r.s)} note={`${fmt(r.s)} s`} />
                <dl>
                  <Row label={tx('Size in bits', 'Ukuran dalam bit')} value={`${fmt(bits)} bit`} />
                  <Row label={tx('Size, decimal', 'Ukuran, desimal')} value={sizeForms(bits).decimal} />
                  <Row label={tx('Size, binary', 'Ukuran, biner')} value={sizeForms(bits).binary} />
                  <Row label={tx('Speed in MB/s', 'Kecepatan dalam MB/s')} value={`${fmt(bpsToSpeed(bps * ov, 'MB/s'))} MB/s`} />
                </dl>
                <p className="font-mono text-xs text-d-muted">{fmt(bits)} bit / ({fmt(bps)} bit/s x {fmt(ov)}) = {fmt(r.s)} s</p>
              </>
            )}
            {r?.kind === 'speed' && (
              <>
                <Stat label={tx('Line speed needed', 'Kecepatan jalur diperlukan')} value={`${fmt(bpsToSpeed(r.v, 'Mbps'))} Mbps`} note={`${fmt(bpsToSpeed(r.v, 'MB/s'))} MB/s`} />
                <p className="font-mono text-xs text-d-muted">{fmt(bits)} bit / {fmt(secs)} s / {fmt(ov)} = {fmt(r.v)} bit/s</p>
              </>
            )}
            {r?.kind === 'size' && (
              <>
                <Stat label={tx('Data that fits', 'Data yang muat')} value={sizeForms(r.v).decimal} note={sizeForms(r.v).binary} />
                <dl><Row label={tx('In bits', 'Dalam bit')} value={`${fmt(r.v)} bit`} /><Row label={tx('In gigabytes', 'Dalam gigabyte')} value={`${fmt(bitsToSize(r.v, 'GB'))} GB`} /></dl>
                <p className="font-mono text-xs text-d-muted">{fmt(bps)} bit/s x {fmt(ov)} x {fmt(secs)} s = {fmt(r.v)} bit</p>
              </>
            )}
          </Section>
        </div>

        <Section title={tx('Common sizes at common speeds', 'Ukuran umum pada kecepatan umum')}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-left text-xs">
              <caption className="sr-only">{tx('Estimated transfer time', 'Perkiraan lama transfer')}</caption>
              <thead><tr className="border-b border-d-border text-d-muted"><th scope="col" className="py-2 pr-3 font-medium">{sizeLabel}</th>{COMMON_SPEEDS.map((s) => <th scope="col" key={s.name} className="px-2 py-2 font-medium">{s.name}</th>)}</tr></thead>
              <tbody>{grid.map(({ s, cells }) => (
                <tr key={s.name} className="border-b border-d-border/60"><th scope="row" className="py-2 pr-3 text-left font-medium">{tx(s.name, s.nameId)}</th>{cells.map((c, i) => <td key={i} className="px-2 py-2 tabular-nums">{c}</td>)}</tr>
              ))}</tbody>
            </table>
          </div>
          <p className="text-xs text-d-muted">{tx('Uses the usable share set above and decimal megabytes and gigabytes.', 'Memakai porsi terpakai di atas dan megabyte serta gigabyte desimal.')}</p>
        </Section>
      </Column>
    </Scroll>
  )
}
