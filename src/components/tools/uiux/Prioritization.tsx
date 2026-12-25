'use client'

import { useState } from 'react'
import { Plus, Trash2, Download } from 'lucide-react'
import { Scroll, Column, TextInput, Select, Btn, IconBtn, Section, Notice } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import {
  type Item, type SortKey, type Moscow, type Kano, MOSCOW, KANO, MOSCOW_LABEL, KANO_LABEL,
  riceScore, iceScore, sortItems, exampleBacklog, backlogToCsv,
} from '@/lib/uiux/prioritize'

const MOSCOW_ID: Record<Moscow, string> = { must: 'Wajib', should: 'Sebaiknya', could: 'Bisa', wont: 'Tidak kali ini' }
const KANO_ID: Record<Kano, string> = {
  'must-be': 'Dasar',
  'one-dimensional': 'Satu dimensi',
  attractive: 'Penarik',
  indifferent: 'Netral',
  reverse: 'Terbalik',
  questionable: 'Dipertanyakan',
}

const num = (s: string) => (s.trim() === '' ? NaN : Number(s))
const show = (n: number | null) => (n === null ? '-' : Number.isInteger(n) ? String(n) : n.toFixed(2))
let counter = 0
const newId = () => `item-${Date.now().toString(36)}-${(counter++).toString(36)}`

export default function Prioritization() {
  const tx = useInlineText()
  const [items, setItems] = useState<Item[]>(exampleBacklog)
  const [sortKey, setSortKey] = useState<SortKey>('rice')

  const patch = (id: string, p: Partial<Item>) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...p } : i)))
  const remove = (id: string) => setItems((list) => list.filter((i) => i.id !== id))
  const add = () => setItems((list) => [...list, { id: newId(), name: '', reach: NaN, impact: NaN, confidence: NaN, effort: NaN, ease: NaN, moscow: 'should', kano: 'indifferent' }])

  const sorted = sortItems(items, sortKey)
  const numCell = (id: string, k: 'reach' | 'impact' | 'confidence' | 'effort' | 'ease', label: string) => {
    const it = items.find((x) => x.id === id) as Item
    return (
      <TextInput
        type="number"
        step="any"
        min={0}
        aria-label={`${label} - ${it.name || tx('item', 'item')}`}
        value={Number.isNaN(it[k]) ? '' : it[k]}
        onChange={(e) => patch(id, { [k]: num(e.target.value) } as Partial<Item>)}
        className="w-24 font-mono"
      />
    )
  }

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-xl font-semibold">{tx('Prioritization Lab (RICE, ICE, Kano)', 'Lab Prioritas (RICE, ICE, Kano)')}</h1>
          <p className="text-sm text-d-muted">
            {tx('Scores a backlog with RICE and ICE, tags each item with MoSCoW and Kano, and sorts it.', 'Menilai daftar kerja dengan RICE dan ICE, memberi label MoSCoW dan Kano, lalu mengurutkannya.')}
          </p>
          <p className="text-sm text-d-muted">
            {tx('It does not decide for the team or weigh business value beyond these scores.', 'Tidak memutuskan untuk tim dan tidak menimbang nilai bisnis di luar skor ini.')}
          </p>
          <div className="flex flex-wrap gap-2">
            <Btn size="sm" onClick={() => setItems(exampleBacklog())}>{tx('Try an example', 'Coba contoh')}</Btn>
            <Btn size="sm" variant="quiet" onClick={() => setItems([])}>{tx('Clear list', 'Kosongkan daftar')}</Btn>
          </div>
        </header>

        <Section
          title={tx('Backlog', 'Daftar kerja')}
          actions={
            <div className="flex items-center gap-2">
              <label htmlFor="pr-sort" className="text-xs text-d-muted">{tx('Sort by', 'Urutkan')}</label>
              <Select id="pr-sort" value={sortKey} onChange={(e) => setSortKey(e.target.value as SortKey)} className="h-8 w-auto py-0 text-xs">
                <option value="rice">RICE</option>
                <option value="ice">ICE</option>
                <option value="name">{tx('Name', 'Nama')}</option>
                <option value="moscow">MoSCoW</option>
                <option value="kano">Kano</option>
              </Select>
            </div>
          }
        >
          <p className="text-xs text-d-muted">{tx('RICE = reach x impact x confidence / effort. ICE = impact x confidence x ease. Confidence is 0 to 1.', 'RICE = jangkauan x dampak x keyakinan / usaha. ICE = dampak x keyakinan x kemudahan. Keyakinan 0 sampai 1.')}</p>
          {items.length === 0 && <Notice tone="info">{tx('The list is empty. Add an item or try the example.', 'Daftar kosong. Tambahkan item atau coba contoh.')}</Notice>}

          <div className="overflow-x-auto rounded-d border border-d-border">
            <table className="min-w-full text-sm">
              <thead className="bg-d-raised text-left text-xs text-d-muted">
                <tr>
                  <th scope="col" className="p-2 font-medium">{tx('Item', 'Item')}</th>
                  <th scope="col" className="p-2 font-medium">{tx('Reach', 'Jangkauan')}</th>
                  <th scope="col" className="p-2 font-medium">{tx('Impact', 'Dampak')}</th>
                  <th scope="col" className="p-2 font-medium">{tx('Confidence', 'Keyakinan')}</th>
                  <th scope="col" className="p-2 font-medium">{tx('Effort', 'Usaha')}</th>
                  <th scope="col" className="p-2 font-medium">{tx('Ease', 'Kemudahan')}</th>
                  <th scope="col" className="p-2 font-medium">RICE</th>
                  <th scope="col" className="p-2 font-medium">ICE</th>
                  <th scope="col" className="p-2 font-medium">MoSCoW</th>
                  <th scope="col" className="p-2 font-medium">Kano</th>
                  <th scope="col" className="p-2"><span className="sr-only">{tx('Remove', 'Hapus')}</span></th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((it) => {
                  const rice = riceScore(it)
                  const ice = iceScore(it)
                  return (
                    <tr key={it.id} className="border-t border-d-border align-middle">
                      <td className="p-2">
                        <TextInput value={it.name} aria-label={tx('Item name', 'Nama item')} onChange={(e) => patch(it.id, { name: e.target.value })} className="min-w-40" />
                      </td>
                      <td className="p-2">{numCell(it.id, 'reach', tx('Reach', 'Jangkauan'))}</td>
                      <td className="p-2">{numCell(it.id, 'impact', tx('Impact', 'Dampak'))}</td>
                      <td className="p-2">{numCell(it.id, 'confidence', tx('Confidence', 'Keyakinan'))}</td>
                      <td className="p-2">{numCell(it.id, 'effort', tx('Effort', 'Usaha'))}</td>
                      <td className="p-2">{numCell(it.id, 'ease', tx('Ease', 'Kemudahan'))}</td>
                      <td className="p-2 font-mono tabular-nums">{show(rice)}</td>
                      <td className="p-2 font-mono tabular-nums">{show(ice)}</td>
                      <td className="p-2">
                        <Select aria-label={tx('MoSCoW', 'MoSCoW')} value={it.moscow} onChange={(e) => patch(it.id, { moscow: e.target.value as Moscow })} className="w-36">
                          {MOSCOW.map((m) => <option key={m} value={m}>{tx(MOSCOW_LABEL[m], MOSCOW_ID[m])}</option>)}
                        </Select>
                      </td>
                      <td className="p-2">
                        <Select aria-label="Kano" value={it.kano} onChange={(e) => patch(it.id, { kano: e.target.value as Kano })} className="w-44">
                          {KANO.map((k) => <option key={k} value={k}>{tx(KANO_LABEL[k], KANO_ID[k])}</option>)}
                        </Select>
                      </td>
                      <td className="p-2">
                        <IconBtn label={`${tx('Remove', 'Hapus')} ${it.name}`} onClick={() => remove(it.id)} className="h-11 w-11 sm:h-8 sm:w-8">
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </IconBtn>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap gap-2">
            <Btn onClick={add}><Plus className="h-4 w-4" aria-hidden />{tx('Add item', 'Tambah item')}</Btn>
            <Btn onClick={() => downloadBlob(new Blob([backlogToCsv(sorted)], { type: 'text/csv' }), 'prioritization.csv')}>
              <Download className="h-4 w-4" aria-hidden />{tx('Export CSV', 'Ekspor CSV')}
            </Btn>
          </div>
          <p className="text-xs text-d-muted">{tx('MoSCoW: Must, Should, Could, Won\'t. Kano: must-be, one-dimensional, attractive, indifferent, reverse, questionable.', 'MoSCoW: Wajib, Sebaiknya, Bisa, Tidak kali ini. Kano: dasar, satu dimensi, penarik, netral, terbalik, dipertanyakan.')}</p>
        </Section>
      </Column>
    </Scroll>
  )
}
