'use client'

/** Printable blank form: stack blocks, preview A4 pages, export PDF or print. No fill-in fields, no data kept. */
import { useMemo, useState } from 'react'
import { ArrowUp, ArrowDown, Download, Plus, Printer, Trash2, LayoutGrid } from 'lucide-react'
import { Scroll, Column, Field, TextInput, TextArea, Select, Btn, IconBtn, Notice, Section, Chip } from '@/components/domain/kit'
import { PrintSheet } from '@/components/tools/shared/PrintSheet'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import {
  type Block, type BlockKind, type Op, KIND_NAMES, SAMPLE_FORMS, addBlock, removeBlock, updateBlock, moveBlock, layoutForm, A4,
} from '@/lib/documents/formdesign'

const KINDS = Object.keys(KIND_NAMES) as BlockKind[]
const PT_MM = 0.3528 // draw ops carry pt sizes, SVG uses mm

function PageSvg({ ops, label }: { ops: Op[]; label: string }) {
  const [w, h] = A4.size
  return (
    <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} className="block h-auto w-full bg-white shadow-sm" style={{ border: '1px solid #d4d4d4' }}>
      {ops.map((o, i) => {
        if (o.t === 'text') {
          return <text key={i} x={o.x} y={o.y} fontSize={o.size * PT_MM} fontWeight={o.bold ? 700 : 400} fontFamily="Arial, Helvetica, sans-serif" fill={o.muted ? '#777' : '#111'}>{o.text}</text>
        }
        if (o.t === 'line') return <line key={i} x1={o.x1} y1={o.y1} x2={o.x2} y2={o.y2} stroke="#222" strokeWidth={0.25} />
        if (o.t === 'rect') return <rect key={i} x={o.x} y={o.y} width={o.w} height={o.h} fill="none" stroke="#222" strokeWidth={0.25} />
        return <rect key={i} x={o.x} y={o.y} width={o.s} height={o.s} fill="none" stroke="#222" strokeWidth={0.25} />
      })}
    </svg>
  )
}

const KIND_SHORT: Record<BlockKind, [string, string]> = {
  heading: ['Heading', 'Judul'], text: ['Text line', 'Baris isian'], box: ['Multi-line box', 'Kotak catatan'],
  checkbox: ['Checkbox group', 'Pilihan centang'], date: ['Date', 'Tanggal'], signature: ['Signature', 'Tanda tangan'],
}

export default function FormDesigner() {
  const tx = useInlineText()
  const [blocks, setBlocks] = useState<Block[]>(SAMPLE_FORMS.leave)
  const [kind, setKind] = useState<BlockKind>('text')
  const [error, setError] = useState('')
  const pages = useMemo(() => layoutForm(blocks, A4), [blocks])
  const kindLabel = (k: BlockKind) => tx(KIND_SHORT[k][0], KIND_SHORT[k][1])

  const patch = (id: string, p: Partial<Block>) => setBlocks((l) => updateBlock(l, id, p))
  const pdf = async () => {
    setError('')
    if (blocks.length === 0) { setError(tx('Add at least one block.', 'Tambahkan minimal satu blok.')); return }
    try {
      const { formPdf } = await import('@/lib/documents/formdesign-pdf')
      const bytes = await formPdf(blocks, A4)
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), 'form-blank-a4.pdf')
    } catch {
      setError(tx('Could not create the PDF.', 'Tidak dapat membuat PDF.'))
    }
  }

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Builds a blank A4 form to print and fill by hand: titles, lines, boxes, checkboxes, dates and signature lines. Layout only, nothing is saved.',
            'Membuat formulir A4 kosong untuk dicetak dan diisi tangan: judul, garis, kotak, centang, tanggal, dan garis tanda tangan. Hanya tata letak, tidak ada yang disimpan.')}
        </p>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-d-muted">{tx('Start from:', 'Mulai dari:')}</span>
          <Chip on={false} onClick={() => setBlocks(SAMPLE_FORMS.leave)}>{tx('Leave request', 'Permohonan cuti')}</Chip>
          <Chip on={false} onClick={() => setBlocks(SAMPLE_FORMS.visitor)}>{tx('Visitor log', 'Buku tamu')}</Chip>
          <Chip on={false} onClick={() => setBlocks(SAMPLE_FORMS.consent)}>{tx('Consent', 'Persetujuan')}</Chip>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Section title={tx('Blocks, top to bottom', 'Blok, dari atas ke bawah')}>
            <div className="flex flex-wrap items-end gap-2">
              <Field id="fd-kind" label={tx('Block type', 'Jenis blok')} className="min-w-44 flex-1">
                <Select id="fd-kind" value={kind} onChange={(e) => setKind(e.target.value as BlockKind)}>
                  {KINDS.map((k) => <option key={k} value={k}>{kindLabel(k)}</option>)}
                </Select>
              </Field>
              <Btn onClick={() => setBlocks((l) => addBlock(l, kind))}><Plus className="h-4 w-4" aria-hidden />{tx('Add block', 'Tambah blok')}</Btn>
            </div>

            <ol className="flex flex-col gap-3">
              {blocks.map((b, i) => (
                <li key={b.id} className="flex flex-col gap-2 rounded-d border border-d-border bg-d-raised p-3">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 text-xs font-medium text-d-muted">{i + 1}. {kindLabel(b.kind)}</span>
                    <IconBtn label={tx('Move up', 'Naikkan')} disabled={i === 0} onClick={() => setBlocks((l) => moveBlock(l, b.id, -1))} className="h-11 w-11 sm:h-8 sm:w-8"><ArrowUp className="h-4 w-4" aria-hidden /></IconBtn>
                    <IconBtn label={tx('Move down', 'Turunkan')} disabled={i === blocks.length - 1} onClick={() => setBlocks((l) => moveBlock(l, b.id, 1))} className="h-11 w-11 sm:h-8 sm:w-8"><ArrowDown className="h-4 w-4" aria-hidden /></IconBtn>
                    <IconBtn label={tx('Remove block', 'Hapus blok')} onClick={() => setBlocks((l) => removeBlock(l, b.id))} className="h-11 w-11 sm:h-8 sm:w-8"><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                  </div>
                  <Field id={`fd-l-${b.id}`} label={tx('Label or text', 'Label atau teks')}>
                    <TextInput id={`fd-l-${b.id}`} value={b.label} onChange={(e) => patch(b.id, { label: e.target.value })} />
                  </Field>
                  {b.kind === 'checkbox' && (
                    <Field id={`fd-o-${b.id}`} label={tx('Options, one per line', 'Pilihan, satu per baris')}>
                      <TextArea id={`fd-o-${b.id}`} rows={3} value={b.options.join('\n')} onChange={(e) => patch(b.id, { options: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 12) })} />
                    </Field>
                  )}
                  {b.kind === 'box' && (
                    <Field id={`fd-n-${b.id}`} label={tx('Writing lines', 'Jumlah baris')}>
                      <TextInput id={`fd-n-${b.id}`} type="number" min={1} max={12} value={b.lines} onChange={(e) => patch(b.id, { lines: Math.min(12, Math.max(1, Number(e.target.value) || 1)) })} />
                    </Field>
                  )}
                </li>
              ))}
            </ol>
            {blocks.length === 0 && <p className="text-sm text-d-muted">{tx('No blocks yet. Add one above.', 'Belum ada blok. Tambahkan di atas.')}</p>}
            {error && <Notice tone="error">{error}</Notice>}
            <div className="flex flex-wrap gap-2">
              <Btn variant="primary" onClick={pdf}><Download className="h-4 w-4" aria-hidden />{tx('Download A4 PDF', 'Unduh PDF A4')}</Btn>
              <Btn onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden />{tx('Print', 'Cetak')}</Btn>
            </div>
          </Section>

          <Section title={tx(`Preview: ${pages.length} page(s)`, `Pratinjau: ${pages.length} halaman`)}>
            <div className="flex flex-col gap-4">
              {pages.map((ops, i) => <PageSvg key={i} ops={ops} label={tx(`Page ${i + 1}`, `Halaman ${i + 1}`)} />)}
            </div>
            <p className="flex items-center gap-2 text-xs text-d-muted"><LayoutGrid className="h-3.5 w-3.5" aria-hidden />{tx('Blocks are not split across pages. A4, 15 mm margin.', 'Blok tidak dipisah antarhalaman. A4, margin 15 mm.')}</p>
          </Section>
        </div>
      </Column>

      <PrintSheet size="A4" margin="0">
        {pages.map((ops, i) => (
          <div key={i} className="break-after-page" style={{ width: '210mm', height: '297mm' }}>
            <PageSvg ops={ops} label={`Page ${i + 1}`} />
          </div>
        ))}
      </PrintSheet>
    </Scroll>
  )
}
