'use client'

import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, ArrowDown, ArrowUp, Bold, ChevronDown, FileText,
  Italic, Plus, RotateCcw, Search, Trash2, Undo2, X,
} from 'lucide-react'
import { Scroll, Column, Field, TextInput, TextArea, Select, Btn, Notice, Section, Seg } from '@/components/domain/kit'
import { DataStamp } from '@/components/domain/DataStamp'
import { ReviewPanel } from '@/components/domain/ReviewPanel'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { cn } from '@/lib/utils'
import { getLetter, LETTER_TEMPLATES } from '@/lib/letters/templates'
import { COMMON_FIELDS, validate, type LetterField, type LetterTemplate } from '@/lib/letters/engine'
import {
  BLANK_ID, BlankTemplate, DEFAULT_SETTINGS, addCustom, deleteBlock, fromDraft, groupTemplates,
  initialBlocks, moveBlock, resetOverride, resolveBlocks, restoreDeleted, searchTemplates, setOverride, setStyle,
  toDraft, toStyled, type Align, type BlockState, type LetterSettings, type ResolvedBlock,
} from '@/lib/letters/builder'
import { letterToDocx, letterToPdf, letterToText } from '@/lib/letters/styled-export'
import { downloadBlob } from '@/lib/image/util'
import type { DataFile } from '@/lib/data'

const today = () => new Date().toISOString().slice(0, 10)
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

function initialValues(tpl: LetterTemplate): Record<string, string> {
  const v: Record<string, string> = {}
  for (const f of [...COMMON_FIELDS, ...tpl.fields]) v[f.key] = ''
  v.tanggal = today()
  return v
}

const lookup = (id: string): LetterTemplate => (id === BLANK_ID ? BlankTemplate : getLetter(id) ?? BlankTemplate)

function readInitial(): { id: string; open: boolean } {
  if (typeof window === 'undefined') return { id: BLANK_ID, open: false }
  const t = new URLSearchParams(window.location.search).get('t')
  if (t && (t === BLANK_ID || getLetter(t))) return { id: t, open: false }
  return { id: BLANK_ID, open: true }
}

/** Only the template id goes in the address, never personal data. */
function syncUrl(id: string) {
  try {
    const u = new URL(window.location.href)
    u.searchParams.set('t', id)
    window.history.replaceState(window.history.state, '', u)
  } catch { /* address bar not available */ }
}

const focusSoon = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus())

const FONT_STACK = { serif: '"Times New Roman", Times, serif', sans: 'Arial, Helvetica, sans-serif' }
const ptToPx = (pt: number) => (pt * 96) / 72

/** Textarea that grows with its text and re-fits when the paper width or font changes. */
function AutoTextarea({ fit, ...p }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { fit: string }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const value = p.value
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const run = () => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px` }
    run()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(run)
    ro.observe(el)
    return () => ro.disconnect()
  }, [value, fit])
  return <textarea ref={ref} rows={1} {...p} />
}

function CtlBtn({ label, pressed, onClick, disabled, id, children }: {
  label: string; pressed?: boolean; onClick: () => void; disabled?: boolean; id?: string; children: React.ReactNode
}) {
  return (
    <button
      type="button"
      id={id}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'inline-flex h-8 min-w-8 cursor-pointer items-center justify-center gap-1 rounded border px-1.5 text-xs font-medium pointer-coarse:h-11 pointer-coarse:min-w-11',
        'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-40',
        pressed ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100',
      )}
    >
      {children}
    </button>
  )
}

const ALIGN_ICONS: { value: Align; Icon: typeof AlignLeft }[] = [
  { value: 'left', Icon: AlignLeft }, { value: 'center', Icon: AlignCenter },
  { value: 'right', Icon: AlignRight }, { value: 'justify', Icon: AlignJustify },
]

export default function LetterBuilder() {
  const tx = useInlineText()
  const [init] = useState(readInitial)
  const [tplId, setTplId] = useState(init.id)
  const tpl = lookup(tplId)
  const [pickerOpen, setPickerOpen] = useState(init.open)
  const [query, setQuery] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [tab, setTab] = useState<'details' | 'paper'>('details')
  const [values, setValues] = useState<Record<string, string>>(() => initialValues(lookup(init.id)))
  const [blocks, setBlocks] = useState<BlockState>(() => initialBlocks(lookup(init.id)))
  const [settings, setSettings] = useState<LetterSettings>(DEFAULT_SETTINGS)
  const [attempted, setAttempted] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)

  const errors = useMemo(() => validate(tpl, values), [tpl, values])
  const resolved = useMemo(() => resolveBlocks(tpl, values, blocks), [tpl, values, blocks])
  const model = useMemo(() => toStyled(tpl, values, resolved), [tpl, values, resolved])
  const found = useMemo(() => searchTemplates(LETTER_TEMPLATES, query), [query])
  const foundGroups = useMemo(() => groupTemplates(found).filter((g) => g.items.length > 0), [found])
  const showBlank = !query.trim() || searchTemplates([BlankTemplate], query).length > 0

  const letter = model.letter
  const base = `${tpl.id}-${values.tanggal || today()}`
  const fit = `${settings.font}-${settings.size}-${settings.spacing}`
  const paperStyle = { fontFamily: FONT_STACK[settings.font], fontSize: ptToPx(settings.size), lineHeight: settings.spacing }

  const choose = (id: string) => {
    setPickerOpen(false)
    setQuery('')
    if (id === tplId) return
    const next = lookup(id)
    setTplId(next.id)
    setValues(initialValues(next))
    setBlocks(initialBlocks(next))
    setAttempted(false)
    setMsg(null)
    syncUrl(next.id)
  }

  const setField = (key: string) => (v: string) => setValues((prev) => ({ ...prev, [key]: v }))
  const jump = (key: string) => { setTab('details'); focusSoon(`lf-${key}`) }

  const renderField = (f: LetterField) => {
    const label = tx(f.label, f.labelId)
    const hint = f.hint || f.hintId ? tx(f.hint ?? '', f.hintId ?? '') : undefined
    const id = `lf-${f.key}`
    const value = values[f.key] ?? ''
    const err = attempted && f.required && !value.trim() ? tx('Required', 'Wajib diisi') : undefined
    let control
    if (f.type === 'longtext') control = <TextArea id={id} rows={3} value={value} onChange={(e) => setField(f.key)(e.target.value)} placeholder={f.placeholder} />
    else if (f.type === 'choice') control = (
      <Select id={id} value={value} onChange={(e) => setField(f.key)(e.target.value)}>
        <option value="">{tx('Choose', 'Pilih')}</option>
        {f.options?.map((o) => <option key={o.value} value={o.value}>{tx(o.label, o.labelId)}</option>)}
      </Select>
    )
    else if (f.type === 'date') control = <TextInput id={id} type="date" value={value} onChange={(e) => setField(f.key)(e.target.value)} />
    else if (f.type === 'money') control = <TextInput id={id} inputMode="numeric" value={value} placeholder="1500000" onChange={(e) => setField(f.key)(e.target.value.replace(/[^\d]/g, ''))} />
    else if (f.type === 'number') control = <TextInput id={id} type="number" value={value} onChange={(e) => setField(f.key)(e.target.value)} />
    else control = <TextInput id={id} value={value} placeholder={f.placeholder} onChange={(e) => setField(f.key)(e.target.value)} />
    return <Field key={f.key} id={id} label={label + (f.required ? ' *' : '')} hint={hint} error={err}>{control}</Field>
  }

  // ---- exports ----
  const ready = errors.length === 0
  const note = (tone: 'ok' | 'error', text: string) => setMsg({ tone, text })
  const guard = (run: () => void | Promise<void>) => async () => {
    setMenuOpen(false)
    if (!ready) { setAttempted(true); setTab('details'); return }
    try { await run() } catch { note('error', tx('Export failed.', 'Ekspor gagal.')) }
  }
  const exportDocx = guard(() => downloadBlob(new Blob([letterToDocx(model, settings) as BlobPart], { type: DOCX_MIME }), `${base}.docx`))
  const exportPdf = guard(async () => downloadBlob(new Blob([(await letterToPdf(model, settings)) as BlobPart], { type: 'application/pdf' }), `${base}.pdf`))
  const exportTxt = () => { setMenuOpen(false); downloadBlob(new Blob([letterToText(model)], { type: 'text/plain' }), `${base}.txt`) }
  const copyText = async () => {
    setMenuOpen(false)
    try { await navigator.clipboard.writeText(letterToText(model)); note('ok', tx('Text copied.', 'Teks disalin.')) } catch { note('error', tx('Copy blocked by the browser.', 'Penyalinan diblokir peramban.')) }
  }
  const saveDraft = () => {
    setMenuOpen(false)
    downloadBlob(new Blob([JSON.stringify(toDraft(tpl.id, values, blocks, settings), null, 2)], { type: 'application/json' }), `${base}.json`)
    note('ok', tx('Draft file downloaded. It holds your letter text: keep it somewhere safe.', 'Berkas draf diunduh. Berisi isi surat Anda: simpan di tempat aman.'))
  }
  const openDraft = async (files: File[]) => {
    setMenuOpen(false)
    try {
      const d = fromDraft(JSON.parse(await files[0].text()))
      if (!d) { note('error', tx('This is not a Letter Builder draft file.', 'Ini bukan berkas draf Pembuat Surat.')); return }
      const next = d.templateId === BLANK_ID ? BlankTemplate : getLetter(d.templateId)
      if (!next) { note('error', tx('The template in this draft no longer exists.', 'Templat dalam draf ini tidak ada lagi.')); return }
      setTplId(next.id)
      setValues({ ...initialValues(next), ...d.values })
      setBlocks(d.blocks)
      setSettings({ font: d.settings.font, size: d.settings.size, spacing: d.settings.spacing, align: d.settings.align })
      setAttempted(false)
      syncUrl(next.id)
      note('ok', tx('Draft opened.', 'Draf dibuka.'))
    } catch { note('error', tx('This file could not be read.', 'Berkas ini tidak dapat dibaca.')) }
  }

  // ---- block editing ----
  const style = (key: string, patch: Parameters<typeof setStyle>[2]) => setBlocks((s) => setStyle(s, key, patch))
  const move = (key: string, dir: -1 | 1) => { setBlocks((s) => moveBlock(tpl, values, s, key, dir)); focusSoon(`mv-${key}-${dir}`) }
  const add = (afterKey?: string) => {
    const r = addCustom(tpl, blocks, afterKey)
    setBlocks(r.state)
    focusSoon(`blk-${r.key}`)
  }

  const stamp: DataFile<unknown> = { id: `letter/${tpl.id}`, asOf: '2026-12-25', status: 'draft', sources: tpl.sources, values: null }
  const tplName = tpl.id === BLANK_ID ? tx('Blank letter', 'Surat kosong') : tx(tpl.title, tpl.titleId)
  const headBtn = 'block w-full cursor-pointer rounded px-1 text-left whitespace-pre-wrap hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-blue-700'
  const ph = 'text-neutral-400'

  const renderBlock = (b: ResolvedBlock, i: number) => {
    const label = b.isList ? tx(`List item ${b.number}`, `Butir ${b.number}`) : tx(`Paragraph ${resolved.slice(0, i + 1).filter((x) => !x.isList).length}`, `Paragraf ${resolved.slice(0, i + 1).filter((x) => !x.isList).length}`)
    const align = b.style.align ?? settings.align
    return (
      <div key={b.key} className="group mb-[0.6em]">
        <div className="flex items-start gap-2">
          {b.isList && <span aria-hidden className="shrink-0 select-none">{b.number}.</span>}
          <AutoTextarea
            fit={fit}
            id={`blk-${b.key}`}
            aria-label={label}
            value={b.text}
            placeholder={tx('Write here', 'Tulis di sini')}
            onChange={(e) => setBlocks((s) => setOverride(s, b.key, e.target.value))}
            onKeyDown={(e) => {
              if (!(e.ctrlKey || e.metaKey) || e.altKey) return
              const k = e.key.toLowerCase()
              if (k === 'b') { e.preventDefault(); style(b.key, { bold: !b.style.bold }) }
              if (k === 'i') { e.preventDefault(); style(b.key, { italic: !b.style.italic }) }
            }}
            className="block w-full resize-none overflow-hidden rounded border-0 bg-transparent px-1 text-black outline-none placeholder:text-neutral-400 hover:bg-neutral-100 focus:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-blue-700"
            style={{ fontFamily: 'inherit', fontSize: 'inherit', lineHeight: 'inherit', textAlign: align, fontWeight: b.style.bold ? 700 : 400, fontStyle: b.style.italic ? 'italic' : 'normal' }}
          />
        </div>
        <div
          role="toolbar"
          aria-label={tx(`Formatting for ${label}`, `Format untuk ${label}`)}
          className="mt-1 flex flex-wrap items-center gap-1 font-sans opacity-0 transition-opacity focus-within:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"
          style={{ fontSize: 12, lineHeight: 1.2 }}
        >
          <CtlBtn label={tx('Bold (Ctrl+B)', 'Tebal (Ctrl+B)')} pressed={!!b.style.bold} onClick={() => style(b.key, { bold: !b.style.bold })}><Bold className="h-4 w-4" aria-hidden /></CtlBtn>
          <CtlBtn label={tx('Italic (Ctrl+I)', 'Miring (Ctrl+I)')} pressed={!!b.style.italic} onClick={() => style(b.key, { italic: !b.style.italic })}><Italic className="h-4 w-4" aria-hidden /></CtlBtn>
          {ALIGN_ICONS.map(({ value, Icon }) => (
            <CtlBtn key={value} label={tx(`Align ${value}`, { left: 'Rata kiri', center: 'Rata tengah', right: 'Rata kanan', justify: 'Rata kiri-kanan' }[value])} pressed={align === value} onClick={() => style(b.key, { align: value })}><Icon className="h-4 w-4" aria-hidden /></CtlBtn>
          ))}
          <CtlBtn id={`mv-${b.key}--1`} label={tx('Move up', 'Naikkan')} disabled={i === 0} onClick={() => move(b.key, -1)}><ArrowUp className="h-4 w-4" aria-hidden /></CtlBtn>
          <CtlBtn id={`mv-${b.key}-1`} label={tx('Move down', 'Turunkan')} disabled={i === resolved.length - 1} onClick={() => move(b.key, 1)}><ArrowDown className="h-4 w-4" aria-hidden /></CtlBtn>
          <CtlBtn label={tx('Delete', 'Hapus')} onClick={() => setBlocks((s) => deleteBlock(s, b.key))}><Trash2 className="h-4 w-4" aria-hidden /></CtlBtn>
          {b.edited && (
            <>
              <span className="rounded border border-neutral-400 px-1.5 py-0.5 text-neutral-700">{tx('Edited', 'Diubah')}</span>
              <CtlBtn label={tx('Reset to template text', 'Kembalikan ke teks templat')} onClick={() => setBlocks((s) => resetOverride(s, b.key))}><RotateCcw className="h-4 w-4" aria-hidden /><span>{tx('Reset to template text', 'Kembalikan ke teks templat')}</span></CtlBtn>
            </>
          )}
          <CtlBtn label={tx('Add paragraph below', 'Tambah paragraf di bawah')} onClick={() => add(b.key)}><Plus className="h-4 w-4" aria-hidden /><span>{tx('Add paragraph', 'Tambah paragraf')}</span></CtlBtn>
        </div>
      </div>
    )
  }

  const onPickerKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') { setPickerOpen(false); return }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const els = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-tpl], [data-search]'))
    const at = els.indexOf(document.activeElement as HTMLElement)
    const next = els[Math.min(els.length - 1, Math.max(0, at + (e.key === 'ArrowDown' ? 1 : -1)))]
    if (next) { e.preventDefault(); next.focus() }
  }
  const pickBtn = (t: LetterTemplate, title: string, sub: string) => (
    <button
      key={t.id}
      type="button"
      data-tpl
      aria-current={t.id === tplId}
      onClick={() => choose(t.id)}
      className="flex w-full cursor-pointer flex-col gap-0.5 rounded-d px-3 py-2 text-left hover:bg-d-border/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-d-accent pointer-coarse:min-h-11"
    >
      <span className="text-sm font-medium">{title}{t.id === tplId && <span className="ml-2 rounded border border-d-border px-1.5 text-xs font-normal">{tx('Current', 'Dipakai')}</span>}</span>
      <span className="text-xs text-d-muted">{sub}</span>
    </button>
  )

  return (
    <Scroll>
      <Column width="xl">
        <div className="space-y-2">
          <p className="text-sm">
            {tx(
              'Pick a template, fill in the details, then edit the wording right on the page. It does not give legal advice or check your facts.',
              'Pilih templat, isi data, lalu ubah kalimatnya langsung di halaman. Alat ini tidak memberi nasihat hukum dan tidak memeriksa kebenaran data Anda.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx(
              'Draft document. Not legal advice. Check current regulations, and use a licensed advocate or notary where the law requires one. Stays on your device.',
              'Dokumen draf. Bukan nasihat hukum. Periksa peraturan terkini, dan gunakan advokat atau notaris berizin bila hukum mewajibkan. Tetap di perangkat Anda.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx(
              'Letter text is personal data: it is never saved in the browser. Use Save draft to keep it as a file.',
              'Isi surat adalah data pribadi: tidak pernah disimpan di peramban. Gunakan Simpan draf untuk menyimpannya sebagai berkas.',
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full border border-d-border px-2 py-0.5">{tpl.status === 'reviewed' ? tx('Reviewed', 'Sudah ditinjau') : tx('Draft, not reviewed', 'Draf, belum ditinjau')}</span>
            {tpl.id !== BLANK_ID && <span className="rounded-full border border-d-border px-2 py-0.5">{tx(`Audience: ${tpl.audience}`, `Untuk: ${tpl.audience}`)}</span>}
          </div>
        </div>

        {/* toolbar */}
        <div role="toolbar" aria-label={tx('Letter toolbar', 'Bilah alat surat')} className="relative flex flex-wrap items-end gap-2 rounded-d border border-d-border bg-d-raised p-2">
          <Btn variant="primary" size="sm" className="pointer-coarse:h-11" onClick={() => setPickerOpen(true)} aria-haspopup="dialog" aria-label={tx(`Template: ${tplName}. Change`, `Templat: ${tplName}. Ganti`)}>
            <FileText className="h-4 w-4" aria-hidden />
            <span className="max-w-[14rem] truncate">{tx('Template', 'Templat')}: {tplName}</span>
          </Btn>
          <label className="flex flex-col text-xs text-d-muted">
            {tx('Font', 'Huruf')}
            <Select className="h-9 w-auto pointer-coarse:h-11" value={settings.font} onChange={(e) => setSettings((s) => ({ ...s, font: e.target.value as LetterSettings['font'] }))}>
              <option value="serif">{tx('Serif', 'Serif')}</option>
              <option value="sans">{tx('Sans', 'Sans')}</option>
            </Select>
          </label>
          <label className="flex flex-col text-xs text-d-muted">
            {tx('Size', 'Ukuran')}
            <Select className="h-9 w-auto pointer-coarse:h-11" value={settings.size} onChange={(e) => setSettings((s) => ({ ...s, size: Number(e.target.value) as LetterSettings['size'] }))}>
              {[10, 11, 12, 14].map((n) => <option key={n} value={n}>{n} pt</option>)}
            </Select>
          </label>
          <label className="flex flex-col text-xs text-d-muted">
            {tx('Line spacing', 'Spasi baris')}
            <Select className="h-9 w-auto pointer-coarse:h-11" value={settings.spacing} onChange={(e) => setSettings((s) => ({ ...s, spacing: Number(e.target.value) as LetterSettings['spacing'] }))}>
              {[1, 1.15, 1.5].map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
          </label>
          <label className="flex flex-col text-xs text-d-muted">
            {tx('Default align', 'Rata default')}
            <Select className="h-9 w-auto pointer-coarse:h-11" value={settings.align} onChange={(e) => setSettings((s) => ({ ...s, align: e.target.value as LetterSettings['align'] }))}>
              <option value="left">{tx('Left', 'Kiri')}</option>
              <option value="justify">{tx('Justify', 'Kiri-kanan')}</option>
            </Select>
          </label>
          {blocks.deleted.length > 0 && (
            <Btn size="sm" className="pointer-coarse:h-11" onClick={() => setBlocks((s) => restoreDeleted(s))}>
              <Undo2 className="h-4 w-4" aria-hidden />{tx('Restore deleted paragraphs', 'Pulihkan paragraf terhapus')} ({blocks.deleted.length})
            </Btn>
          )}
          <div className="relative ml-auto" onKeyDown={(e) => { if (e.key === 'Escape') setMenuOpen(false) }}>
            <Btn size="sm" className="pointer-coarse:h-11" aria-expanded={menuOpen} aria-haspopup="true" onClick={() => setMenuOpen((o) => !o)}>
              {tx('Export and draft', 'Ekspor dan draf')}<ChevronDown className="h-4 w-4" aria-hidden />
            </Btn>
            {menuOpen && (
              <div className="absolute right-0 z-30 mt-1 flex w-64 flex-col gap-1 rounded-d border border-d-border bg-d-surface p-2 shadow-lg">
                <Btn variant="quiet" className="justify-start pointer-coarse:h-11" onClick={exportDocx}>{tx('Download DOCX', 'Unduh DOCX')}</Btn>
                <Btn variant="quiet" className="justify-start pointer-coarse:h-11" onClick={exportPdf}>{tx('Download PDF', 'Unduh PDF')}</Btn>
                <Btn variant="quiet" className="justify-start pointer-coarse:h-11" onClick={exportTxt}>{tx('Download TXT', 'Unduh TXT')}</Btn>
                <Btn variant="quiet" className="justify-start pointer-coarse:h-11" onClick={copyText}>{tx('Copy text', 'Salin teks')}</Btn>
                <hr className="border-d-border" />
                <Btn variant="quiet" className="justify-start pointer-coarse:h-11" onClick={saveDraft}>{tx('Save draft (.json)', 'Simpan draf (.json)')}</Btn>
                <FilePicker accept=".json,application/json" onFiles={openDraft} label={tx('Open draft', 'Buka draf')} hint=".json" />
              </div>
            )}
          </div>
        </div>

        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        {attempted && errors.length > 0 && (
          <Notice tone="error"><ul className="list-disc pl-4">{errors.map((e) => <li key={e}>{e}</li>)}</ul></Notice>
        )}

        <div className="lg:hidden [&_button]:min-h-11">
          <Seg
            label={tx('Show', 'Tampilkan')}
            value={tab}
            onChange={setTab}
            options={[{ value: 'details', label: tx('Details', 'Isi data') }, { value: 'paper', label: tx('Paper', 'Kertas') }]}
          />
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <div className={cn('space-y-5', tab !== 'details' && 'hidden lg:block')}>
            <Section title={tx('Letter details', 'Isi surat')}>{COMMON_FIELDS.map(renderField)}</Section>
            {tpl.fields.length > 0 && <Section title={tx('Specific details', 'Isi khusus')}>{tpl.fields.map(renderField)}</Section>}
            <p className="text-xs text-d-muted">{tx(tpl.summary, tpl.summaryId)}</p>
            {tpl.id !== BLANK_ID && <DataStamp data={stamp} />}
          </div>

          <div className={cn('min-w-0 space-y-3', tab !== 'paper' && 'hidden lg:block')}>
            <article
              aria-label={tx('Letter paper', 'Kertas surat')}
              className="mx-auto w-full max-w-[794px] bg-white p-[7%] text-black shadow-md ring-1 ring-black/10"
              style={{ ...paperStyle, aspectRatio: '210 / 297' }}
            >
              <div className="mb-[0.8em] space-y-0.5">
                <button type="button" className={headBtn} onClick={() => jump(values.kota ? 'tanggal' : 'kota')}>
                  {[letter.place, letter.date].filter(Boolean).join(', ') || <span className={ph}>{tx('Place, date', 'Tempat, tanggal')}</span>}
                </button>
                {(letter.number || values.nomor === '') && (
                  <button type="button" className={headBtn} onClick={() => jump('nomor')}>{letter.number || <span className={ph}>{tx('Letter number (optional)', 'Nomor surat (opsional)')}</span>}</button>
                )}
                <button type="button" className={cn(headBtn, 'mt-[0.6em] font-bold')} onClick={() => jump('perihal')}>
                  {letter.subject ? `${tpl.lang === 'en' ? 'Subject:' : 'Perihal:'} ${letter.subject}` : <span className={cn(ph, 'font-normal')}>{tx('Subject', 'Perihal')}</span>}
                </button>
                <button type="button" className={cn(headBtn, 'mt-[0.6em]')} onClick={() => jump('kepada')}>
                  {letter.recipientLines.length ? letter.recipientLines.join('\n') : <span className={ph}>{tx('Recipient (name, address)', 'Kepada (nama, alamat)')}</span>}
                </button>
              </div>

              {resolved.map(renderBlock)}
              {resolved.length === 0 && (
                <button type="button" onClick={() => add()} className="mb-3 rounded border border-dashed border-neutral-400 px-2 py-1 font-sans text-xs text-neutral-700 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-blue-700">
                  <Plus className="mr-1 inline h-4 w-4" aria-hidden />{tx('Add paragraph', 'Tambah paragraf')}
                </button>
              )}

              <p className="px-1">{letter.closing}</p>
              <button type="button" className={cn(headBtn, 'mt-[3.5em] font-bold')} onClick={() => jump('nama_pengirim')}>
                {letter.signerName || <span className={cn(ph, 'font-normal')}>{tx('Your full name', 'Nama lengkap Anda')}</span>}
              </button>
              {(letter.signerTitle || values.jabatan_pengirim === '') && (
                <button type="button" className={headBtn} onClick={() => jump('jabatan_pengirim')}>{letter.signerTitle || <span className={ph}>{tx('Your position (optional)', 'Jabatan (opsional)')}</span>}</button>
              )}
            </article>
            <p className="text-xs text-d-muted">
              {tx('Click a header or signature line to edit it in Details. Click any paragraph to rewrite it; Ctrl+B and Ctrl+I format the paragraph.', 'Klik baris kop atau tanda tangan untuk mengubahnya di Isi data. Klik paragraf mana pun untuk menulis ulang; Ctrl+B dan Ctrl+I memformat paragraf.')}
            </p>
            <p className="text-xs text-d-muted">
              {tx('PDF uses standard fonts: characters outside Latin text become "?", and justified paragraphs print left-aligned. Word (.docx) keeps every character and justification.', 'PDF memakai font standar: karakter di luar Latin menjadi "?", dan paragraf rata kiri-kanan dicetak rata kiri. Word (.docx) menyimpan semua karakter dan rata kiri-kanan.')}
            </p>
          </div>
        </div>

        {tpl.id !== BLANK_ID && (
          <ReviewPanel templateId={tpl.id} sources={tpl.sources} items={[...tpl.body.map((l, i) => ({ id: `body-${i}`, label: `Paragraph ${i + 1}`, text: l })), ...(tpl.list ?? []).map((l, i) => ({ id: `list-${i}`, label: `Item ${i + 1}`, text: l }))]} />
        )}
      </Column>

      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-3 sm:p-8"
          onClick={(e) => { if (e.target === e.currentTarget) setPickerOpen(false) }}
        >
          <div role="dialog" aria-modal="true" aria-label={tx('Choose a template', 'Pilih templat')} onKeyDown={onPickerKey} className="flex max-h-[88vh] w-full max-w-xl flex-col rounded-d border border-d-border bg-d-surface text-d-ink shadow-xl">
            <div className="flex items-center gap-2 border-b border-d-border p-3">
              <Search className="h-4 w-4 shrink-0 text-d-muted" aria-hidden />
              <TextInput data-search autoFocus aria-label={tx('Search templates', 'Cari templat')} placeholder={tx('Search templates, e.g. resignation, kuasa', 'Cari templat, mis. pengunduran, kuasa')} value={query} onChange={(e) => setQuery(e.target.value)} />
              <button type="button" aria-label={tx('Close', 'Tutup')} onClick={() => setPickerOpen(false)} className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-d hover:bg-d-border/50 focus-visible:outline-2 focus-visible:outline-d-accent pointer-coarse:h-11 pointer-coarse:w-11">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <div className="overflow-y-auto p-2">
              {showBlank && pickBtn(BlankTemplate, tx('Blank letter', 'Surat kosong'), tx(BlankTemplate.summary, BlankTemplate.summaryId))}
              {foundGroups.map((g) => (
                <div key={g.key} role="group" aria-label={tx(g.label, g.labelId)} className="mt-2">
                  <h3 className="px-3 py-1 text-xs font-semibold uppercase tracking-wide text-d-muted">{tx(g.label, g.labelId)} ({g.items.length})</h3>
                  {g.items.map((t) => pickBtn(t, tx(t.title, t.titleId), tx(t.summary, t.summaryId)))}
                </div>
              ))}
              {foundGroups.length === 0 && !showBlank && <p className="p-4 text-sm text-d-muted">{tx('No template matches. Try another word, or start from a blank letter.', 'Tidak ada templat yang cocok. Coba kata lain, atau mulai dari surat kosong.')}</p>}
            </div>
          </div>
        </div>
      )}
    </Scroll>
  )
}
