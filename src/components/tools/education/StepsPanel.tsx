'use client'

/** Collapsible "Show steps" panel shared by the education calculators. */
import { useState } from 'react'
import { Btn } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import type { Step } from '@/lib/education/steps-matrix'

export default function StepsPanel({ steps }: { steps: Step[] }) {
  const tx = useInlineText()
  const [open, setOpen] = useState(false)
  if (steps.length === 0) return null
  return (
    <div className="mt-4">
      <Btn variant="secondary" size="sm" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {open ? tx('Hide steps', 'Sembunyikan langkah') : tx('Show steps', 'Tampilkan langkah')}
      </Btn>
      {open && (
        <ol className="mt-3 space-y-3 rounded-d border border-d-border bg-d-surface p-4 text-sm">
          {steps.map((s, i) => (
            <li key={i}>
              <div className="text-d-muted">{i + 1}. {s.text}</div>
              {s.math && <pre className="mt-1 overflow-x-auto whitespace-pre font-mono text-d-ink">{s.math}</pre>}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
