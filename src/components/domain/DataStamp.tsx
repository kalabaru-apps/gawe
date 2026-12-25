'use client'

import type { DataFile } from '@/lib/data'
import { isPastValid } from '@/lib/data'
import { useInlineText } from '@/lib/i18n/inline'

/** Shows "Data as of ..., status" with the sources one click away. */
export function DataStamp({ data }: { data: DataFile<unknown> }) {
  const tx = useInlineText()
  const stale = data.status === 'stale' || isPastValid(data)
  const status = stale
    ? tx('Out of date: check the current regulation', 'Sudah usang: periksa aturan terbaru')
    : data.status === 'reviewed'
      ? tx('Reviewed', 'Sudah ditinjau')
      : tx('Draft, not yet reviewed', 'Draf, belum ditinjau')
  return (
    <details className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
      <summary className="cursor-pointer select-none">
        {tx('Data as of', 'Data per')} {data.asOf} · {status}
      </summary>
      <ul className="mt-2 list-disc space-y-1 pl-4">
        {data.sources.map((s) => (
          <li key={s.title}>
            {s.url ? <a className="underline" href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> : s.title}
            {s.note ? ` — ${s.note}` : ''}
          </li>
        ))}
      </ul>
    </details>
  )
}
