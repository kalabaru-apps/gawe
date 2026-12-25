'use client'

/** Org chart from a list of people and their manager. Layout is computed in code; export SVG, PNG or the hierarchy CSV. */
import { useMemo, useState } from 'react'
import { Plus, Trash2, Download, FileDown } from 'lucide-react'
import { Scroll, Column, Field, TextInput, Select, Btn, IconBtn, Notice, Section, Empty } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { layoutOrg, orgSvg, hierarchyCsv, type Person, BOX } from '@/lib/documents/orgchart'

const MAX = 200
const uid = () => `p${Math.random().toString(36).slice(2, 8)}`

const EXAMPLE: Person[] = [
  { id: 'ceo', name: 'Rina Hartono', role: 'Managing partner', parentId: null },
  { id: 'legal', name: 'Dina Saputri', role: 'Head of legal', parentId: 'ceo' },
  { id: 'mkt', name: 'Rudi Pratama', role: 'Head of marketing', parentId: 'ceo' },
  { id: 'l1', name: 'Ani Lestari', role: 'Lawyer', parentId: 'legal' },
  { id: 'l2', name: 'Bayu Santoso', role: 'Paralegal', parentId: 'legal' },
  { id: 'm1', name: 'Citra Dewi', role: 'Content lead', parentId: 'mkt' },
]

export default function OrgChart() {
  const tx = useInlineText()
  const [people, setPeople] = useState<Person[]>(EXAMPLE)
  const [error, setError] = useState('')

  const layout = useMemo(() => layoutOrg(people), [people])
  const svg = useMemo(() => orgSvg(layout), [layout])
  const names = useMemo(() => new Map(people.map((p) => [p.id, p.name || '?'])), [people])

  const update = (id: string, patch: Partial<Person>) => setPeople((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  const remove = (id: string) => setPeople((list) => list.filter((p) => p.id !== id).map((p) => (p.parentId === id ? { ...p, parentId: null } : p)))
  const add = () => setPeople((list) => (list.length >= MAX ? list : [...list, { id: uid(), name: '', role: '', parentId: list[0]?.id ?? null }]))

  const exportPng = async () => {
    setError('')
    if (layout.nodes.length === 0) return
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      const c = document.createElement('canvas')
      c.width = layout.width * 2
      c.height = layout.height * 2
      const ctx = c.getContext('2d')
      if (!ctx) throw new Error('no canvas')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, c.width, c.height)
      ctx.scale(2, 2)
      ctx.drawImage(img, 0, 0)
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'))
      if (blob) downloadBlob(blob, 'org-chart.png')
      else setError(tx('Could not create the PNG.', 'Tidak dapat membuat PNG.'))
    } catch {
      setError(tx('Could not render the chart to PNG in this browser. Use SVG instead.', 'Bagan tidak dapat dirender ke PNG di browser ini. Gunakan SVG.'))
    } finally {
      URL.revokeObjectURL(url)
    }
  }

  const empty = layout.nodes.length === 0
  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Draws an org chart from name, role and who each person reports to. It does not save your list or send it anywhere.',
            'Membuat bagan organisasi dari nama, jabatan, dan atasan langsung. Tidak menyimpan daftar atau mengirimnya ke mana pun.')}
        </p>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <Section title={tx('People', 'Orang')} actions={<Btn size="sm" onClick={add} disabled={people.length >= MAX}><Plus className="h-3.5 w-3.5" aria-hidden />{tx('Add person', 'Tambah orang')}</Btn>}>
            {layout.warnings.length > 0 && <Notice tone="error">{layout.warnings.join('. ')}.</Notice>}
            <ul className="flex flex-col gap-3">
              {people.map((p, i) => (
                <li key={p.id} className="grid gap-2 rounded-d border border-d-border bg-d-raised p-3 sm:grid-cols-[1fr_1fr_auto]">
                  <Field id={`og-n-${p.id}`} label={`${tx('Name', 'Nama')} ${i + 1}`}>
                    <TextInput id={`og-n-${p.id}`} value={p.name} onChange={(e) => update(p.id, { name: e.target.value })} />
                  </Field>
                  <Field id={`og-r-${p.id}`} label={tx('Role', 'Jabatan')}>
                    <TextInput id={`og-r-${p.id}`} value={p.role} onChange={(e) => update(p.id, { role: e.target.value })} />
                  </Field>
                  <div className="flex items-end gap-2 sm:col-span-3">
                    <Field id={`og-p-${p.id}`} label={tx('Reports to', 'Atasan')} className="min-w-0 flex-1">
                      <Select id={`og-p-${p.id}`} value={p.parentId ?? ''} onChange={(e) => update(p.id, { parentId: e.target.value || null })}>
                        <option value="">{tx('Top level', 'Tingkat puncak')}</option>
                        {people.filter((o) => o.id !== p.id).map((o) => <option key={o.id} value={o.id}>{names.get(o.id)}</option>)}
                      </Select>
                    </Field>
                    <IconBtn label={tx(`Remove ${p.name || 'person'}`, `Hapus ${p.name || 'orang'}`)} onClick={() => remove(p.id)} className="mb-0.5 h-11 w-11 sm:h-9 sm:w-9"><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                  </div>
                </li>
              ))}
            </ul>
            <p className="text-xs text-d-muted">{tx(`${people.length} of ${MAX} people. Removing someone moves their reports to top level.`, `${people.length} dari ${MAX} orang. Menghapus seseorang memindahkan bawahannya ke tingkat puncak.`)}</p>
          </Section>

          <Section title={tx('Chart', 'Bagan')} actions={
            <div className="flex flex-wrap gap-2">
              <Btn size="sm" disabled={empty} onClick={() => downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), 'org-chart.svg')}><Download className="h-3.5 w-3.5" aria-hidden />SVG</Btn>
              <Btn size="sm" disabled={empty} onClick={exportPng}><FileDown className="h-3.5 w-3.5" aria-hidden />PNG</Btn>
              <Btn size="sm" disabled={empty} onClick={() => downloadBlob(new Blob(['\uFEFF' + hierarchyCsv(people)], { type: 'text/csv;charset=utf-8' }), 'org-chart.csv')}><Download className="h-3.5 w-3.5" aria-hidden />CSV</Btn>
            </div>
          }>
            {error && <Notice tone="error">{error}</Notice>}
            {empty
              ? <Empty title={tx('No people yet', 'Belum ada orang')}>{tx('Add a person to start the chart.', 'Tambahkan orang untuk mulai membuat bagan.')}</Empty>
              : <div className="overflow-auto rounded-d border border-d-border bg-white p-2" role="img" aria-label={tx(`Org chart with ${layout.nodes.length} people`, `Bagan organisasi dengan ${layout.nodes.length} orang`)}>
                  <div className="[&_svg]:h-auto [&_svg]:max-w-none" style={{ minWidth: 0 }} dangerouslySetInnerHTML={{ __html: svg }} />
                </div>}
            {!empty && <p className="text-xs text-d-muted">{tx(`Box ${BOX.w} x ${BOX.h} px. Chart ${layout.width} x ${layout.height} px.`, `Kotak ${BOX.w} x ${BOX.h} px. Bagan ${layout.width} x ${layout.height} px.`)}</p>}
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
