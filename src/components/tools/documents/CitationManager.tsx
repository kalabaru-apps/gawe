'use client'

/** Citation & BibTeX Manager: reference library, APA 7 / MLA 9 / Chicago / IEEE / BibTeX output, BibTeX import. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Download, Plus, Trash2, ClipboardPaste, ArrowUp, ArrowDown, Search, Loader2, CheckCircle2, AlertCircle, Pencil } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextInput, TextArea, Select, Seg, Btn, IconBtn, CopyBtn, Section, Notice, Empty } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBlob } from '@/lib/imaging'
import {
  TYPES, FIELDS, containerLabel, blankRef, normalizeRefs, bibliography, inText, validateRef, parseBibtex,
  toHtml, toText, newId, type Ref, type RefType, type Style,
} from '@/lib/docs/citations'
import { detectIdentifiers, isbnDigits, missingFields, type Detected } from '@/lib/docs/lookup'
import { lookupOne, refFromLookup, mergeLookup } from '@/lib/docs/lookup-client'

const STYLES: { value: Style; label: string }[] = [
  { value: 'apa', label: 'APA 7' },
  { value: 'mla', label: 'MLA 9' },
  { value: 'chicago', label: 'Chicago' },
  { value: 'ieee', label: 'IEEE' },
  { value: 'bibtex', label: 'BibTeX' },
]

const LABELS: Record<string, string> = {
  edition: 'Edition (e.g. 2)', publisher: 'Publisher', place: 'Place', isbn: 'ISBN', doi: 'DOI', url: 'URL', month: 'Month', day: 'Day',
  volume: 'Volume', issue: 'Issue', pages: 'Pages (e.g. 45-67)', accessed: 'Accessed date',
}

const SAMPLE: Ref[] = [
  { ...blankRef('book'), id: 'sample-book', authors: 'Smith, John', title: 'The Art of Testing', publisher: 'Penguin', place: 'London', year: '2020' },
  { ...blankRef('article'), id: 'sample-article', authors: 'Smith, John\nDoe, Anne', title: 'Deep learning for tests', container: 'Journal of Software Testing', year: '2021', volume: '12', issue: '3', pages: '45-67', doi: '10.1000/xyz123' },
]

const KIND_LABEL: Record<Detected['kind'], string> = { doi: 'DOI', isbn: 'ISBN', arxiv: 'arXiv', url: 'Web page' }

interface LookupRow { key: string; state: 'ok' | 'dup' | 'fail'; text: string; id?: string; check?: string[]; notes?: string[]; blank?: Partial<Ref> & { type: RefType } }

/** Is this identifier already in the library? */
function inLibrary(refs: Ref[], d: Detected): Ref | undefined {
  const v = d.value.toLowerCase()
  return refs.find((r) =>
    d.kind === 'doi' ? r.doi.toLowerCase() === v
    : d.kind === 'isbn' ? isbnDigits(r.isbn) === d.value
    : d.kind === 'arxiv' ? r.doi.toLowerCase().endsWith(`arxiv.${v.replace(/v\d+$/, '')}`) || r.url.toLowerCase().includes(`arxiv.org/abs/${v}`)
    : r.url === d.value)
}

const saveText = (text: string, name: string, type: string) => downloadBlob(new Blob([text], { type: `${type};charset=utf-8` }), name)

export default function CitationManager({ onOutput, initialState }: ToolProps) {
  const [refs, setRefs] = useState<Ref[]>(() => {
    const saved = normalizeRefs(initialState?.refs)
    return saved.length || Array.isArray(initialState?.refs) ? saved : SAMPLE
  })
  const [style, setStyle] = useState<Style>(() => (STYLES.some((s) => s.value === initialState?.style) ? (initialState?.style as Style) : 'apa'))
  const [editId, setEditId] = useState<string | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [q, setQ] = useState('')
  const [importText, setImportText] = useState('')
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [newType, setNewType] = useState<RefType>('book')
  const [idText, setIdText] = useState('')
  const [busy, setBusy] = useState<{ n: number; total: number } | null>(null)
  const [rows, setRows] = useState<LookupRow[]>([])
  const [fillBusy, setFillBusy] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const refsNow = useRef(refs)
  useEffect(() => { refsNow.current = refs }, [refs])
  const found = useMemo(() => detectIdentifiers(idText), [idText])

  useEffect(() => {
    onOutput({ refs, style }, { count: refs.length })
  }, [refs, style, onOutput])

  const editing = refs.find((r) => r.id === editId) ?? null
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase()
    return s ? refs.filter((r) => `${r.authors} ${r.title} ${r.year} ${r.container}`.toLowerCase().includes(s)) : refs
  }, [refs, q])
  const chosen = picked.length ? refs.filter((r) => picked.includes(r.id)) : refs
  const lines = useMemo(() => bibliography(chosen, style), [chosen, style])
  const plain = lines.map(toText).join('\n\n')

  const patch = (id: string, p: Partial<Ref>) => setRefs((rs) => rs.map((r) => (r.id === id ? { ...r, ...p } : r)))
  const add = () => {
    const r = blankRef(newType)
    setRefs((rs) => [...rs, r])
    setEditId(r.id)
  }
  const dup = (r: Ref) => {
    const c = { ...r, id: newId(), title: r.title ? `${r.title} (copy)` : r.title }
    setRefs((rs) => [...rs.slice(0, rs.indexOf(r) + 1), c, ...rs.slice(rs.indexOf(r) + 1)])
    setEditId(c.id)
  }
  const del = (id: string) => {
    setRefs((rs) => rs.filter((r) => r.id !== id))
    setPicked((p) => p.filter((x) => x !== id))
    if (editId === id) setEditId(null)
  }
  const move = (id: string, d: -1 | 1) =>
    setRefs((rs) => {
      const i = rs.findIndex((r) => r.id === id)
      const j = i + d
      if (i < 0 || j < 0 || j >= rs.length) return rs
      const n = [...rs]
      ;[n[i], n[j]] = [n[j], n[i]]
      return n
    })
  const togglePick = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))

  const runImport = (text: string) => {
    const got = parseBibtex(text)
    if (!got.length) return setMsg({ tone: 'error', text: 'No BibTeX entries found. Entries start with @article{, @book{ and so on.' })
    setRefs((rs) => [...rs, ...got])
    setImportText('')
    setMsg({ tone: 'ok', text: `Imported ${got.length} reference${got.length === 1 ? '' : 's'}.` })
  }

  const copyRich = async () => {
    const html = lines.map((l) => `<p>${toHtml(l)}</p>`).join('')
    try {
      if (typeof ClipboardItem === 'undefined') throw new Error('no ClipboardItem')
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([plain], { type: 'text/plain' }) })])
      setMsg({ tone: 'ok', text: 'Copied with formatting.' })
    } catch {
      try {
        await navigator.clipboard.writeText(plain)
        setMsg({ tone: 'ok', text: 'This browser cannot copy formatting, so plain text was copied.' })
      } catch {
        setMsg({ tone: 'error', text: 'Copy was blocked. Select the text and copy it by hand.' })
      }
    }
  }

  const addPrefilled = (p: Partial<Ref> & { type: RefType }) => {
    const r = { ...blankRef(p.type), ...p, id: newId() }
    setRefs((rs) => [...rs, r])
    setEditId(r.id)
  }

  /** Look up every identifier in the box, one at a time, adding what is found. Failed lines stay in the box. */
  const findDetails = async () => {
    const { items, unknown } = detectIdentifiers(idText)
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setRows([{ key: 'offline', state: 'fail', text: 'You are offline. Looking things up needs a connection. You can still add a reference by hand.' }])
      return
    }
    const ac = new AbortController()
    abort.current = ac
    const out: LookupRow[] = unknown.map((u) => ({ key: u.raw, state: 'fail', text: `${u.raw}: ${u.reason}` }))
    const failed: string[] = unknown.map((u) => u.raw)
    setRows(out)
    let added = 0
    let lastId = ''
    for (let i = 0; i < items.length; i++) {
      const it = items[i]
      setBusy({ n: i + 1, total: items.length })
      const have = inLibrary(refsNow.current, it)
      if (have) { out.push({ key: it.raw, state: 'dup', text: `Already in your library: ${have.title || 'Untitled'}`, id: have.id }); setRows([...out]); continue }
      try {
        const res = await lookupOne(it, ac.signal)
        const ref = refFromLookup(res.ref)
        if (it.kind === 'doi' && !ref.doi) ref.doi = it.value
        if (it.kind === 'isbn' && !ref.isbn) ref.isbn = it.value
        ref.id = newId()
        setRefs((rs) => [...rs, ref])
        refsNow.current = [...refsNow.current, ref]
        added++
        lastId = ref.id
        out.push({ key: it.raw, state: 'ok', text: `Added “${ref.title || 'Untitled'}” from ${res.source}.`, id: ref.id, check: missingFields(res.ref), notes: res.notes })
      } catch (e) {
        if (ac.signal.aborted) { out.push({ key: it.raw, state: 'fail', text: 'Cancelled.' }); failed.push(it.raw); break }
        failed.push(it.raw)
        const blank: LookupRow['blank'] = it.kind === 'doi' ? { type: 'article', doi: it.value } : it.kind === 'isbn' ? { type: 'book', isbn: it.value } : it.kind === 'arxiv' ? { type: 'article', url: `https://arxiv.org/abs/${it.value}` } : { type: 'website', url: it.value }
        out.push({ key: it.raw, state: 'fail', text: `${it.raw}: ${e instanceof Error ? e.message : 'Could not look that up.'}`, blank })
      }
      setRows([...out])
      if (i < items.length - 1) await new Promise((r) => setTimeout(r, 150))
    }
    setRows([...out])
    setBusy(null)
    setIdText(failed.join('\n'))
    if (added === 1 && out.filter((r) => r.state === 'ok').length === 1 && !failed.length) setEditId(lastId)
  }

  const fillId: Detected | null = editing
    ? editing.doi ? { kind: 'doi', value: editing.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, ''), raw: editing.doi }
    : editing.isbn && isbnDigits(editing.isbn) ? { kind: 'isbn', value: isbnDigits(editing.isbn), raw: editing.isbn }
    : editing.type === 'website' && /^https?:\/\//i.test(editing.url) ? { kind: 'url', value: editing.url, raw: editing.url }
    : null
    : null

  const fillFromId = async () => {
    if (!editing || !fillId) return
    setFillBusy(true)
    setMsg(null)
    try {
      const res = await lookupOne(fillId)
      const data = refFromLookup(res.ref)
      setRefs((rs) => rs.map((r) => (r.id === editing.id ? mergeLookup(r, data) : r)))
      setMsg({ tone: 'ok', text: `Filled the empty fields from ${res.source}. Nothing you typed was changed.` })
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof Error ? e.message : 'Could not look that up.' })
    } finally {
      setFillBusy(false)
    }
  }

  const problems = editing ? validateRef(editing) : []

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          Keep a library of references and format them in APA 7, MLA 9, Chicago author-date, IEEE or BibTeX. Paste a DOI, ISBN, web address or arXiv ID and the details are filled in for you; looking things up needs a connection, everything else works offline. Check against your style guide; edge cases vary.
          Saved only in this browser.
        </p>

        <Page className="flex flex-col gap-3 p-4">
          <Section title="Add references">
            <Field id="cm-ids" label="DOI, ISBN, web address or arXiv ID" hint="Paste one or several, one per line. The details are filled in for you.">
              <TextArea id="cm-ids" rows={3} mono value={idText} onChange={(e) => setIdText(e.target.value)} placeholder={'10.1038/nature14539\n978-0-13-235088-4\nhttps://arxiv.org/abs/1706.03762'} spellCheck={false} />
            </Field>
            {idText.trim() && (
              <div className="flex flex-wrap gap-1.5 text-xs" aria-live="polite">
                {found.items.map((d, i) => (
                  <span key={i} className="max-w-full truncate rounded-full border border-d-border bg-d-surface px-2.5 py-1"><b>{KIND_LABEL[d.kind]}</b> {d.value}</span>
                ))}
                {found.unknown.map((u, i) => (
                  <span key={i} className="max-w-full truncate rounded-full border border-red-600/40 px-2.5 py-1 text-red-700 dark:text-red-300">Not recognised: {u.raw}</span>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Btn size="lg" variant="primary" disabled={!found.items.length || !!busy} onClick={() => void findDetails()}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Search className="h-4 w-4" aria-hidden />}
                {busy ? `Looking up ${busy.n} of ${busy.total}…` : found.items.length > 1 ? `Find details for ${found.items.length} references` : 'Find details'}
              </Btn>
              {busy && <Btn size="lg" onClick={() => abort.current?.abort()}>Cancel</Btn>}
              <span className="ml-auto hidden text-xs text-d-muted sm:inline">or add by hand:</span>
              <Select aria-label="New reference type" value={newType} onChange={(e) => setNewType(e.target.value as RefType)} className="h-11 w-44">
                {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </Select>
              <Btn size="lg" onClick={add}><Plus className="h-4 w-4" aria-hidden />Add blank</Btn>
            </div>
            <p className="text-xs text-d-muted">
              Only what you paste is sent: DOIs to Crossref, ISBNs to Open Library or Google Books. Web addresses and arXiv IDs go to this app&apos;s server, which loads the page for you because browsers cannot.
            </p>
            {rows.length > 0 && (
              <ul className="flex flex-col gap-2" aria-live="polite">
                {rows.map((r, i) => (
                  <li key={i} className={`flex flex-wrap items-start gap-2 rounded-d border p-2 text-sm ${r.state === 'fail' ? 'border-red-600/30 bg-red-600/10' : r.state === 'dup' ? 'border-d-border' : 'border-emerald-600/30 bg-emerald-600/10'}`}>
                    {r.state === 'fail' ? <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
                    <span className="min-w-0 flex-1 break-words">
                      {r.text}
                      {r.check && r.check.length > 0 && <span className="block text-xs text-d-muted">Check: {r.check.join(', ')} not found; add them by hand.</span>}
                      {r.notes?.map((n) => <span key={n} className="block text-xs text-d-muted">{n}</span>)}
                    </span>
                    {r.id && <Btn size="lg" variant="secondary" onClick={() => setEditId(r.id as string)}><Pencil className="h-4 w-4" aria-hidden />Edit</Btn>}
                    {r.blank && <Btn size="lg" variant="secondary" onClick={() => addPrefilled(r.blank as Partial<Ref> & { type: RefType })}>Add by hand</Btn>}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </Page>

        <Page className="flex flex-col gap-3 p-4">
          <Section title={`Library (${refs.length})`}>
            {refs.length > 1 && (
              <TextInput aria-label="Search references" placeholder="Search author, title, year" value={q} onChange={(e) => setQ(e.target.value)} className="min-h-11" />
            )}
            {refs.length === 0 ? (
              <Empty title="No references yet">Paste an identifier above, add one by hand, or import BibTeX below.</Empty>
            ) : shown.length === 0 ? (
              <p className="text-sm text-d-muted">No reference matches “{q}”.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {shown.map((r) => {
                  const n = refs.indexOf(r) + 1
                  const warn = validateRef(r).length
                  return (
                    <li key={r.id} className={`flex flex-wrap items-center gap-2 rounded-d border p-2 ${r.id === editId ? 'border-d-accent' : 'border-d-border'}`}>
                      <label className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center" title="Include in the bibliography (none ticked means all)">
                        <input type="checkbox" className="h-5 w-5 accent-d-accent" checked={picked.includes(r.id)} onChange={() => togglePick(r.id)} aria-label={`Include ${r.title || 'untitled'} in the bibliography`} />
                      </label>
                      <button type="button" onClick={() => setEditId(r.id === editId ? null : r.id)} className="min-h-11 min-w-0 flex-1 cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-d-accent">
                        <span className="block truncate text-sm font-medium">{r.title || 'Untitled'}</span>
                        <span className="block truncate text-xs text-d-muted">
                          {TYPES.find((t) => t.value === r.type)?.label} · {r.authors.split('\n')[0] || 'no author'} · {r.year || 'n.d.'}
                          {warn ? ` · ${warn} missing` : ''}
                        </span>
                        <span className="block truncate text-xs text-d-muted" dangerouslySetInnerHTML={{ __html: `In text: ${toHtml(inText(r, style, n))}` }} />
                      </button>
                      <IconBtn label={`Move ${r.title || 'untitled'} up`} className="h-11 w-11" disabled={n === 1} onClick={() => move(r.id, -1)}><ArrowUp className="h-4 w-4" aria-hidden /></IconBtn>
                      <IconBtn label={`Move ${r.title || 'untitled'} down`} className="h-11 w-11" disabled={n === refs.length} onClick={() => move(r.id, 1)}><ArrowDown className="h-4 w-4" aria-hidden /></IconBtn>
                      <Btn size="lg" variant="secondary" onClick={() => dup(r)} aria-label={`Duplicate ${r.title || 'untitled'}`}>Duplicate</Btn>
                      <Btn size="lg" variant="danger" onClick={() => del(r.id)} aria-label={`Delete ${r.title || 'untitled'}`}><Trash2 className="h-4 w-4" aria-hidden />Delete</Btn>
                    </li>
                  )
                })}
              </ul>
            )}
            {picked.length > 0 && (
              <p className="text-xs text-d-muted">
                {picked.length} selected. <button type="button" className="min-h-11 cursor-pointer underline" onClick={() => setPicked([])}>Clear selection (use all)</button>
              </p>
            )}
          </Section>
        </Page>

        {editing && (
          <Page className="flex flex-col gap-3 p-4">
            <Section title="Edit reference" actions={<Btn size="lg" variant="quiet" onClick={() => setEditId(null)}>Done</Btn>}>
              <Field id="cm-type" label="Type">
                <Select id="cm-type" value={editing.type} onChange={(e) => patch(editing.id, { type: e.target.value as RefType })} className="min-h-11">
                  {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </Select>
              </Field>
              {editing.type !== 'website' && (
                <Field id="cm-authors" label="Authors" hint="One per line as Last, First. For an organisation write {Name} in braces.">
                  <TextArea id="cm-authors" rows={3} value={editing.authors} onChange={(e) => patch(editing.id, { authors: e.target.value })} placeholder={'Smith, John\nDoe, Anne'} />
                </Field>
              )}
              {editing.type === 'website' && (
                <Field id="cm-authors" label="Authors (optional)" hint="One per line as Last, First, or {Organisation}.">
                  <TextArea id="cm-authors" rows={2} value={editing.authors} onChange={(e) => patch(editing.id, { authors: e.target.value })} />
                </Field>
              )}
              <Field id="cm-title" label="Title">
                <TextInput id="cm-title" value={editing.title} onChange={(e) => patch(editing.id, { title: e.target.value })} className="min-h-11" />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="cm-year" label="Year">
                  <TextInput id="cm-year" inputMode="numeric" maxLength={4} value={editing.year} onChange={(e) => patch(editing.id, { year: e.target.value })} className="min-h-11" placeholder="2020" />
                </Field>
                {FIELDS[editing.type].map((k) => (
                  <Field key={k} id={`cm-${k}`} label={k === 'container' ? containerLabel[editing.type] : LABELS[k]}>
                    <TextInput
                      id={`cm-${k}`}
                      type={k === 'accessed' ? 'date' : 'text'}
                      inputMode={k === 'day' || k === 'volume' || k === 'issue' ? 'numeric' : undefined}
                      value={editing[k] as string}
                      onChange={(e) => patch(editing.id, { [k]: e.target.value })}
                      className="min-h-11"
                    />
                  </Field>
                ))}
              </div>
              {fillId && (
                <div className="flex flex-wrap items-center gap-2">
                  <Btn size="lg" variant="secondary" disabled={fillBusy} onClick={() => void fillFromId()}>
                    {fillBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Search className="h-4 w-4" aria-hidden />}
                    Fill empty fields from its {KIND_LABEL[fillId.kind]}
                  </Btn>
                  <span className="text-xs text-d-muted">Only empty fields are filled.</span>
                </div>
              )}
              {problems.map((p) => <Notice key={p} tone="error">{p}</Notice>)}
              <p className="text-xs text-d-muted">
                Titles typed in Title Case are converted to sentence case where a style needs it. Proper nouns cannot be detected, so check them.
              </p>
            </Section>
          </Page>
        )}

        <Page className="flex flex-col gap-3 p-4">
          <Section
            title={`Bibliography (${chosen.length})`}
            actions={<Seg label="Citation style" value={style} onChange={setStyle} options={STYLES} />}
          >
            {lines.length === 0 ? (
              <p className="text-sm text-d-muted">Nothing to format yet.</p>
            ) : style === 'bibtex' ? (
              <pre className="overflow-auto rounded-d bg-d-surface p-3 font-mono text-xs leading-relaxed">{plain}</pre>
            ) : (
              <div className="flex flex-col gap-3 rounded-d bg-d-surface p-4 text-sm leading-relaxed">
                {lines.map((l, i) => (
                  <p key={i} className="pl-6 -indent-6" dangerouslySetInnerHTML={{ __html: toHtml(l) }} />
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <CopyBtn value={plain} label="Copy text" size="md" className="min-h-11" />
              {style !== 'bibtex' && <Btn size="lg" onClick={copyRich} disabled={!lines.length}><Copy className="h-4 w-4" aria-hidden />Copy with formatting</Btn>}
              <Btn size="lg" disabled={!lines.length} onClick={() => saveText(plain, 'references.txt', 'text/plain')}><Download className="h-4 w-4" aria-hidden />.txt</Btn>
              <Btn size="lg" disabled={!chosen.length} onClick={() => saveText(bibliography(chosen, 'bibtex').join('\n\n'), 'references.bib', 'application/x-bibtex')}><Download className="h-4 w-4" aria-hidden />.bib</Btn>
            </div>
            {style === 'ieee' && <p className="text-xs text-d-muted">IEEE numbers follow the order of your library. Use the up and down buttons to reorder.</p>}
            {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
          </Section>
        </Page>

        <Page className="flex flex-col gap-3 p-4">
          <Section title="Import BibTeX">
            <FilePicker accept=".bib,.txt,text/plain" label="Choose a .bib file" onFiles={async (f) => runImport(await f[0].text())} />
            <Field id="cm-import" label="Or paste BibTeX">
              <TextArea id="cm-import" rows={5} mono value={importText} onChange={(e) => setImportText(e.target.value)} placeholder={'@article{key,\n  author = {Last, First and Other, Name},\n  title = {A title},\n  year = {2020}\n}'} />
            </Field>
            <Btn size="lg" variant="primary" className="self-start" disabled={!importText.trim()} onClick={() => runImport(importText)}><ClipboardPaste className="h-4 w-4" aria-hidden />Import pasted text</Btn>
          </Section>
        </Page>
      </Column>
    </Scroll>
  )
}
