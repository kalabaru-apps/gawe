'use client'

// SLA uptime, composite availability, error budget and credit calculator.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Select, Section, Btn, IconBtn, Notice, Stat, Seg, Chip } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import {
  PERIODS, downtimeMinutes, uptimeFromDowntime, serialAvailability, parallelAvailability, formatMinutes, errorBudget, burnRate,
  burnAlertRows, creditFor,
} from '@/lib/network/sla'

type Tab = 'table' | 'composite' | 'budget' | 'credit'
const PRESETS = ['99', '99.9', '99.95', '99.99', '99.999']
const num = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(',', '.')))
const pct = (n: number) => (Number.isFinite(n) ? `${+n.toPrecision(12)}%` : '-')
const list = (s: string) => s.split(/[\s,;]+/).filter(Boolean).map(num)

export default function SlaCalc({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [tab, setTab] = useState<Tab>((initialState?.tab as Tab) ?? 'table')
  const [uptime, setUptime] = useState('99.9')
  const [downMin, setDownMin] = useState('43.2')
  const [downPeriod, setDownPeriod] = useState('43200')
  const [comps, setComps] = useState('99.9, 99.95, 99.99')
  const [slo, setSlo] = useState('99.9')
  const [windowDays, setWindowDays] = useState('30')
  const [incidents, setIncidents] = useState('12, 8')
  const [badMin, setBadMin] = useState('5')
  const [badWindow, setBadWindow] = useState('60')
  const [tiers, setTiers] = useState([{ below: '99.9', credit: '10' }, { below: '99', credit: '25' }, { below: '95', credit: '100' }])
  const [measured, setMeasured] = useState('99.5')

  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  useEffect(() => { emit.current({ tab }, {}) }, [tab])

  const u = num(uptime)
  const rows = useMemo(() => PERIODS.map((p) => ({ ...p, down: downtimeMinutes(u, p.minutes) })), [u])
  const names: Record<string, string> = { day: tx('Per day', 'Per hari'), week: tx('Per week', 'Per minggu'), month: tx('Per month (30 d)', 'Per bulan (30 hari)'), quarter: tx('Per quarter (90 d)', 'Per kuartal (90 hari)'), year: tx('Per year (365 d)', 'Per tahun (365 hari)') }
  const c = list(comps)
  const cOk = c.length > 0 && c.every((x) => x >= 0 && x <= 100)
  const target = num(slo)
  const wMin = num(windowDays) * 1440
  const bud = errorBudget(target, wMin, list(incidents).filter((x) => Number.isFinite(x)))
  const rate = burnRate(target, num(badMin), num(badWindow))
  const alerts = burnAlertRows(num(windowDays), target)
  const tierNums = tiers.map((t) => ({ belowPct: num(t.below), creditPct: num(t.credit) })).filter((t) => Number.isFinite(t.belowPct) && Number.isFinite(t.creditPct))
  const credit = creditFor(num(measured), tierNums)

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-2">
          <p className="text-sm">{tx('Converts uptime percentages to allowed downtime, combines components, and tracks an error budget.', 'Mengubah persentase uptime menjadi downtime yang diizinkan, menggabungkan komponen, dan memantau error budget.')}</p>
          <p className="text-xs text-d-muted">{tx('Arithmetic only, from the numbers you enter. It does not monitor a service, and your contract decides what counts as downtime.', 'Hanya hitungan dari angka yang Anda isi. Tidak memantau layanan, dan kontrak Anda yang menentukan apa yang dihitung sebagai downtime.')}</p>
        </div>

        <Seg label={tx('Section', 'Bagian')} value={tab} onChange={setTab} options={[
          { value: 'table', label: tx('Uptime table', 'Tabel uptime') }, { value: 'composite', label: tx('Composite', 'Gabungan') },
          { value: 'budget', label: tx('Error budget', 'Error budget') }, { value: 'credit', label: tx('Credits', 'Kredit') },
        ]} />

        {tab === 'table' && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Section title={tx('Uptime target', 'Target uptime')}>
              <div role="group" aria-label={tx('Common targets', 'Target umum')} className="flex flex-wrap gap-2">
                {PRESETS.map((p) => <Chip key={p} on={uptime === p} onClick={() => setUptime(p)}>{p}%</Chip>)}
              </div>
              <Field id="sla-u" label={tx('Uptime (%)', 'Uptime (%)')} error={u >= 0 && u <= 100 ? undefined : tx('Enter a value from 0 to 100.', 'Isi nilai dari 0 sampai 100.')}>
                <TextInput id="sla-u" inputMode="decimal" value={uptime} onChange={(e) => setUptime(e.target.value)} />
              </Field>
              <Section title={tx('Reverse: downtime to uptime', 'Kebalikan: downtime ke uptime')}>
                <div className="grid grid-cols-2 gap-2">
                  <Field id="sla-dm" label={tx('Downtime (minutes)', 'Downtime (menit)')}><TextInput id="sla-dm" inputMode="decimal" value={downMin} onChange={(e) => setDownMin(e.target.value)} /></Field>
                  <Field id="sla-dp" label={tx('Over', 'Dalam')}>
                    <Select id="sla-dp" value={downPeriod} onChange={(e) => setDownPeriod(e.target.value)}>{PERIODS.map((p) => <option key={p.key} value={p.minutes}>{names[p.key]}</option>)}</Select>
                  </Field>
                </div>
                <Stat label={tx('Equals uptime of', 'Setara uptime')} value={pct(uptimeFromDowntime(num(downMin), Number(downPeriod)))} />
              </Section>
            </Section>
            <Section title={tx('Allowed downtime', 'Downtime yang diizinkan')}>
              <table className="w-full text-sm">
                <thead><tr className="border-b border-d-border text-left text-xs text-d-muted"><th scope="col" className="py-2 font-medium">{tx('Period', 'Periode')}</th><th scope="col" className="py-2 font-medium">{tx('Allowed downtime', 'Downtime diizinkan')}</th><th scope="col" className="py-2 text-right font-medium">{tx('Minutes', 'Menit')}</th></tr></thead>
                <tbody>{rows.map((r) => (
                  <tr key={r.key} className="border-b border-d-border/60"><th scope="row" className="py-2 text-left font-medium">{names[r.key]}</th><td className="py-2 tabular-nums">{formatMinutes(r.down)}</td><td className="py-2 text-right font-mono text-xs tabular-nums">{Number.isFinite(r.down) ? +r.down.toFixed(4) : '-'}</td></tr>
                ))}</tbody>
              </table>
              <p className="font-mono text-xs text-d-muted">{tx('downtime = period x (1 - uptime / 100)', 'downtime = periode x (1 - uptime / 100)')}</p>
            </Section>
          </div>
        )}

        {tab === 'composite' && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Section title={tx('Component availability', 'Ketersediaan komponen')}>
              <Field id="sla-c" label={tx('Availability of each component (%)', 'Ketersediaan tiap komponen (%)')} hint={tx('Separate with commas or spaces.', 'Pisahkan dengan koma atau spasi.')} error={cOk ? undefined : tx('Enter numbers from 0 to 100.', 'Isi angka dari 0 sampai 100.')}>
                <TextInput id="sla-c" inputMode="decimal" value={comps} onChange={(e) => setComps(e.target.value)} />
              </Field>
              <Notice>{tx('Serial: every part must work (database AND app AND network). Parallel: the system is up if any copy is up. Parallel assumes failures are independent, which shared causes break.', 'Serial: semua bagian harus berfungsi (database DAN aplikasi DAN jaringan). Paralel: sistem hidup jika salah satu salinan hidup. Paralel mengasumsikan kegagalan saling bebas, yang dilanggar oleh penyebab bersama.')}</Notice>
            </Section>
            <Section title={tx('Result', 'Hasil')}>
              <Stat label={tx('Serial chain', 'Rantai serial')} value={cOk ? pct(serialAvailability(c)) : '-'} note={cOk ? `${tx('allowed downtime per year', 'downtime per tahun')}: ${formatMinutes(downtimeMinutes(serialAvailability(c), 525600))}` : undefined} />
              <Stat label={tx('Parallel (redundant)', 'Paralel (redundan)')} value={cOk ? pct(parallelAvailability(c)) : '-'} note={cOk ? `${tx('allowed downtime per year', 'downtime per tahun')}: ${formatMinutes(downtimeMinutes(parallelAvailability(c), 525600))}` : undefined} />
              <p className="font-mono text-xs text-d-muted">{tx('serial = a1 x a2 x ...   parallel = 1 - (1-a1) x (1-a2) x ...', 'serial = a1 x a2 x ...   paralel = 1 - (1-a1) x (1-a2) x ...')}</p>
            </Section>
          </div>
        )}

        {tab === 'budget' && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Section title={tx('Objective and incidents', 'Target dan insiden')}>
              <div className="grid grid-cols-2 gap-2">
                <Field id="sla-slo" label={tx('SLO (%)', 'SLO (%)')}><TextInput id="sla-slo" inputMode="decimal" value={slo} onChange={(e) => setSlo(e.target.value)} /></Field>
                <Field id="sla-win" label={tx('Window (days)', 'Jendela (hari)')}><TextInput id="sla-win" inputMode="decimal" value={windowDays} onChange={(e) => setWindowDays(e.target.value)} /></Field>
              </div>
              <Field id="sla-inc" label={tx('Incident minutes in this window', 'Menit insiden dalam jendela ini')} hint={tx('One number per incident, separated by commas.', 'Satu angka per insiden, pisahkan dengan koma.')}>
                <TextInput id="sla-inc" inputMode="decimal" value={incidents} onChange={(e) => setIncidents(e.target.value)} />
              </Field>
              <Section title={tx('Current burn rate', 'Burn rate saat ini')}>
                <div className="grid grid-cols-2 gap-2">
                  <Field id="sla-bad" label={tx('Bad minutes', 'Menit buruk')}><TextInput id="sla-bad" inputMode="decimal" value={badMin} onChange={(e) => setBadMin(e.target.value)} /></Field>
                  <Field id="sla-bw" label={tx('Within (minutes)', 'Dalam (menit)')}><TextInput id="sla-bw" inputMode="decimal" value={badWindow} onChange={(e) => setBadWindow(e.target.value)} /></Field>
                </div>
              </Section>
            </Section>
            <Section title={tx('Budget', 'Anggaran')}>
              {Number.isFinite(bud.budget) ? (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <Stat label={tx('Error budget', 'Error budget')} value={formatMinutes(bud.budget)} />
                    <Stat label={tx('Remaining', 'Sisa')} value={bud.remaining < 0 ? `-${formatMinutes(-bud.remaining)}` : formatMinutes(bud.remaining)} note={`${tx('used', 'terpakai')} ${Number.isFinite(bud.usedPct) ? bud.usedPct.toFixed(1) : '-'}%`} />
                  </div>
                  <div role="progressbar" aria-label={tx('Budget used', 'Anggaran terpakai')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(bud.usedPct))} className="h-2 overflow-hidden rounded-full bg-d-border">
                    <div className={bud.exhausted ? 'h-full bg-red-600' : 'h-full bg-d-accent'} style={{ width: `${Math.min(100, bud.usedPct)}%` }} />
                  </div>
                  {bud.exhausted && <Notice tone="error">{tx('The error budget is spent. Many teams pause risky releases at this point.', 'Error budget habis. Banyak tim menunda rilis berisiko pada titik ini.')}</Notice>}
                  <Stat label={tx('Burn rate now', 'Burn rate sekarang')} value={Number.isFinite(rate) ? `${+rate.toFixed(2)}x` : '-'} note={tx('1x spends the budget exactly over the window.', '1x menghabiskan anggaran tepat dalam satu jendela.')} />
                </>
              ) : <Notice tone="error">{tx('Enter an SLO below 100 and a window in days.', 'Isi SLO di bawah 100 dan jendela dalam hari.')}</Notice>}
              <h3 className="font-display text-sm font-semibold">{tx('Multiwindow burn-rate alerts', 'Peringatan burn rate multi-jendela')}</h3>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[26rem] text-xs">
                  <thead><tr className="border-b border-d-border text-left text-d-muted"><th scope="col" className="py-2 font-medium">{tx('Burn rate', 'Burn rate')}</th><th scope="col" className="font-medium">{tx('Long / short window', 'Jendela panjang / pendek')}</th><th scope="col" className="font-medium">{tx('Budget used', 'Anggaran terpakai')}</th><th scope="col" className="font-medium">{tx('Outage to trip', 'Gangguan memicu')}</th></tr></thead>
                  <tbody>{alerts.map((a) => (
                    <tr key={a.rate} className="border-b border-d-border/60"><th scope="row" className="py-2 text-left">{a.rate}x</th><td>{a.longHours >= 24 ? `${a.longHours / 24} d` : `${a.longHours} h`} / {a.shortMinutes >= 60 ? `${a.shortMinutes / 60} h` : `${a.shortMinutes} min`}</td><td className="tabular-nums">{+a.budgetPct.toFixed(2)}%</td><td className="tabular-nums">{formatMinutes(a.tripMinutes)}</td></tr>
                  ))}</tbody>
                </table>
              </div>
              <p className="text-xs text-d-muted">{tx('Guidance from the Google SRE Workbook (alerting on SLOs): page on fast burns, ticket on slow ones. Tune to your service.', 'Panduan dari Google SRE Workbook (alerting on SLOs): panggil on-call untuk burn cepat, buat tiket untuk burn lambat. Sesuaikan dengan layanan Anda.')}</p>
            </Section>
          </div>
        )}

        {tab === 'credit' && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Section title={tx('Credit tiers from your contract', 'Tingkat kredit dari kontrak Anda')}>
              <p className="text-xs text-d-muted">{tx('Each row reads: if measured uptime is below X %, the credit is Y % of the monthly fee. Copy the figures from your own agreement.', 'Setiap baris berbunyi: jika uptime terukur di bawah X %, kredit adalah Y % dari biaya bulanan. Salin angkanya dari perjanjian Anda.')}</p>
              {tiers.map((t, i) => (
                <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-end gap-2">
                  <Field id={`sla-tb${i}`} label={tx('Below (%)', 'Di bawah (%)')}><TextInput id={`sla-tb${i}`} inputMode="decimal" value={t.below} onChange={(e) => setTiers(tiers.map((x, j) => j === i ? { ...x, below: e.target.value } : x))} /></Field>
                  <Field id={`sla-tc${i}`} label={tx('Credit (%)', 'Kredit (%)')}><TextInput id={`sla-tc${i}`} inputMode="decimal" value={t.credit} onChange={(e) => setTiers(tiers.map((x, j) => j === i ? { ...x, credit: e.target.value } : x))} /></Field>
                  <IconBtn label={tx('Remove tier', 'Hapus tingkat')} onClick={() => setTiers(tiers.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                </div>
              ))}
              <div><Btn size="sm" onClick={() => setTiers([...tiers, { below: '', credit: '' }])}><Plus className="h-4 w-4" aria-hidden />{tx('Add tier', 'Tambah tingkat')}</Btn></div>
              <Field id="sla-m" label={tx('Measured uptime this month (%)', 'Uptime terukur bulan ini (%)')}><TextInput id="sla-m" inputMode="decimal" value={measured} onChange={(e) => setMeasured(e.target.value)} /></Field>
            </Section>
            <Section title={tx('Result', 'Hasil')}>
              <Stat label={tx('Service credit', 'Kredit layanan')} value={Number.isFinite(credit) ? `${credit}%` : '-'} note={tx('of the monthly fee, under the tiers on the left', 'dari biaya bulanan, menurut tingkat di kiri')} />
              <Notice>{tx('Example tiers are placeholders, not any provider\'s terms.', 'Tingkat contoh hanyalah pengisi, bukan ketentuan penyedia mana pun.')}</Notice>
            </Section>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
