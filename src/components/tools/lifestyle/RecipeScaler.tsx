'use client'

import { useEffect, useMemo, useState } from 'react'
import { Minus, Plus, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Field, TextInput, Btn, IconBtn, Notice, CopyBtn, Empty } from '@/components/domain'
import { parseQuantity, scaleRecipe, mergeGrocery, formatQuantity, atServings, type Recipe, type Ingredient } from '@/lib/lifestyle/recipes'

const MAX_SAVED = 20
// Stable across reloads, unlike the old in-memory counter.
const newRecipeId = () => `r${crypto.randomUUID()}`
type Row = Ingredient & { key: number }
const blankRow = (): Row => ({ key: Math.random(), qty: '', unit: '', name: '' })

export default function RecipeScaler({ onOutput, initialState }: ToolProps) {
  const [name, setName] = useState('')
  const [base, setBase] = useState('4')
  const [rows, setRows] = useState<Row[]>([blankRow()])
  const [target, setTarget] = useState('4')
  const [saved, setSaved] = useState<Recipe[]>(() => (initialState?.saved as Recipe[] | undefined) ?? [])
  const [picked, setPicked] = useState<string[]>([])
  const [done, setDone] = useState<string[]>([])
  const [error, setError] = useState('')
  const [loadedId, setLoadedId] = useState<string | null>(null)

  const baseN = parseFloat(base)
  const targetN = parseFloat(target)
  const draft: Recipe = {
    id: loadedId ?? 'draft',
    name,
    baseServings: Number.isFinite(baseN) ? baseN : 0,
    ingredients: rows.map(({ qty, unit, name: n }) => ({ qty, unit, name: n })).filter((i) => i.name.trim()),
  }
  const scaled = Number.isFinite(targetN) && targetN > 0 && draft.baseServings > 0
    ? scaleRecipe(draft, targetN)
    : null

  const grocery = useMemo(() => {
    const recipes = saved
      .filter((r) => picked.includes(r.id))
      .map((r) => atServings(r, r.servings ?? r.baseServings))
    return mergeGrocery(recipes)
  }, [saved, picked])
  const groceryKey = (l: { name: string; unit: string }) => `${l.name}|${l.unit}`
  const groceryText = grocery.lines
    .map((l) => `${done.includes(groceryKey(l)) ? '[x]' : '[ ]'} ${formatQuantity(l.qty)} ${l.unit} ${l.name}`.replace(/\s+/g, ' ').trim())
    .join('\n')

  useEffect(() => {
    onOutput({ saved, savedCount: saved.length, picked: picked.length }, { groceryLines: grocery.lines.length })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved, picked.length, grocery.lines.length])

  function save() {
    if (!name.trim()) return setError('Give the recipe a name.')
    if (!(draft.baseServings > 0)) return setError('Base servings must be above 0.')
    if (draft.ingredients.length === 0) return setError('Add at least one ingredient.')
    const bad = draft.ingredients.find((i) => parseQuantity(i.qty) === null)
    if (bad) return setError(`Quantity "${bad.qty}" for ${bad.name} is not a number. Use 2, 0.5, 1/3 or 1 1/2.`)
    if (!loadedId && saved.length >= MAX_SAVED) return setError(`Saved list is full (${MAX_SAVED}). Delete one first.`)
    const id = loadedId ?? newRecipeId()
    const rec = { ...draft, id, servings: Number.isFinite(targetN) ? targetN : draft.baseServings }
    setSaved((xs) => (loadedId ? xs.map((x) => (x.id === id ? rec : x)) : [...xs, rec]))
    setError('')
  }

  function load(r: Recipe) {
    setName(r.name); setBase(String(r.baseServings)); setTarget(String(r.baseServings))
    setRows(r.ingredients.map((i) => ({ ...i, key: Math.random() })))
    setLoadedId(r.id); setError('')
  }

  function remove(id: string) {
    setSaved((xs) => xs.filter((x) => x.id !== id))
    setPicked((p) => p.filter((x) => x !== id))
    if (loadedId === id) setLoadedId(null)
  }

  const setRow = (key: number, p: Partial<Ingredient>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)))
  const nudge = (d: number) => setTarget(String(Math.max(1, Math.round((targetN || 1) + d))))

  return (
    <Scroll>
      <Column width="md">
        <Section title={loadedId ? 'Edit recipe' : 'New recipe'}>
          <Field id="rc-name" label="Recipe name">
            <TextInput id="rc-name" value={name} onChange={(e) => setName(e.target.value)} className="min-h-11" />
          </Field>
          <Field id="rc-base" label="Base servings" hint="How many the recipe makes as written.">
            <TextInput id="rc-base" inputMode="decimal" value={base} onChange={(e) => setBase(e.target.value)} className="min-h-11 w-32" />
          </Field>
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">Ingredients</p>
            <p className="text-xs text-d-muted">Quantity takes 2, 0.5, 1/3 or 1 1/2.</p>
            {rows.map((r, i) => (
              <div key={r.key} className="grid grid-cols-[1fr_1fr_2fr_auto] items-end gap-2">
                <label className="flex flex-col gap-1 text-xs text-d-muted">Qty
                  <TextInput aria-label={`Ingredient ${i + 1} quantity`} value={r.qty} onChange={(e) => setRow(r.key, { qty: e.target.value })} className="min-h-11" />
                </label>
                <label className="flex flex-col gap-1 text-xs text-d-muted">Unit
                  <TextInput aria-label={`Ingredient ${i + 1} unit`} value={r.unit} onChange={(e) => setRow(r.key, { unit: e.target.value })} className="min-h-11" />
                </label>
                <label className="flex flex-col gap-1 text-xs text-d-muted">Ingredient
                  <TextInput aria-label={`Ingredient ${i + 1} name`} value={r.name} onChange={(e) => setRow(r.key, { name: e.target.value })} className="min-h-11" />
                </label>
                <IconBtn label={`Remove ingredient ${i + 1}`} disabled={rows.length === 1} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>
                  <Trash2 className="h-4 w-4" aria-hidden />
                </IconBtn>
              </div>
            ))}
            <Btn size="md" className="self-start" onClick={() => setRows((rs) => [...rs, blankRow()])}>Add ingredient</Btn>
          </div>
          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex flex-wrap gap-2">
            <Btn variant="primary" size="lg" onClick={save}>{loadedId ? 'Update recipe' : 'Save recipe'}</Btn>
            {loadedId && <Btn variant="quiet" size="lg" onClick={() => { setLoadedId(null); setName(''); setBase('4'); setRows([blankRow()]); setError('') }}>New instead</Btn>}
          </div>
        </Section>

        <Section title="Scale">
          <div className="flex items-end gap-3">
            <Btn size="lg" aria-label="Fewer servings" onClick={() => nudge(-1)}><Minus className="h-4 w-4" aria-hidden /></Btn>
            <Field id="rc-target" label="Target servings">
              <TextInput id="rc-target" type="number" min={1} step={1} value={target} onChange={(e) => setTarget(e.target.value)} className="min-h-11 w-28 text-center" />
            </Field>
            <Btn size="lg" aria-label="More servings" onClick={() => nudge(1)}><Plus className="h-4 w-4" aria-hidden /></Btn>
          </div>
          {scaled
            ? (
              <ul className="flex flex-col divide-y divide-d-border rounded-d border border-d-border bg-d-raised">
                {scaled.map((s, i) => (
                  <li key={i} className="flex justify-between gap-3 px-3 py-2 text-sm">
                    <span>{s.name}</span>
                    <span className="font-mono tabular-nums">{s.display} {s.unit}</span>
                  </li>
                ))}
              </ul>
            )
            : <Notice>Enter base servings above 0 and a target to see scaled amounts. Add ingredients above.</Notice>}
          {scaled && <CopyBtn value={scaled.map((s) => `${s.display} ${s.unit} ${s.name}`.trim()).join('\n')} label="Copy scaled list" size="md" />}
        </Section>

        <Section title={`Saved recipes (${saved.length}/${MAX_SAVED})`}>
          {saved.length === 0 && <Empty title="No saved recipes">Save a recipe above to see it here.</Empty>}
          <ul className="flex flex-col gap-2">
            {saved.map((r) => (
              <li key={r.id} className="flex items-center gap-2 rounded-d border border-d-border bg-d-raised p-2">
                <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3 text-sm">
                  <input type="checkbox" className="h-5 w-5 accent-d-accent" checked={picked.includes(r.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, r.id] : p.filter((x) => x !== r.id)))} />
                  <span className="flex-1">{r.name || 'Untitled'} <span className="text-d-muted">({r.baseServings} servings)</span></span>
                </label>
                <Btn size="sm" onClick={() => load(r)}>Load</Btn>
                <IconBtn label={`Delete ${r.name}`} onClick={() => remove(r.id)}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Grocery list" actions={grocery.lines.length > 0 && <CopyBtn value={groceryText} label="Copy list" />}>
          {picked.length === 0 && <Notice>Tick saved recipes above to merge their ingredients.</Notice>}
          {grocery.lines.length > 0 && (
            <ul className="flex flex-col gap-1">
              {grocery.lines.map((l) => {
                const k = groceryKey(l)
                return (
                  <li key={k}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                      <input type="checkbox" className="h-5 w-5 accent-d-accent" checked={done.includes(k)} onChange={(e) => setDone((d) => (e.target.checked ? [...d, k] : d.filter((x) => x !== k)))} />
                      <span className={done.includes(k) ? 'line-through text-d-muted' : ''}>
                        {formatQuantity(l.qty)} {l.unit} {l.name}
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
          )}
          {grocery.skipped.length > 0 && <Notice>Skipped (quantity not a number): {grocery.skipped.join('; ')}</Notice>}
        </Section>
      </Column>
    </Scroll>
  )
}
