'use client'

// Column Toolkit: an ordered list of column ops (split, merge, regex, fill, trim, case), then keep, order and rename.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Download, Plus, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextArea, TextInput, Select, Section, Btn, Chip, IconBtn, Notice, Stat, CopyBtn } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { parseCsv, toCsv, type Table } from '@/lib/data/table'
import { applyOp, normalizeSpec, applySpec, type ColumnOp, type OpError, type OutCol } from '@/lib/data/columns'
import type { CaseMode } from '@/lib/data/clean'

type Kind = ColumnOp['kind']
interface Draft {
  id: number
  kind: Kind
  col: number
  delim: string
  cols: number[]
  sep: string
  name: string
  pattern: string
  flags: string
  repl: string
  mode: CaseMode
}

const KINDS: Kind[] = ['split', 'merge', 'regex', 'fill', 'trim', 'case']
const MODES: CaseMode[] = ['upper', 'lower', 'title', 'sentence']
const EXAMPLE_TEXT = {
  split: 'nama lengkap,kota\nAna Putri Lestari,jakarta \nBudi Santoso,MEDAN\n',
  merge: 'depan,belakang,telepon\nAna,Putri,0812-3456-7890\n,Budi,0813 1111 2222\n',
  fill: 'divisi,karyawan\nKeuangan,Ana\n,Budi\nHukum,Citra\n,Dewi\n',
}
const blank = (id: number, kind: Kind): Draft => ({ id, kind, col: 0, delim: ' ', cols: [0], sep: ' ', name: 'gabungan', pattern: '\\s+', flags: 'g', repl: ' ', mode: 'title' })

function toOp(d: Draft): ColumnOp {
  switch (d.kind) {
    case 'split': return { kind: 'split', col: d.col, delimiter: d.delim }
    case 'merge': return { kind: 'merge', cols: d.cols, sep: d.sep, name: d.name }
    case 'regex': return { kind: 'regex', col: d.col, pattern: d.pattern, flags: d.flags, replacement: d.repl }
    case 'fill': return { kind: 'fill', col: d.col }
    case 'trim': return { kind: 'trim', col: d.col }
    case 'case': return { kind: 'case', col: d.col, mode: d.mode }
  }
}

function fromSaved(v: unknown, idx: number): Draft | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Partial<Draft>
  if (!KINDS.includes(o.kind as Kind)) return null
  const d = blank(idx + 1, o.kind as Kind)
  return {
    ...d,
    col: Number.isInteger(o.col) ? (o.col as number) : d.col,
    delim: typeof o.delim === 'string' ? o.delim : d.delim,
    cols: Array.isArray(o.cols) ? o.cols.filter((n): n is number => Number.isInteger(n)) : d.cols,
    sep: typeof o.sep === 'string' ? o.sep : d.sep,
    name: typeof o.name === 'string' ? o.name : d.name,
    pattern: typeof o.pattern === 'string' ? o.pattern : d.pattern,
    flags: typeof o.flags === 'string' ? o.flags : d.flags,
    repl: typeof o.repl === 'string' ? o.repl : d.repl,
    mode: MODES.includes(o.mode as CaseMode) ? (o.mode as CaseMode) : d.mode,
  }
}

/** Table before each op, so every op only offers columns that exist at its step. */
function stagesOf(src: Table, ops: ColumnOp[]) {
  const stages: Table[] = [src]
  let error: { index: number; code: OpError } | undefined
  for (let i = 0; i < ops.length; i++) {
    const cur = stages[i]
    if (error) { stages.push(cur); continue }
    const r = applyOp(cur, ops[i])
    if (r.error) { error = { index: i, code: r.error }; stages.push(cur); continue }
    stages.push(r.table)
  }
  return { stages, error }
}

export default function ColumnTools({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [text, setText] = useState(EXAMPLE_TEXT.split)
  const [drafts, setDrafts] = useState<Draft[]>(() => {
    const saved = Array.isArray(initialState?.ops) ? initialState.ops.map((v, i) => fromSaved(v, i)).filter((d): d is Draft => d !== null) : []
    return saved.length ? saved : [blank(1, 'split')]
  })
  const nextId = useRef(drafts.length + 1)

  const parsed = useMemo(() => parseCsv(text), [text])
  const src = parsed.table
  const ops = useMemo(() => drafts.map(toOp), [drafts])
  const { stages, error } = useMemo(() => stagesOf(src, ops), [src, ops])
  const out = stages[stages.length - 1]
  // Output names and order belong to one set of steps: a step change starts again from the defaults.
  const specKey = JSON.stringify(drafts) + '|' + out.header.join('\u0001')
  const [specState, setSpecState] = useState<{ key: string; cols: OutCol[] }>({ key: '', cols: [] })
  const spec = useMemo(() => (specState.key === specKey ? specState.cols : []), [specState, specKey])
  const cols = useMemo(() => normalizeSpec(spec, out.header), [spec, out.header])
  const setCols = (next: OutCol[]) => setSpecState({ key: specKey, cols: next })
  const result = useMemo(() => applySpec(out, cols), [out, cols])
  const csv = toCsv(result)

  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  const opsJson = JSON.stringify(drafts)
  const outCols = result.header.length
  useEffect(() => {
    emit.current(JSON.parse(opsJson) as Record<string, unknown>, { columns: outCols })
  }, [opsJson, outCols])

  const update = (id: number, patch: Partial<Draft>) => setDrafts((ds) => ds.map((d) => (d.id === id ? { ...d, ...patch } : d)))
  const move = (i: number, dir: -1 | 1) => setDrafts((ds) => {
    const j = i + dir
    if (j < 0 || j >= ds.length) return ds
    const next = [...ds]
    ;[next[i], next[j]] = [next[j], next[i]]
    return next
  })
  const moveCol = (i: number, dir: -1 | 1) => {
    const j = i + dir
    if (j < 0 || j >= cols.length) return
    const next = [...cols]
    ;[next[i], next[j]] = [next[j], next[i]]
    setCols(next)
  }
  const setCol = (i: number, patch: Partial<OutCol>) => setCols(cols.map((c, k) => (k === i ? { ...c, ...patch } : c)))

  const errorText = (code: OpError) => ({
    delimiter: tx('Split needs a delimiter.', 'Split perlu pemisah.'),
    pattern: tx('The regex pattern or flags are not valid.', 'Pola atau flag regex tidak valid.'),
    cols: tx('A chosen column does not exist at this step. Pick it again.', 'Kolom yang dipilih tidak ada di langkah ini. Pilih ulang.'),
    mode: tx('Unknown case mode.', 'Mode huruf tidak dikenal.'),
  })[code]

  const download = () => downloadBlob(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }), 'columns.csv')
  const label = (i: number, h: string) => `${i + 1}. ${h.trim() || `${tx('column', 'kolom')} ${i + 1}`}`

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-2">
          <p className="text-sm">
            {tx(
              'Splits, merges, regex-replaces, fills, trims and changes case of columns, then keeps, reorders and renames them. The preview updates as you type.',
              'Memecah, menggabung, mengganti regex, mengisi ke bawah, memangkas, dan mengubah huruf kolom, lalu memilih, mengurutkan, dan mengganti nama kolom. Pratinjau berubah saat Anda mengetik.',
            )}
          </p>
          <p className="text-xs text-d-muted">{tx('It works on pasted or loaded CSV only. It does not change the original text.', 'Hanya untuk CSV tempel atau muat. Teks asli tidak diubah.')}</p>
        </div>

        <div role="group" aria-label={tx('Try an example', 'Coba contoh')} className="flex flex-wrap gap-2">
          <Chip on={false} onClick={() => { setText(EXAMPLE_TEXT.split); setDrafts([blank(1, 'split'), { ...blank(2, 'trim'), col: -1 }]) }}>{tx('Split a name', 'Pecah nama')}</Chip>
          <Chip on={false} onClick={() => { setText(EXAMPLE_TEXT.merge); setDrafts([{ ...blank(1, 'merge'), cols: [0, 1], sep: ' ', name: 'nama' }, { ...blank(2, 'regex'), col: 2, pattern: '[\\s-]', flags: 'g', repl: '' }]) }}>{tx('Merge and clean phone', 'Gabung dan bersihkan telepon')}</Chip>
          <Chip on={false} onClick={() => { setText(EXAMPLE_TEXT.fill); setDrafts([{ ...blank(1, 'fill'), col: 0 }]) }}>{tx('Fill down a column', 'Isi ke bawah kolom')}</Chip>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-6">
            <Section title={tx('Input', 'Masukan')}>
              <FilePicker accept=".csv,.tsv,.txt,text/csv,text/plain" label={tx('Load a CSV file', 'Muat file CSV')} onFiles={(f) => { f[0].text().then(setText) }} />
              <Field id="ct-text" label={tx('Paste CSV', 'Tempel CSV')} hint={tx(`${src.rows.length} rows, ${src.header.length} columns`, `${src.rows.length} baris, ${src.header.length} kolom`)}>
                <TextArea id="ct-text" mono rows={6} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
              </Field>
              {parsed.error === 'quotes' && <Notice tone="error">{tx('A quoted field is not closed.', 'Ada kolom berkutip yang tidak tertutup.')}</Notice>}
            </Section>

            <Section title={tx('Steps', 'Langkah')} actions={
              <Btn size="sm" onClick={() => { setDrafts((ds) => [...ds, blank(nextId.current++, 'trim')]) }}>
                <Plus className="h-3.5 w-3.5" aria-hidden />{tx('Add step', 'Tambah langkah')}
              </Btn>
            }>
              {drafts.length === 0 && <Notice tone="info">{tx('No steps. The columns pass through unchanged.', 'Tanpa langkah. Kolom diteruskan apa adanya.')}</Notice>}
              {drafts.map((d, i) => {
                const h = stages[i]?.header ?? []
                const allOpt = d.kind !== 'split' && d.kind !== 'merge'
                return (
                  <fieldset key={d.id} className="flex flex-col gap-3 rounded-d border border-d-border p-3">
                    <legend className="px-1 text-xs font-semibold text-d-muted">{tx('Step', 'Langkah')} {i + 1}</legend>
                    <div className="flex flex-wrap items-end gap-2">
                      <Field id={`ct-kind-${d.id}`} label={tx('Action', 'Aksi')} className="min-w-36 flex-1">
                        <Select id={`ct-kind-${d.id}`} value={d.kind} onChange={(e) => update(d.id, { ...blank(d.id, e.target.value as Kind), kind: e.target.value as Kind })}>
                          <option value="split">{tx('Split by delimiter', 'Pecah dengan pemisah')}</option>
                          <option value="merge">{tx('Merge columns', 'Gabung kolom')}</option>
                          <option value="regex">{tx('Regex replace', 'Ganti regex')}</option>
                          <option value="fill">{tx('Fill down empty', 'Isi kosong ke bawah')}</option>
                          <option value="trim">{tx('Trim spaces', 'Pangkas spasi')}</option>
                          <option value="case">{tx('Change case', 'Ubah huruf')}</option>
                        </Select>
                      </Field>
                      <IconBtn label={tx('Move step up', 'Naikkan langkah')} onClick={() => move(i, -1)} disabled={i === 0}><ArrowUp className="h-4 w-4" aria-hidden /></IconBtn>
                      <IconBtn label={tx('Move step down', 'Turunkan langkah')} onClick={() => move(i, 1)} disabled={i === drafts.length - 1}><ArrowDown className="h-4 w-4" aria-hidden /></IconBtn>
                      <IconBtn label={tx('Remove step', 'Hapus langkah')} onClick={() => setDrafts((ds) => ds.filter((x) => x.id !== d.id))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                    </div>

                    {d.kind === 'merge' ? (
                      <div className="flex flex-col gap-3">
                        <fieldset className="flex flex-col gap-2">
                          <legend className="text-sm font-medium">{tx('Columns to merge, in order', 'Kolom yang digabung, berurutan')}</legend>
                          <div className="flex flex-wrap gap-2">
                            {h.map((c, ci) => (
                              <Chip key={ci} on={d.cols.includes(ci)} onClick={() => update(d.id, { cols: d.cols.includes(ci) ? d.cols.filter((x) => x !== ci) : [...d.cols, ci] })}>{label(ci, c)}</Chip>
                            ))}
                          </div>
                        </fieldset>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field id={`ct-sep-${d.id}`} label={tx('Separator', 'Pemisah')}><TextInput id={`ct-sep-${d.id}`} value={d.sep} onChange={(e) => update(d.id, { sep: e.target.value })} /></Field>
                          <Field id={`ct-name-${d.id}`} label={tx('New column name', 'Nama kolom baru')}><TextInput id={`ct-name-${d.id}`} value={d.name} onChange={(e) => update(d.id, { name: e.target.value })} /></Field>
                        </div>
                      </div>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field id={`ct-col-${d.id}`} label={tx('Column', 'Kolom')}>
                          <Select id={`ct-col-${d.id}`} value={d.col} onChange={(e) => update(d.id, { col: Number(e.target.value) })}>
                            {allOpt && <option value={-1}>{tx('All columns', 'Semua kolom')}</option>}
                            {h.map((c, ci) => <option key={ci} value={ci}>{label(ci, c)}</option>)}
                          </Select>
                        </Field>
                        {d.kind === 'split' && (
                          <Field id={`ct-delim-${d.id}`} label={tx('Delimiter', 'Pemisah')} hint={tx('Creates new columns _1, _2, ...', 'Membuat kolom baru _1, _2, ...')}>
                            <TextInput id={`ct-delim-${d.id}`} mono value={d.delim} onChange={(e) => update(d.id, { delim: e.target.value })} />
                          </Field>
                        )}
                        {d.kind === 'regex' && (<>
                          <Field id={`ct-pat-${d.id}`} label={tx('Pattern', 'Pola')}><TextInput id={`ct-pat-${d.id}`} mono value={d.pattern} onChange={(e) => update(d.id, { pattern: e.target.value })} /></Field>
                          <Field id={`ct-flags-${d.id}`} label={tx('Flags', 'Flag')} hint={tx('Global replace is always on', 'Ganti semua selalu aktif')}><TextInput id={`ct-flags-${d.id}`} mono value={d.flags} onChange={(e) => update(d.id, { flags: e.target.value })} /></Field>
                          <Field id={`ct-repl-${d.id}`} label={tx('Replace with', 'Ganti dengan')} hint={tx('Use $1 for a group', 'Pakai $1 untuk grup')}><TextInput id={`ct-repl-${d.id}`} mono value={d.repl} onChange={(e) => update(d.id, { repl: e.target.value })} /></Field>
                        </>)}
                        {d.kind === 'case' && (
                          <Field id={`ct-mode-${d.id}`} label={tx('Case', 'Huruf')}>
                            <Select id={`ct-mode-${d.id}`} value={d.mode} onChange={(e) => update(d.id, { mode: e.target.value as CaseMode })}>
                              <option value="upper">UPPER</option>
                              <option value="lower">lower</option>
                              <option value="title">Title Case</option>
                              <option value="sentence">Sentence case</option>
                            </Select>
                          </Field>
                        )}
                      </div>
                    )}
                  </fieldset>
                )
              })}
              {error && <Notice tone="error">{tx(`Step ${error.index + 1}: `, `Langkah ${error.index + 1}: `)}{errorText(error.code)}</Notice>}
            </Section>
          </div>

          <div className="flex flex-col gap-6">
            <Section title={tx('Output columns', 'Kolom keluaran')}>
              {cols.length === 0 && <Notice tone="info">{tx('No columns yet.', 'Belum ada kolom.')}</Notice>}
              <ul className="flex flex-col gap-2">
                {cols.map((c, i) => (
                  <li key={c.from} className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex h-11 items-center gap-2 text-sm sm:h-8">
                      <input type="checkbox" checked={c.keep} onChange={(e) => setCol(i, { keep: e.target.checked })} className="h-5 w-5" aria-label={tx(`Keep ${c.name}`, `Simpan ${c.name}`)} />
                    </label>
                    <TextInput aria-label={tx('Output name', 'Nama keluaran')} value={c.name} onChange={(e) => setCol(i, { name: e.target.value })} className="min-w-0 flex-1" />
                    <IconBtn label={tx('Move column up', 'Naikkan kolom')} onClick={() => moveCol(i, -1)} disabled={i === 0}><ArrowUp className="h-4 w-4" aria-hidden /></IconBtn>
                    <IconBtn label={tx('Move column down', 'Turunkan kolom')} onClick={() => moveCol(i, 1)} disabled={i === cols.length - 1}><ArrowDown className="h-4 w-4" aria-hidden /></IconBtn>
                  </li>
                ))}
              </ul>
            </Section>

            <Section title={tx('Preview', 'Pratinjau')} actions={
              <div className="flex gap-2">
                <CopyBtn value={csv} label={tx('Copy CSV', 'Salin CSV')} />
                <Btn size="sm" variant="primary" onClick={download} disabled={result.header.length === 0}><Download className="h-3.5 w-3.5" aria-hidden />{tx('Download CSV', 'Unduh CSV')}</Btn>
              </div>
            }>
              <div className="grid grid-cols-2 gap-4">
                <Stat label={tx('Rows', 'Baris')} value={result.rows.length} />
                <Stat label={tx('Columns out', 'Kolom keluar')} value={result.header.length} />
              </div>
              {result.header.length > 0 && (
                <div className="overflow-x-auto rounded-d border border-d-border">
                  <table className="min-w-full text-left text-xs">
                    <thead className="bg-d-raised">
                      <tr>{result.header.map((h, i) => <th key={i} scope="col" className="whitespace-nowrap border-b border-d-border px-2 py-1.5 font-semibold">{h}</th>)}</tr>
                    </thead>
                    <tbody>
                      {result.rows.slice(0, 8).map((r, ri) => (
                        <tr key={ri} className="border-b border-d-border/60 last:border-b-0">
                          {r.map((c, ci) => <td key={ci} className="whitespace-nowrap px-2 py-1.5 font-mono">{c}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {result.rows.length > 8 && <p className="text-xs text-d-muted">{tx(`Showing first 8 of ${result.rows.length} rows.`, `Menampilkan 8 dari ${result.rows.length} baris.`)}</p>}
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
