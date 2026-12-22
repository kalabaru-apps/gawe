'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Field, TextInput, TextArea, Seg, Btn, Notice, Empty } from '@/components/domain'

const MOODS = ['Terrible', 'Bad', 'Okay', 'Good', 'Great'] as const
type Entry = { id: number; date: string; mood: number; tags: string[]; body: string }

function localToday() {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function parseTags(s: string) {
  return s.split(',').map((t) => t.trim()).filter(Boolean)
}

/** Markdown: one "## YYYY-MM-DD - Mood" heading per entry, tags on a line. Newest first. */
export function journalMarkdown(entries: Entry[]) {
  return [...entries]
    .sort((a, b) => (a.date === b.date ? b.id - a.id : a.date < b.date ? 1 : -1))
    .map((e) => {
      const tags = e.tags.length ? `\n\nTags: ${e.tags.join(', ')}` : ''
      return `## ${e.date} - ${MOODS[e.mood]}${tags}\n\n${e.body.trim()}\n`
    })
    .join('\n')
}

export default function DailyJournal({ onOutput, initialState }: ToolProps) {
  const [entries, setEntries] = useState<Entry[]>(() => (initialState?.entries as Entry[] | undefined) ?? [])
  const [editId, setEditId] = useState<number | null>(null)
  const [date, setDate] = useState(localToday)
  const [mood, setMood] = useState(2)
  const [tags, setTags] = useState('')
  const [body, setBody] = useState('')
  const [error, setError] = useState('')
  const [armed, setArmed] = useState<number | null>(null)

  useEffect(() => {
    onOutput(
      { entries, entryCount: entries.length },
      { entries: entries.length, moodCounts: MOODS.map((m, i) => entries.filter((e) => e.mood === i).length) },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries])

  const sorted = useMemo(() => [...entries].sort((a, b) => (a.date === b.date ? b.id - a.id : a.date < b.date ? 1 : -1)), [entries])

  function reset() {
    setEditId(null); setDate(localToday()); setMood(2); setTags(''); setBody(''); setError('')
  }

  function save(e: React.FormEvent) {
    e.preventDefault()
    if (!date) return setError('Pick a date.')
    if (!body.trim()) return setError('Write a few words in the entry before saving.')
    const next = { date, mood, tags: parseTags(tags), body }
    if (editId === null) setEntries((xs) => [...xs, { id: Date.now(), ...next }])
    else setEntries((xs) => xs.map((x) => (x.id === editId ? { ...x, ...next } : x)))
    reset()
  }

  function edit(en: Entry) {
    setEditId(en.id); setDate(en.date); setMood(en.mood); setTags(en.tags.join(', ')); setBody(en.body); setError('')
  }

  function remove(id: number) {
    if (armed !== id) return setArmed(id)
    setEntries((xs) => xs.filter((x) => x.id !== id))
    setArmed(null)
    if (editId === id) reset()
  }

  function exportMd() {
    const url = URL.createObjectURL(new Blob([journalMarkdown(entries)], { type: 'text/markdown' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'journal.md'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <Scroll>
      <Column width="md">
        <Section title={editId === null ? 'New entry' : 'Edit entry'}>
          <form onSubmit={save} className="flex flex-col gap-4">
            <Field id="j-date" label="Date">
              <TextInput id="j-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="min-h-11" />
            </Field>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Mood</span>
              <Seg label="Mood" value={String(mood)} onChange={(v) => setMood(Number(v))} options={MOODS.map((m, i) => ({ value: String(i), label: m }))} />
            </div>
            <Field id="j-tags" label="Tags" hint="Separate with commas, e.g. work, sleep">
              <TextInput id="j-tags" value={tags} onChange={(e) => setTags(e.target.value)} className="min-h-11" />
            </Field>
            <Field id="j-body" label="Entry">
              <TextArea id="j-body" rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder="How was your day?" />
            </Field>
            {error && <Notice tone="error">{error}</Notice>}
            <div className="flex flex-wrap gap-2">
              <Btn type="submit" variant="primary" size="lg">{editId === null ? 'Add entry' : 'Save changes'}</Btn>
              {editId !== null && <Btn variant="quiet" size="lg" onClick={reset}>Cancel</Btn>}
            </div>
          </form>
        </Section>

        <Section title={`Entries (${entries.length})`} actions={
          entries.length > 0 && <Btn size="sm" onClick={exportMd}>Export Markdown</Btn>
        }>
          {entries.length === 0 && <Empty title="No entries yet">Write your first entry above. Entries stay in this tab only.</Empty>}
          <ul className="flex flex-col gap-2">
            {sorted.map((en) => (
              <li key={en.id} className="rounded-d border border-d-border bg-d-raised p-3">
                <div className="flex items-start justify-between gap-2">
                  <button type="button" onClick={() => edit(en)} className="min-h-11 flex-1 cursor-pointer text-left">
                    <span className="block text-sm font-medium">{en.date} · {MOODS[en.mood]}</span>
                    {en.tags.length > 0 && <span className="block text-xs text-d-muted">{en.tags.join(', ')}</span>}
                    <span className="mt-1 block text-sm text-d-muted">{en.body.slice(0, 120)}{en.body.length > 120 ? '…' : ''}</span>
                  </button>
                  <Btn variant={armed === en.id ? 'danger' : 'quiet'} size="sm" onClick={() => remove(en.id)} onBlur={() => armed === en.id && setArmed(null)}>
                    {armed === en.id ? 'Confirm delete' : 'Delete'}
                  </Btn>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      </Column>
    </Scroll>
  )
}
