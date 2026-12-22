'use client'

/** Random Picker — Paper domain (category = office). Draws with crypto.getRandomValues, no server. */
import { useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useTranslation } from '@/lib/i18n'
import { Scroll, Column, Page, Field, TextArea, TextInput, Btn, Section, Notice } from '@/components/domain'

function pickRandom<T>(items: T[], count: number): T[] {
  const pool = [...items]
  const picked: T[] = []
  const rand = new Uint32Array(1)
  // Partial Fisher–Yates: each step picks one remaining item uniformly.
  for (let i = 0; i < count && pool.length > 0; i++) {
    crypto.getRandomValues(rand)
    const j = rand[0] % pool.length
    picked.push(pool[j])
    pool[j] = pool[pool.length - 1]
    pool.pop()
  }
  return picked
}

export default function RandomPicker({ onOutput, initialState }: ToolProps) {
  const { t } = useTranslation()
  const [text, setText] = useState((initialState?.text as string) ?? 'Ani\nBudi\nCitra\nDewi')
  const [count, setCount] = useState((initialState?.count as string) ?? '1')
  const [picked, setPicked] = useState<string[]>([])

  const items = useMemo(() => text.split('\n').map((s) => s.trim()).filter(Boolean), [text])
  const n = Math.max(1, Math.floor(Number(count) || 1))

  const pick = () => {
    const result = pickRandom(items, n)
    setPicked(result)
    onOutput({ text: text.slice(0, 100), count }, { picked: result.join(', ') })
  }

  return (
    <Scroll>
      <Column width="md">
        <header>
          <h1 className="font-serif text-3xl font-semibold">{t('office.random_picker', 'Random Picker')}</h1>
          <p className="mt-1 text-sm text-d-muted">{t('office.random_picker_desc', 'Paste one option per line and draw one or more at random. Nothing leaves your device.')}</p>
        </header>

        <Page>
          <div className="flex flex-col gap-4">
            <Field id="rp-items" label={t('office.random_items', 'Options (one per line)')}>
              <TextArea id="rp-items" className="min-h-[10rem]" value={text} onChange={(e) => { setText(e.target.value); setPicked([]) }} spellCheck={false} />
            </Field>
            <div className="flex flex-wrap items-end gap-3">
              <Field id="rp-count" label={t('office.random_count', 'How many')} className="w-32">
                <TextInput id="rp-count" type="number" min={1} max={Math.max(1, items.length)} value={count} onChange={(e) => setCount(e.target.value)} />
              </Field>
              <Btn variant="primary" onClick={pick} disabled={items.length === 0}>
                {t('office.random_pick', 'Pick')}
              </Btn>
            </div>
          </div>
        </Page>

        {items.length === 0 ? (
          <Notice tone="info">{t('office.random_empty', 'Add at least one option to draw from.')}</Notice>
        ) : picked.length > 0 ? (
          <Page>
            <Section title={t('office.random_result', 'Picked')}>
              <ul className="flex flex-col gap-2">
                {picked.map((p, i) => (
                  <li key={`${p}-${i}`} className="rounded-d border border-d-border bg-d-surface px-4 py-2 font-serif text-lg">
                    {p}
                  </li>
                ))}
              </ul>
            </Section>
          </Page>
        ) : null}
      </Column>
    </Scroll>
  )
}
