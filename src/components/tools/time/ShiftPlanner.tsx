'use client'

// Shift planner. Staff names are third-party personal data: kept in memory only, never persisted.
import { useEffect, useRef, useState } from 'react'
import { Download, Plus, Printer, Trash2, Upload } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Select, Btn, IconBtn, Section, Notice } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { DEFAULT_SHIFTS, PATTERNS, consecutiveViolations, coverageGaps, fillRow, restViolations, shiftHours, toCsv, toIcs, weeklyHours, type ShiftType } from '@/lib/time/shifts'
import { fmtTime, parseTime } from '@/lib/time/timeblock'
import { isoOf } from '@/lib/time/countdown'
import { jdnToIso, parseIso } from '@/lib/time/jdn'

const NAMES = ['Staff 1', 'Staff 2', 'Staff 3', 'Staff 4']
const initial = (days: number) => NAMES.map((_, i) => fillRow('4on2off', days, i * 2, ['M', 'A', 'N', 'M'][i]))
const num = (s: string, d: number) => { const n = Number(s); return Number.isFinite(n) && n >= 0 ? n : d }

export default function ShiftPlanner({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [days, setDays] = useState(() => ([7, 14, 28].includes(initialState?.days as number) ? (initialState?.days as number) : 14))
  const [start, setStart] = useState(() => isoOf(new Date()))
  const [names, setNames] = useState<string[]>(NAMES)
  const [grid, setGrid] = useState<string[][]>(() => initial(days))
  const [shifts, setShifts] = useState<ShiftType[]>(DEFAULT_SHIFTS)
  const [minRest, setMinRest] = useState('11')
  const [maxRun, setMaxRun] = useState('6')
  const [cover, setCover] = useState<Record<string, string>>({ M: '1', A: '1', N: '1' })
  const [otHours, setOtHours] = useState('')
  const [pat, setPat] = useState('4on2off')
  const [patStaff, setPatStaff] = useState(0)
  const [patCode, setPatCode] = useState('M')
  const [patOffset, setPatOffset] = useState('0')
  const [ns, setNs] = useState({ code: '', name: '', start: '09:00', end: '17:00' })
  const [msg, setMsg] = useState('')
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  useEffect(() => { emit.current({ days }, { staff: names.length }) }, [days, names.length])

  const dayLabel = (d: number) => { const j = parseIso(start); return j === null ? `${d + 1}` : jdnToIso(j + d).slice(5) }
  const resize = (n: number) => { setDays(n); setGrid((g) => g.map((r) => Array.from({ length: n }, (_, d) => r[d] ?? 'OFF'))) }
  const rest = restViolations(grid, shifts, num(minRest, 11))
  const run = consecutiveViolations(grid, shifts, Math.max(1, num(maxRun, 6)))
  const req = Object.fromEntries(Object.entries(cover).map(([k, v]) => [k, num(v, 0)]))
  const gaps = coverageGaps(grid, req)
  const bad = new Set([...rest, ...run].map((v) => `${v.staff}-${v.day}`))
  const thr = otHours.trim() === '' ? null : num(otHours, 0)
  const codes = shifts.map((s) => s.code)
  const workCodes = shifts.filter((s) => !s.off).map((s) => s.code)

  const exportJson = () => downloadBlob(new Blob([JSON.stringify({ start, days, names, grid, shifts }, null, 2)], { type: 'application/json' }), 'shifts.json')
  const importJson = async (f: File | undefined) => {
    if (!f) return
    try {
      const o = JSON.parse(await f.text())
      if (!Array.isArray(o.names) || !Array.isArray(o.grid) || !Array.isArray(o.shifts) || o.grid.length !== o.names.length) throw new Error('shape')
      setNames(o.names.map(String)); setGrid(o.grid.map((r: unknown[]) => r.map(String))); setShifts(o.shifts); setDays(o.grid[0]?.length ?? 14); if (typeof o.start === 'string') setStart(o.start); setMsg('')
    } catch { setMsg(tx('Could not read that file. Use a JSON file exported from this tool.', 'File tidak dapat dibaca. Gunakan file JSON hasil ekspor alat ini.')) }
  }

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Build a staff-by-day shift grid and check rest hours, long runs and coverage. It does not know your contract or labour law; set the limits yourself. Names stay in memory only: export JSON to keep them.',
            'Susun grid shift staf per hari dan periksa jam istirahat, hari kerja beruntun, dan cakupan. Alat ini tidak tahu kontrak atau aturan ketenagakerjaan Anda; atur batasnya sendiri. Nama hanya di memori: ekspor JSON untuk menyimpan.')}
        </p>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field id="sp-start" label={tx('First day', 'Hari pertama')}><TextInput id="sp-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
          <Field id="sp-days" label={tx('Days', 'Jumlah hari')}><Select id="sp-days" value={days} onChange={(e) => resize(Number(e.target.value))}>{[7, 14, 28].map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
          <Field id="sp-rest" label={tx('Min rest between shifts (h)', 'Istirahat minimum antar shift (jam)')}><TextInput id="sp-rest" type="number" min={0} value={minRest} onChange={(e) => setMinRest(e.target.value)} /></Field>
          <Field id="sp-run" label={tx('Max consecutive work days', 'Maks hari kerja beruntun')}><TextInput id="sp-run" type="number" min={1} value={maxRun} onChange={(e) => setMaxRun(e.target.value)} /></Field>
          <Field id="sp-ot" label={tx('Weekly hours hint threshold', 'Ambang petunjuk jam per minggu')} hint={tx('Blank = no hint. Check UU Ketenagakerjaan and your PKB/contract.', 'Kosong = tanpa petunjuk. Periksa UU Ketenagakerjaan dan PKB/kontrak Anda.')}><TextInput id="sp-ot" type="number" min={0} value={otHours} onChange={(e) => setOtHours(e.target.value)} /></Field>
          {workCodes.map((c) => <Field key={c} id={`sp-cov-${c}`} label={tx(`Min staff on ${c}`, `Min staf shift ${c}`)}><TextInput id={`sp-cov-${c}`} type="number" min={0} value={cover[c] ?? '0'} onChange={(e) => setCover((p) => ({ ...p, [c]: e.target.value }))} /></Field>)}
        </div>

        <Section title={tx('Schedule', 'Jadwal')}>
          <div className="overflow-x-auto">
            <table className="text-xs">
              <thead><tr><th className="sticky left-0 bg-d-surface p-1 text-left">{tx('Staff', 'Staf')}</th>{Array.from({ length: days }, (_, d) => <th key={d} className="p-1 font-normal text-d-muted">{dayLabel(d)}</th>)}<th className="p-1 text-left">{tx('Hours / week', 'Jam / minggu')}</th></tr></thead>
              <tbody>
                {grid.map((row, i) => {
                  const wk = weeklyHours(row, shifts)
                  return (
                    <tr key={i} className="border-t border-d-border">
                      <td className="sticky left-0 bg-d-surface p-1"><div className="flex items-center gap-1">
                        <TextInput aria-label={tx('Staff name', 'Nama staf')} className="w-28" value={names[i]} onChange={(e) => setNames((p) => p.map((n, k) => (k === i ? e.target.value : n)))} />
                        <IconBtn label={tx(`Remove ${names[i]}`, `Hapus ${names[i]}`)} className="h-11 w-11 sm:h-8 sm:w-8" onClick={() => { setNames((p) => p.filter((_, k) => k !== i)); setGrid((g) => g.filter((_, k) => k !== i)) }}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn></div></td>
                      {row.map((code, d) => (
                        <td key={d} className="p-0.5">
                          <select aria-label={`${names[i]}, ${dayLabel(d)}`} value={code} onChange={(e) => setGrid((g) => g.map((r, k) => (k === i ? r.map((c, x) => (x === d ? e.target.value : c)) : r)))}
                            className={`h-11 w-14 rounded-d border bg-d-raised text-xs text-d-ink sm:h-8 ${bad.has(`${i}-${d}`) ? 'border-red-600 ring-1 ring-red-600' : 'border-d-border'}`}>
                            {codes.map((c) => <option key={c} value={c}>{c}</option>)}
                          </select>
                        </td>
                      ))}
                      <td className="whitespace-nowrap p-1">{wk.map((h, k) => <span key={k} className={thr !== null && h > thr ? 'mr-2 font-semibold text-red-700 dark:text-red-300' : 'mr-2'}>{h}</span>)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn size="sm" onClick={() => { setNames((p) => [...p, `Staff ${p.length + 1}`]); setGrid((g) => [...g, Array(days).fill('OFF')]) }}><Plus className="h-3.5 w-3.5" aria-hidden />{tx('Add staff', 'Tambah staf')}</Btn>
          </div>
        </Section>

        <Section title={tx('Rotation pattern', 'Pola rotasi')}>
          <div className="grid gap-3 sm:grid-cols-5 sm:items-end">
            <Field id="rp-p" label={tx('Pattern', 'Pola')}><Select id="rp-p" value={pat} onChange={(e) => setPat(e.target.value)}>{Object.entries(PATTERNS).map(([k, v]) => <option key={k} value={k}>{tx(v.name, v.nameId)}</option>)}</Select></Field>
            <Field id="rp-s" label={tx('Staff', 'Staf')}><Select id="rp-s" value={patStaff} onChange={(e) => setPatStaff(Number(e.target.value))}>{names.map((n, i) => <option key={i} value={i}>{n}</option>)}</Select></Field>
            <Field id="rp-c" label={tx('Shift on work days', 'Shift pada hari kerja')}><Select id="rp-c" value={patCode} onChange={(e) => setPatCode(e.target.value)}>{workCodes.map((c) => <option key={c} value={c}>{c}</option>)}</Select></Field>
            <Field id="rp-o" label={tx('Start offset (days)', 'Geser awal (hari)')}><TextInput id="rp-o" type="number" min={0} value={patOffset} onChange={(e) => setPatOffset(e.target.value)} /></Field>
            <div className="flex gap-2">
              <Btn size="sm" className="h-11 sm:h-9" onClick={() => setGrid((g) => g.map((r, k) => (k === patStaff ? fillRow(pat, days, num(patOffset, 0), patCode) : r)))}>{tx('Apply to one', 'Terapkan ke satu')}</Btn>
              <Btn size="sm" className="h-11 sm:h-9" onClick={() => setGrid((g) => g.map((_, k) => fillRow(pat, days, num(patOffset, 0) + k * 2, patCode)))}>{tx('All, staggered', 'Semua, bergeser')}</Btn>
            </div>
          </div>
        </Section>

        <Section title={tx('Checks', 'Pemeriksaan')}>
          {rest.length + run.length + gaps.length === 0 ? <Notice tone="ok">{tx('No rule problems found with the limits above.', 'Tidak ada pelanggaran dengan batas di atas.')}</Notice> : (
            <ul className="flex flex-col gap-1 text-sm">
              {rest.map((v, k) => <li key={`r${k}`} className="text-red-700 dark:text-red-300">{tx(`${names[v.staff]}, ${dayLabel(v.day)}: only ${Math.round(v.detail * 10) / 10} h rest before this shift.`, `${names[v.staff]}, ${dayLabel(v.day)}: hanya ${Math.round(v.detail * 10) / 10} jam istirahat sebelum shift ini.`)}</li>)}
              {run.map((v, k) => <li key={`c${k}`} className="text-red-700 dark:text-red-300">{tx(`${names[v.staff]}, ${dayLabel(v.day)}: more than ${v.detail} work days in a row.`, `${names[v.staff]}, ${dayLabel(v.day)}: lebih dari ${v.detail} hari kerja beruntun.`)}</li>)}
              {gaps.map((g, k) => <li key={`g${k}`} className="text-amber-700 dark:text-amber-300">{tx(`${dayLabel(g.day)}: shift ${g.code} has ${g.have} of ${g.need} staff.`, `${dayLabel(g.day)}: shift ${g.code} hanya ${g.have} dari ${g.need} staf.`)}</li>)}
            </ul>
          )}
        </Section>

        <Section title={tx('Shift types', 'Jenis shift')}>
          <ul className="mb-3 flex flex-wrap gap-2 text-xs text-d-muted">{shifts.map((s) => <li key={s.code} className="rounded-d border border-d-border px-2 py-1">{s.code}: {s.name}{s.off ? '' : ` ${fmtTime(s.start)}-${fmtTime(s.end)} (${shiftHours(s)} h)`}</li>)}</ul>
          <div className="grid gap-3 sm:grid-cols-5 sm:items-end">
            <Field id="ns-c" label={tx('Code', 'Kode')}><TextInput id="ns-c" maxLength={4} value={ns.code} onChange={(e) => setNs({ ...ns, code: e.target.value.toUpperCase() })} /></Field>
            <Field id="ns-n" label={tx('Name', 'Nama')}><TextInput id="ns-n" value={ns.name} onChange={(e) => setNs({ ...ns, name: e.target.value })} /></Field>
            <Field id="ns-s" label={tx('Start (HH:MM)', 'Mulai (JJ:MM)')}><TextInput id="ns-s" value={ns.start} onChange={(e) => setNs({ ...ns, start: e.target.value })} /></Field>
            <Field id="ns-e" label={tx('End (HH:MM)', 'Selesai (JJ:MM)')}><TextInput id="ns-e" value={ns.end} onChange={(e) => setNs({ ...ns, end: e.target.value })} /></Field>
            <Btn size="sm" className="h-11 sm:h-9" disabled={!ns.code || shifts.some((s) => s.code === ns.code) || parseTime(ns.start) === null || parseTime(ns.end) === null}
              onClick={() => { setShifts((p) => [...p, { code: ns.code, name: ns.name || ns.code, start: parseTime(ns.start) as number, end: (parseTime(ns.end) as number) % 1440, off: false }]); setCover((p) => ({ ...p, [ns.code]: '0' })); setNs({ code: '', name: '', start: '09:00', end: '17:00' }) }}>{tx('Add shift type', 'Tambah jenis shift')}</Btn>
          </div>
        </Section>

        <Section title={tx('Export', 'Ekspor')}>
          <div className="flex flex-wrap gap-2">
            <Btn size="sm" onClick={() => downloadBlob(new Blob([toCsv(names, grid, start)], { type: 'text/csv' }), 'shifts.csv')}><Download className="h-3.5 w-3.5" aria-hidden />CSV</Btn>
            <Btn size="sm" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" aria-hidden />{tx('Print table', 'Cetak tabel')}</Btn>
            <Btn size="sm" onClick={exportJson}><Download className="h-3.5 w-3.5" aria-hidden />JSON</Btn>
            <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-d border border-d-border bg-d-raised px-3 text-xs font-medium sm:h-8"><Upload className="h-3.5 w-3.5" aria-hidden />{tx('Open JSON', 'Buka JSON')}
              <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { void importJson(e.target.files?.[0]); e.target.value = '' }} /></label>
          </div>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={tx('ICS per person', 'ICS per orang')}>
            {names.map((n, i) => <Btn key={i} size="sm" variant="quiet" onClick={() => { try { downloadBlob(new Blob([toIcs(n, grid[i], shifts, start, `${start.replace(/-/g, '')}T000000Z`)], { type: 'text/calendar' }), `shifts-${n.replace(/\W+/g, '_')}.ics`) } catch { setMsg(tx('Set a valid first day.', 'Isi hari pertama yang valid.')) } }}>ICS: {n}</Btn>)}
          </div>
          {msg && <Notice tone="error" className="mt-3">{msg}</Notice>}
        </Section>
      </Column>
    </Scroll>
  )
}
