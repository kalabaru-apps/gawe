'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowUp, ArrowDown, Trash2, Plus, Download, Upload, Shuffle } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { Scroll, Column, Field, TextInput, TextArea, Select, Btn, IconBtn, Chip, Notice, Section, Seg, CopyBtn } from '@/components/domain/kit'
import { charCount, checkTag, dedupe, format, intersect, isError, move, normalizeTag, parseSets, parseTags, sample, subtract, union, type CaseStyle, type Sep, type TagSet } from '@/lib/marketing/hashtags'

const KEY = 'gawe-hashtag-sets'
const SEED: TagSet[] = [{ id: 'h1', name: 'Coffee shop', tags: ['KopiLokal', 'CoffeeLovers', 'NgopiYuk', 'BaristaLife', 'SpecialtyCoffee'] }]
const PLATFORMS: [string, number][] = [['Instagram', 30], ['LinkedIn', 5], ['X', 5]]
let seq = 1
const nid = () => `h${Date.now().toString(36)}${seq++}`

function load(): TagSet[] {
  try {
    const raw = localStorage.getItem(KEY)
    const v = raw ? parseSets(raw) : null
    if (v && v.length) return v
  } catch { /* storage blocked: keep going without it */ }
  return SEED
}

export default function HashtagManager({ onOutput }: ToolProps) {
  const tx = useInlineText()
  const [sets, setSets] = useState<TagSet[]>(load)
  const [activeId, setActiveId] = useState(() => sets[0]?.id ?? '')
  const [text, setText] = useState('')
  const [style, setStyle] = useState<CaseStyle>('camel')
  const [sep, setSep] = useState<Sep>('space')
  const [limit, setLimit] = useState(30)
  const [other, setOther] = useState('')
  const [n, setN] = useState(5)
  const [picked, setPicked] = useState<string[]>([])
  const [msg, setMsg] = useState<{ tone: 'error' | 'ok'; t: string } | null>(null)

  const active = sets.find((s) => s.id === activeId) ?? sets[0]
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(sets)) } catch { /* ignore */ } }, [sets])
  useEffect(() => { onOutput({}, { sets: sets.length }) }, [sets.length, onOutput])

  const patch = (tags: string[]) => active && setSets((l) => l.map((s) => (s.id === active.id ? { ...s, tags } : s)))
  const tokens = useMemo(() => text.split(/[\s,]+/).filter(Boolean), [text])
  const checks = useMemo(() => tokens.map((t) => ({ t, p: checkTag(t.replace(/#/g, ''), active?.tags ?? []) })), [tokens, active])
  const out = active ? format(active.tags, sep) : ''
  const over = active ? active.tags.length - limit : 0
  const msgFor: Record<string, string> = {
    empty: tx('empty', 'kosong'), space: tx('has a space', 'ada spasi'), punct: tx('has punctuation', 'ada tanda baca'),
    digits: tx('only digits (works, but often looks like a number)', 'hanya angka (bisa dipakai, tapi mirip bilangan)'), long: tx('very long, hard to read', 'sangat panjang, sulit dibaca'), dup: tx('already in this set', 'sudah ada di set ini'),
  }

  const add = () => {
    const incoming = parseTags(text, style)
    if (!incoming.length || !active) return
    patch(union(active.tags, incoming))
    setText('')
  }
  const exportJson = () => downloadBlob(new Blob([JSON.stringify(sets, null, 2)], { type: 'application/json' }), 'hashtag-sets.json')
  const importJson = async (f: File | undefined) => {
    if (!f) return
    const v = parseSets(await f.text())
    if (!v || !v.length) { setMsg({ tone: 'error', t: tx('That file is not a hashtag set list.', 'File itu bukan daftar set hashtag.') }); return }
    setSets((l) => [...l, ...v.map((s) => ({ ...s, id: nid() }))])
    setMsg({ tone: 'ok', t: tx(`Imported ${v.length} sets.`, `${v.length} set diimpor.`) })
  }
  const otherSet = sets.find((s) => s.id === other)
  const combine = (op: 'union' | 'subtract' | 'intersect') => {
    if (!active || !otherSet) return
    const r = op === 'union' ? union(active.tags, otherSet.tags) : op === 'subtract' ? subtract(active.tags, otherSet.tags) : intersect(active.tags, otherSet.tags)
    const id = nid()
    setSets((l) => [...l, { id, name: `${active.name} ${op === 'union' ? '+' : op === 'subtract' ? '-' : '&'} ${otherSet.name}`, tags: r }])
    setActiveId(id)
  }

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Keep named hashtag sets, clean and validate tags, combine sets and copy them ready to post. ', 'Simpan set hashtag bernama, rapikan dan periksa tag, gabungkan set, lalu salin siap posting. ')}
          {tx('Sets are saved only in this browser. Platform limits are editable suggestions, not rules; platforms change them.', 'Set hanya tersimpan di peramban ini. Batas platform hanya saran yang bisa diubah, bukan aturan; platform bisa mengubahnya.')}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label={tx('Sets', 'Set')}>
          {sets.map((s) => <Chip key={s.id} on={s.id === active?.id} onClick={() => { setActiveId(s.id); setPicked([]) }}>{s.name || tx('Untitled', 'Tanpa nama')} ({s.tags.length})</Chip>)}
          <Btn size="sm" onClick={() => { const id = nid(); setSets((l) => [...l, { id, name: tx('New set', 'Set baru'), tags: [] }]); setActiveId(id) }}><Plus className="h-4 w-4" aria-hidden />{tx('New set', 'Set baru')}</Btn>
        </div>
        {active && (
          <div className="mt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
            <div>
              <div className="flex items-end gap-2">
                <Field id="hm-name" label={tx('Set name', 'Nama set')} className="flex-1"><TextInput id="hm-name" value={active.name} onChange={(e) => setSets((l) => l.map((s) => (s.id === active.id ? { ...s, name: e.target.value } : s)))} /></Field>
                <Btn variant="danger" disabled={sets.length < 2} onClick={() => { const rest = sets.filter((s) => s.id !== active.id); setSets(rest); setActiveId(rest[0].id) }}><Trash2 className="h-4 w-4" aria-hidden />{tx('Delete set', 'Hapus set')}</Btn>
              </div>
              <Field id="hm-add" label={tx('Add tags (paste many, separate by space or comma)', 'Tambah tag (tempel banyak, pisah spasi atau koma)')} className="mt-3">
                <TextArea id="hm-add" rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="#kopi, ngopi santai" />
              </Field>
              {checks.some((c) => c.p.length) && (
                <ul className="mt-1 text-xs text-d-muted" aria-live="polite">
                  {checks.filter((c) => c.p.length).map((c, i) => <li key={i} className={c.p.some(isError) ? 'text-red-700 dark:text-red-300' : ''}>#{c.t.replace(/^#+/, '')}: {c.p.map((p) => msgFor[p]).join(', ')}</li>)}
                </ul>
              )}
              <p className="mt-1 text-xs text-d-muted">{tx('Spaces and punctuation are removed when you add.', 'Spasi dan tanda baca dibuang saat menambahkan.')}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Seg<CaseStyle> label={tx('Case style', 'Gaya huruf')} value={style} onChange={setStyle} options={[{ value: 'keep', label: tx('Keep', 'Asli') }, { value: 'lower', label: 'lowercase' }, { value: 'camel', label: 'CamelCase' }]} />
                <Btn variant="primary" disabled={!tokens.length} onClick={add}><Plus className="h-4 w-4" aria-hidden />{tx('Add', 'Tambah')}</Btn>
                <Btn disabled={!active.tags.length} onClick={() => patch(dedupe(active.tags.map((t) => normalizeTag(t, style))))}>{tx('Apply style to set', 'Terapkan gaya ke set')}</Btn>
              </div>
              <p className="mt-1 text-xs text-d-muted">{tx('CamelCase (#CoffeeLovers) is read better by screen readers than lowercase.', 'CamelCase (#CoffeeLovers) lebih mudah dibaca pembaca layar daripada huruf kecil semua.')}</p>
              <ul className="mt-3 divide-y divide-d-border rounded-d border border-d-border bg-d-raised">
                {active.tags.map((t, i) => (
                  <li key={t} className="flex items-center gap-1 px-2 py-1 text-sm text-d-ink">
                    <span className="flex-1 break-all">#{t}</span>
                    <IconBtn label={tx('Move up', 'Naik')} disabled={i === 0} className="h-11 w-11" onClick={() => patch(move(active.tags, i, -1))}><ArrowUp className="h-4 w-4" aria-hidden /></IconBtn>
                    <IconBtn label={tx('Move down', 'Turun')} disabled={i === active.tags.length - 1} className="h-11 w-11" onClick={() => patch(move(active.tags, i, 1))}><ArrowDown className="h-4 w-4" aria-hidden /></IconBtn>
                    <IconBtn label={tx(`Remove #${t}`, `Hapus #${t}`)} className="h-11 w-11" onClick={() => patch(active.tags.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                  </li>
                ))}
                {!active.tags.length && <li className="px-3 py-4 text-sm text-d-muted">{tx('No tags yet. Paste some above.', 'Belum ada tag. Tempel di atas.')}</li>}
              </ul>
            </div>
            <div className="mt-4 lg:mt-0">
              <Section title={tx('Copy', 'Salin')}>
                <div className="flex flex-wrap items-end gap-2">
                  <Field id="hm-plat" label={tx('Platform guideline', 'Panduan platform')}>
                    <Select id="hm-plat" value={String(limit)} onChange={(e) => setLimit(Number(e.target.value))}>
                      {PLATFORMS.map(([p, v]) => <option key={p} value={v}>{p} ({v})</option>)}
                      {!PLATFORMS.some(([, v]) => v === limit) && <option value={limit}>{tx('Custom', 'Kustom')} ({limit})</option>}
                    </Select>
                  </Field>
                  <Field id="hm-lim" label={tx('Limit', 'Batas')}><TextInput id="hm-lim" type="number" min={1} max={200} value={limit} onChange={(e) => setLimit(Math.max(1, Math.floor(Number(e.target.value)) || 1))} className="w-20" /></Field>
                  <Seg<Sep> label={tx('Separator', 'Pemisah')} value={sep} onChange={setSep} options={[{ value: 'space', label: tx('Space', 'Spasi') }, { value: 'newline', label: tx('Lines', 'Baris') }, { value: 'comma', label: tx('Comma', 'Koma') }]} />
                </div>
                <p className={`mt-2 text-sm ${over > 0 ? 'text-red-700 dark:text-red-300' : 'text-d-ink'}`} role="status">{active.tags.length}/{limit} {tx('tags', 'tag')}, {charCount(active.tags)} {tx('characters', 'karakter')}{over > 0 ? ` - ${tx(`${over} over the guideline`, `${over} melebihi panduan`)}` : ''}</p>
                <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-d border border-d-border bg-d-raised p-3 text-sm text-d-ink">{out || '-'}</pre>
                <div className="mt-2"><CopyBtn value={out} label={tx('Copy tags', 'Salin tag')} size="md" /></div>
              </Section>
              <Section title={tx('Random sample', 'Sampel acak')}>
                <div className="flex items-end gap-2">
                  <Field id="hm-n" label={tx('How many', 'Berapa')}><TextInput id="hm-n" type="number" min={1} value={n} onChange={(e) => setN(Math.max(1, Math.floor(Number(e.target.value)) || 1))} className="w-20" /></Field>
                  <Btn disabled={!active.tags.length} onClick={() => setPicked(sample(active.tags, n))}><Shuffle className="h-4 w-4" aria-hidden />{tx('Pick', 'Acak')}</Btn>
                  <CopyBtn value={format(picked, sep)} label={tx('Copy sample', 'Salin sampel')} />
                </div>
                {picked.length > 0 && <p className="mt-2 break-all text-sm text-d-ink">{format(picked, 'space')}</p>}
              </Section>
              <Section title={tx('Combine with another set', 'Gabung dengan set lain')}>
                <Field id="hm-other" label={tx('Other set', 'Set lain')}>
                  <Select id="hm-other" value={other} onChange={(e) => setOther(e.target.value)}>
                    <option value="">-</option>
                    {sets.filter((s) => s.id !== active.id).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </Select>
                </Field>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Btn disabled={!otherSet} onClick={() => combine('union')}>{tx('Union (A + B)', 'Gabungan (A + B)')}</Btn>
                  <Btn disabled={!otherSet} onClick={() => combine('subtract')}>{tx('A minus B', 'A tanpa B')}</Btn>
                  <Btn disabled={!otherSet} onClick={() => combine('intersect')}>{tx('Shared (A & B)', 'Irisan (A & B)')}</Btn>
                </div>
                <p className="mt-1 text-xs text-d-muted">{tx('The result is saved as a new set.', 'Hasilnya disimpan sebagai set baru.')}</p>
              </Section>
              <Section title={tx('Backup', 'Cadangan')}>
                <div className="flex flex-wrap gap-2">
                  <Btn onClick={exportJson}><Download className="h-4 w-4" aria-hidden />{tx('Export JSON', 'Ekspor JSON')}</Btn>
                  <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-d border border-d-border bg-d-raised px-4 text-sm font-medium text-d-ink focus-within:outline-2 focus-within:outline-d-accent">
                    <Upload className="h-4 w-4" aria-hidden />{tx('Import JSON', 'Impor JSON')}
                    <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { importJson(e.target.files?.[0]); e.target.value = '' }} />
                  </label>
                </div>
                {msg && <Notice tone={msg.tone} className="mt-2">{msg.t}</Notice>}
              </Section>
            </div>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
