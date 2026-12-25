'use client'

/** Count one caption against each platform's limit, hashtag cap and preview cut-off. Limits are draft figures. */
import { useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { DataStamp } from '@/components/domain/DataStamp'
import { Scroll, Column, Field, TextArea, Btn, Notice, Section } from '@/components/domain/kit'
import { PLATFORM_KEYS, analyzeCaption } from '@/lib/marketing/captions'
import type { PlatformKey } from '@/lib/marketing/captions'
import { data } from '@/data/social-limits'

const EXAMPLES: { en: string; id: string }[] = [
  { en: 'New blend this week. Free sample at the counter! #coffee #jakarta #localbrand', id: 'Blend baru minggu ini. Gratis sampel di kasir! #kopi #jakarta #brandlokal' },
  { en: 'Our year in numbers: 3 new branches, 12 new partners, and a thank you to every customer who came back.', id: 'Angka kami tahun ini: 3 cabang baru, 12 mitra baru, dan terima kasih untuk setiap pelanggan yang kembali.' },
  { en: 'Long-form caption '.repeat(20), id: 'Caption panjang '.repeat(20) },
]

export default function CaptionLimits(_: ToolProps) {
  const tx = useInlineText()
  const k = tx('en', 'id') === 'id' ? 'id' : 'en'
  const [text, setText] = useState(EXAMPLES[0][k])
  const rows = useMemo(() => PLATFORM_KEYS.map((k) => ({ key: k, ...analyzeCaption(text, k) })), [text])
  const [focus, setFocus] = useState<PlatformKey>('instagram')
  const shown = rows.find((r) => r.key === focus) ?? rows[0]

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-lg font-semibold">{tx('Social caption counter and limits', 'Penghitung caption dan batas sosial')}</h1>
          <p className="text-sm text-d-muted">{tx('Counts characters and hashtags for each platform and shows where the feed cuts the caption off.', 'Menghitung karakter dan hashtag untuk tiap platform, dan menunjukkan di mana feed memotong caption.')}</p>
          <p className="text-sm text-d-muted">{tx('It does not post or check whether a platform still accepts your text. Cut-off points are approximate.', 'Tidak memposting dan tidak memastikan platform masih menerima teks Anda. Titik potong bersifat perkiraan.')}</p>
        </header>

        <DataStamp data={data} />

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-4">
            <Field label={tx('Caption', 'Caption')} id="cap-text" hint={tx('Emoji count as one character here.', 'Emoji dihitung satu karakter di sini.')}>
              <TextArea id="cap-text" rows={8} value={text} onChange={(e) => setText(e.target.value)} />
            </Field>
            <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Try an example', 'Coba contoh')}>
              {EXAMPLES.map((ex, i) => (
                <Btn key={i} size="sm" onClick={() => setText(ex[k])}>
                  {tx(`Example ${i + 1}`, `Contoh ${i + 1}`)}
                </Btn>
              ))}
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-4 lg:mt-0">
            <div role="radiogroup" aria-label={tx('Platform for preview', 'Platform untuk pratinjau')} className="flex flex-wrap gap-2">
              {rows.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  role="radio"
                  aria-checked={focus === r.key}
                  onClick={() => setFocus(r.key)}
                  className={`min-h-11 cursor-pointer rounded-d border px-3 text-sm sm:min-h-8 ${focus === r.key ? 'border-d-accent bg-d-accent text-d-accent-ink' : 'border-d-border text-d-muted hover:bg-d-border/40'}`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <ul className="flex flex-col divide-y divide-d-border rounded-d border border-d-border bg-d-raised">
              {rows.map((r) => (
                <li key={r.key} className="flex flex-col gap-1 p-3">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium">{r.label}</span>
                    <span className={`tabular-nums ${r.over ? 'text-red-700 dark:text-red-300' : 'text-d-muted'}`}>{r.chars} / {r.limit}</span>
                  </div>
                  <p className="text-xs text-d-muted">
                    {r.over
                      ? tx(`Over by ${-r.left}. Cut it down.`, `Lebih ${-r.left}. Kurangi.`)
                      : tx(`${r.left} left`, `Sisa ${r.left}`)}
                    {r.tagLimit != null && ` · ${tx('hashtags', 'hashtag')} ${r.tags} / ${r.tagLimit}`}
                    {r.tagOver && ` · ${tx('too many hashtags', 'terlalu banyak hashtag')}`}
                  </p>
                </li>
              ))}
            </ul>

            <Section title={`${tx('Feed preview', 'Pratinjau feed')}: ${shown.label}`}>
              <div className="rounded-d border border-d-border bg-d-surface p-3 text-sm break-words whitespace-pre-wrap">
                {shown.visible || <span className="text-d-muted">{tx('Empty caption', 'Caption kosong')}</span>}
                {shown.truncated && <span className="text-d-muted"> … {tx('more', 'selengkapnya')}</span>}
              </div>
              {shown.cut == null
                ? <Notice>{tx('No cut-off point is listed for this platform.', 'Tidak ada titik potong yang tercantum untuk platform ini.')}</Notice>
                : <p className="text-xs text-d-muted">{tx('Approximate cut-off', 'Titik potong perkiraan')}: {shown.cut} {tx('characters', 'karakter')}. {shown.note}</p>}
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
