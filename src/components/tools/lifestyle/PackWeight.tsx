'use client'

import { useEffect, useMemo, useState } from 'react'
import { Trash2, Printer } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Field, TextInput, Select, Seg, Switch, Btn, IconBtn, Stat, Notice, Row } from '@/components/domain'
import { CATEGORIES, toGrams, fromGrams, subtotals, categoryTotals, packedProgress, groupByCategory, type GearItem, type Category } from '@/lib/lifestyle/packlist'

export default function PackWeight({ onOutput, initialState }: ToolProps) {
  const [items, setItems] = useState<GearItem[]>(() => (initialState?.items as GearItem[] | undefined) ?? [])
  const [name, setName] = useState('')
  const [category, setCategory] = useState<Category>('Shelter')
  const [weight, setWeight] = useState('')
  const [wUnit, setWUnit] = useState<'g' | 'oz'>('g')
  const [worn, setWorn] = useState(false)
  const [error, setError] = useState('')
  const [dispUnit, setDispUnit] = useState<'kg' | 'lb'>('kg')

  const sub = useMemo(() => subtotals(items), [items])
  const cats = useMemo(() => categoryTotals(items), [items])
  const prog = useMemo(() => packedProgress(items), [items])
  const groups = useMemo(() => groupByCategory(items), [items])
  const fmt = (g: number) => `${fromGrams(g, dispUnit).toFixed(2)} ${dispUnit}`

  useEffect(() => {
    onOutput(
      { items, itemCount: items.length },
      { baseGrams: Math.round(sub.base), wornGrams: Math.round(sub.worn), totalGrams: Math.round(sub.total), packed: prog.done },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items])

  function add(e: React.FormEvent) {
    e.preventDefault()
    const w = parseFloat(weight)
    if (!name.trim()) return setError('Name the item first.')
    if (!Number.isFinite(w) || w < 0) return setError('Weight must be a number, 0 or more.')
    setItems((xs) => [...xs, { id: `${Date.now()}-${xs.length}`, name: name.trim(), category, grams: toGrams(w, wUnit), worn, packed: false }])
    setName(''); setWeight(''); setWorn(false); setError('')
  }

  const patch = (id: string, p: Partial<GearItem>) => setItems((xs) => xs.map((i) => (i.id === id ? { ...i, ...p } : i)))

  return (
    <Scroll>
      <Column width="lg">
        <div className="print:hidden flex flex-col gap-6">
          <Section title="Add item">
            <form onSubmit={add} className="grid gap-4 sm:grid-cols-2">
              <Field id="pk-name" label="Item name">
                <TextInput id="pk-name" value={name} onChange={(e) => setName(e.target.value)} className="min-h-11" />
              </Field>
              <Field id="pk-cat" label="Category">
                <Select id="pk-cat" value={category} onChange={(e) => setCategory(e.target.value as Category)} className="min-h-11">
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </Select>
              </Field>
              <Field id="pk-w" label="Weight">
                <div className="flex gap-2">
                  <TextInput id="pk-w" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} className="min-h-11 flex-1" />
                  <Seg label="Weight unit" value={wUnit} onChange={setWUnit} options={[{ value: 'g', label: 'g' }, { value: 'oz', label: 'oz' }]} />
                </div>
              </Field>
              <div className="flex flex-col justify-end gap-2">
                <Switch checked={worn} onChange={setWorn} label="Worn (on body)" />
              </div>
              {error && <div className="sm:col-span-2"><Notice tone="error">{error}</Notice></div>}
              <div className="sm:col-span-2">
                <Btn type="submit" variant="primary" size="lg">Add item</Btn>
              </div>
            </form>
          </Section>

          <Section title="Totals" actions={
            <Seg label="Display unit" value={dispUnit} onChange={setDispUnit} options={[{ value: 'kg', label: 'kg' }, { value: 'lb', label: 'lb' }]} />
          }>
            <div className="grid grid-cols-3 gap-4">
              <Stat label="Base (carried)" value={fmt(sub.base)} />
              <Stat label="Worn" value={fmt(sub.worn)} />
              <Stat label="Total" value={fmt(sub.total)} />
            </div>
            <dl>
              {CATEGORIES.map((c) => <Row key={c} label={c} value={fmt(cats[c])} />)}
            </dl>
            <p className="text-sm text-d-muted">Packed {prog.done} of {prog.all}{prog.all ? ` (${Math.round(prog.ratio * 100)}%)` : ''}</p>
          </Section>

          <Section title="Items">
            {items.length === 0 && <Notice>No items yet. Add gear above.</Notice>}
            <ul className="flex flex-col gap-2">
              {items.map((it) => (
                <li key={it.id} className="flex items-center gap-3 rounded-d border border-d-border bg-d-raised p-3">
                  <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3">
                    <input type="checkbox" checked={it.packed} onChange={(e) => patch(it.id, { packed: e.target.checked })} className="h-5 w-5 accent-d-accent" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{it.name}</span>
                      <span className="block text-xs text-d-muted">{it.category} · {Math.round(it.grams)} g{it.worn ? ' · worn' : ''}</span>
                    </span>
                  </label>
                  <Switch checked={it.worn} onChange={(v) => patch(it.id, { worn: v })} label="Worn" />
                  <IconBtn label={`Remove ${it.name}`} onClick={() => setItems((xs) => xs.filter((x) => x.id !== it.id))}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </IconBtn>
                </li>
              ))}
            </ul>
            {items.length > 0 && <Btn size="md" onClick={() => window.print()} className="self-start"><Printer className="h-4 w-4" aria-hidden />Print checklist</Btn>}
          </Section>
        </div>

        {/* Printable checklist: only this block shows when printing. */}
        <div className="hidden print:block">
          <h1 className="text-xl font-bold">Gear checklist</h1>
          {groups.map((g) => (
            <section key={g.category} className="mt-4">
              <h2 className="font-semibold">{g.category}</h2>
              <ul>
                {g.items.map((it) => (
                  <li key={it.id} className="flex gap-2 py-0.5">
                    <span className="inline-block h-3 w-3 border border-black" aria-hidden />
                    {it.name} ({Math.round(it.grams)} g{it.worn ? ', worn' : ''})
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </Column>
    </Scroll>
  )
}
