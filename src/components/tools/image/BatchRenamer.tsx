'use client'

/** Batch File & EXIF Renamer. Rules and planning live in @/lib/image/rename. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, FileSpreadsheet, FlaskConical, Loader2, Package, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, Notice, Switch, Chip, TextInput, Select, Stage } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBlob, formatBytes } from '@/lib/image/util'
import { readMetadata } from '@/lib/image/exif'
import { zipBlobs } from '@/lib/zip'
import { DEFAULT_OPTS, TOKENS, csvMap, planRenames, readIso, type CaseMode, type FileInfo, type RenameOpts, type SortMode } from '@/lib/image/rename'

const MAX_FILES = 1000
const MAX_ROWS = 300
const MAX_ZIP = 500 * 1024 * 1024

interface Item { id: number; file: File | null; info: FileInfo }
let nextId = 1

const SAMPLE: FileInfo[] = [
  { name: 'IMG_0412.JPG', size: 3_200_000, modified: Date.UTC(2024, 5, 3), make: 'Canon', model: 'EOS R6', iso: 400, exifDate: '2024:06:03 09:14:22', w: 6000, h: 4000 },
  { name: 'IMG_0413.JPG', size: 3_100_000, modified: Date.UTC(2024, 5, 3), make: 'Canon', model: 'EOS R6', iso: 800, exifDate: '2024:06:03 09:15:02', w: 6000, h: 4000 },
  { name: 'IMG_0399.JPG', size: 2_900_000, modified: Date.UTC(2024, 5, 2), make: 'Canon', model: 'EOS R6', iso: 100, exifDate: '2024:06:02 17:40:10', w: 6000, h: 4000 },
  { name: 'Screenshot 2024-06-04.png', size: 480_000, modified: Date.UTC(2024, 5, 4), w: 1920, h: 1080 },
  { name: 'Holiday Plan FINAL.pdf', size: 120_000, modified: Date.UTC(2024, 4, 20) },
  { name: 'notes.TXT', size: 2_000, modified: Date.UTC(2024, 4, 21) },
]

function readOpts(st: Record<string, unknown> | undefined): RenameOpts {
  const o: Record<string, unknown> = { ...DEFAULT_OPTS }
  if (st) for (const k of Object.keys(DEFAULT_OPTS)) if (typeof st[k] === typeof (DEFAULT_OPTS as unknown as Record<string, unknown>)[k]) o[k] = st[k]
  const r = o as unknown as RenameOpts
  if (!['lower', 'upper', 'title', 'kebab', 'snake'].includes(r.caseMode)) r.caseMode = DEFAULT_OPTS.caseMode
  if (!['prefix', 'suffix'].includes(r.position)) r.position = DEFAULT_OPTS.position
  if (!['name', 'modified', 'exif'].includes(r.sort)) r.sort = DEFAULT_OPTS.sort
  r.pad = Math.min(10, Math.max(0, Math.trunc(r.pad) || 0))
  r.start = Math.trunc(r.start) || 0
  r.step = Math.trunc(r.step) || 1
  return r
}

async function describe(f: File): Promise<FileInfo> {
  const info: FileInfo = { name: f.name, size: f.size, modified: f.lastModified }
  if (f.type === 'image/jpeg' || /\.jpe?g$/i.test(f.name)) {
    try {
      const b = new Uint8Array(await f.slice(0, 262144).arrayBuffer()) // EXIF sits in the first segments
      const m = readMetadata(b)
      info.make = m.make; info.model = m.model; info.exifDate = m.date
      const iso = readIso(b)
      if (iso) info.iso = iso
    } catch { /* no EXIF, plain file */ }
  }
  return info
}

const badge = (s: string) => ({
  ok: ['Renamed', 'text-d-ink'], same: ['Unchanged', 'text-d-muted'], empty: ['Empty name', 'text-red-700 dark:text-red-300'],
  collision: ['Duplicate', 'text-red-700 dark:text-red-300'], fixed: ['Suffix added', 'text-amber-700 dark:text-amber-300'],
} as Record<string, [string, string]>)[s]

export default function BatchRenamer({ onOutput, initialState }: ToolProps) {
  const [o, setO] = useState<RenameOpts>(() => readOpts(initialState))
  const [items, setItems] = useState<Item[]>([])
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [zipMap, setZipMap] = useState(true)
  const out = useRef(onOutput)
  useEffect(() => { out.current = onOutput })
  const now = useMemo(() => new Date(), [])
  const patch = (p: Partial<RenameOpts>) => setO((x) => ({ ...x, ...p }))

  useEffect(() => {
    const t = setTimeout(() => out.current({ ...o }, {}), 800)
    return () => clearTimeout(t)
  }, [o])

  const real = items.length > 0
  const shown: Item[] = useMemo(() => (real ? items : SAMPLE.map((info) => ({ id: -1, file: null, info }))), [real, items])
  const plan = useMemo(() => planRenames(shown.map((i) => i.info), o, now), [shown, o, now])

  // Image sizes are only read when the template uses {w} or {h}.
  const needDims = o.tplOn && /\{[wh]\}/.test(o.template)
  useEffect(() => {
    if (!needDims) return
    const todo = items.filter((i) => i.file && i.file.type.startsWith('image/') && i.info.w === undefined)
    if (!todo.length) return
    let live = true
    ;(async () => {
      const got = new Map<number, { w: number; h: number }>()
      for (const it of todo) {
        try {
          const bm = await createImageBitmap(it.file!, { imageOrientation: 'from-image' })
          got.set(it.id, { w: bm.width, h: bm.height }); bm.close()
        } catch { got.set(it.id, { w: 0, h: 0 }) }
        if (!live) return
      }
      setItems((cur) => cur.map((i) => (got.has(i.id) ? { ...i, info: { ...i.info, ...got.get(i.id) } } : i)))
    })()
    return () => { live = false }
  }, [needDims, items])

  const add = async (files: File[]) => {
    setError(''); setNotice('')
    const room = MAX_FILES - items.length
    if (room <= 0) { setError(`Limit is ${MAX_FILES} files. Clear the list first.`); return }
    const take = files.slice(0, room)
    const added: Item[] = []
    for (const f of take) added.push({ id: nextId++, file: f, info: await describe(f) })
    setItems((cur) => [...cur, ...added])
    if (take.length < files.length) setNotice(`Added ${take.length} of ${files.length}: the limit is ${MAX_FILES} files.`)
  }

  const insertToken = (t: string) => {
    const el = document.getElementById('ren-template') as HTMLInputElement | null
    if (!el) { patch({ tplOn: true, template: o.template + t }); return }
    const a = el.selectionStart ?? o.template.length, b = el.selectionEnd ?? a
    patch({ tplOn: true, template: o.template.slice(0, a) + t + o.template.slice(b) })
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + t.length, a + t.length) })
  }

  const csv = () => csvMap(plan.rows.map((r) => ({ old: r.old, next: r.next })))
  const total = items.reduce((n, i) => n + i.info.size, 0)
  const canExport = real && plan.blocked === 0 && !plan.regexError
  const exportZip = async () => {
    if (total > MAX_ZIP) { setError(`These files total ${formatBytes(total)}. The ZIP is built in memory, so keep it under ${formatBytes(MAX_ZIP)} per batch.`); return }
    setBusy(true); setError('')
    try {
      const files = plan.rows.map((r) => ({ name: r.next, blob: items[r.index].file as Blob }))
      if (zipMap) files.push({ name: 'rename-map.csv', blob: new Blob([csv()], { type: 'text/csv' }) })
      downloadBlob(await zipBlobs(files), 'renamed-files.zip')
    } catch { setError('Could not build the ZIP. Try fewer files.') } finally { setBusy(false) }
  }

  const rules = (title: string, on: boolean, set: (v: boolean) => void, body: React.ReactNode) => (
    <Section title={title} actions={<Switch checked={on} onChange={set} label={`${title} on`} />}>{on && body}</Section>
  )
  const num = (label: string, v: number, set: (n: number) => void, min?: number, max?: number) => (
    <label className="flex flex-col gap-1 text-xs text-d-muted">{label}
      <TextInput type="number" mono value={v} min={min} max={max} onChange={(e) => set(Math.trunc(Number(e.target.value)) || 0)} />
    </label>
  )
  const changed = plan.rows.filter((r) => r.status !== 'same').length

  return (
    <Stage>
      <Scroll>
        <Column width="xl">
          <header>
            <h1 className="font-serif text-2xl font-semibold">Batch File &amp; EXIF Renamer</h1>
            <p className="mt-1 text-sm text-d-muted">Preview a rename for many files at once, using find/replace, case, counters and tokens such as the camera model or the date a photo was taken. Browsers cannot rename files on your disk, so you download renamed copies in a ZIP instead. EXIF is read from JPEG files only.</p>
          </header>

          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
            <div className="flex min-w-0 flex-col gap-3">
              <FilePicker accept="*/*" multiple onFiles={add} label="Drop files here or choose files" hint="Stays on your device. Any file type, photos work best." />
              {error && <Notice tone="error">{error}</Notice>}
              {notice && <Notice>{notice}</Notice>}
              {plan.regexError && <Notice tone="error">The pattern is not valid: {plan.regexError}</Notice>}
              {!real && <Notice><FlaskConical className="mr-1 inline h-3.5 w-3.5" aria-hidden />Sample list shown. Add your own files to replace it.</Notice>}
              {plan.blocked > 0 && <Notice tone="error">{plan.blocked} name{plan.blocked > 1 ? 's' : ''} need fixing before export: empty names or duplicates. Turn on &quot;Add -2, -3 to duplicates&quot; or change the rules.</Notice>}

              <div className="overflow-x-auto rounded-d border border-d-border bg-d-raised">
                <table className="w-full min-w-[34rem] text-left text-sm">
                  <caption className="sr-only">Rename preview</caption>
                  <thead className="border-b border-d-border text-xs text-d-muted">
                    <tr><th className="w-10 px-3 py-2 font-medium">#</th><th className="px-3 py-2 font-medium">Current name</th><th className="px-3 py-2 font-medium">New name</th><th className="w-28 px-3 py-2 font-medium">Status</th></tr>
                  </thead>
                  <tbody>
                    {plan.rows.slice(0, MAX_ROWS).map((r, i) => {
                      const [label, tone] = badge(r.status)
                      const bad = r.status === 'collision' || r.status === 'empty'
                      return (
                        <tr key={`${r.index}-${i}`} className={`border-b border-d-border/60 last:border-b-0 ${bad ? 'bg-red-600/10' : r.status === 'fixed' ? 'bg-amber-500/10' : ''}`}>
                          <td className="px-3 py-1.5 font-mono text-xs text-d-muted">{i + 1}</td>
                          <td className="max-w-[16rem] truncate px-3 py-1.5 text-d-muted" title={r.old}>{r.old}</td>
                          <td className={`max-w-[18rem] break-all px-3 py-1.5 font-mono text-[13px] ${r.status === 'same' ? 'text-d-muted' : 'font-medium'}`}>{r.next}{r.sanitised && <span className="ml-1 text-xs font-normal text-amber-700 dark:text-amber-300" title="Characters not allowed in file names were replaced">(cleaned)</span>}</td>
                          <td className={`px-3 py-1.5 text-xs ${tone}`}>{label}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-d-muted">
                {plan.rows.length} file{plan.rows.length === 1 ? '' : 's'} · {changed} renamed{real ? ` · ${formatBytes(total)}` : ''}
                {plan.rows.length > MAX_ROWS && ` · showing the first ${MAX_ROWS} here, the export includes all`}
              </p>
            </div>

            <aside className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
              <Section title="Order" actions={real ? <Btn size="sm" variant="quiet" onClick={() => { setItems([]); setNotice('') }}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Clear files</Btn> : undefined}>
                <label className="flex flex-col gap-1 text-xs text-d-muted">Sort files by (counters follow this order)
                  <Select value={o.sort} onChange={(e) => patch({ sort: e.target.value as SortMode })}>
                    <option value="name">File name</option><option value="modified">Modified date</option><option value="exif">EXIF date taken</option>
                  </Select>
                </label>
              </Section>

              {rules('Template with tokens', o.tplOn, (v) => patch({ tplOn: v }), (
                <>
                  <TextInput id="ren-template" aria-label="Name template" mono value={o.template} onChange={(e) => patch({ template: e.target.value })} />
                  <div className="flex flex-wrap gap-1" role="group" aria-label="Insert token">
                    {TOKENS.map((t) => <Chip key={t} on={false} onClick={() => insertToken(t)}>{t}</Chip>)}
                  </div>
                  <p className="text-xs text-d-muted">Replaces the name. The extension is kept unless the template contains {'{ext}'}. Missing data (no EXIF) becomes empty.</p>
                </>
              ))}

              {rules('Find and replace', o.findOn, (v) => patch({ findOn: v }), (
                <>
                  <TextInput aria-label="Find" placeholder="Find" mono value={o.find} onChange={(e) => patch({ find: e.target.value })} />
                  <TextInput aria-label="Replace with" placeholder="Replace with (use $1 for groups)" mono value={o.repl} onChange={(e) => patch({ repl: e.target.value })} />
                  <div className="flex gap-1.5">
                    <Chip on={o.regex} onClick={() => patch({ regex: !o.regex })} title="Treat Find as a regular expression">regex</Chip>
                    <Chip on={o.caseSens} onClick={() => patch({ caseSens: !o.caseSens })} title="Match upper and lower case exactly">Aa</Chip>
                  </div>
                </>
              ))}

              {rules('Change case', o.caseOn, (v) => patch({ caseOn: v }), (
                <div className="overflow-x-auto"><Seg label="Case style" value={o.caseMode} onChange={(v: CaseMode) => patch({ caseMode: v })} options={[{ value: 'lower', label: 'lower' }, { value: 'upper', label: 'UPPER' }, { value: 'title', label: 'Title' }, { value: 'kebab', label: 'kebab' }, { value: 'snake', label: 'snake' }]} /></div>
              ))}

              {rules('Prefix and suffix', o.affixOn, (v) => patch({ affixOn: v }), (
                <div className="grid grid-cols-2 gap-2">
                  <TextInput aria-label="Prefix" placeholder="Prefix" mono value={o.prefix} onChange={(e) => patch({ prefix: e.target.value })} />
                  <TextInput aria-label="Suffix" placeholder="Suffix" mono value={o.suffix} onChange={(e) => patch({ suffix: e.target.value })} />
                </div>
              ))}

              {rules('Counter', o.counterOn, (v) => patch({ counterOn: v }), (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    {num('Start', o.start, (n) => patch({ start: n }))}
                    {num('Step', o.step, (n) => patch({ step: n || 1 }))}
                    {num('Digits', o.pad, (n) => patch({ pad: Math.min(10, Math.max(0, n)) }), 0, 10)}
                  </div>
                  <div className="flex items-center gap-2">
                    <Seg label="Counter position" value={o.position} onChange={(v) => patch({ position: v })} options={[{ value: 'prefix', label: 'Before' }, { value: 'suffix', label: 'After' }]} />
                    <label className="flex items-center gap-1.5 text-xs text-d-muted">Joiner<TextInput aria-label="Joiner" mono value={o.sep} maxLength={3} onChange={(e) => patch({ sep: e.target.value })} className="w-14" /></label>
                  </div>
                </>
              ))}

              <Section title="Finishing">
                <Switch checked={o.extLower} onChange={(v) => patch({ extLower: v })} label="Lowercase extensions" />
                <Switch checked={o.autoSuffix} onChange={(v) => patch({ autoSuffix: v })} label="Add -2, -3 to duplicates" />
                <p className="text-xs text-d-muted">Characters that are illegal in file names are replaced with an underscore.</p>
              </Section>

              <Section title="Export">
                <Switch checked={zipMap} onChange={setZipMap} label="Include rename-map.csv in the ZIP" />
                <div className="flex flex-wrap gap-2">
                  <Btn variant="primary" disabled={!canExport || busy} onClick={exportZip}>{busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Package className="h-4 w-4" aria-hidden />} Download ZIP</Btn>
                  <Btn disabled={!real || !!plan.regexError} onClick={() => downloadBlob(new Blob([csv()], { type: 'text/csv' }), 'rename-map.csv')}><FileSpreadsheet className="h-4 w-4" aria-hidden /> Mapping CSV</Btn>
                </div>
                <p className="text-xs text-d-muted">{real ? 'The CSV lists old and new names. Swap its two columns to undo a rename.' : 'Add files to enable export.'} <Download className="inline h-3 w-3 align-[-1px]" aria-hidden /> Your originals are never changed.</p>
              </Section>
            </aside>
          </div>
        </Column>
      </Scroll>
    </Stage>
  )
}
