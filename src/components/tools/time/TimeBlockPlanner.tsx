'use client'

// Daily time-block planner. Only grid settings are stored; day titles stay in memory unless "Remember this day".
import { useEffect, useRef, useState } from 'react'
import { Download, Printer, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Select, Btn, Section, Stat, Notice, Chip } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { loadJson, saveJson, uid } from '@/lib/time/local'
import { TEMPLATES, clampBlock, findOverlaps, fmtTime, moveBlock, parseTime, resizeBlock, snap, suggestBreaks, toIcs, totalsByCategory, type Block } from '@/lib/time/timeblock'
import { isoOf } from '@/lib/time/countdown'

const KEY = 'gawe-timeblock'
const DAY_KEY = 'gawe-timeblock-day'
const PX_HOUR = 56
const CATS = ['focus', 'meeting', 'admin', 'study', 'rest', 'other']
const CAT_COLOR: Record<string, string> = { focus: '#2563eb', meeting: '#7c3aed', admin: '#d97706', study: '#059669', rest: '#64748b', other: '#be185d' }
const fromTemplate = (id: string): Block[] => (TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0]).blocks.map((b) => ({ ...b, id: uid() }))
type Drag = { id: string; mode: 'move' | 'resize' | 'create'; y0: number; orig: Block }

export default function TimeBlockPlanner({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const saved = loadJson<{ startH?: number; endH?: number; step?: number }>(KEY, {})
  const pickNum = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
  const [startH, setStartH] = useState(() => pickNum(initialState?.startH ?? saved.startH, 7))
  const [endH, setEndH] = useState(() => pickNum(initialState?.endH ?? saved.endH, 19))
  const [step, setStep] = useState(() => (pickNum(initialState?.step ?? saved.step, 30) === 15 ? 15 : 30))
  const [blocks, setBlocks] = useState<Block[]>(() => { const d = loadJson<Block[] | null>(DAY_KEY, null); return Array.isArray(d) && d.length ? d : fromTemplate('deep') })
  const [sel, setSel] = useState<string | null>(null)
  const [date, setDate] = useState(() => isoOf(new Date()))
  const [remembered, setRemembered] = useState(() => loadJson<unknown>(DAY_KEY, null) !== null)
  const drag = useRef<Drag | null>(null)
  const grid = useRef<HTMLDivElement>(null)
  const dayStart = Math.min(startH, endH - 1) * 60
  const dayEnd = Math.max(endH, startH + 1) * 60
  const ppm = PX_HOUR / 60

  useEffect(() => { saveJson(KEY, { startH, endH, step }) }, [startH, endH, step])
  useEffect(() => { if (remembered) saveJson(DAY_KEY, blocks) }, [blocks, remembered])
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  useEffect(() => { emit.current({ startH, endH, step }, { blocks: blocks.length }) }, [startH, endH, step, blocks.length])

  const upd = (id: string, f: (b: Block) => Block) => setBlocks((p) => p.map((b) => (b.id === id ? f(b) : b)))
  const minuteAt = (clientY: number) => dayStart + (clientY - (grid.current?.getBoundingClientRect().top ?? 0)) / ppm
  const overl = findOverlaps(blocks)
  const clash = new Set(overl.flat())
  const breaks = suggestBreaks(blocks)
  const totals = totalsByCategory(blocks)
  const selected = blocks.find((b) => b.id === sel) ?? null

  const onDown = (e: React.PointerEvent, b: Block, mode: 'move' | 'resize') => {
    e.stopPropagation()
    grid.current?.setPointerCapture(e.pointerId)
    drag.current = { id: b.id, mode, y0: e.clientY, orig: b }
    setSel(b.id)
  }
  const onGridDown = (e: React.PointerEvent) => {
    if (e.target !== e.currentTarget) return
    grid.current?.setPointerCapture(e.pointerId)
    const s = Math.max(dayStart, Math.min(dayEnd - step, snap(minuteAt(e.clientY), step)))
    const nb: Block = { id: uid(), title: tx('New block', 'Blok baru'), start: s, end: s + step, color: CAT_COLOR.focus, category: 'focus' }
    setBlocks((p) => [...p, nb]); setSel(nb.id)
    drag.current = { id: nb.id, mode: 'create', y0: e.clientY, orig: nb }
  }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const delta = snap((e.clientY - d.y0) / ppm, step)
    if (d.mode === 'move') upd(d.id, () => moveBlock(d.orig, delta, dayStart, dayEnd, step))
    else upd(d.id, () => resizeBlock(d.orig, delta, dayStart, dayEnd, step))
  }
  const onKey = (e: React.KeyboardEvent, b: Block) => {
    if (e.key === 'Delete' || e.key === 'Backspace') { setBlocks((p) => p.filter((x) => x.id !== b.id)); e.preventDefault(); return }
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    const dir = e.key === 'ArrowUp' ? -step : step
    upd(b.id, (x) => (e.shiftKey ? resizeBlock(x, dir, dayStart, dayEnd, step) : moveBlock(x, dir, dayStart, dayEnd, step)))
  }

  const png = () => {
    const w = 640; const h = (dayEnd - dayStart) * ppm + 20
    const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2
    const g = c.getContext('2d'); if (!g) return
    g.scale(2, 2); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.font = '12px sans-serif'; g.textBaseline = 'top'
    for (let m = dayStart; m <= dayEnd; m += 60) { const y = 10 + (m - dayStart) * ppm; g.strokeStyle = '#ddd'; g.beginPath(); g.moveTo(50, y); g.lineTo(w, y); g.stroke(); g.fillStyle = '#555'; g.fillText(fmtTime(m), 6, y - 6) }
    for (const b of blocks) {
      const y = 10 + (b.start - dayStart) * ppm; const bh = (b.end - b.start) * ppm
      g.fillStyle = b.color + '33'; g.fillRect(54, y, w - 60, bh - 1); g.fillStyle = b.color; g.fillRect(54, y, 4, bh - 1)
      g.fillStyle = '#111'; g.fillText(`${b.title} (${fmtTime(b.start)}-${fmtTime(b.end)})`, 64, y + 3)
    }
    c.toBlob((bl) => { if (bl) downloadBlob(bl, `timeblocks-${date}.png`) })
  }

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Plan one day in time blocks: drag on the grid to create, drag a block to move it, drag its bottom edge to resize. It does not sync with a calendar; export to ICS to import.',
            'Rencanakan satu hari dalam blok waktu: seret di grid untuk membuat, seret blok untuk memindah, seret tepi bawah untuk mengubah durasi. Tidak tersinkron dengan kalender; ekspor ke ICS untuk mengimpor.')}
        </p>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={tx('Templates', 'Templat')}>
          <span className="text-xs text-d-muted">{tx('Try a template', 'Coba templat')}:</span>
          {TEMPLATES.map((t) => <Chip key={t.id} on={false} onClick={() => { setBlocks(fromTemplate(t.id)); setSel(null) }}>{tx(t.name, t.nameId)}</Chip>)}
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field id="tb-s" label={tx('Day starts (hour)', 'Hari mulai (jam)')}><Select id="tb-s" value={startH} onChange={(e) => setStartH(Number(e.target.value))}>{Array.from({ length: 23 }, (_, h) => <option key={h} value={h}>{fmtTime(h * 60)}</option>)}</Select></Field>
          <Field id="tb-e" label={tx('Day ends (hour)', 'Hari selesai (jam)')}><Select id="tb-e" value={endH} onChange={(e) => setEndH(Number(e.target.value))}>{Array.from({ length: 24 }, (_, h) => <option key={h + 1} value={h + 1}>{fmtTime((h + 1) * 60)}</option>)}</Select></Field>
          <Field id="tb-step" label={tx('Step', 'Langkah')}><Select id="tb-step" value={step} onChange={(e) => setStep(Number(e.target.value))}><option value={15}>15 {tx('min', 'mnt')}</option><option value={30}>30 {tx('min', 'mnt')}</option></Select></Field>
          <Field id="tb-date" label={tx('Date (for export)', 'Tanggal (untuk ekspor)')}><TextInput id="tb-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="overflow-x-hidden rounded-d border border-d-border bg-d-raised p-2">
            <div ref={grid} role="application" aria-label={tx('Day grid. Use arrow keys on a block to move, Shift+arrows to resize, Delete to remove.', 'Grid hari. Pakai tombol panah pada blok untuk memindah, Shift+panah untuk ubah durasi, Delete untuk hapus.')}
              className="relative ml-12 touch-none select-none" style={{ height: (dayEnd - dayStart) * ppm }}
              onPointerDown={onGridDown} onPointerMove={onMove} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}>
              {Array.from({ length: Math.floor((dayEnd - dayStart) / 60) + 1 }, (_, i) => (
                <div key={i} className="pointer-events-none absolute left-0 right-0 border-t border-d-border" style={{ top: i * PX_HOUR }}>
                  <span className="absolute -left-12 -top-2 w-10 text-right text-[11px] text-d-muted">{fmtTime(dayStart + i * 60)}</span>
                </div>
              ))}
              {blocks.map((b) => (
                <div key={b.id} role="button" tabIndex={0} aria-label={`${b.title}, ${fmtTime(b.start)} - ${fmtTime(b.end)}${clash.has(b.id) ? tx(', overlaps another block', ', bertabrakan dengan blok lain') : ''}`}
                  onPointerDown={(e) => onDown(e, b, 'move')} onKeyDown={(e) => onKey(e, b)} onFocus={() => setSel(b.id)}
                  className={`absolute left-1 right-1 cursor-grab overflow-hidden rounded-d border-l-4 px-2 py-0.5 text-xs text-d-ink focus-visible:outline-2 focus-visible:outline-d-accent ${sel === b.id ? 'ring-2 ring-d-accent' : ''} ${clash.has(b.id) ? 'outline outline-2 outline-red-600' : ''}`}
                  style={{ top: (b.start - dayStart) * ppm, height: Math.max(14, (b.end - b.start) * ppm - 1), background: `${b.color}26`, borderLeftColor: b.color }}>
                  <span className="font-medium">{b.title}</span> <span className="text-d-muted">{fmtTime(b.start)}-{fmtTime(b.end)}</span>
                  <span aria-hidden onPointerDown={(e) => onDown(e, b, 'resize')} className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize bg-d-ink/10" />
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <Section title={tx('Selected block', 'Blok terpilih')}>
              {selected ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field id="tb-title" label={tx('Title', 'Judul')} className="sm:col-span-2"><TextInput id="tb-title" value={selected.title} onChange={(e) => upd(selected.id, (b) => ({ ...b, title: e.target.value }))} /></Field>
                  <Field id="tb-from" label={tx('Start (HH:MM)', 'Mulai (JJ:MM)')}><TextInput id="tb-from" key={`f${selected.id}${selected.start}`} defaultValue={fmtTime(selected.start)} onBlur={(e) => { const m = parseTime(e.target.value); if (m !== null) upd(selected.id, (b) => clampBlock({ ...b, start: m, end: Math.max(b.end, m + step) }, dayStart, dayEnd, step)) }} /></Field>
                  <Field id="tb-to" label={tx('End (HH:MM)', 'Selesai (JJ:MM)')}><TextInput id="tb-to" key={`t${selected.id}${selected.end}`} defaultValue={fmtTime(selected.end)} onBlur={(e) => { const m = parseTime(e.target.value); if (m !== null) upd(selected.id, (b) => clampBlock({ ...b, end: m }, dayStart, dayEnd, step)) }} /></Field>
                  <Field id="tb-cat" label={tx('Category', 'Kategori')}><Select id="tb-cat" value={selected.category} onChange={(e) => upd(selected.id, (b) => ({ ...b, category: e.target.value, color: CAT_COLOR[e.target.value] ?? b.color }))}>{CATS.map((c) => <option key={c} value={c}>{c}</option>)}</Select></Field>
                  <Field id="tb-col" label={tx('Colour', 'Warna')}><input id="tb-col" type="color" className="h-11 w-full rounded-d border border-d-border sm:h-9" value={selected.color} onChange={(e) => upd(selected.id, (b) => ({ ...b, color: e.target.value }))} /></Field>
                  <Btn variant="danger" className="h-11 sm:col-span-2 sm:h-9" onClick={() => { setBlocks((p) => p.filter((x) => x.id !== selected.id)); setSel(null) }}><Trash2 className="h-4 w-4" aria-hidden />{tx('Delete block', 'Hapus blok')}</Btn>
                </div>
              ) : <p className="text-sm text-d-muted">{tx('Select a block, or drag on the empty grid to create one.', 'Pilih blok, atau seret di grid kosong untuk membuat.')}</p>}
            </Section>
            {overl.length > 0 && <Notice tone="error">{tx(`${overl.length} overlap(s): blocks outlined in red share time.`, `${overl.length} tumpang tindih: blok berbingkai merah berbagi waktu.`)}</Notice>}
            {breaks.length > 0 && <Notice tone="info">{tx('Break suggested after: ', 'Disarankan istirahat setelah: ')}{breaks.map((id) => blocks.find((b) => b.id === id)?.title).join(', ')} {tx('(over 2 hours back to back)', '(lebih dari 2 jam beruntun)')}</Notice>}
            <Section title={tx('Hours by category', 'Jam per kategori')}>
              <div className="grid grid-cols-2 gap-2">{Object.entries(totals).map(([c, h]) => <Stat key={c} label={c} value={`${h} ${tx('h', 'j')}`} />)}</div>
            </Section>
            <Section title={tx('Export and keep', 'Ekspor dan simpan')}>
              <div className="flex flex-wrap gap-2">
                <Btn size="sm" onClick={() => downloadBlob(new Blob([toIcs(blocks, date, `${date.replace(/-/g, '')}T000000Z`)], { type: 'text/calendar' }), `timeblocks-${date}.ics`)}><Download className="h-3.5 w-3.5" aria-hidden />ICS</Btn>
                <Btn size="sm" onClick={png}><Download className="h-3.5 w-3.5" aria-hidden />PNG</Btn>
                <Btn size="sm" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" aria-hidden />{tx('Print', 'Cetak')}</Btn>
                <Btn size="sm" onClick={() => { if (remembered) { try { localStorage.removeItem(DAY_KEY) } catch { /* ignore */ } setRemembered(false) } else { setRemembered(true) } }}>{remembered ? tx('Forget this day', 'Lupakan hari ini') : tx('Remember this day', 'Ingat hari ini')}</Btn>
              </div>
              <p className="mt-2 text-xs text-d-muted">{tx('Only the grid settings are saved automatically. Block titles stay in memory unless you tap Remember this day.', 'Hanya pengaturan grid yang disimpan otomatis. Judul blok hanya di memori kecuali Anda ketuk Ingat hari ini.')}</p>
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
