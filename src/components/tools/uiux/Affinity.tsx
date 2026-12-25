'use client'

/**
 * Affinity Wall. Sticky notes on a board: drag with a pointer, or select a note and move it with the arrow keys
 * (Shift moves faster). Tag notes, group them, then export a PNG or a Markdown outline.
 * Does not sync between people or save the wall: a page reload starts again from the example.
 */

import { useMemo, useState } from 'react'
import { StickyNote, Move, Download, Image as ImageIcon, Trash2, Plus } from 'lucide-react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Section, Field, TextInput, Select, Btn, CopyBtn, IconBtn, Notice } from '@/components/domain/kit'
import { downloadBlob } from '@/lib/image/util'
import {
  TAG_IDS, TAG_COLOUR, NOTE_W, NOTE_H, groupBounds, outline, outlineMarkdown, nudge, wrapWith,
  type AffTag, type WallNote, type WallGroup,
} from '@/lib/uiux/affinity'

const BOARD_W = 1000
const BOARD_H = 640
const SAMPLE_GROUPS: WallGroup[] = [{ id: 'g1', label: 'Checkout' }, { id: 'g2', label: 'Discovery' }]
const SAMPLE_NOTES: WallNote[] = [
  { id: 'n1', text: 'Guest checkout is missing', x: 60, y: 70, tag: 'pain', groupId: 'g1' },
  { id: 'n2', text: 'Saved cards would save time', x: 250, y: 90, tag: 'idea', groupId: 'g1' },
  { id: 'n3', text: 'Five of six people left at payment', x: 440, y: 60, tag: 'fact', groupId: 'g1' },
  { id: 'n4', text: '"I just want to see the price first"', x: 120, y: 330, tag: 'quote', groupId: 'g2' },
  { id: 'n5', text: 'Filters hide results', x: 360, y: 320, tag: 'pain', groupId: 'g2' },
  { id: 'n6', text: 'Map view idea', x: 640, y: 360, tag: 'idea', groupId: null },
]

interface Drag { id: string; sx: number; sy: number; nx: number; ny: number }

export default function Affinity() {
  const tx = useInlineText()
  const [notes, setNotes] = useState<WallNote[]>(SAMPLE_NOTES)
  const [groups, setGroups] = useState<WallGroup[]>(SAMPLE_GROUPS)
  const [selId, setSelId] = useState<string | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [text, setText] = useState('')
  const [tag, setTag] = useState<AffTag>('idea')
  const [groupLabel, setGroupLabel] = useState('')
  const [err, setErr] = useState('')

  const tagName: Record<AffTag, string> = {
    pain: tx('Pain', 'Masalah'), idea: tx('Idea', 'Ide'), fact: tx('Fact', 'Fakta'), quote: tx('Quote', 'Kutipan'),
  }
  const selected = notes.find((n) => n.id === selId) ?? null
  const bounds = useMemo(() => groupBounds(notes, groups), [notes, groups])
  const md = useMemo(() => outlineMarkdown(outline(notes, groups)), [notes, groups])

  const patchNote = (id: string, p: Partial<WallNote>) => setNotes((ns) => ns.map((n) => (n.id === id ? { ...n, ...p } : n)))

  const addNote = () => {
    const body = text.trim()
    if (!body) return setErr(tx('Type the note text first.', 'Ketik teks catatan dulu.'))
    setErr('')
    const i = notes.length
    const note: WallNote = { id: `n${Date.now()}`, text: body, x: 20 + (i % 5) * 190, y: 20 + (Math.floor(i / 5) % 4) * 150, tag, groupId: null }
    setNotes((ns) => [...ns, note])
    setSelId(note.id)
    setText('')
  }

  const addGroup = () => {
    const label = groupLabel.trim()
    if (!label) return
    setGroups((gs) => [...gs, { id: `g${Date.now()}`, label }])
    setGroupLabel('')
  }

  const removeGroup = (id: string) => {
    setGroups((gs) => gs.filter((g) => g.id !== id))
    setNotes((ns) => ns.map((n) => (n.groupId === id ? { ...n, groupId: null } : n)))
  }

  const removeNote = (id: string) => {
    setNotes((ns) => ns.filter((n) => n.id !== id))
    setSelId(null)
  }

  const exportPng = () => {
    const scale = 2
    const c = document.createElement('canvas')
    c.width = BOARD_W * scale
    c.height = BOARD_H * scale
    const g = c.getContext('2d')
    if (!g) return
    g.scale(scale, scale)
    g.fillStyle = '#ffffff'
    g.fillRect(0, 0, BOARD_W, BOARD_H)
    g.font = '600 13px system-ui, sans-serif'
    for (const b of bounds) {
      g.setLineDash([6, 4])
      g.strokeStyle = '#64748b'
      g.strokeRect(b.x, b.y, b.w, b.h)
      g.setLineDash([])
      g.fillStyle = '#334155'
      g.fillText(b.label, b.x + 6, b.y + 14)
    }
    g.font = '13px system-ui, sans-serif'
    for (const n of notes) {
      g.fillStyle = TAG_COLOUR[n.tag]
      g.fillRect(n.x, n.y, NOTE_W, NOTE_H)
      g.fillStyle = '#0f172a'
      // ponytail: notes stop after six lines, longer text is cut. Add an auto-shrink when notes get long.
      wrapWith(n.text, (s) => g.measureText(s).width <= NOTE_W - 16).slice(0, 6).forEach((line, i) => g.fillText(line, n.x + 8, n.y + 22 + i * 18))
    }
    c.toBlob((blob) => { if (blob) downloadBlob(blob, 'affinity-wall.png') }, 'image/png')
  }

  const onNoteKey = (e: React.KeyboardEvent, n: WallNote) => {
    const next = nudge(n.x, n.y, e.key, e.shiftKey, BOARD_W, BOARD_H)
    if (!next) return
    e.preventDefault()
    patchNote(n.id, next)
  }

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-xl font-semibold">{tx('Affinity Wall', 'Dinding Afinitas')}</h1>
          <p className="text-sm text-d-muted">
            {tx('Place notes, group them by theme, and export the wall as a picture or an outline. ', 'Tempel catatan, kelompokkan per tema, lalu ekspor dinding sebagai gambar atau kerangka. ')}
            {tx('It does not sync with others or save between visits.', 'Tidak sinkron dengan orang lain dan tidak tersimpan antar kunjungan.')}
          </p>
        </header>

        <Section title={tx('1. Board', '1. Papan')} actions={<span className="text-xs text-d-muted">{tx('Drag, or select a note and use arrow keys (Shift for bigger steps)', 'Seret, atau pilih catatan lalu tombol panah (Shift untuk langkah lebih besar)')}</span>}>
          <div className="max-w-full overflow-auto rounded-d border border-d-border bg-d-surface">
            <div className="relative touch-none" style={{ width: BOARD_W, height: BOARD_H }}>
              {bounds.map((b) => (
                <div key={b.id} className="pointer-events-none absolute rounded-d border border-dashed border-d-muted" style={{ left: b.x, top: b.y, width: b.w, height: b.h }}>
                  <span className="absolute left-1.5 top-0.5 text-xs font-semibold text-d-ink">{b.label}</span>
                </div>
              ))}
              {notes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  aria-pressed={selId === n.id}
                  aria-label={`${tagName[n.tag]}: ${n.text}`}
                  onClick={() => setSelId(n.id)}
                  onKeyDown={(e) => onNoteKey(e, n)}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId)
                    setSelId(n.id)
                    setDrag({ id: n.id, sx: e.clientX, sy: e.clientY, nx: n.x, ny: n.y })
                  }}
                  onPointerMove={(e) => {
                    if (!drag || drag.id !== n.id) return
                    const x = Math.min(Math.max(0, drag.nx + e.clientX - drag.sx), BOARD_W - NOTE_W)
                    const y = Math.min(Math.max(0, drag.ny + e.clientY - drag.sy), BOARD_H - NOTE_H)
                    patchNote(n.id, { x, y })
                  }}
                  onPointerUp={() => setDrag(null)}
                  onPointerCancel={() => setDrag(null)}
                  className="absolute cursor-grab overflow-hidden rounded-sm p-2 text-left text-[13px] leading-snug text-slate-900 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent aria-pressed:ring-2 aria-pressed:ring-d-ink"
                  style={{ left: n.x, top: n.y, width: NOTE_W, height: NOTE_H, backgroundColor: TAG_COLOUR[n.tag] }}
                >
                  {n.text}
                </button>
              ))}
            </div>
          </div>
          <ul className="flex flex-wrap gap-3 text-xs" aria-label={tx('Tag colours', 'Warna tag')}>
            {TAG_IDS.map((t) => (
              <li key={t} className="flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-sm" style={{ backgroundColor: TAG_COLOUR[t] }} aria-hidden />{tagName[t]}</li>
            ))}
          </ul>
        </Section>

        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-start">
          <Section title={tx('2. Add and edit', '2. Tambah dan ubah')}>
            <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-raised p-4">
              <Field id="new-text" label={tx('New note', 'Catatan baru')} error={err || undefined}>
                <TextInput id="new-text" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addNote() }} />
              </Field>
              <div className="flex flex-wrap items-end gap-2">
                <Field id="new-tag" label={tx('Tag', 'Tag')}>
                  <Select id="new-tag" value={tag} onChange={(e) => setTag(e.target.value as AffTag)}>
                    {TAG_IDS.map((t) => <option key={t} value={t}>{tagName[t]}</option>)}
                  </Select>
                </Field>
                <Btn variant="primary" onClick={addNote}><Plus className="h-4 w-4" aria-hidden />{tx('Add note', 'Tambah catatan')}</Btn>
              </div>
            </div>

            {selected ? (
              <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-raised p-4">
                <p className="flex items-center gap-2 text-sm font-medium"><Move className="h-4 w-4" aria-hidden />{tx('Selected note', 'Catatan terpilih')}</p>
                <p className="text-sm">{selected.text}</p>
                <Field id="sel-tag" label={tx('Tag', 'Tag')}>
                  <Select id="sel-tag" value={selected.tag} onChange={(e) => patchNote(selected.id, { tag: e.target.value as AffTag })}>
                    {TAG_IDS.map((t) => <option key={t} value={t}>{tagName[t]}</option>)}
                  </Select>
                </Field>
                <Field id="sel-group" label={tx('Group', 'Grup')}>
                  <Select id="sel-group" value={selected.groupId ?? ''} onChange={(e) => patchNote(selected.id, { groupId: e.target.value || null })}>
                    <option value="">{tx('No group', 'Tanpa grup')}</option>
                    {groups.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
                  </Select>
                </Field>
                <Btn variant="danger" onClick={() => removeNote(selected.id)}><Trash2 className="h-4 w-4" aria-hidden />{tx('Delete note', 'Hapus catatan')}</Btn>
              </div>
            ) : (
              <Notice tone="info">{tx('Select a note on the board to change its tag or group.', 'Pilih catatan di papan untuk mengubah tag atau grupnya.')}</Notice>
            )}
          </Section>

          <Section title={tx('3. Groups', '3. Grup')}>
            <div className="flex flex-wrap items-end gap-2">
              <Field id="g-new" label={tx('New group label', 'Label grup baru')} className="min-w-0 flex-1">
                <TextInput id="g-new" value={groupLabel} onChange={(e) => setGroupLabel(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addGroup() }} />
              </Field>
              <Btn onClick={addGroup}><Plus className="h-4 w-4" aria-hidden />{tx('Add group', 'Tambah grup')}</Btn>
            </div>
            <ul className="flex flex-col divide-y divide-d-border rounded-d border border-d-border bg-d-raised">
              {groups.length === 0 && <li className="p-3 text-sm text-d-muted">{tx('No groups yet.', 'Belum ada grup.')}</li>}
              {groups.map((g) => (
                <li key={g.id} className="flex items-center justify-between gap-2 p-3 text-sm">
                  <span>{g.label} <span className="text-xs text-d-muted">({notes.filter((n) => n.groupId === g.id).length})</span></span>
                  <IconBtn label={tx(`Delete group ${g.label}`, `Hapus grup ${g.label}`)} onClick={() => removeGroup(g.id)}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Btn onClick={exportPng}><ImageIcon className="h-4 w-4" aria-hidden />{tx('Export PNG', 'Ekspor PNG')}</Btn>
              <Btn onClick={() => downloadBlob(new Blob([md], { type: 'text/markdown' }), 'affinity-outline.md')}><Download className="h-4 w-4" aria-hidden />{tx('Outline .md', 'Kerangka .md')}</Btn>
              <CopyBtn value={md} label={tx('Copy outline', 'Salin kerangka')} size="md" />
            </div>
            <pre className="max-h-64 overflow-auto rounded-d border border-d-border bg-d-surface p-3 font-mono text-xs whitespace-pre-wrap">{md}</pre>
            <p className="flex items-center gap-2 text-xs text-d-muted"><StickyNote className="h-3.5 w-3.5" aria-hidden />{tx('Outline lists groups first, then ungrouped notes, in reading order.', 'Kerangka memuat grup dulu, lalu catatan tanpa grup, urut dari atas ke bawah.')}</p>
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
