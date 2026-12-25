'use client'

/** Address labels and envelopes from a CSV. Sheet geometry in mm, PDF at physical size, alignment test page. */
import { useMemo, useState } from 'react'
import { Tags, Download, Printer, Ruler } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextArea, TextInput, Select, Btn, Notice, Section, Switch, Chip } from '@/components/domain/kit'
import { DataStamp } from '@/components/domain/DataStamp'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { PRESETS, presetById, gridCells, parseAddresses, placement, sheetCount, addressLines } from '@/lib/documents/labels'
import { data as presetData } from '@/data/label-presets'

const SAMPLE = 'nama,alamat,kota\nBudi Santoso,Jl. Melati 12 RT 03,Bandung\nSari Dewi,Jl. Mawar 4,Medan\nAgus Wijaya,Perum Griya Asri blok C2,Surabaya\nNina Putri,Jl. Anggrek 9,Yogyakarta\n'

export default function LabelPrinter({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [csv, setCsv] = useState(SAMPLE)
  const [presetId, setPresetId] = useState(typeof initialState?.preset === 'string' ? initialState.preset : 'avery-l7160')
  const [skip, setSkip] = useState(0)
  const [size, setSize] = useState(10)
  const [outline, setOutline] = useState(false)
  const [page, setPage] = useState(0)
  const [error, setError] = useState('')

  const preset = presetById(presetId)
  const cells = useMemo(() => gridCells(preset), [preset])
  const per = cells.length
  const parsed = useMemo(() => parseAddresses(csv), [csv])
  const records = parsed.records
  const skipN = Number.isFinite(skip) ? Math.min(Math.max(0, Math.floor(skip)), per - 1) : 0
  const sheets = sheetCount(records.length, skipN, per)
  const shown = Math.min(page, Math.max(0, sheets - 1))
  const onPage = useMemo(() => {
    const m = new Map<number, string[]>()
    records.forEach((r, i) => {
      const pl = placement(i, skipN, per)
      m.set(pl.page * per + pl.cell, addressLines(r))
    })
    return m
  }, [records, skipN, per])

  const pageW = preset.pageW
  const pageH = preset.pageH
  const fontCqw = ((size * 0.3528) / pageW) * 100

  const onFile = async (files: File[]) => {
    const f = files[0]
    if (!f) return
    if (f.size > 2 * 1024 * 1024) { setError(tx('File is larger than 2 MB. Paste the rows instead.', 'Berkas lebih dari 2 MB. Tempel barisnya saja.')); return }
    setError('')
    setCsv(await f.text())
  }
  const choose = (id: string) => { setPresetId(id); setPage(0); onOutput({ preset: id }, {}) }

  const pdf = async () => {
    setError('')
    if (records.length === 0) { setError(tx('Add at least one address.', 'Tambahkan minimal satu alamat.')); return }
    try {
      const { labelPdf } = await import('@/lib/documents/labels-pdf')
      const bytes = await labelPdf(records, preset, { skip: skipN, size, outline })
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `${preset.id}-labels.pdf`)
    } catch {
      setError(tx('Could not create the PDF.', 'Tidak dapat membuat PDF.'))
    }
  }
  const test = async () => {
    setError('')
    try {
      const { testPdf } = await import('@/lib/documents/labels-pdf')
      const bytes = await testPdf(preset)
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `${preset.id}-test.pdf`)
    } catch {
      setError(tx('Could not create the test page.', 'Tidak dapat membuat halaman uji.'))
    }
  }

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Prints address labels or envelopes from a list. It does not print directly: it makes a PDF at real size for your printer. It does not check postal codes.',
            'Mencetak label alamat atau amplop dari daftar. Tidak mencetak langsung: membuat PDF dengan ukuran asli untuk printer Anda. Tidak memeriksa kode pos.')}
        </p>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-6">
            <Section title={tx('Addresses', 'Alamat')}>
              <FilePicker accept=".csv,.txt,text/csv,text/plain" onFiles={onFile} label={tx('Load a CSV file', 'Muat berkas CSV')} hint={tx('name, address, city. Header row optional. Semicolon also works.', 'nama, alamat, kota. Baris judul boleh ada. Pemisah titik koma juga bisa.')} />
              <Field id="lp-csv" label={tx('Or paste rows', 'Atau tempel baris')}>
                <TextArea id="lp-csv" mono rows={7} value={csv} onChange={(e) => setCsv(e.target.value)} spellCheck={false} />
              </Field>
              <div className="flex flex-wrap gap-2">
                <Chip on={false} onClick={() => setCsv(SAMPLE)}>{tx('Sample list', 'Contoh daftar')}</Chip>
                <Chip on={false} onClick={() => setCsv('Kantor Hukum Amir\nJl. Sudirman 1\nJakarta Selatan\n')}>{tx('Single address', 'Satu alamat')}</Chip>
                <Chip on={false} onClick={() => setCsv('')}>{tx('Clear', 'Kosongkan')}</Chip>
              </div>
              {parsed.errors.map((e) => <Notice key={e} tone="error">{e}</Notice>)}
              <p className="text-xs text-d-muted">{tx(`${records.length} address(es), ${sheets} sheet(s).`, `${records.length} alamat, ${sheets} lembar.`)}</p>
            </Section>

            <Section title={tx('Sheet and layout', 'Lembar dan tata letak')}>
              <Field id="lp-preset" label={tx('Sheet or envelope', 'Lembar atau amplop')}>
                <Select id="lp-preset" value={presetId} onChange={(e) => choose(e.target.value)}>
                  {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </Field>
              <DataStamp data={presetData} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="lp-skip" label={tx('Skip first labels', 'Lewati label pertama')} hint={tx(`0 to ${per - 1}. For a partly used sheet.`, `0 sampai ${per - 1}. Untuk lembar yang sudah terpakai sebagian.`)}>
                  <TextInput id="lp-skip" type="number" min={0} max={per - 1} value={skip} onChange={(e) => setSkip(Number(e.target.value))} />
                </Field>
                <Field id="lp-size" label={tx('Text size (pt)', 'Ukuran teks (pt)')}>
                  <TextInput id="lp-size" type="number" min={6} max={16} step={0.5} value={size} onChange={(e) => setSize(Number(e.target.value))} />
                </Field>
              </div>
              <Switch checked={outline} onChange={setOutline} label={tx('Draw label outlines (for checking alignment)', 'Gambar garis batas label (untuk cek posisi)')} />
              <p className="text-xs text-d-muted">
                {tx(`Page ${pageW} x ${pageH} mm. Positions in mm from the top-left corner. Margins and gaps are a starting point: print the test page first.`,
                  `Halaman ${pageW} x ${pageH} mm. Posisi dalam mm dari pojok kiri atas. Margin dan jarak adalah titik awal: cetak halaman uji dulu.`)}
              </p>
            </Section>

            {error && <Notice tone="error">{error}</Notice>}
            <div className="flex flex-wrap gap-2">
              <Btn variant="primary" size="lg" onClick={pdf}><Download className="h-4 w-4" aria-hidden />{tx('Download PDF', 'Unduh PDF')}</Btn>
              <Btn size="lg" onClick={test}><Ruler className="h-4 w-4" aria-hidden />{tx('Test page', 'Halaman uji')}</Btn>
            </div>
            <p className="flex items-start gap-2 text-xs text-d-muted"><Printer className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />{tx('Open the PDF and print at 100% or "Actual size". Turn off "Fit to page".', 'Buka PDF lalu cetak 100% atau "Ukuran asli". Matikan "Sesuaikan ke halaman".')}</p>
          </div>

          <Section title={tx('Preview', 'Pratinjau')} actions={sheets > 1 && (
            <div className="flex items-center gap-2 text-sm">
              <Btn size="sm" disabled={shown === 0} onClick={() => setPage(shown - 1)}>{tx('Prev', 'Sebelumnya')}</Btn>
              <span aria-live="polite" className="tabular-nums">{shown + 1} / {sheets}</span>
              <Btn size="sm" disabled={shown >= sheets - 1} onClick={() => setPage(shown + 1)}>{tx('Next', 'Berikutnya')}</Btn>
            </div>
          )}>
            <div className="w-full rounded-d border border-d-border bg-white shadow-sm" style={{ containerType: 'inline-size', position: 'relative', aspectRatio: `${pageW} / ${pageH}` }}>
              {cells.map((c, i) => {
                const lines = onPage.get(shown * per + i) ?? []
                return (
                  <div
                    key={i}
                    className="absolute overflow-hidden text-black"
                    style={{
                      left: `${(c.x / pageW) * 100}%`, top: `${(c.y / pageH) * 100}%`,
                      width: `${(c.w / pageW) * 100}%`, height: `${(c.h / pageH) * 100}%`,
                      padding: `${(3 / pageW) * 100}cqw`,
                      boxShadow: outline ? 'inset 0 0 0 1px #b5b5b5' : undefined,
                      fontSize: `${fontCqw}cqw`, lineHeight: 1.25, fontFamily: 'Arial, Helvetica, sans-serif',
                    }}
                  >
                    {i < skipN && shown === 0 ? <span className="text-[#999]">{tx('skipped', 'dilewati')}</span> : lines.map((l, k) => <div key={k} className="truncate">{l}</div>)}
                  </div>
                )
              })}
            </div>
            <p className="flex items-center gap-2 text-xs text-d-muted"><Tags className="h-3.5 w-3.5" aria-hidden />{tx('Preview is to scale. Text is clipped to the label.', 'Pratinjau sesuai skala. Teks dipotong sesuai label.')}</p>
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
