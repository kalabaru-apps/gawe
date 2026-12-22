'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Download, Pencil, Printer, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextInput, Select, Btn, IconBtn, Section, Stat, Notice, Row } from '@/components/domain'
import { MAX_ITEMS, EXPIRING_DAYS, totalValue, warrantyStatus, toCsv, type Item, type WarrantyStatus } from '@/lib/lifestyle/homeinv'

interface Draft { name: string; room: string; category: string; serial: string; value: string; purchased: string; warrantyMonths: string }

const ALL = '*'
const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const blankDraft = (today: Date): Draft => ({ name: '', room: '', category: '', serial: '', value: '', purchased: isoDate(today), warrantyMonths: '' })
const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '')
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
let seq = 0
const uid = () => `item-${Date.now().toString(36)}-${seq++}`

const BADGE: Record<WarrantyStatus, { text: string; cls: string }> = {
  active: { text: 'Active', cls: 'bg-emerald-600/15 text-emerald-900 dark:text-emerald-200' },
  expiring: { text: `Expiring within ${EXPIRING_DAYS} days`, cls: 'bg-amber-500/20 text-amber-900 dark:text-amber-200' },
  expired: { text: 'Expired', cls: 'bg-d-border/60 text-d-muted' },
  none: { text: 'No warranty', cls: 'bg-d-border/60 text-d-muted' },
}

export default function HomeInventory({ onOutput, initialState }: ToolProps) {
  const [today] = useState(() => new Date())
  const [items, setItems] = useState<Item[]>(() => Array.isArray(initialState?.items)
    ? (initialState?.items as Record<string, unknown>[]).slice(0, MAX_ITEMS).map((x) => ({
      id: str(x.id) || uid(), name: str(x.name), room: str(x.room), category: str(x.category), serial: str(x.serial),
      value: num(x.value), purchased: str(x.purchased), warrantyMonths: num(x.warrantyMonths),
    }))
    : [])
  const [draft, setDraft] = useState<Draft>(() => blankDraft(today))
  const [editId, setEditId] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [roomPick, setRoomPick] = useState(ALL)

  const rooms = [...new Set(items.map((i) => i.room).filter(Boolean))].sort()
  const activeRoom = roomPick === ALL || rooms.includes(roomPick) ? roomPick : ALL
  const shown = items.filter((i) => activeRoom === ALL || i.room === activeRoom)
  const statuses = items.map((i) => warrantyStatus(i, today).status)
  const total = totalValue(items)
  const full = items.length >= MAX_ITEMS

  const setField = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement>) => setDraft((d) => ({ ...d, [k]: e.target.value }))

  const startEdit = (i: Item) => {
    setEditId(i.id)
    setErr(null)
    setDraft({
      name: i.name, room: i.room, category: i.category, serial: i.serial,
      value: String(i.value), purchased: i.purchased, warrantyMonths: String(i.warrantyMonths),
    })
  }
  const cancelEdit = () => {
    setEditId(null)
    setErr(null)
    setDraft(blankDraft(today))
  }

  const save = (e: FormEvent) => {
    e.preventDefault()
    const value = draft.value.trim() === '' ? 0 : Number(draft.value)
    const months = draft.warrantyMonths.trim() === '' ? 0 : Math.round(Number(draft.warrantyMonths))
    if (!draft.name.trim()) return setErr('Name the item before saving.')
    if (!Number.isFinite(value) || value < 0) return setErr('Value must be a number, 0 or more.')
    if (!Number.isFinite(months) || months < 0) return setErr('Warranty months must be a whole number, 0 or more.')
    if (!editId && full) return setErr(`The list holds ${MAX_ITEMS} items. Delete one or edit an existing item.`)
    const item: Item = {
      id: editId ?? uid(),
      name: draft.name.trim(), room: draft.room.trim(), category: draft.category.trim(), serial: draft.serial.trim(),
      value, purchased: draft.purchased, warrantyMonths: months,
    }
    // ponytail: capped at MAX_ITEMS in state, no CSV import. Add IndexedDB or the DB capability when lists grow.
    setItems((is) => (editId ? is.map((x) => (x.id === editId ? item : x)) : [...is, item]))
    setEditId(null)
    setErr(null)
    setDraft(blankDraft(today))
  }

  const remove = (id: string) => {
    setItems((is) => is.filter((x) => x.id !== id))
    if (editId === id) cancelEdit()
  }

  const exportCsv = () => {
    // BOM so Excel reads UTF-8 names correctly.
    const blob = new Blob(['\uFEFF' + toCsv(items, today)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'home-inventory.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  // Results go to history only when they change. Refs keep onOutput out of the deps.
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  const inKey = JSON.stringify(items)
  const outKey = JSON.stringify({ count: items.length, totalValue: Math.round(total * 100) / 100 })
  useEffect(() => {
    if (items.length > 0) emit.current(JSON.parse(inKey), JSON.parse(outKey))
  }, [inKey, outKey, items.length])

  return (
    <Scroll>
      <Column width="md">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-semibold">Home Inventory, Serials &amp; Warranty Tracker</h1>
            <p className="mt-1 text-sm text-d-muted">Track home assets, serials, insurance totals &amp; warranty expiries with CSV export.</p>
          </div>
          <Btn size="sm" className="print:hidden" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" aria-hidden /> Print</Btn>
        </header>

        <Page className="grid grid-cols-2 gap-4 print:hidden">
          <Stat label="Total value" value={total.toFixed(2)} note={`${items.length} of ${MAX_ITEMS} items`} />
          <Stat label="Warranties" value={statuses.filter((s) => s === 'expiring').length} note={`${statuses.filter((s) => s === 'expired').length} expired, ${statuses.filter((s) => s === 'expiring').length} expiring soon`} />
        </Page>

        <Section title={editId ? 'Edit item' : 'Add item'} className="print:hidden">
          <form onSubmit={save}>
            <Page className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Name" id="inv-name">
                <TextInput id="inv-name" required value={draft.name} onChange={setField('name')} />
              </Field>
              <Field label="Room" id="inv-room">
                <TextInput id="inv-room" list="inv-rooms" value={draft.room} onChange={setField('room')} />
                <datalist id="inv-rooms">{rooms.map((r) => <option key={r} value={r} />)}</datalist>
              </Field>
              <Field label="Category" id="inv-cat">
                <TextInput id="inv-cat" value={draft.category} onChange={setField('category')} />
              </Field>
              <Field label="Serial number" id="inv-serial">
                <TextInput id="inv-serial" mono value={draft.serial} onChange={setField('serial')} />
              </Field>
              <Field label="Value" id="inv-value">
                <TextInput id="inv-value" inputMode="decimal" value={draft.value} onChange={setField('value')} />
              </Field>
              <Field label="Purchase date" id="inv-date">
                <TextInput id="inv-date" type="date" value={draft.purchased} onChange={setField('purchased')} />
              </Field>
              <Field label="Warranty (months)" id="inv-warranty" hint="0 or blank for none">
                <TextInput id="inv-warranty" inputMode="numeric" value={draft.warrantyMonths} onChange={setField('warrantyMonths')} />
              </Field>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <Btn type="submit" variant="primary" size="lg" disabled={!editId && full}>{editId ? 'Save changes' : 'Add item'}</Btn>
                {editId && <Btn size="lg" variant="quiet" onClick={cancelEdit}>Cancel edit</Btn>}
              </div>
              {err && <Notice tone="error" className="sm:col-span-2">{err}</Notice>}
              {!editId && full && <Notice className="sm:col-span-2">The list is full at {MAX_ITEMS} items.</Notice>}
            </Page>
          </form>
        </Section>

        <Section
          title="Items"
          className="print:block"
          actions={
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <Select aria-label="Filter by room" value={activeRoom} onChange={(e) => setRoomPick(e.target.value)} className="h-8 w-auto py-1 text-xs">
                <option value={ALL}>All rooms</option>
                {rooms.map((r) => <option key={r} value={r}>{r}</option>)}
              </Select>
              <Btn size="sm" disabled={items.length === 0} onClick={exportCsv}><Download className="h-3.5 w-3.5" aria-hidden /> CSV</Btn>
            </div>
          }
        >
          {items.length === 0 && <Notice>No items yet. Add one above; it stays in this browser.</Notice>}
          {items.length > 0 && shown.length === 0 && <Notice>No items in this room.</Notice>}
          <ul className="flex flex-col gap-3">
            {shown.map((i) => {
              const { status, end } = warrantyStatus(i, today)
              const badge = BADGE[status]
              return (
                <li key={i.id}>
                  <Page className="flex flex-col gap-2 p-4">
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <h3 className="break-words font-display text-base font-semibold">{i.name}</h3>
                        <p className="text-xs text-d-muted">{[i.room, i.category].filter(Boolean).join(' · ') || 'No room or category'}</p>
                      </div>
                      <IconBtn label={`Edit ${i.name}`} className="h-11 w-11" onClick={() => startEdit(i)}><Pencil className="h-4 w-4" aria-hidden /></IconBtn>
                      <IconBtn label={`Delete ${i.name}`} className="h-11 w-11" onClick={() => remove(i.id)}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                    </div>
                    <dl>
                      <Row label="Value" value={i.value.toFixed(2)} />
                      <Row label="Serial" value={i.serial} mono copy={!!i.serial} />
                      <Row label="Purchased" value={i.purchased} />
                      <div className="flex items-center gap-3 border-b border-d-border/70 py-2 last:border-b-0">
                        <dt className="w-32 shrink-0 text-sm text-d-muted">Warranty</dt>
                        <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm">
                          <span className={`rounded-d px-2 py-0.5 text-xs font-medium ${badge.cls}`}>{badge.text}</span>
                          {end && <span className="text-d-muted">ends {isoDate(end)}</span>}
                        </dd>
                      </div>
                    </dl>
                  </Page>
                </li>
              )
            })}
          </ul>
        </Section>

        <Notice className="print:hidden">
          Rough guide for insurance records. Verify values and warranty terms against your receipts and the manufacturer.
        </Notice>
      </Column>
    </Scroll>
  )
}
