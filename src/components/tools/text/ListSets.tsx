'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { ArrowLeftRight } from 'lucide-react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextArea, Select, Btn, Switch, Section, CopyBtn, Chip, Notice } from '@/components/domain/kit'
import { setOps, type Sep } from '@/lib/text/sets'

const EXAMPLES = [
  { en: 'Fruits', id: 'Buah', a: 'apple\nbanana\ncherry\nbanana', b: 'banana\ncherry\ndurian' },
  { en: 'Emails', id: 'Email', a: 'ani@x.id\nbudi@x.id\ncici@x.id', b: 'BUDI@x.id\ndedi@x.id' },
  { en: 'Numbers', id: 'Angka', a: '1\n2\n3\n4\n5', b: '4\n5\n6\n7' },
]

export default function ListSets({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [a, setA] = useState(EXAMPLES[0].a)
  const [b, setB] = useState(EXAMPLES[0].b)
  const [sep, setSep] = useState<Sep>((initialState?.sep as Sep) ?? 'line')
  const [trim, setTrim] = useState(initialState?.trim !== false)
  const [ignoreCase, setIgnoreCase] = useState(initialState?.ignoreCase === true)
  const [ignoreEmpty, setIgnoreEmpty] = useState(initialState?.ignoreEmpty !== false)

  useEffect(() => { onOutput({ sep, trim, ignoreCase, ignoreEmpty }, {}) }, [sep, trim, ignoreCase, ignoreEmpty, onOutput])

  const r = useMemo(() => setOps(a, b, { sep, trim, ignoreCase, ignoreEmpty }), [a, b, sep, trim, ignoreCase, ignoreEmpty])
  const join = sep === 'line' ? '\n' : sep === 'comma' ? ', ' : sep === 'semicolon' ? '; ' : '\t'

  const groups: { key: string; title: string; items: string[] }[] = [
    { key: 'u', title: tx('Union (A or B)', 'Gabungan (A atau B)'), items: r.union },
    { key: 'i', title: tx('Intersection (A and B)', 'Irisan (A dan B)'), items: r.intersection },
    { key: 'ab', title: tx('A minus B (only in A)', 'A kurang B (hanya di A)'), items: r.aMinusB },
    { key: 'ba', title: tx('B minus A (only in B)', 'B kurang A (hanya di B)'), items: r.bMinusA },
    { key: 's', title: tx('Symmetric difference (in one, not both)', 'Selisih simetris (di salah satu, tidak keduanya)'), items: r.symmetric },
  ]

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Compare two lists: union, overlap and differences. ', 'Bandingkan dua daftar: gabungan, irisan, dan selisih. ')}
          {tx('It does not fuzzy-match: items must be equal (optionally ignoring case and spaces).', 'Tidak mencocokkan mirip-mirip: item harus sama persis (opsional abaikan huruf besar/kecil dan spasi).')}
        </p>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={tx('Examples', 'Contoh')}>
          <span className="text-xs text-d-muted">{tx('Try an example', 'Coba contoh')}</span>
          {EXAMPLES.map((e) => <Chip key={e.en} on={false} onClick={() => { setA(e.a); setB(e.b); setSep('line') }}>{tx(e.en, e.id)}</Chip>)}
        </div>
        <div className="flex flex-wrap items-end gap-4">
          <Field id="ls-sep" label={tx('Split items by', 'Pisahkan item dengan')}>
            <Select id="ls-sep" value={sep} onChange={(e) => setSep(e.target.value as Sep)}>
              <option value="line">{tx('New line', 'Baris baru')}</option>
              <option value="comma">{tx('Comma', 'Koma')}</option>
              <option value="semicolon">{tx('Semicolon', 'Titik koma')}</option>
              <option value="tab">Tab</option>
            </Select>
          </Field>
          <Switch checked={trim} onChange={setTrim} label={tx('Trim spaces', 'Pangkas spasi')} />
          <Switch checked={ignoreCase} onChange={setIgnoreCase} label={tx('Ignore case', 'Abaikan huruf besar/kecil')} />
          <Switch checked={ignoreEmpty} onChange={setIgnoreEmpty} label={tx('Ignore empty', 'Abaikan kosong')} />
        </div>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:items-start">
          <Field id="ls-a" label={tx('List A', 'Daftar A')} hint={`${r.countA} ${tx('unique items', 'item unik')}`}>
            <TextArea id="ls-a" mono rows={10} value={a} onChange={(e) => setA(e.target.value)} />
          </Field>
          <Btn className="min-h-11 self-center" onClick={() => { setA(b); setB(a) }} aria-label={tx('Swap A and B', 'Tukar A dan B')}>
            <ArrowLeftRight className="h-4 w-4" aria-hidden /> {tx('Swap', 'Tukar')}
          </Btn>
          <Field id="ls-b" label={tx('List B', 'Daftar B')} hint={`${r.countB} ${tx('unique items', 'item unik')}`}>
            <TextArea id="ls-b" mono rows={10} value={b} onChange={(e) => setB(e.target.value)} />
          </Field>
        </div>
        <ul className="flex flex-wrap gap-2 text-xs" aria-label={tx('Counts', 'Jumlah')}>
          <li className="rounded-d border border-d-border px-2 py-1">A only: <b>{r.aMinusB.length}</b></li>
          <li className="rounded-d border border-d-border px-2 py-1">A and B: <b>{r.intersection.length}</b></li>
          <li className="rounded-d border border-d-border px-2 py-1">B only: <b>{r.bMinusA.length}</b></li>
          <li className="rounded-d border border-d-border px-2 py-1">{tx('Union', 'Gabungan')}: <b>{r.union.length}</b></li>
        </ul>
        <div className="grid gap-4 lg:grid-cols-2">
          {groups.map((g) => (
            <Section key={g.key} title={`${g.title} (${g.items.length})`} actions={<CopyBtn value={g.items.join(join)} label={tx('Copy', 'Salin')} />}>
              <TextArea readOnly mono rows={6} aria-label={g.title} value={g.items.join('\n')} />
            </Section>
          ))}
          <Section title={tx('Duplicates inside lists', 'Duplikat dalam daftar')}>
            {r.dupA.length + r.dupB.length === 0 ? (
              <p className="text-sm text-d-muted">{tx('No duplicates.', 'Tidak ada duplikat.')}</p>
            ) : (
              <ul className="space-y-1 font-mono text-sm">
                {r.dupA.map((d) => <li key={`a${d.item}`}>A: {d.item} x{d.count}</li>)}
                {r.dupB.map((d) => <li key={`b${d.item}`}>B: {d.item} x{d.count}</li>)}
              </ul>
            )}
          </Section>
        </div>
        {a === '' && b === '' && <Notice tone="info">{tx('Both lists are empty. Paste items above.', 'Kedua daftar kosong. Tempel item di atas.')}</Notice>}
      </Column>
    </Scroll>
  )
}
