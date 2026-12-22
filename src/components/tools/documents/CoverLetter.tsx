'use client'

/** Cover Letter Builder: fields -> deterministic draft -> editable letter on paper -> print / .txt. No AI, all local. */
import { useEffect, useMemo, useState } from 'react'
import { Printer, Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextInput, TextArea, Select, Seg, Btn, CopyBtn, Notice, Section } from '@/components/domain'
import { PrintSheet } from '@/components/tools/shared/PrintSheet'
import { downloadBlob } from '@/lib/imaging'
import {
  type Letter, type Tone, type Template, type Paper, PAPERS, MARGIN_MM, SAMPLE_LETTER,
  todayISO, formatDate, lines, signoff, generateBody, wordCount, readingMinutes, wordHint, letterWarnings, letterToText,
} from '@/lib/docs/coverletter'

const FONT = { formal: 'Georgia, "Times New Roman", serif', modern: 'Arial, Helvetica, sans-serif', minimal: 'Arial, Helvetica, sans-serif' }

function LetterDoc({ f, body }: { f: Letter; body: string }) {
  const cw = PAPERS[f.paper].w - 2 * MARGIN_MM
  const size = ((f.template === 'minimal' ? 10.5 : 11) * 0.3528 / cw) * 100
  const contact = lines(f.contact)
  const recipient = [f.recipientName, f.recipientTitle, f.company, ...lines(f.address)].map((x) => x.trim()).filter(Boolean)
  const date = formatDate(f.date)
  const modern = f.template === 'modern'
  return (
    <div style={{ containerType: 'inline-size', width: '100%' }}>
      <div style={{ fontSize: `${size}cqw`, lineHeight: 1.45, fontFamily: FONT[f.template], color: '#111', background: '#fff' }}>
        {modern ? (
          <header style={{ borderBottom: '0.25em solid #1f3a5f', paddingBottom: '0.6em' }}>
            <h1 style={{ margin: 0, fontSize: '2em', lineHeight: 1.15, fontWeight: 700, color: '#1f3a5f' }}>{f.name}</h1>
            {contact.length > 0 && <p style={{ margin: '0.3em 0 0' }}>{contact.join('  |  ')}</p>}
          </header>
        ) : (
          <header style={{ textAlign: f.template === 'formal' ? 'right' : 'left' }}>
            {f.name.trim() && <p style={{ margin: 0, fontWeight: 700 }}>{f.name}</p>}
            {contact.map((l, i) => <p key={i} style={{ margin: 0 }}>{l}</p>)}
          </header>
        )}
        {date && <p style={{ margin: '1.6em 0 0' }}>{date}</p>}
        {recipient.length > 0 && <div style={{ margin: '1.2em 0 0' }}>{recipient.map((l, i) => <p key={i} style={{ margin: 0 }}>{l}</p>)}</div>}
        {f.role.trim() && f.template !== 'minimal' && <p style={{ margin: '1.2em 0 0', fontWeight: 700 }}>Re: {f.role}</p>}
        <div style={{ margin: '1.4em 0 0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{body}</div>
        <p style={{ margin: '1.4em 0 0' }}>{signoff(f.tone)}</p>
        <p style={{ margin: '2.2em 0 0', fontWeight: 700 }}>{f.name}</p>
      </div>
    </div>
  )
}

function T({ id, label, value, onChange, ...p }: { id: string; label: string; value: string; onChange: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'id'>) {
  return <Field id={id} label={label}><TextInput id={id} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" {...p} /></Field>
}

export default function CoverLetter({ onOutput, initialState }: ToolProps) {
  const [init] = useState(() => {
    const s = initialState?.f
    const f: Letter = { ...SAMPLE_LETTER, ...(s && typeof s === 'object' ? (s as Partial<Letter>) : {}) }
    if (!f.date) f.date = todayISO()
    const body = typeof initialState?.body === 'string' ? initialState.body : generateBody(f)
    return { f, body, dirty: initialState?.dirty === true }
  })
  const [f, setF] = useState<Letter>(init.f)
  const [body, setBody] = useState(init.body)
  const [dirty, setDirty] = useState(init.dirty)
  const [view, setView] = useState<'edit' | 'preview'>('edit')

  const set = (p: Partial<Letter>) => {
    const next = { ...f, ...p }
    setF(next)
    if (!dirty) setBody(generateBody(next))
  }
  const regenerate = () => {
    if (dirty && !window.confirm('This replaces the edits you made to the letter. Continue?')) return
    setBody(generateBody(f))
    setDirty(false)
  }

  const words = wordCount(body)
  const warnings = useMemo(() => letterWarnings(f, body), [f, body])
  const text = useMemo(() => letterToText(f, body), [f, body])

  useEffect(() => {
    onOutput({ f, body, dirty }, { words })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f, body, dirty])

  const editing = view === 'edit'
  const hide = (show: boolean) => (show ? 'flex flex-col gap-6' : 'hidden flex-col gap-6 lg:flex')

  return (
    <>
      <Scroll className="print:hidden">
        <Column width="xl">
          <p className="text-sm text-d-muted">
            Drafts a cover letter from your answers using fixed templates, then lets you edit it freely. It does not use AI, check facts or send anything. Saved only in this browser.
          </p>
          <Seg<'edit' | 'preview'> label="View" className="self-start lg:hidden" value={view} onChange={setView} options={[{ value: 'edit', label: 'Edit' }, { value: 'preview', label: 'Preview' }]} />

          <div className="grid items-start gap-6 lg:grid-cols-2">
            <div className={hide(editing)}>
              <Page>
                <Section title="About you">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <T id="cl-name" label="Your name" value={f.name} onChange={(v) => set({ name: v })} />
                    <T id="cl-date" label="Date" type="date" value={f.date} onChange={(v) => set({ date: v })} />
                  </div>
                  <Field id="cl-contact" label="Contact lines, one per line"><TextArea id="cl-contact" rows={3} value={f.contact} onChange={(e) => set({ contact: e.target.value })} /></Field>
                </Section>
              </Page>
              <Page>
                <Section title="Recipient and role">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <T id="cl-rname" label="Recipient name (optional)" value={f.recipientName} onChange={(v) => set({ recipientName: v })} />
                    <Field id="cl-sal" label="Salutation" hint="Used only with a recipient name.">
                      <Select id="cl-sal" value={f.salutation} onChange={(e) => set({ salutation: e.target.value })}>
                        <option value="">Full name (Dear Jane Smith)</option>
                        {['Ms.', 'Mr.', 'Mx.', 'Dr.'].map((s) => <option key={s}>{s}</option>)}
                      </Select>
                    </Field>
                    <T id="cl-rtitle" label="Recipient title" value={f.recipientTitle} onChange={(v) => set({ recipientTitle: v })} />
                    <T id="cl-company" label="Company" value={f.company} onChange={(v) => set({ company: v })} />
                    <T id="cl-role" label="Role applied for" value={f.role} onChange={(v) => set({ role: v })} />
                    <T id="cl-source" label="Where you found it" placeholder="a job board, a friend" value={f.source} onChange={(v) => set({ source: v })} />
                  </div>
                  <Field id="cl-addr" label="Company address lines (optional)"><TextArea id="cl-addr" rows={2} value={f.address} onChange={(e) => set({ address: e.target.value })} /></Field>
                </Section>
              </Page>
              <Page>
                <Section title="Your pitch">
                  <Field id="cl-ach" label="2 or 3 key achievements, one per line" hint="Numbers make them stronger.">
                    <TextArea id="cl-ach" rows={4} value={f.achievements} onChange={(e) => set({ achievements: e.target.value })} />
                  </Field>
                  <Field id="cl-why" label="Why this company (short)"><TextArea id="cl-why" rows={2} value={f.why} onChange={(e) => set({ why: e.target.value })} /></Field>
                  <Field id="cl-close" label="Closing line (optional)" hint="Leave empty to use the tone's default."><TextArea id="cl-close" rows={2} value={f.closing} onChange={(e) => set({ closing: e.target.value })} /></Field>
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-sm font-medium">Tone</span>
                      <Seg<Tone> label="Tone" value={f.tone} onChange={(v) => set({ tone: v })} options={[{ value: 'professional', label: 'Professional' }, { value: 'warm', label: 'Warm' }, { value: 'concise', label: 'Concise' }]} />
                    </div>
                    <Field id="cl-tpl" label="Layout" className="min-w-40 flex-1">
                      <Select id="cl-tpl" value={f.template} onChange={(e) => set({ template: e.target.value as Template })}>
                        <option value="formal">Formal block</option>
                        <option value="modern">Modern</option>
                        <option value="minimal">Minimal</option>
                      </Select>
                    </Field>
                  </div>
                </Section>
              </Page>
            </div>

            <div className={`lg:sticky lg:top-0 ${hide(!editing)}`}>
              <Page className="flex flex-col gap-3">
                <Section title="Letter text" actions={<Btn size="md" className="min-h-11" onClick={regenerate}>Regenerate from fields</Btn>}>
                  <label htmlFor="cl-body" className="sr-only">Letter text</label>
                  <TextArea id="cl-body" rows={14} value={body} onChange={(e) => { setBody(e.target.value); setDirty(true) }} />
                  {dirty && <Notice tone="info">You edited the text by hand, so changes to the fields no longer update it. Press Regenerate to start over.</Notice>}
                  <p className="text-sm" aria-live="polite">{wordHint(words)} Reading time about {readingMinutes(words)} min.</p>
                </Section>
                {warnings.length > 0 && <Notice tone="info"><ul className="list-disc pl-4">{warnings.map((w) => <li key={w}>{w}</li>)}</ul></Notice>}
                <div className="flex flex-wrap gap-2">
                  <Btn variant="primary" size="lg" onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden /> Print / Save as PDF</Btn>
                  <Btn size="lg" onClick={() => downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), 'cover-letter.txt')}><Download className="h-4 w-4" aria-hidden /> Download .txt</Btn>
                  <CopyBtn size="md" value={text} label="Copy text" className="min-h-11" />
                </div>
                <p className="text-xs text-d-muted">Choose Save as PDF in the print dialog.</p>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">Paper</span>
                  <Seg<Paper> label="Paper" value={f.paper} onChange={(v) => set({ paper: v })} options={[{ value: 'A4', label: 'A4' }, { value: 'Letter', label: 'Letter' }]} />
                </div>
                <div className="mx-auto w-full border border-d-border bg-white shadow-md" style={{ padding: `${(MARGIN_MM / PAPERS[f.paper].w) * 100}%`, aspectRatio: `${PAPERS[f.paper].w} / ${PAPERS[f.paper].h}` }}>
                  <LetterDoc f={f} body={body} />
                </div>
              </Page>
            </div>
          </div>
        </Column>
      </Scroll>
      <PrintSheet size={f.paper} margin={`${MARGIN_MM}mm`} id="letter-print"><LetterDoc f={f} body={body} /></PrintSheet>
    </>
  )
}
