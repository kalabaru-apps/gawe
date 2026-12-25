'use client'

/**
 * UnitConverter — Paper domain (category = office).
 * Type in any unit, see all in the category live; category as Seg/tabs.
 * Nested Workbench region for result table (code-like density).
 */
import { useState, useMemo, useRef, useEffect, useSyncExternalStore } from 'react'
import { X } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useTranslation } from '@/lib/i18n'
import { analytics } from '@/lib/analytics'
import { Region, Field, TextInput, Seg, Btn, CopyBtn, Notice, Empty, Select, TextArea, Chip } from '@/components/domain'
import { useInlineText } from '@/lib/i18n/inline'
import { DEFAULT_CURRENCIES, convert, rebase, parseRates, formatMoney, type Cur } from '@/lib/office/fx'

interface Unit {
  label: string
  toBase: (v: number) => number
  fromBase: (v: number) => number
}

interface Category {
  name: string
  units: Record<string, Unit>
}

const CATEGORIES: Record<string, Category> = {
  length: {
    name: 'Length',
    units: {
      m:   { label: 'Meters (m)',      toBase: (v) => v,           fromBase: (v) => v },
      km:  { label: 'Kilometers (km)', toBase: (v) => v * 1000,    fromBase: (v) => v / 1000 },
      cm:  { label: 'Centimeters (cm)',toBase: (v) => v / 100,     fromBase: (v) => v * 100 },
      mm:  { label: 'Millimeters (mm)',toBase: (v) => v / 1000,    fromBase: (v) => v * 1000 },
      mi:  { label: 'Miles (mi)',      toBase: (v) => v * 1609.344,fromBase: (v) => v / 1609.344 },
      yd:  { label: 'Yards (yd)',      toBase: (v) => v * 0.9144,  fromBase: (v) => v / 0.9144 },
      ft:  { label: 'Feet (ft)',       toBase: (v) => v * 0.3048,  fromBase: (v) => v / 0.3048 },
      in:  { label: 'Inches (in)',     toBase: (v) => v * 0.0254,  fromBase: (v) => v / 0.0254 },
    },
  },
  weight: {
    name: 'Weight',
    units: {
      kg:  { label: 'Kilograms (kg)', toBase: (v) => v,         fromBase: (v) => v },
      g:   { label: 'Grams (g)',      toBase: (v) => v / 1000,  fromBase: (v) => v * 1000 },
      mg:  { label: 'Milligrams (mg)',toBase: (v) => v / 1e6,   fromBase: (v) => v * 1e6 },
      lb:  { label: 'Pounds (lb)',    toBase: (v) => v * 0.453592, fromBase: (v) => v / 0.453592 },
      oz:  { label: 'Ounces (oz)',    toBase: (v) => v * 0.0283495, fromBase: (v) => v / 0.0283495 },
    },
  },
  temperature: {
    name: 'Temperature',
    units: {
      c: { label: 'Celsius (°C)',    toBase: (v) => v,              fromBase: (v) => v },
      f: { label: 'Fahrenheit (°F)', toBase: (v) => (v - 32) * 5/9, fromBase: (v) => v * 9/5 + 32 },
      k: { label: 'Kelvin (K)',      toBase: (v) => v - 273.15,     fromBase: (v) => v + 273.15 },
    },
  },
  data: {
    name: 'Data',
    units: {
      b:   { label: 'Bytes (B)',     toBase: (v) => v,       fromBase: (v) => v },
      kb:  { label: 'Kilobytes (KB)',toBase: (v) => v * 1024,fromBase: (v) => v / 1024 },
      mb:  { label: 'Megabytes (MB)',toBase: (v) => v * 1024**2, fromBase: (v) => v / 1024**2 },
      gb:  { label: 'Gigabytes (GB)',toBase: (v) => v * 1024**3, fromBase: (v) => v / 1024**3 },
      tb:  { label: 'Terabytes (TB)',toBase: (v) => v * 1024**4, fromBase: (v) => v / 1024**4 },
    },
  },
  speed: {
    name: 'Speed',
    units: {
      ms:   { label: 'm/s',    toBase: (v) => v,          fromBase: (v) => v },
      kmh:  { label: 'km/h',   toBase: (v) => v / 3.6,    fromBase: (v) => v * 3.6 },
      mph:  { label: 'mph',    toBase: (v) => v * 0.44704,fromBase: (v) => v / 0.44704 },
      kn:   { label: 'Knots',  toBase: (v) => v * 0.514444, fromBase: (v) => v / 0.514444 },
    },
  },
}

function formatNum(n: number): string {
  if (!isFinite(n)) return '—'
  if (Math.abs(n) >= 1e9 || (Math.abs(n) < 0.0001 && n !== 0)) return n.toExponential(4)
  return Number(n.toPrecision(8)).toString()
}

const CATEGORY_ORDER = ['length', 'weight', 'temperature', 'data', 'speed'] as const

function StandardUnits({ category, onOutput, initialState }: ToolProps & { category: string }) {
  const { t } = useTranslation()
  const [fromUnit, setFromUnit] = useState(() => {
    const saved = initialState?.fromUnit as string | undefined
    return saved && CATEGORIES[category].units[saved] ? saved : Object.keys(CATEGORIES[category].units)[0]
  })
  const [value, setValue] = useState((initialState?.value as string) ?? '1')
  const firedRef = useRef(false)

  const cat = CATEGORIES[category]
  const units = Object.entries(cat.units)
  const numVal = parseFloat(value)
  const isValid = !isNaN(numVal)

  function computeAll() {
    if (!isValid || !cat.units[fromUnit]) return []
    try {
      const baseVal = cat.units[fromUnit].toBase(numVal)
      return units.map(([key, u]) => ({
        key,
        label: u.label,
        result: key === fromUnit ? value : formatNum(u.fromBase(baseVal)),
        isFrom: key === fromUnit,
      }))
    } catch {
      return []
    }
  }

  const results = computeAll()

  useEffect(() => {
    if (results.length > 0) {
      if (!firedRef.current) { analytics.buttonClick('unit-converter', 'convert'); firedRef.current = true }
      onOutput(
        { value, fromUnit, category },
        { results: Object.fromEntries(results.map(r => [r.key, r.result])) }
      )
    }
    // results derives from value/fromUnit/category; onOutput is not stable (listing it re-fires every render)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, fromUnit, category])

  return (
    <div className="h-full flex flex-col">
      <div className="flex flex-col gap-6">
        {/* Input area */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-4">
            <Field id="unit-value" label={t('office.unit_value', 'Value')}>
              <TextInput
                type="number"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="font-mono"
                placeholder="0"
              />
            </Field>
            <Field id="unit-from" label={t('office.unit_from', 'From unit')}>
              <select
                value={fromUnit}
                onChange={(e) => setFromUnit(e.target.value)}
                className="w-full rounded-d border border-d-border bg-d-raised px-3 py-2 text-sm text-d-ink outline-none focus:ring-2 focus:ring-d-accent cursor-pointer"
              >
                {units.map(([key, u]) => (
                  <option key={key} value={key}>{u.label}</option>
                ))}
              </select>
            </Field>
          </div>

          {/* Results table - nested Workbench region */}
          <Region domain="workbench" className="flex-1 min-h-0">
            <div className="h-full overflow-auto">
              <table className="w-full border-collapse font-mono text-sm">
                <thead>
                  <tr className="border-b border-d-border text-left text-xs text-d-muted">
                    <th className="pb-2 pr-4 font-medium">{t('office.unit_unit', 'Unit')}</th>
                    <th className="pb-2 pr-4 font-medium">{t('office.unit_result', 'Result')}</th>
                    <th className="pb-2 text-right font-medium w-16"></th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((r) => (
                    <tr
                      key={r.key}
                      className={`border-b border-d-border/50 transition-colors ${r.isFrom ? 'bg-d-accent/5' : ''}`}
                    >
                      <td className="py-2 pr-4 text-d-muted">{r.label}</td>
                      <td className="py-2 pr-4 font-medium tabular-nums">
                        {r.result}
                      </td>
                      <td className="py-2 text-right">
                        <CopyBtn value={r.result} size="sm" label="" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {results.length === 0 && (
                <Empty title={t('office.unit_enter_value', 'Enter a value')}>
                  {t('office.unit_enter_value_desc', 'Type a number above to see conversions across all units in this category.')}
                </Empty>
              )}
            </div>
          </Region>
        </div>
      </div>
    </div>
  )
}

const CURRENCY = 'currency'
const SNAP_KEY = 'gawe-fx-snapshot'
interface Snap { asOf: string; base: string; codes: string[]; rates: Record<string, string> }

const snapSub = (cb: () => void) => {
  window.addEventListener('storage', cb); window.addEventListener('gawe-fx', cb)
  return () => { window.removeEventListener('storage', cb); window.removeEventListener('gawe-fx', cb) }
}
const snapRaw = () => { try { return localStorage.getItem(SNAP_KEY) } catch { return null } }

function readSnap(raw: string | null): Snap | null {
  try {
    const j = JSON.parse(raw ?? 'null')
    return j && typeof j.asOf === 'string' && Array.isArray(j.codes) && j.rates ? (j as Snap) : null
  } catch { return null }
}

function CurrencyPanel({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const init = (initialState?.fx ?? {}) as Partial<Snap> & { amount?: string; from?: string }
  const [base, setBase] = useState(init.base ?? 'USD')
  const [codes, setCodes] = useState<string[]>(init.codes ?? ['USD', 'IDR', 'EUR'])
  const [rates, setRates] = useState<Record<string, string>>(init.rates ?? {})
  const [asOf, setAsOf] = useState(init.asOf ?? '')
  const [amount, setAmount] = useState(init.amount ?? '100')
  const [from, setFrom] = useState(init.from ?? 'EUR')
  const [paste, setPaste] = useState('')
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [custom, setCustom] = useState('')
  const rawSnap = useSyncExternalStore(snapSub, snapRaw, () => null)
  const snap = useMemo(() => readSnap(rawSnap), [rawSnap])

  const list: Cur[] = [...DEFAULT_CURRENCIES, ...codes.filter((c) => !DEFAULT_CURRENCIES.some((d) => d.code === c)).map((c) => ({ code: c, en: c, id: c, dp: 2 }))]
  const name = (c: string) => { const f = list.find((x) => x.code === c); return f ? tx(f.en, f.id) : c }
  const table: Record<string, number> = { [base]: 1 }
  for (const c of codes) {
    const n = Number(rates[c])
    if (c !== base && rates[c]?.trim() && Number.isFinite(n) && n > 0) table[c] = n
  }
  const amt = Number(amount)
  const stamp = asOf ? `${tx('as of', 'per')} ${asOf}` : tx('date not set', 'tanggal belum diisi')
  const rows = codes.map((c) => ({ c, v: amount.trim() ? convert(amt, from, c, table) : null }))

  useEffect(() => {
    onOutput({ fx: { base, codes, rates, asOf, amount, from } },
      { asOf, results: Object.fromEntries(rows.map((r) => [r.c, r.v === null ? '' : String(r.v)])) })
    // rows derives from these inputs; onOutput is not stable (listing it re-fires every render)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, codes, rates, asOf, amount, from])

  const fmtRate = (n: number) => String(Number(n.toPrecision(10)))
  function changeBase(b: string) {
    if (rates[b]?.trim() && Number(rates[b]) > 0) {
      const re = rebase(table, b)
      setRates(Object.fromEntries(Object.entries(re).filter(([c]) => c !== b).map(([c, r]) => [c, fmtRate(r)])))
    } else setRates((r) => ({ ...r, [b]: '' }))
    setBase(b)
  }
  function addCode(c: string) {
    const code = c.trim().toUpperCase()
    if (!/^[A-Z]{3}$/.test(code) || codes.includes(code)) return
    setCodes([...codes, code])
  }
  function applyPaste() {
    const { rates: parsed, errors } = parseRates(paste)
    if (!Object.keys(parsed).length) { setMsg({ tone: 'error', text: tx('No valid rates found. Use lines like USD,1 or JSON.', 'Tidak ada kurs valid. Gunakan baris seperti USD,1 atau JSON.') }); return }
    if (!parsed[base]) { setMsg({ tone: 'error', text: tx(`Include a line for the base currency (${base}).`, `Sertakan baris untuk mata uang dasar (${base}).`) }); return }
    const re = rebase(parsed, base)
    setRates((prev) => ({ ...prev, ...Object.fromEntries(Object.entries(re).filter(([c]) => c !== base).map(([c, r]) => [c, fmtRate(r)])) }))
    setCodes((prev) => [...prev, ...Object.keys(re).filter((c) => !prev.includes(c))])
    setMsg({ tone: 'ok', text: tx(`Applied ${Object.keys(parsed).length} rates.`, `${Object.keys(parsed).length} kurs diterapkan.`) + (errors.length ? ' ' + tx(`Skipped: ${errors.join(', ')}.`, `Dilewati: ${errors.join(', ')}.`) : '') })
  }
  function save() {
    const s: Snap = { asOf, base, codes, rates }
    try { localStorage.setItem(SNAP_KEY, JSON.stringify(s)); window.dispatchEvent(new Event('gawe-fx')) } catch { setMsg({ tone: 'error', text: tx('Browser storage is unavailable.', 'Penyimpanan peramban tidak tersedia.') }) }
  }
  function load() {
    if (!snap) return
    setBase(snap.base); setCodes(snap.codes); setRates(snap.rates); setAsOf(snap.asOf)
  }
  function clearSnap() {
    try { localStorage.removeItem(SNAP_KEY) } catch { /* storage blocked: nothing saved to remove */ }
    window.dispatchEvent(new Event('gawe-fx'))
  }

  return (
    <div className="flex flex-col gap-4">
      <Notice tone="info">
        {tx('Rates are NOT live. This tool never goes online: enter or paste rates from your own source (bank, central bank, invoice) and set the date they apply to.',
          'Kurs TIDAK real-time. Alat ini tidak pernah online: isi atau tempel kurs dari sumber Anda sendiri (bank, bank sentral, faktur) dan isi tanggal berlakunya.')}
      </Notice>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <Field id="fx-amount" label={tx('Amount', 'Jumlah')}>
            <TextInput type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="font-mono" />
          </Field>
          <Field id="fx-from" label={tx('From currency', 'Dari mata uang')}>
            <Select id="fx-from" value={from} onChange={(e) => setFrom(e.target.value)}>
              {codes.map((c) => <option key={c} value={c}>{c} - {name(c)}</option>)}
            </Select>
          </Field>
          <Field id="fx-base" label={tx('Base currency (rate = 1)', 'Mata uang dasar (kurs = 1)')}>
            <Select id="fx-base" value={base} onChange={(e) => changeBase(e.target.value)}>
              {[...new Set([base, ...codes])].map((c) => <option key={c} value={c}>{c} - {name(c)}</option>)}
            </Select>
          </Field>
          <Field id="fx-asof" label={tx('Rates apply on (date)', 'Kurs berlaku pada (tanggal)')}>
            <TextInput type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} />
          </Field>
          <div>
            <p className="mb-1 text-sm font-medium">{tx('Rate table', 'Tabel kurs')} <span className="font-normal text-d-muted">({tx(`units per 1 ${base}`, `satuan per 1 ${base}`)})</span></p>
            <ul className="space-y-1.5">
              {codes.map((c) => (
                <li key={c} className="flex items-center gap-2">
                  <span className="w-12 font-mono text-sm">{c}</span>
                  {c === base
                    ? <span className="flex-1 font-mono text-sm text-d-muted">1</span>
                    : <TextInput type="number" min={0} step="any" value={rates[c] ?? ''} placeholder={tx('enter rate', 'isi kurs')} aria-label={`${tx('Rate', 'Kurs')} ${c}`}
                        onChange={(e) => setRates((r) => ({ ...r, [c]: e.target.value }))} className="min-w-0 flex-1 font-mono" />}
                  <button type="button" aria-label={`${tx('Remove', 'Hapus')} ${c}`} disabled={codes.length <= 1 || c === base}
                    onClick={() => { setCodes(codes.filter((x) => x !== c)); if (from === c) setFrom(base) }}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-d text-d-muted hover:text-d-ink disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-d-accent">
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={tx('Add currency', 'Tambah mata uang')}>
              {DEFAULT_CURRENCIES.filter((d) => !codes.includes(d.code)).map((d) => <Chip key={d.code} on={false} onClick={() => addCode(d.code)} title={tx(d.en, d.id)}>+ {d.code}</Chip>)}
            </div>
            <div className="mt-2 flex items-end gap-2">
              <Field id="fx-custom" label={tx('Other 3-letter code', 'Kode 3 huruf lain')} className="flex-1">
                <TextInput value={custom} maxLength={3} onChange={(e) => setCustom(e.target.value.toUpperCase())} className="font-mono" placeholder="PHP" />
              </Field>
              <Btn onClick={() => { addCode(custom); setCustom('') }} disabled={!/^[A-Za-z]{3}$/.test(custom)}>{tx('Add', 'Tambah')}</Btn>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <Region domain="workbench" className="min-h-0">
            <table className="w-full border-collapse font-mono text-sm">
              <thead>
                <tr className="border-b border-d-border text-left text-xs text-d-muted">
                  <th className="pb-2 pr-4 font-medium">{tx('Currency', 'Mata uang')}</th>
                  <th className="pb-2 pr-4 font-medium">{tx('Result', 'Hasil')}</th>
                  <th className="w-16 pb-2" />
                </tr>
              </thead>
              <tbody>
                {rows.map(({ c, v }) => {
                  const text = v === null ? '-' : formatMoney(v, c, list)
                  return (
                    <tr key={c} className={`border-b border-d-border/50 ${c === from ? 'bg-d-accent/5' : ''}`}>
                      <td className="py-2 pr-4 text-d-muted">{c}</td>
                      <td className="py-2 pr-4 font-medium tabular-nums">
                        {text} <span className="block text-xs font-normal text-d-muted">{v === null ? tx('needs a rate', 'butuh kurs') : stamp}</span>
                      </td>
                      <td className="py-2 text-right">{v !== null && <CopyBtn value={String(v)} size="sm" label="" />}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {rows.every((r) => r.v === null) && <Empty title={tx('Enter rates', 'Isi kurs')}>{tx('Type an amount and at least one rate to see conversions.', 'Isi jumlah dan minimal satu kurs untuk melihat hasil.')}</Empty>}
          </Region>

          <Field id="fx-paste" label={tx('Paste rates (CSV lines or JSON)', 'Tempel kurs (baris CSV atau JSON)')} hint={tx('One per line, e.g. USD,1 then IDR,16000. Must include the base currency.', 'Satu per baris, mis. USD,1 lalu IDR,16000. Harus memuat mata uang dasar.')}>
            <TextArea id="fx-paste" mono rows={4} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'USD,1\nIDR,16000\nEUR,0.9'} />
          </Field>
          <Btn onClick={applyPaste} disabled={!paste.trim()}>{tx('Apply pasted rates', 'Terapkan kurs tempelan')}</Btn>
          {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

          <div className="space-y-2 rounded-d border border-d-border p-3">
            <h3 className="text-sm font-semibold">{tx('Snapshot (this browser only)', 'Snapshot (hanya di peramban ini)')}</h3>
            <p className="text-xs text-d-muted">{tx('Saves the rate table and its date so you can reuse it later. Rates are not personal data. Nothing is uploaded.', 'Menyimpan tabel kurs beserta tanggalnya agar bisa dipakai lagi. Kurs bukan data pribadi. Tidak ada yang diunggah.')}</p>
            <p className="text-xs">{snap ? tx(`Saved: rates as of ${snap.asOf || 'no date'}, base ${snap.base}.`, `Tersimpan: kurs per ${snap.asOf || 'tanpa tanggal'}, dasar ${snap.base}.`) : tx('No snapshot saved.', 'Belum ada snapshot.')}</p>
            <div className="flex flex-wrap gap-2">
              <Btn onClick={save} disabled={!asOf}>{tx('Save snapshot', 'Simpan snapshot')}</Btn>
              <Btn onClick={load} disabled={!snap}>{tx('Load', 'Muat')}</Btn>
              <Btn variant="danger" onClick={clearSnap} disabled={!snap}>{tx('Delete', 'Hapus')}</Btn>
            </div>
            {!asOf && <p className="text-xs text-d-muted">{tx('Set the date above to enable saving.', 'Isi tanggal di atas untuk menyimpan.')}</p>}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function UnitConverter(props: ToolProps) {
  const { t } = useTranslation()
  const tx = useInlineText()
  const saved = props.initialState?.category as string | undefined
  const [category, setCategory] = useState(saved === CURRENCY || (saved && CATEGORIES[saved]) ? saved : 'length')
  return (
    <div className="flex h-full flex-col gap-6">
      <Field id="unit-cat" label={t('office.unit_category', 'Category')}>
        <Seg<string>
          value={category}
          onChange={setCategory}
          label={t('office.unit_category', 'Category')}
          options={[...CATEGORY_ORDER.map((key) => ({ value: key as string, label: CATEGORIES[key].name })), { value: CURRENCY, label: tx('Currency', 'Mata uang') }]}
        />
      </Field>
      {category === CURRENCY ? <CurrencyPanel {...props} /> : <StandardUnits key={category} {...props} category={category} />}
    </div>
  )
}
