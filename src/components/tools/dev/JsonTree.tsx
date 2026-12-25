'use client'

/** JSON tree viewer: collapsible tree with type labels, key and value search, and copy of any node's JSON path. Children render only when their parent is open, and each level shows 200 at a time. Nothing is uploaded. */
import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Copy } from 'lucide-react'
import { Scroll, Column, Field, TextArea, TextInput, Btn, IconBtn, Notice, Section, Empty, Stat, Seg } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { formatPath } from '@/lib/dev/jsonpath'
import { kindOf, childrenOf, preview, countNodes, nodeId, ancestorIds, search, type Key, type Kind } from '@/lib/dev/json-tree'
import { cn } from '@/lib/utils'

const MAX_CHILDREN = 200
const MAX_BYTES = 10 * 1024 * 1024
const SAMPLE = `{
  "project": "gawe",
  "public": true,
  "versions": [1, 2.5, "beta"],
  "owner": { "name": "Ana", "email": null },
  "tools": [
    { "id": "json-tree", "enabled": true, "tags": ["json", "viewer"] },
    { "id": "jsonpath", "enabled": false, "tags": [] }
  ]
}`

const TYPE_CLASS: Record<Kind, string> = {
  object: 'text-violet-700 dark:text-violet-300',
  array: 'text-indigo-700 dark:text-indigo-300',
  string: 'text-emerald-700 dark:text-emerald-300',
  number: 'text-sky-700 dark:text-sky-300',
  boolean: 'text-amber-700 dark:text-amber-300',
  null: 'text-rose-700 dark:text-rose-300',
}

interface TreeProps {
  name: Key
  value: unknown
  path: Key[]
  depth: number
  open: Set<string>
  more: Record<string, number>
  onToggle: (id: string) => void
  onMore: (id: string, n: number) => void
  onCopy: (path: Key[]) => void
  copyLabel: string
  showMore: (shown: number, total: number) => string
}

function TreeNode(p: TreeProps) {
  const kind = kindOf(p.value)
  const isContainer = kind === 'object' || kind === 'array'
  const id = nodeId(p.path)
  const isOpen = isContainer && p.open.has(id)
  const kids = isOpen ? childrenOf(p.value) : []
  const limit = p.more[id] ?? MAX_CHILDREN
  return (
    <li aria-label={formatPath(p.path)}>
      <div data-node={id} className="flex min-h-9 items-center gap-2 py-0.5 sm:min-h-7" style={{ paddingLeft: Math.min(p.depth, 24) * 14 }}>
        {isContainer ? (
          <Btn size="sm" variant="quiet" className="h-8 w-8 shrink-0 px-0" aria-expanded={isOpen} aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${String(p.name)}`} onClick={() => p.onToggle(id)}>
            {isOpen ? <ChevronDown className="h-4 w-4" aria-hidden /> : <ChevronRight className="h-4 w-4" aria-hidden />}
          </Btn>
        ) : (
          <span className="w-8 shrink-0" aria-hidden />
        )}
        <span className="shrink-0 font-mono text-xs font-semibold">{String(p.name)}</span>
        <span className={cn('shrink-0 rounded-d border border-d-border px-1.5 text-[11px]', TYPE_CLASS[kind])}>{kind}</span>
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-d-muted">{preview(p.value, 120)}</span>
        <IconBtn label={p.copyLabel} onClick={() => p.onCopy(p.path)} className="shrink-0">
          <Copy className="h-3.5 w-3.5" aria-hidden />
        </IconBtn>
      </div>
      {isOpen && (
        <ul className="flex flex-col">
          {kids.slice(0, limit).map(([k, v]) => (
            <TreeNode key={String(k)} {...p} name={k} value={v} path={[...p.path, k]} depth={p.depth + 1} />
          ))}
          {kids.length > limit && (
            <li className="py-1" style={{ paddingLeft: (Math.min(p.depth, 24) + 1) * 14 + 32 }}>
              <Btn size="sm" variant="secondary" onClick={() => p.onMore(id, limit + MAX_CHILDREN)}>
                {p.showMore(limit, kids.length)}
              </Btn>
            </li>
          )}
        </ul>
      )}
    </li>
  )
}

export default function JsonTree() {
  const tx = useInlineText()
  const [text, setText] = useState(SAMPLE)
  const [open, setOpen] = useState<Set<string>>(() => new Set([nodeId([])]))
  const [more, setMore] = useState<Record<string, number>>({})
  const [query, setQuery] = useState('')
  const [mode, setMode] = useState<'key' | 'value' | 'both'>('both')
  const [copied, setCopied] = useState('')
  const [loadError, setLoadError] = useState('')

  const parsed = useMemo(() => {
    try {
      const value = JSON.parse(text) as unknown
      return { ok: true as const, value, nodes: countNodes(value) }
    } catch (e) {
      return { ok: false as const, error: (e as Error).message }
    }
  }, [text])

  const found = useMemo(() => (parsed.ok ? search(parsed.value, query, mode) : { matches: [], truncated: false }), [parsed, query, mode])

  const toggle = (id: string) => setOpen((prev) => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })

  const reveal = (path: Key[]) => {
    setOpen((prev) => new Set([...prev, ...ancestorIds(path)]))
    const id = nodeId(path)
    setTimeout(() => {
      document.querySelector<HTMLElement>(`[data-node="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center' })
    }, 0)
  }

  const copyPath = async (path: Key[]) => {
    const s = formatPath(path)
    try {
      await navigator.clipboard.writeText(s)
      setCopied(s)
    } catch {
      setCopied('')
    }
  }

  const load = async (f: File) => {
    setLoadError('')
    if (f.size > MAX_BYTES) { setLoadError(tx('This file is over 10 MB.', 'File ini lebih dari 10 MB.')); return }
    setText(await f.text())
    setOpen(new Set([nodeId([])]))
    setMore({})
  }

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-d-muted">
            {tx('Browse any JSON as a collapsible tree, search keys or values, and copy the JSON path of any node.', 'Telusuri JSON apa pun sebagai pohon yang bisa dilipat, cari key atau nilai, dan salin path JSON dari node mana pun.')}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Large files render one level at a time. The file stays on this device.', 'File besar dirender satu level setiap kali. File tetap di perangkat ini.')}
          </p>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-4">
            <FilePicker accept=".json,application/json" onFiles={(f) => load(f[0])} label={tx('Load a JSON file', 'Muat file JSON')} hint={tx('Up to 10 MB.', 'Maks. 10 MB.')} />
            {loadError && <Notice tone="error">{loadError}</Notice>}
            <Field id="jt-text" label={tx('Or paste JSON', 'Atau tempel JSON')}>
              <TextArea id="jt-text" mono rows={8} spellCheck={false} value={text} onChange={(e) => { setText(e.target.value); setOpen(new Set([nodeId([])])); setMore({}) }} />
            </Field>
            {parsed.ok && (
              <div className="grid grid-cols-2 gap-3">
                <Stat label={tx('Values', 'Nilai')} value={parsed.nodes.toLocaleString()} />
                <Stat label={tx('Characters', 'Karakter')} value={text.length.toLocaleString()} />
              </div>
            )}
            <Section title={tx('Search', 'Cari')}>
              <Field id="jt-q" label={tx('Find in keys or values', 'Cari di key atau nilai')}>
                <TextInput id="jt-q" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tx('for example: email', 'contoh: email')} />
              </Field>
              <Seg label={tx('Search in', 'Cari di')} value={mode} onChange={setMode} options={[{ value: 'both', label: tx('Both', 'Keduanya') }, { value: 'key', label: tx('Keys', 'Key') }, { value: 'value', label: tx('Values', 'Nilai') }]} className="self-start" />
              {query.trim() && (
                <p className="text-xs text-d-muted" aria-live="polite">
                  {found.matches.length} {tx('matches', 'hasil')}{found.truncated ? ` (${tx('first 200 shown', '200 pertama ditampilkan')})` : ''}
                </p>
              )}
              {found.matches.length > 0 && (
                <ul className="flex max-h-64 flex-col gap-1 overflow-auto">
                  {found.matches.map((m) => (
                    <li key={nodeId(m.path)}>
                      <Btn size="sm" variant="quiet" className="h-auto w-full justify-start py-1 text-left" onClick={() => reveal(m.path)}>
                        <span className="min-w-0 break-all font-mono text-xs">{m.key}</span>
                        <span className="min-w-0 truncate font-mono text-xs text-d-muted">{m.preview}</span>
                      </Btn>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
            {copied && <p className="text-xs text-d-muted" aria-live="polite">{tx('Copied', 'Disalin')}: <code className="font-mono">{copied}</code></p>}
          </div>

          <div className="mt-6 lg:mt-0">
            {!parsed.ok && <Notice tone="error">{tx('Not valid JSON', 'Bukan JSON yang valid')}: {parsed.error}</Notice>}
            {parsed.ok && (
              <div className="rounded-d border border-d-border bg-d-raised p-2">
                <ul aria-label={tx('JSON tree', 'Pohon JSON')} className="flex flex-col">
                  <TreeNode
                    name="$"
                    value={parsed.value}
                    path={[]}
                    depth={0}
                    open={open}
                    more={more}
                    onToggle={toggle}
                    onMore={(id, n) => setMore((m) => ({ ...m, [id]: n }))}
                    onCopy={copyPath}
                    copyLabel={tx('Copy JSON path', 'Salin path JSON')}
                    showMore={(shown, total) => tx(`Show next ${MAX_CHILDREN} (${shown} of ${total} shown)`, `Tampilkan ${MAX_CHILDREN} berikutnya (${shown} dari ${total} tampil)`)}
                  />
                </ul>
                {parsed.value === null || (typeof parsed.value === 'object' && Object.keys(parsed.value as object).length === 0) ? (
                  <Empty title={tx('Nothing inside', 'Kosong')}>{tx('This value has no children.', 'Nilai ini tidak punya isi.')}</Empty>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
