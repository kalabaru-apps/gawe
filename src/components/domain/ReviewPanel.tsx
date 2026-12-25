'use client'

import { useState, useSyncExternalStore } from 'react'
import { Btn, Notice, Seg, Section, TextArea } from '@/components/domain/kit'
import { downloadBlob } from '@/lib/image/util'
import type { DataSource } from '@/lib/data'

export interface ReviewItem { id: string; label: string; text: string }
type Verdict = 'pending' | 'approved' | 'change'
interface Entry { verdict: Verdict; comment: string }

/**
 * Reviewer mode for legal wording. Shown only with ?review=1 in the address.
 * Everything stays in the page; export gives a JSON record the developer can use to mark the template reviewed.
 */
export function ReviewPanel({ templateId, sources, items }: { templateId: string; sources: DataSource[]; items: ReviewItem[] }) {
  const [reviewer, setReviewer] = useState('')
  const [entries, setEntries] = useState<Record<string, Entry>>({})

  const active = useSyncExternalStore(() => () => {}, () => new URLSearchParams(window.location.search).get('review') === '1', () => false)

  if (!active) return null

  const set = (id: string, patch: Partial<Entry>) =>
    setEntries((prev) => {
      const base: Entry = prev[id] ?? { verdict: 'pending', comment: '' }
      return { ...prev, [id]: { ...base, ...patch } }
    })
  const counts = items.reduce(
    (acc, it) => { const v = entries[it.id]?.verdict ?? 'pending'; acc[v] += 1; return acc },
    { pending: 0, approved: 0, change: 0 } as Record<Verdict, number>,
  )

  const exportJson = () => {
    const record = {
      template: templateId,
      reviewer: reviewer.trim() || 'unnamed',
      exportedAt: new Date().toISOString(),
      sources,
      items: items.map((it) => ({ id: it.id, text: it.text, verdict: entries[it.id]?.verdict ?? 'pending', comment: entries[it.id]?.comment ?? '' })),
      summary: counts,
    }
    downloadBlob(new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' }), `review-${templateId}.json`)
  }

  return (
    <Section title="Reviewer mode (local only)">
      <Notice tone="info">
        Mark each part Approved or Needs change, add a comment, then export the review. Nothing is sent anywhere. The developer uses the file to mark this template reviewed.
      </Notice>
      <label className="flex flex-col gap-1 text-sm">
        Reviewer name
        <input value={reviewer} onChange={(e) => setReviewer(e.target.value)} className="h-10 rounded-md border border-border bg-background px-3" />
      </label>
      <ol className="space-y-3">
        {items.map((it) => {
          const e = entries[it.id]
          return (
            <li key={it.id} className="space-y-2 rounded-lg border border-border p-3">
              <p className="text-xs font-semibold">{it.label}</p>
              <p className="whitespace-pre-line text-sm">{it.text}</p>
              <Seg
                label={`Verdict for ${it.label}`}
                value={e?.verdict ?? 'pending'}
                onChange={(v) => set(it.id, { verdict: v })}
                options={[{ value: 'pending', label: 'Pending' }, { value: 'approved', label: 'Approved' }, { value: 'change', label: 'Needs change' }]}
              />
              <TextArea rows={2} aria-label={`Comment for ${it.label}`} placeholder="Comment (optional)" value={e?.comment ?? ''} onChange={(ev) => set(it.id, { comment: ev.target.value })} />
            </li>
          )
        })}
      </ol>
      <p className="text-xs text-muted-foreground">
        Approved {counts.approved} · Needs change {counts.change} · Pending {counts.pending}
      </p>
      <Btn variant="primary" onClick={exportJson}>Export review (.json)</Btn>
    </Section>
  )
}
