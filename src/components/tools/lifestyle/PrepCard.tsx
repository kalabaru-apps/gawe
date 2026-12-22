'use client'

/** Emergency Preparedness & CR80 Wallet Card. Split ICE card (medical ID | emergency contacts), printed at true 85.6 x 54 mm. */
import { useEffect, useMemo, useState } from 'react'
import { Printer } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextInput, Select, Seg, Btn, Notice, Section } from '@/components/domain'
import {
  householdTotals, checkedCount, GO_BAG_ITEMS, CONTAINER_L,
  BLOOD_TYPES, EMPTY_WALLET, validateWallet, type WalletCard,
} from '@/lib/lifestyle/prep'

type Tab = 'card' | 'kit'

const CARD_STYLE = { containerType: 'inline-size', aspectRatio: '85.6 / 54', width: '100%', printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' } as const

/** Front: Emergency Medical ID. Full CR80 card (85.6 x 54 mm). Container query units keep the look identical on screen and in print. */
export function WalletFront({ c }: { c: WalletCard }) {
  const dash = (v: string) => v.trim() || '—'
  return (
    <div className="flex flex-col overflow-hidden border border-[#818191] bg-white text-[#1a1f2e]" style={CARD_STYLE} aria-label="Emergency Medical ID card">
      <header className="flex h-[14cqw] shrink-0 items-center justify-between gap-[3cqw] whitespace-nowrap bg-[#d12438] px-[4cqw] font-bold text-white">
        <span className="text-[4cqw]">EMERGENCY MEDICAL ID</span>
        <span className="text-[4cqw]">BLOOD: {c.blood === 'Unknown' ? '—' : c.blood}</span>
      </header>
      <dl className="flex flex-1 flex-col justify-evenly overflow-hidden px-[4cqw] py-[2.5cqw] text-[3.6cqw] leading-snug">
        <Row k="Name" v={dash(c.name)} strong />
        <Row k="Allergies" v={dash(c.allergies)} />
        <Row k="Medications" v={dash(c.medications)} />
        <Row k="Conditions" v={dash(c.conditions)} />
      </dl>
    </div>
  )
}

/** Back: In Case of Emergency contacts. Full CR80 card. */
export function WalletBack({ c }: { c: WalletCard }) {
  const dash = (v: string) => v.trim() || '—'
  return (
    <div className="flex flex-col overflow-hidden border border-[#818191] bg-[#fafcff] text-[#1a1f2e]" style={CARD_STYLE} aria-label="In Case of Emergency card">
      <header className="flex h-[14cqw] shrink-0 items-center whitespace-nowrap bg-[#141c2e] px-[4cqw] font-bold text-white">
        <span className="text-[4cqw]">IN CASE OF EMERGENCY (ICE)</span>
      </header>
      <div className="flex flex-1 flex-col justify-evenly overflow-hidden px-[4cqw] py-[2.5cqw] text-[3.8cqw] leading-snug">
        <Contact label="Primary Contact:" name={dash(c.primaryName)} phone={dash(c.primaryPhone)} />
        <Contact label="Backup Contact:" name={dash(c.backupName)} phone={dash(c.backupPhone)} />
      </div>
    </div>
  )
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className="line-clamp-2">
      <dt className="inline font-bold">{k}: </dt>
      <dd className={`inline ${strong ? 'font-bold' : ''}`}>{v}</dd>
    </div>
  )
}

function Contact({ label, name, phone }: { label: string; name: string; phone: string }) {
  return (
    <div className="min-w-0">
      <p className="font-bold">{label}</p>
      <p className="truncate pl-[4cqw]">{name}</p>
      <p className="truncate pl-[4cqw] tabular-nums">{phone}</p>
    </div>
  )
}

export default function PrepCard({ onOutput, initialState }: ToolProps) {
  const [tab, setTab] = useState<Tab>('card')
  const [card, setCard] = useState<WalletCard>(() => ({ ...EMPTY_WALLET, ...((initialState?.card as Partial<WalletCard>) ?? {}) }))
  const [people, setPeople] = useState(Number(initialState?.people) || 2)
  const [days, setDays] = useState(Number(initialState?.days) || 3)
  const [water, setWater] = useState(Number(initialState?.waterPerDay) || 3)
  const [kcal, setKcal] = useState(Number(initialState?.kcalPerDay) || 2000)
  const [checked, setChecked] = useState<string[]>(Array.isArray(initialState?.checked) ? (initialState!.checked as string[]) : [])

  const { errors, warnings } = useMemo(() => validateWallet(card), [card])
  const set = (patch: Partial<WalletCard>) => setCard((c) => ({ ...c, ...patch }))

  let totals: ReturnType<typeof householdTotals> | null = null
  let kitError = ''
  try {
    totals = householdTotals({ people, days, waterPerDay: water, kcalPerDay: kcal })
  } catch (e) {
    kitError = e instanceof Error ? e.message : 'Check the household numbers.'
  }

  useEffect(() => {
    onOutput(
      { card, people, days, waterPerDay: water, kcalPerDay: kcal, checked },
      { containers: totals?.containers ?? 0, kcal: totals?.kcal ?? 0 },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card, people, days, water, kcal, checked])

  const toggle = (id: string) => setChecked((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))

  return (
    <>
      <Scroll className="print:hidden">
        <Column width="lg">
          <Seg
            label="Section"
            value={tab}
            onChange={setTab}
            options={[{ value: 'card', label: 'Wallet card' }, { value: 'kit', label: 'Household kit' }]}
            className="self-start"
          />

          {tab === 'card' ? (
            <>
              <Page className="flex flex-col items-center gap-4 p-4">
                <figure className="w-full max-w-[520px]">
                  <figcaption className="mb-1 text-xs font-semibold text-d-muted">Front: Emergency Medical ID</figcaption>
                  <WalletFront c={card} />
                </figure>
                <figure className="w-full max-w-[520px]">
                  <figcaption className="mb-1 text-xs font-semibold text-d-muted">Back: In Case of Emergency (ICE)</figcaption>
                  <WalletBack c={card} />
                </figure>
                <p className="text-xs text-d-muted">Live preview. Each side prints at 85.6 × 54 mm (CR80, wallet size).</p>
              </Page>

              {errors.length > 0 && (
                <Notice tone="error">
                  <ul className="list-disc pl-4">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
                </Notice>
              )}
              {warnings.length > 0 && (
                <Notice tone="info">
                  <ul className="list-disc pl-4">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
                </Notice>
              )}

              <Page>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id="w-name" label="Full name"><TextInput id="w-name" value={card.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" /></Field>
                  <Field id="w-blood" label="Blood type">
                    <Select id="w-blood" value={card.blood} onChange={(e) => set({ blood: e.target.value })}>
                      {BLOOD_TYPES.map((b) => <option key={b}>{b}</option>)}
                    </Select>
                  </Field>
                  <Field id="w-allergies" label="Allergies"><TextInput id="w-allergies" value={card.allergies} onChange={(e) => set({ allergies: e.target.value })} autoComplete="off" /></Field>
                  <Field id="w-meds" label="Medications"><TextInput id="w-meds" value={card.medications} onChange={(e) => set({ medications: e.target.value })} autoComplete="off" /></Field>
                  <div className="sm:col-span-2">
                    <Field id="w-conditions" label="Medical conditions"><TextInput id="w-conditions" value={card.conditions} onChange={(e) => set({ conditions: e.target.value })} autoComplete="off" /></Field>
                  </div>
                  <Field id="w-pname" label="Primary contact name"><TextInput id="w-pname" value={card.primaryName} onChange={(e) => set({ primaryName: e.target.value })} autoComplete="off" /></Field>
                  <Field id="w-pphone" label="Primary contact phone"><TextInput id="w-pphone" type="tel" inputMode="tel" value={card.primaryPhone} onChange={(e) => set({ primaryPhone: e.target.value })} autoComplete="off" /></Field>
                  <Field id="w-bname" label="Backup contact name"><TextInput id="w-bname" value={card.backupName} onChange={(e) => set({ backupName: e.target.value })} autoComplete="off" /></Field>
                  <Field id="w-bphone" label="Backup contact phone"><TextInput id="w-bphone" type="tel" inputMode="tel" value={card.backupPhone} onChange={(e) => set({ backupPhone: e.target.value })} autoComplete="off" /></Field>
                </div>
                <p className="mt-3 text-xs text-d-muted">Saved only in this browser. Nothing is uploaded.</p>
              </Page>

              <Btn variant="primary" size="lg" className="min-h-11 w-full" disabled={errors.length > 0} onClick={() => window.print()}>
                <Printer className="h-4 w-4" aria-hidden /> Print wallet card (2 copies, A4)
              </Btn>
              {errors.length > 0 && <p className="text-xs text-d-muted">Fix the errors above to enable printing.</p>}
            </>
          ) : (
            <>
              <Page>
                <Section title="Household water and food">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <NumField label="People" id="people" value={people} onChange={setPeople} min={1} max={20} step={1} />
                    <NumField label="Days to plan" id="days" value={days} onChange={setDays} min={1} max={14} step={1} />
                    <NumField label="Water per person per day (L)" id="water" value={water} onChange={setWater} min={0} max={10} step={0.5} hint="Follow your local authority's guidance." />
                    <NumField label="Energy per person per day (kcal)" id="kcal" value={kcal} onChange={setKcal} min={0} max={4000} step={100} />
                  </div>
                  {kitError && <Notice tone="error">{kitError}</Notice>}
                  {totals && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <p className="text-xs text-d-muted">Water to store (+20% spare)</p>
                        <p className="font-display text-2xl font-semibold tabular-nums">{totals.containerL} L</p>
                        <p className="text-xs text-d-muted">{totals.containers} x {CONTAINER_L} L containers</p>
                      </div>
                      <div>
                        <p className="text-xs text-d-muted">Total energy</p>
                        <p className="font-display text-2xl font-semibold tabular-nums">{totals.kcal.toLocaleString()} kcal</p>
                      </div>
                    </div>
                  )}
                </Section>
              </Page>
              <Page>
                <Section title="Go-bag checklist" actions={<span className="text-xs text-d-muted">{checkedCount(checked)} of {GO_BAG_ITEMS.length}</span>}>
                  <ul className="grid gap-1 sm:grid-cols-2">
                    {GO_BAG_ITEMS.map((item) => (
                      <li key={item.id}>
                        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-d px-2 text-sm hover:bg-d-border/40">
                          <input type="checkbox" checked={checked.includes(item.id)} onChange={() => toggle(item.id)} className="h-5 w-5 cursor-pointer accent-d-accent" />
                          {item.label}
                        </label>
                      </li>
                    ))}
                  </ul>
                </Section>
              </Page>
            </>
          )}
        </Column>
      </Scroll>

      {/* Print sheet: two cards on A4, cut along the dashed outline. Only this prints. */}
      <style>{`@media print {
        @page { size: A4; margin: 15mm }
        body * { visibility: hidden !important }
        #wallet-print-sheet, #wallet-print-sheet * { visibility: visible !important }
        #wallet-print-sheet { position: absolute; left: 0; top: 0; width: 100% }
      }`}</style>
      <div id="wallet-print-sheet" className="hidden print:block">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10mm', width: '85.6mm' }}>
          <div style={{ outline: '0.25mm dashed #64748b', outlineOffset: '2mm' }}>
            <WalletFront c={card} />
          </div>
          <div style={{ outline: '0.25mm dashed #64748b', outlineOffset: '2mm' }}>
            <WalletBack c={card} />
          </div>
        </div>
        <p style={{ marginTop: '10mm', fontSize: '8pt', color: '#818191' }}>Cut outer outline and fold down center seam (CR80 wallet card size: 85.6mm x 54mm).</p>
      </div>
    </>
  )
}

function NumField({ label, id, value, onChange, min, max, step, hint }: {
  label: string; id: string; value: number; onChange: (v: number) => void; min: number; max: number; step: number; hint?: string
}) {
  return (
    <Field label={label} id={id} hint={hint}>
      <div className="flex items-center gap-3">
        <input
          type="range"
          aria-label={`${label} slider`}
          min={min}
          max={max}
          step={step}
          value={Number.isFinite(value) ? value : min}
          onChange={(e) => onChange(Number(e.target.value))}
          className="min-h-11 flex-1 cursor-pointer accent-d-accent"
        />
        <TextInput
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={Number.isFinite(value) ? value : ''}
          onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))}
          className="h-11 w-24"
        />
      </div>
    </Field>
  )
}
