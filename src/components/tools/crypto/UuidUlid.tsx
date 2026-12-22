'use client'

/** UUID / ULID — pick a type, set a count, copy. Validate any UUID in the same card. */
import { useEffect, useMemo, useState } from 'react'
import { v1, v4, v5, validate, version } from 'uuid'
import { ulid } from 'ulid'
import { RefreshCw } from 'lucide-react'
import type { ToolProps } from '@/types'
import { analytics } from '@/lib/analytics'
import { Scroll, Column, Page, Field, TextInput, Seg, Btn, CopyBtn, Notice } from '@/components/domain'

type Kind = 'v1' | 'v4' | 'v5' | 'ulid'
const NS = { dns: '6ba7b810-9dad-11d1-80b4-00c04fd430c8', url: '6ba7b811-9dad-11d1-80b4-00c04fd430c8' } as const

function make(kind: Kind, name: string, ns: keyof typeof NS): string {
  switch (kind) {
    case 'v1': return v1()
    case 'v4': return v4()
    case 'v5': return v5(name, NS[ns])
    case 'ulid': return ulid()
  }
}

export default function UuidUlid({ onOutput, initialState }: ToolProps) {
  const [kind, setKind] = useState<Kind>((initialState?.uuidVersion as Kind) ?? 'v4')
  const [count, setCount] = useState(5)
  const [name, setName] = useState('example.com')
  const [ns, setNs] = useState<keyof typeof NS>('dns')
  const [seed, setSeed] = useState(0) // bump to regenerate random kinds
  const [check, setCheck] = useState('')

  const { ids, error } = useMemo(() => {
    try {
      if (kind === 'v5' && !name.trim()) return { ids: [] as string[], error: 'Enter a name to hash for UUID v5.' }
      return { ids: Array.from({ length: count }, () => make(kind, name, ns)), error: '' }
    } catch (e) {
      return { ids: [] as string[], error: e instanceof Error ? e.message : 'Generation failed' }
    }
  // seed is the regenerate trigger; random kinds must re-run even though it is not read
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, count, name, ns, seed])

  useEffect(() => {
    if (ids.length) onOutput({ type: kind, count }, { first: ids[0] })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids])

  const checkValid = check.trim() ? (validate(check.trim()) ? `Valid UUID v${version(check.trim())}` : null) : undefined

  return (
    <Scroll>
      <Column width="md">
        <Seg
          label="Type"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'v1', label: 'UUID v1' },
            { value: 'v4', label: 'UUID v4' },
            { value: 'v5', label: 'UUID v5' },
            { value: 'ulid', label: 'ULID' },
          ]}
          className="self-start"
        />

        <Page className="flex flex-col gap-4 p-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
            {kind === 'v5' ? (
              <div className="grid grid-cols-[1fr_auto] gap-3">
                <Field id="uuid-name" label="Name">
                  <TextInput id="uuid-name" mono value={name} onChange={(e) => setName(e.target.value)} placeholder="example.com" />
                </Field>
                <Field id="uuid-ns" label="Namespace">
                  <Seg label="Namespace" value={ns} onChange={setNs} options={[{ value: 'dns', label: 'DNS' }, { value: 'url', label: 'URL' }]} />
                </Field>
              </div>
            ) : (
              <p className="self-end text-xs text-d-muted">{kind === 'v1' ? 'Time-based, includes a timestamp.' : kind === 'v4' ? 'Random.' : kind === 'ulid' ? 'Random and sortable by time.' : ''}</p>
            )}
            <Field id="uuid-count" label="Count (1–50)">
              <TextInput id="uuid-count" type="number" min={1} max={50} value={count} onChange={(e) => setCount(Math.min(50, Math.max(1, Number(e.target.value) || 1)))} className="w-full sm:w-24" />
            </Field>
          </div>
          {kind !== 'v5' && (
            <Btn variant="primary" onClick={() => { analytics.buttonClick('uuid-ulid', 'regenerate'); setSeed((s) => s + 1) }} className="w-full">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Generate new
            </Btn>
          )}
        </Page>

        {error && <Notice tone="error">{error}</Notice>}

        {ids.length > 0 && (
          <Page className="flex flex-col p-0">
            <div className="flex items-center justify-between border-b border-d-border/70 px-4 py-2">
              <span className="text-xs text-d-muted">{ids.length} generated</span>
              <CopyBtn value={ids.join('\n')} label="Copy all" />
            </div>
            <ol className="divide-y divide-d-border/70">
              {ids.map((id, i) => (
                <li key={`${i}-${id}`} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="w-6 shrink-0 text-right font-mono text-xs text-d-muted">{i + 1}</span>
                  <output className="min-w-0 flex-1 break-all font-mono text-sm">{id}</output>
                  <CopyBtn value={id} size="sm" />
                </li>
              ))}
            </ol>
          </Page>
        )}

        <Page className="flex flex-col gap-3 p-4">
          <Field id="uuid-check" label="Check a UUID" error={checkValid === null ? 'Not a valid UUID' : undefined}>
            <TextInput id="uuid-check" mono value={check} onChange={(e) => setCheck(e.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" spellCheck={false} />
          </Field>
          {checkValid && <Notice tone="ok">{checkValid}</Notice>}
        </Page>
      </Column>
    </Scroll>
  )
}
