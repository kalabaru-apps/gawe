'use client'

/** i18n key editor: edit JSON locale files side by side, see missing and empty keys, check ICU MessageFormat syntax, preview a message and export each locale. Nothing is uploaded. */
import { useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Scroll, Column, Field, TextArea, TextInput, Btn, IconBtn, CopyBtn, Notice, Section, Empty } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { parseIcu, formatIcu, flatten, unflatten, compareLocales } from '@/lib/dev/icu'

interface Loc { id: string; name: string; text: string }

const newId = () => Math.random().toString(36).slice(2)

const DEFAULT_LOCALES: Loc[] = [
  { id: 'en', name: 'en', text: '{\n  "greeting": "Hello, {name}",\n  "inbox": "You have {count, plural, =0 {no messages} one {# message} other {# messages}}",\n  "save": "Save",\n  "cancel": ""\n}' },
  { id: 'id', name: 'id', text: '{\n  "greeting": "Halo, {name}",\n  "inbox": "Anda punya {count, plural, =0 {tidak ada pesan} other {# pesan}}"\n}' },
]

const SAMPLE_VALUES = '{\n  "count": 2,\n  "name": "Ana"\n}'

export default function I18nKeys() {
  const tx = useInlineText()
  const [locales, setLocales] = useState<Loc[]>(DEFAULT_LOCALES)
  const [previewKey, setPreviewKey] = useState('inbox')
  const [sample, setSample] = useState(SAMPLE_VALUES)

  const parsed = useMemo(() => locales.map((l) => {
    try {
      const v = JSON.parse(l.text) as unknown
      if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error(tx('The file must be a JSON object.', 'File harus berupa objek JSON.'))
      return { ...l, flat: flatten(v), error: '' }
    } catch (e) {
      return { ...l, flat: null as Record<string, string> | null, error: (e as Error).message }
    }
  }), [locales, tx])

  const valid = useMemo(() => parsed.flatMap((p) => (p.flat ? [{ ...p, flat: p.flat }] : [])), [parsed])
  const cmp = useMemo(() => compareLocales(valid.map((p) => ({ name: p.name, flat: p.flat }))), [valid])

  const icuIssues = useMemo(() => valid.flatMap((p) =>
    Object.entries(p.flat).flatMap(([key, value]) => {
      const r = parseIcu(value)
      return r.ok ? [] : [{ locale: p.name, key, message: r.errors[0].message }]
    })), [valid])

  const sampleResult = useMemo(() => {
    try {
      const v = JSON.parse(sample) as unknown
      if (!v || typeof v !== 'object' || Array.isArray(v)) return { values: null, error: tx('Sample values must be a JSON object.', 'Nilai contoh harus berupa objek JSON.') }
      return { values: v as Record<string, string | number>, error: '' }
    } catch (e) {
      return { values: null, error: (e as Error).message }
    }
  }, [sample, tx])

  const previews = useMemo(() => valid.map((p) => {
    const raw = p.flat[previewKey]
    if (raw === undefined) return { locale: p.name, text: '', note: tx('Key missing in this locale', 'Key tidak ada di locale ini') }
    const r = parseIcu(raw)
    if (!r.ok) return { locale: p.name, text: '', note: r.errors[0].message }
    if (!sampleResult.values) return { locale: p.name, text: raw, note: '' }
    try {
      return { locale: p.name, text: formatIcu(r.ast, sampleResult.values, p.name), note: '' }
    } catch {
      return { locale: p.name, text: formatIcu(r.ast, sampleResult.values, 'en'), note: tx('Locale tag not recognised, used English rules', 'Kode locale tidak dikenali, memakai aturan bahasa Inggris') }
    }
  }), [valid, previewKey, sampleResult, tx])

  const update = (id: string, patch: Partial<Loc>) => setLocales((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)))

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-d-muted">
            {tx('Compare JSON locale files, find missing and empty keys, check ICU MessageFormat plurals and selects, then export each locale.', 'Bandingkan file locale JSON, temukan key yang hilang dan kosong, periksa plural dan select ICU MessageFormat, lalu ekspor tiap locale.')}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Nested JSON is flattened to dotted keys (for example common.save). Nothing is uploaded.', 'JSON bersarang diratakan menjadi key bertitik (misalnya common.save). Tidak ada yang diunggah.')}
          </p>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-4">
            {locales.map((l) => {
              const p = parsed.find((x) => x.id === l.id)
              return (
                <Section
                  key={l.id}
                  title={l.name || tx('Locale', 'Locale')}
                  actions={locales.length > 2 ? (
                    <IconBtn label={tx('Remove locale', 'Hapus locale')} onClick={() => setLocales((ls) => ls.filter((x) => x.id !== l.id))}>
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </IconBtn>
                  ) : undefined}
                >
                  <Field id={`loc-name-${l.id}`} label={tx('Locale code', 'Kode locale')}>
                    <TextInput id={`loc-name-${l.id}`} mono value={l.name} onChange={(e) => update(l.id, { name: e.target.value })} maxLength={20} />
                  </Field>
                  <Field id={`loc-text-${l.id}`} label={tx('JSON file', 'File JSON')} error={p?.error ? `${tx('Not valid JSON', 'Bukan JSON valid')}: ${p.error}` : undefined}>
                    <TextArea id={`loc-text-${l.id}`} mono rows={8} spellCheck={false} value={l.text} onChange={(e) => update(l.id, { text: e.target.value })} />
                  </Field>
                </Section>
              )
            })}
            <Btn size="md" className="self-start" disabled={locales.length >= 8} onClick={() => setLocales((ls) => [...ls, { id: newId(), name: '', text: '{}' }])}>
              <Plus className="h-4 w-4" aria-hidden />
              {tx('Add locale', 'Tambah locale')}
            </Btn>
          </div>

          <div className="mt-6 flex flex-col gap-6 lg:mt-0">
            {valid.length < 1 && <Empty title={tx('No valid locale files', 'Tidak ada file locale yang valid')}>{tx('Fix the JSON errors to see the comparison.', 'Perbaiki galat JSON untuk melihat perbandingan.')}</Empty>}

            {valid.length > 0 && (
              <Section title={tx('Missing and empty keys', 'Key yang hilang dan kosong')}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="text-xs text-d-muted">
                      <tr>
                        <th className="py-1 pr-2 font-medium">{tx('Key', 'Key')}</th>
                        {valid.map((p) => <th key={p.id} className="py-1 pr-2 font-mono font-medium">{p.name}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {cmp.keys.map((k) => (
                        <tr key={k} className="border-t border-d-border/70">
                          <td className="py-1 pr-2 break-all font-mono text-xs">{k}</td>
                          {valid.map((p) => {
                            const rep = cmp.report.find((r) => r.name === p.name)!
                            const state = rep.missing.includes(k) ? tx('missing', 'hilang') : rep.empty.includes(k) ? tx('empty', 'kosong') : tx('ok', 'ok')
                            return <td key={p.id} className={`py-1 pr-2 text-xs ${state === 'ok' ? 'text-d-muted' : 'font-semibold text-red-700 dark:text-red-300'}`}>{state}</td>
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-d-muted">{cmp.keys.length} {tx('keys in total', 'key seluruhnya')}</p>
              </Section>
            )}

            <Section title={tx('ICU MessageFormat check', 'Pemeriksaan ICU MessageFormat')}>
              {icuIssues.length === 0 ? (
                <Notice tone="ok">{tx('All messages parse as ICU MessageFormat.', 'Semua pesan valid sebagai ICU MessageFormat.')}</Notice>
              ) : (
                <ul className="flex flex-col gap-2">
                  {icuIssues.map((i) => (
                    <li key={`${i.locale}-${i.key}`}><Notice tone="error"><span className="font-mono text-xs">{i.locale} · {i.key}</span>: {i.message}</Notice></li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title={tx('Preview a message', 'Pratinjau pesan')}>
              <Field id="ik-key" label={tx('Key', 'Key')}>
                <select id="ik-key" value={previewKey} onChange={(e) => setPreviewKey(e.target.value)} className="w-full rounded-d border border-d-border bg-d-raised px-3 py-2 font-mono text-sm">
                  {cmp.keys.map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
              </Field>
              <Field id="ik-sample" label={tx('Sample values (JSON)', 'Nilai contoh (JSON)')} error={sampleResult.error ? `${tx('Not valid JSON', 'Bukan JSON valid')}: ${sampleResult.error}` : undefined}>
                <TextArea id="ik-sample" mono rows={4} spellCheck={false} value={sample} onChange={(e) => setSample(e.target.value)} />
              </Field>
              <div className="flex flex-col gap-2">
                {previews.map((p) => (
                  <div key={p.locale} className="rounded-d border border-d-border bg-d-raised p-3">
                    <p className="font-mono text-xs text-d-muted">{p.locale}</p>
                    {p.note && <p className="text-xs text-red-700 dark:text-red-300">{p.note}</p>}
                    {p.text && <p className="mt-1 break-words text-sm">{p.text}</p>}
                  </div>
                ))}
              </div>
            </Section>

            {valid.length > 0 && (
              <Section title={tx('Export', 'Ekspor')}>
                <div className="flex flex-col gap-2">
                  {valid.map((p) => {
                    const json = JSON.stringify(unflatten(p.flat), null, 2)
                    return (
                      <div key={p.id} className="flex flex-wrap items-center gap-2">
                        <span className="min-w-16 font-mono text-sm">{p.name}.json</span>
                        <CopyBtn value={json} label={tx('Copy', 'Salin')} />
                        <Btn size="sm" onClick={() => downloadBlob(new Blob([json], { type: 'application/json' }), `${p.name || 'locale'}.json`)}>{tx('Download', 'Unduh')}</Btn>
                      </div>
                    )
                  })}
                </div>
              </Section>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
