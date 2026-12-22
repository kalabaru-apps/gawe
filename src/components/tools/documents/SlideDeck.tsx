'use client'

/** Markdown Slide Deck Studio. Slides split on `---`, rendered with marked + DOMPurify, presented or printed locally. */
import { useEffect, useMemo, useRef, useState, useCallback, useSyncExternalStore } from 'react'
import { Maximize, Printer, Download, ChevronLeft, ChevronRight, X, StickyNote } from 'lucide-react'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextArea, Select, Seg, Btn, Notice, Section } from '@/components/domain'
import { PrintSheet } from '@/components/tools/shared/PrintSheet'
import { downloadBlob } from '@/lib/imaging'
import { splitSlides, slideAtLine, slideCss, THEMES, type ThemeId } from '@/lib/docs/slides'

const SAMPLE = `# Welcome to Slide Studio
Write slides in Markdown. Separate slides with a line containing only three dashes.

Note: Greet the room. Mention that this deck lives only in the browser.

---

## Bullets and structure
- Headings become slide titles
- **Bold**, *italic* and \`inline code\` work
- Lists nest:
  - like this
  - and this

---

## A code block
\`\`\`js
function greet(name) {
  return \`Hello, \${name}!\`
}
// --- three dashes inside code do not split slides
\`\`\`

<!-- notes: Walk through the function slowly. -->

---

## A table
| Plan | Price | Seats |
|------|-------|-------|
| Free | $0 | 1 |
| Team | $12 | 10 |
| Business | $30 | 100 |

---

# Thank you
Press **P** to present, **N** for notes.

Note: Open for questions.
`

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

function Slide({ html }: { html: string }) {
  return (
    <div className="sl-wrap">
      <div className="sl" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  )
}

export default function SlideDeck({ onOutput, initialState }: ToolProps) {
  const [md, setMd] = useState(() => (typeof initialState?.md === 'string' && initialState.md.trim() ? initialState.md : SAMPLE))
  const [theme, setTheme] = useState<ThemeId>(() => (initialState?.theme && String(initialState.theme) in THEMES ? (initialState.theme as ThemeId) : 'light'))
  const [ratio, setRatio] = useState<'16:9' | '4:3'>(() => (initialState?.ratio === '4:3' ? '4:3' : '16:9'))
  const [cur, setCur] = useState(0)
  const [view, setView] = useState<'edit' | 'preview'>('edit')
  const [present, setPresent] = useState(false)
  const [notesOn, setNotesOn] = useState(false)
  const ready = useSyncExternalStore(() => () => {}, () => true, () => false)
  const overlay = useRef<HTMLDivElement>(null)
  const touch = useRef<{ x: number } | null>(null)

  const slides = useMemo(() => splitSlides(md), [md])
  const htmls = useMemo(
    () => (ready ? slides.map((s) => DOMPurify.sanitize(marked.parse(s.body, { async: false }) as string)) : slides.map(() => '')),
    [slides, ready],
  )
  const n = slides.length
  const idx = Math.min(cur, n - 1)
  const css = useMemo(() => slideCss(theme, ratio), [theme, ratio])

  useEffect(() => {
    onOutput({ md, theme, ratio }, { slides: n })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [md, theme, ratio])

  const go = useCallback((i: number) => setCur(Math.max(0, Math.min(n - 1, i))), [n])

  const followCursor = () => {
    const el = document.getElementById('sd-md') as HTMLTextAreaElement | null
    if (!el) return
    const line = el.value.slice(0, el.selectionStart).split('\n').length - 1
    setCur(slideAtLine(slides, line))
  }

  const startPresent = () => {
    setPresent(true)
    // ponytail: fullscreen is best effort, the overlay still fills the window if the API is blocked
    setTimeout(() => overlay.current?.requestFullscreen?.().catch(() => {}), 0)
  }
  const stopPresent = useCallback(() => {
    setPresent(false)
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
  }, [])

  useEffect(() => {
    const onFs = () => { if (!document.fullscreenElement) setPresent(false) }
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable
      if (present) {
        if (['ArrowRight', ' ', 'PageDown', 'Enter'].includes(e.key)) { e.preventDefault(); go(idx + 1) }
        else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); go(idx - 1) }
        else if (e.key === 'Home') go(0)
        else if (e.key === 'End') go(n - 1)
        else if (e.key === 'Escape') stopPresent()
        else if (e.key.toLowerCase() === 'n') setNotesOn((v) => !v)
      } else if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'p') {
        e.preventDefault()
        startPresent()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [present, idx, n, go, stopPresent])

  const stripKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); go(idx + 1); focusThumb(idx + 1) }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); go(idx - 1); focusThumb(idx - 1) }
  }
  const focusThumb = (i: number) => setTimeout(() => document.getElementById(`thumb-${Math.max(0, Math.min(n - 1, i))}`)?.focus(), 0)

  const exportHtml = () => {
    const w = ratio === '16:9' ? '16/9' : '4/3'
    const doc = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(slides[0]?.body.split('\n')[0].replace(/^#+\s*/, '') || 'Slides')}</title><style>
html,body{margin:0;height:100%;background:#000}
body{display:flex;align-items:center;justify-content:center}
.slide{display:none;width:min(100vw,calc(100vh*${ratio === '16:9' ? 16 / 9 : 4 / 3}))}
.slide.on{display:block}
${css}
.sl-wrap{aspect-ratio:${w}}
</style></head><body>
${htmls.map((h, i) => `<section class="slide${i === 0 ? ' on' : ''}"><div class="sl-wrap"><div class="sl">${h}</div></div></section>`).join('\n')}
<script>
// ponytail: simple script, no transitions
var s=[].slice.call(document.querySelectorAll('.slide')),i=0;
function show(n){i=Math.max(0,Math.min(s.length-1,n));s.forEach(function(e,k){e.className='slide'+(k===i?' on':'')});location.hash=i+1}
addEventListener('keydown',function(e){var k=e.key;if(k==='ArrowRight'||k===' '||k==='PageDown')show(i+1);else if(k==='ArrowLeft'||k==='PageUp')show(i-1);else if(k==='Home')show(0);else if(k==='End')show(s.length-1)});
addEventListener('click',function(e){show(e.clientX>innerWidth/2?i+1:i-1)});
if(+location.hash.slice(1))show(+location.hash.slice(1)-1);
</script></body></html>`
    downloadBlob(new Blob([doc], { type: 'text/html' }), 'slides.html')
  }

  const pageSize = ratio === '16:9' ? '297mm 167mm' : '297mm 223mm'
  const notes = slides[idx]?.notes

  return (
    <>
      <style>{css}</style>
      <Scroll className="print:hidden">
        <Column width="xl">
          <p className="text-sm text-d-muted">
            Write slides in Markdown, separate them with a line of <code>---</code>, then present, print or download them. Does not do animations, images from your disk or collaboration. Saved only in this browser.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <Seg label="Panel" value={view} onChange={setView} options={[{ value: 'edit', label: 'Edit' }, { value: 'preview', label: 'Preview' }]} className="lg:hidden" />
            <Field id="sd-theme" label="Theme" className="w-40"><Select id="sd-theme" value={theme} onChange={(e) => setTheme(e.target.value as ThemeId)}>
              {Object.entries(THEMES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
            </Select></Field>
            <Seg label="Aspect ratio" value={ratio} onChange={setRatio} options={[{ value: '16:9', label: '16:9' }, { value: '4:3', label: '4:3' }]} />
            <Btn variant="primary" size="lg" onClick={startPresent}><Maximize className="h-4 w-4" aria-hidden /> Present (P)</Btn>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className={`${view === 'edit' ? '' : 'hidden'} lg:block`}>
              <Field id="sd-md" label="Markdown" hint="Lines starting with Note: or <!-- notes: ... --> become speaker notes.">
                <TextArea
                  id="sd-md"
                  mono
                  rows={18}
                  spellCheck={false}
                  value={md}
                  onChange={(e) => { setMd(e.target.value); followCursor() }}
                  onSelect={followCursor}
                  onClick={followCursor}
                  onKeyUp={followCursor}
                  className="min-h-72"
                />
              </Field>
            </div>
            <div className={`${view === 'preview' ? '' : 'hidden'} flex flex-col gap-3 lg:flex`}>
              <Page className="p-3">
                <div className="overflow-hidden rounded border border-d-border" aria-label={`Slide ${idx + 1} of ${n}`}>
                  <Slide html={htmls[idx] ?? ''} />
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <Btn size="lg" onClick={() => go(idx - 1)} disabled={idx === 0}><ChevronLeft className="h-4 w-4" aria-hidden /> Previous</Btn>
                  <span className="text-sm tabular-nums text-d-muted" aria-live="polite">Slide {idx + 1} of {n}</span>
                  <Btn size="lg" onClick={() => go(idx + 1)} disabled={idx >= n - 1}>Next <ChevronRight className="h-4 w-4" aria-hidden /></Btn>
                </div>
              </Page>
              {notes ? <Notice tone="info"><span className="whitespace-pre-wrap"><strong>Notes:</strong> {notes}</span></Notice> : <p className="text-xs text-d-muted">No speaker notes on this slide.</p>}
            </div>
          </div>

          <Section title={`All slides (${n})`}>
            <div role="group" aria-label="Slides" onKeyDown={stripKey} className="flex gap-3 overflow-x-auto pb-2">
              {slides.map((_, i) => (
                <button
                  key={i}
                  id={`thumb-${i}`}
                  type="button"
                  onClick={() => go(i)}
                  aria-label={`Go to slide ${i + 1}`}
                  aria-current={i === idx}
                  tabIndex={i === idx ? 0 : -1}
                  className={`w-44 shrink-0 cursor-pointer rounded border-2 p-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent ${i === idx ? 'border-d-accent' : 'border-d-border'}`}
                >
                  <Slide html={htmls[i]} />
                  <span className="block bg-d-raised px-2 py-0.5 text-xs tabular-nums text-d-muted">{i + 1}</span>
                </button>
              ))}
            </div>
          </Section>

          <Section title="Export">
            <div className="flex flex-wrap gap-3">
              <Btn size="lg" onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden /> Print / Save as PDF</Btn>
              <Btn size="lg" onClick={() => downloadBlob(new Blob([md], { type: 'text/markdown' }), 'slides.md')}><Download className="h-4 w-4" aria-hidden /> Download .md</Btn>
              <Btn size="lg" onClick={exportHtml}><Download className="h-4 w-4" aria-hidden /> Download .html</Btn>
            </div>
            <p className="text-xs text-d-muted">Choose Save as PDF in the print dialog. One slide per page, set margins to None if your browser adds them. The .html file works offline with arrow keys.</p>
          </Section>
        </Column>
      </Scroll>

      <PrintSheet size={pageSize} orientation="" margin="0">
        {htmls.map((h, i) => (
          <div key={i} className={i < n - 1 ? 'break-after-page' : ''}><Slide html={h} /></div>
        ))}
      </PrintSheet>

      {present && (
        <div
          ref={overlay}
          role="dialog"
          aria-label="Presentation"
          className="fixed inset-0 z-50 flex touch-pan-y select-none flex-col items-center justify-center bg-black"
          onPointerDown={(e) => { touch.current = { x: e.clientX } }}
          onPointerUp={(e) => {
            const s = touch.current
            touch.current = null
            if (!s || (e.target as HTMLElement).closest('button')) return
            const dx = e.clientX - s.x
            if (Math.abs(dx) > 50) go(idx + (dx < 0 ? 1 : -1))
            else go(idx + (e.clientX > window.innerWidth / 2 ? 1 : -1))
          }}
        >
          <div className="absolute left-0 top-0 h-1 bg-white/80" style={{ width: `${((idx + 1) / n) * 100}%` }} />
          <div style={{ width: `min(100vw, calc(${notesOn && notes ? '80vh' : '100vh'} * ${ratio === '16:9' ? 16 / 9 : 4 / 3}))` }}>
            <Slide html={htmls[idx] ?? ''} />
          </div>
          {notesOn && (
            <div className="mt-3 max-h-[20vh] w-full max-w-3xl overflow-auto px-4 text-sm text-white/90 whitespace-pre-wrap">{notes || 'No notes for this slide.'}</div>
          )}
          <div className="absolute right-3 top-3 flex gap-2">
            <Btn size="lg" onClick={() => setNotesOn((v) => !v)} aria-pressed={notesOn}><StickyNote className="h-4 w-4" aria-hidden /> Notes (N)</Btn>
            <Btn size="lg" onClick={stopPresent}><X className="h-4 w-4" aria-hidden /> Exit (Esc)</Btn>
          </div>
          <div className="absolute bottom-3 right-4 rounded bg-black/60 px-2 py-1 text-sm tabular-nums text-white" aria-live="polite">{idx + 1} / {n}</div>
        </div>
      )}
    </>
  )
}
