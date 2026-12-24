'use client'

/** Text to ASCII / Unicode tree, flow and sequence diagrams. Plain text in, plain text out. */
import { useEffect, useMemo, useState } from 'react'
import { Download, RotateCcw } from 'lucide-react'
import { Btn, Column, CopyBtn, Notice, Scroll, Seg, TextArea } from '@/components/domain'
import type { ToolProps } from '@/types'
import { downloadBlob } from '@/lib/image/util'
import { SAMPLES, parseFlow, parseTree, renderFlow, renderSequence, renderTree, type Direction, type Style } from '@/lib/visual/ascii'

type Tab = 'tree' | 'flow' | 'sequence'

const HELP: Record<Tab, { what: string; hint: string }> = {
  tree: { what: 'Indent to nest. Also reads markdown lists and pasted `tree` output.', hint: 'folder\n  file.txt' },
  flow: { what: 'One chain per line: Start -> Check? -> Done', hint: 'A -> B -> C' },
  sequence: { what: 'Alice -> Bob: Hello. Use --> for a reply.', hint: 'Alice -> Bob: Hello' },
}

export default function AsciiStudio({ onOutput, initialState }: ToolProps) {
  const i = (initialState ?? {}) as Record<string, unknown>
  const str = (k: string, d: string) => (typeof i[k] === 'string' ? (i[k] as string) : d)
  const [tab, setTab] = useState<Tab>(i.tab === 'flow' || i.tab === 'sequence' ? i.tab : 'tree')
  const [src, setSrc] = useState<Record<Tab, string>>({ tree: str('tree', SAMPLES.tree), flow: str('flow', SAMPLES.flow), sequence: str('sequence', SAMPLES.sequence) })
  const [style, setStyle] = useState<Style>(i.style === 'ascii' || i.style === 'rounded' ? i.style : 'unicode')
  const [dir, setDir] = useState<Direction>(i.dir === 'vertical' ? 'vertical' : 'horizontal')

  useEffect(() => { onOutput({ tab, ...src, style, dir }, {}) }, [tab, src, style, dir, onOutput])

  const out = useMemo(() => {
    try {
      const s = src[tab]
      if (tab === 'tree') return renderTree(parseTree(s), style)
      if (tab === 'flow') return renderFlow(parseFlow(s), dir, style)
      return renderSequence(s, style)
    } catch { return '' }
  }, [tab, src, style, dir])

  const empty = src[tab].trim() !== '' && out === ''

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-1">
          <p className="text-sm">Turn an outline, a chain of steps or a chat log into a text diagram you can paste into code comments, READMEs and docs.</p>
          <p className="text-sm text-d-muted">Simple layouts only: no branching graphs, no auto-routing. Stays on your device.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Seg label="Diagram type" value={tab} onChange={setTab} options={[{ value: 'tree', label: 'Tree' }, { value: 'flow', label: 'Flow' }, { value: 'sequence', label: 'Sequence' }]} />
          <Seg label="Line style" value={style} onChange={setStyle} options={[{ value: 'unicode', label: 'Unicode' }, { value: 'rounded', label: 'Rounded' }, { value: 'ascii', label: 'ASCII' }]} />
          {tab === 'flow' && <Seg label="Flow direction" value={dir} onChange={setDir} options={[{ value: 'horizontal', label: 'Horizontal' }, { value: 'vertical', label: 'Vertical' }]} />}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-2 rounded-d border border-d-border bg-d-raised p-4">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="ascii-in" className="text-sm font-medium">Input</label>
              <Btn size="sm" variant="quiet" onClick={() => setSrc((s) => ({ ...s, [tab]: SAMPLES[tab] }))}><RotateCcw className="h-3.5 w-3.5" aria-hidden /> Sample</Btn>
            </div>
            <TextArea id="ascii-in" mono rows={12} spellCheck={false} value={src[tab]} placeholder={HELP[tab].hint} onChange={(e) => setSrc((s) => ({ ...s, [tab]: e.target.value }))} className="min-h-48 whitespace-pre" />
            <p className="text-xs text-d-muted">{HELP[tab].what}</p>
          </div>
          <div className="flex min-w-0 flex-col gap-2 rounded-d border border-d-border bg-d-raised p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium">Output</h2>
              <div className="flex gap-2">
                <Btn size="sm" disabled={!out} onClick={() => downloadBlob(new Blob([out], { type: 'text/plain;charset=utf-8' }), `${tab}.txt`)}><Download className="h-3.5 w-3.5" aria-hidden /> .txt</Btn>
                <CopyBtn value={out} />
              </div>
            </div>
            <pre aria-label="Diagram output" tabIndex={0} className="min-h-48 flex-1 overflow-auto rounded-d border border-d-border bg-d-surface p-3 font-mono text-[13px] leading-snug focus-visible:outline-2 focus-visible:outline-d-accent">{out || ' '}</pre>
            {empty && <Notice tone="error">Nothing to draw. Check the input format shown below it.</Notice>}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
