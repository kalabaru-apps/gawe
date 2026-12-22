'use client'

import { useEffect, useState } from 'react'
import type { ToolProps } from '@/types'
import { Btn, Column, Empty, IconBtn, Notice, Scroll, Section, Stat, TextInput } from '@/components/domain'
import { addDays, currentStreak, heatmapDays, localDate, longestStreak, toggleDay, type HabitLog } from '@/lib/lifestyle/habits'
import { Check, Pencil, Plus, Trash2 } from 'lucide-react'

const card = 'flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4'

function readHabits(v: unknown): HabitLog {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
  const out: HabitLog = {}
  for (const [k, days] of Object.entries(v)) {
    if (Array.isArray(days)) out[k] = days.filter((d): d is string => typeof d === 'string')
  }
  return out
}

export default function HabitStreaks({ onOutput, initialState }: ToolProps) {
  const [habits, setHabits] = useState<HabitLog>(() => readHabits(initialState?.habits))
  const [newName, setNewName] = useState('')
  const [editing, setEditing] = useState<{ from: string; draft: string } | null>(null)
  const [error, setError] = useState('')
  const today = localDate()
  const window84 = heatmapDays(today, 12)
  const names = Object.keys(habits)
  const doneToday = names.filter((n) => habits[n].includes(today)).length

  useEffect(() => {
    onOutput({ habits }, { doneToday, total: names.length })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [habits])

  function addHabit(e: React.FormEvent) {
    e.preventDefault()
    const name = newName.trim()
    if (!name) return setError('Type a habit name first.')
    if (Object.hasOwn(habits, name)) return setError(`"${name}" already exists.`)
    setHabits((h) => ({ ...h, [name]: [] }))
    setNewName('')
    setError('')
  }

  function saveRename() {
    if (!editing) return
    const to = editing.draft.trim()
    if (!to) return setError('A habit needs a name.')
    if (to !== editing.from && Object.hasOwn(habits, to)) return setError(`"${to}" already exists.`)
    setHabits((h) => Object.fromEntries(Object.entries(h).map(([k, v]) => [k === editing.from ? to : k, v])))
    setEditing(null)
    setError('')
  }

  function remove(name: string) {
    setHabits((h) => Object.fromEntries(Object.entries(h).filter(([k]) => k !== name)))
  }

  return (
    <Scroll>
      <Column width="md">
        <Section title="Add a habit">
          <form onSubmit={addHabit} className="flex gap-2">
            <TextInput aria-label="New habit name" placeholder="e.g. Read 20 pages" value={newName} onChange={(e) => setNewName(e.target.value)} />
            <Btn variant="primary" size="md" type="submit" className="min-h-11 shrink-0"><Plus className="h-4 w-4" aria-hidden />Add</Btn>
          </form>
          {error && <Notice tone="error">{error}</Notice>}
        </Section>

        {names.length === 0 ? (
          <Empty title="No habits yet">Add one above. Tick it off each day to start a streak.</Empty>
        ) : (
          <Section title={`Today, ${today}`} actions={<span className="text-xs text-d-muted">{doneToday} of {names.length} done</span>}>
            {names.map((name) => {
              const days = habits[name]
              const done = days.includes(today)
              const streak = currentStreak(days, today)
              const best = longestStreak(days)
              const isEditing = editing?.from === name
              return (
                <div key={name} className={card}>
                  <div className="flex items-center gap-2">
                    {isEditing ? (
                      <form onSubmit={(e) => { e.preventDefault(); saveRename() }} className="flex min-w-0 flex-1 gap-2">
                        <TextInput aria-label={`New name for ${name}`} value={editing.draft} onChange={(e) => setEditing({ from: name, draft: e.target.value })} autoFocus />
                        <Btn size="sm" type="submit" variant="primary">Save</Btn>
                        <Btn size="sm" variant="quiet" onClick={() => { setEditing(null); setError('') }}>Cancel</Btn>
                      </form>
                    ) : (
                      <>
                        <h3 className="min-w-0 flex-1 truncate font-display text-base font-semibold">{name}</h3>
                        <IconBtn label={`Rename ${name}`} onClick={() => { setEditing({ from: name, draft: name }); setError('') }}>
                          <Pencil className="h-4 w-4" aria-hidden />
                        </IconBtn>
                        <IconBtn label={`Remove ${name}`} onClick={() => remove(name)}>
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </IconBtn>
                      </>
                    )}
                  </div>

                  <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-d border border-d-border px-3 hover:bg-d-border/30">
                    <input
                      type="checkbox"
                      checked={done}
                      onChange={() => setHabits((h) => ({ ...h, [name]: toggleDay(h[name], today) }))}
                      className="h-6 w-6 accent-d-accent"
                    />
                    <span className="text-sm font-medium">{done ? 'Done today' : 'Not done yet'}</span>
                    {done && <Check className="ml-auto h-4 w-4 text-d-accent" aria-hidden />}
                  </label>

                  <div className="grid grid-cols-2 gap-4">
                    <Stat label="Current streak" value={`${streak} d`} note={streak === 0 ? 'Start today' : 'Days in a row'} />
                    <Stat label="Longest streak" value={`${best} d`} />
                  </div>

                  <div>
                    <p className="mb-1.5 text-xs text-d-muted">Last 12 weeks</p>
                    <div className="grid grid-flow-col grid-rows-7 gap-1 overflow-x-auto" role="group" aria-label={`Last 12 weeks for ${name}`}>
                      {window84.map((day) => {
                        const on = days.includes(day)
                        return (
                          <div
                            key={day}
                            role="img"
                            aria-label={`${day}: ${on ? 'done' : 'not done'}`}
                            title={day}
                            className={`h-3.5 w-3.5 rounded-sm ${on ? 'bg-d-accent' : 'bg-d-border/60'} ${day === today ? 'ring-1 ring-d-ink' : ''}`}
                          />
                        )
                      })}
                    </div>
                  </div>
                  <p className="text-xs text-d-muted">Window starts {addDays(today, -83)}.</p>
                </div>
              )
            })}
          </Section>
        )}
      </Column>
    </Scroll>
  )
}
