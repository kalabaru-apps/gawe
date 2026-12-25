'use client'

/**
 * User Flow & Sitemap Builder. Screens are nodes, links are arrows; the layout is computed by layer.
 * It does not draw wireframes and does not read any live site.
 */

import { useState } from 'react'
import { Download, Plus, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { layeredLayout, sitemapTree, flowToSvg, toOpml, type FlowNode, type FlowEdge, type TreeNode } from '@/lib/uiux/flow'
import { Scroll, Column, Btn, Chip, Seg, Notice, Section, Field, TextInput, Select, Empty, IconBtn } from '@/components/domain/kit'

const uid = () => Math.random().toString(36).slice(2, 8)
const EXAMPLE_NODES: FlowNode[] = [
  { id: 'h', name: 'Home' }, { id: 'l', name: 'Login' }, { id: 's', name: 'Sign up' }, { id: 'd', name: 'Dashboard' }, { id: 'p', name: 'Profile' },
]
const EXAMPLE_EDGES: FlowEdge[] = [
  { from: 'h', to: 'l' }, { from: 'h', to: 's' }, { from: 'l', to: 'd' }, { from: 's', to: 'd' }, { from: 'd', to: 'p' },
]

function Tree({ nodes, depth = 0 }: { nodes: TreeNode[]; depth?: number }) {
  const tx = useInlineText()
  return (
    <ul className={depth ? 'ml-5 border-l border-d-border pl-3' : 'flex flex-col gap-2'}>
      {nodes.map((n, i) => (
        <li key={`${n.id}-${i}`} className="flex flex-col gap-1 py-0.5 text-sm">
          <span className={n.seeAlso ? 'text-d-muted' : 'font-medium'}>
            {n.name}{n.seeAlso && <span className="text-xs"> ({tx('see above', 'lihat di atas')})</span>}
          </span>
          {n.children.length > 0 && <Tree nodes={n.children} depth={depth + 1} />}
        </li>
      ))}
    </ul>
  )
}

export default function FlowSitemap({ initialState }: ToolProps) {
  const tx = useInlineText()
  const [nodes, setNodes] = useState<FlowNode[]>(EXAMPLE_NODES)
  const [edges, setEdges] = useState<FlowEdge[]>(EXAMPLE_EDGES)
  const [view, setView] = useState<'flow' | 'tree'>(initialState?.view === 'tree' ? 'tree' : 'flow')
  const [newName, setNewName] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [error, setError] = useState<string | null>(null)

  const layout = layeredLayout(nodes, edges)
  const svg = flowToSvg(nodes, edges, layout)
  const tree = sitemapTree(nodes, edges)
  const name = (id: string) => nodes.find((n) => n.id === id)?.name ?? '?'

  const addNode = () => {
    const n = newName.trim()
    if (!n) return setError(tx('Type a screen name first.', 'Ketik nama layar dulu.'))
    setError(null)
    setNodes((all) => [...all, { id: uid(), name: n }])
    setNewName('')
  }
  const addEdge = () => {
    if (!from || !to) return setError(tx('Pick both screens for the link.', 'Pilih kedua layar untuk tautan.'))
    if (from === to) return setError(tx('A screen cannot link to itself.', 'Layar tidak bisa menautkan ke dirinya sendiri.'))
    if (edges.some((e) => e.from === from && e.to === to)) return setError(tx('That link already exists.', 'Tautan itu sudah ada.'))
    setError(null)
    setEdges((all) => [...all, { from, to }])
  }
  const removeNode = (id: string) => {
    setNodes((all) => all.filter((n) => n.id !== id))
    setEdges((all) => all.filter((e) => e.from !== id && e.to !== id))
  }

  const exportSvg = () => downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), 'user-flow.svg')
  const exportOpml = () => downloadBlob(new Blob([toOpml('Sitemap', tree)], { type: 'text/x-opml' }), 'sitemap.opml')
  const exportPng = () => {
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas')
      c.width = img.naturalWidth * 2
      c.height = img.naturalHeight * 2
      const g = c.getContext('2d')
      if (!g) return
      g.drawImage(img, 0, 0, c.width, c.height)
      c.toBlob((b) => b && downloadBlob(b, 'user-flow.png'), 'image/png')
    }
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  }

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-semibold">{tx('User Flow & Sitemap Builder', 'Pembuat Alur Pengguna & Peta Situs')}</h2>
          <p className="text-sm text-d-muted">{tx('Maps screens and the links between them as a layered flow, and as a sitemap tree you can export to OPML.', 'Memetakan layar dan tautannya sebagai alur berlapis, serta peta situs berbentuk pohon yang bisa diekspor ke OPML.')}</p>
          <p className="text-sm text-d-muted">{tx('It does not draw screen designs and does not crawl a live site.', 'Tidak menggambar desain layar dan tidak memindai situs yang sudah online.')}</p>
        </header>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-d-muted">{tx('Try an example', 'Coba contoh')}:</span>
          <Chip on={false} onClick={() => { setNodes(EXAMPLE_NODES); setEdges(EXAMPLE_EDGES) }}>{tx('Sign-up flow', 'Alur daftar')}</Chip>
          <Chip on={false} onClick={() => { setNodes([{ id: 'a', name: 'Landing' }, { id: 'b', name: 'Pricing' }]); setEdges([{ from: 'a', to: 'b' }]) }}>{tx('Two pages', 'Dua halaman')}</Chip>
        </div>

        {error && <Notice tone="error">{error}</Notice>}

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-6">
          <div className="flex flex-col gap-5">
            <Section title={tx('Screens', 'Layar')}>
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <Field label={tx('New screen name', 'Nama layar baru')} id="fs-new">
                    <TextInput id="fs-new" value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addNode()} />
                  </Field>
                </div>
                <Btn className="self-end" onClick={addNode}><Plus className="h-4 w-4" aria-hidden />{tx('Add', 'Tambah')}</Btn>
              </div>
              {nodes.length === 0 && <Empty title={tx('No screens', 'Belum ada layar')} />}
              <ul className="flex flex-col gap-2">
                {nodes.map((n) => (
                  <li key={n.id} className="flex items-center gap-2">
                    <TextInput aria-label={tx('Screen name', 'Nama layar')} value={n.name} onChange={(e) => setNodes((all) => all.map((x) => (x.id === n.id ? { ...x, name: e.target.value } : x)))} />
                    <IconBtn label={tx(`Delete ${n.name}`, `Hapus ${n.name}`)} onClick={() => removeNode(n.id)}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                  </li>
                ))}
              </ul>
            </Section>

            <Section title={tx('Links', 'Tautan')}>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                <Field label={tx('From', 'Dari')} id="fs-from">
                  <Select id="fs-from" value={from} onChange={(e) => setFrom(e.target.value)}>
                    <option value="">{tx('Choose', 'Pilih')}</option>
                    {nodes.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
                  </Select>
                </Field>
                <Field label={tx('To', 'Ke')} id="fs-to">
                  <Select id="fs-to" value={to} onChange={(e) => setTo(e.target.value)}>
                    <option value="">{tx('Choose', 'Pilih')}</option>
                    {nodes.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
                  </Select>
                </Field>
                <Btn className="self-end" onClick={addEdge}><Plus className="h-4 w-4" aria-hidden />{tx('Link', 'Tautkan')}</Btn>
              </div>
              <ul className="flex flex-col gap-1 text-sm">
                {edges.map((e, i) => (
                  <li key={i} className="flex items-center justify-between gap-2 rounded-d border border-d-border px-3 py-2">
                    <span>{name(e.from)} → {name(e.to)}</span>
                    <IconBtn label={tx('Remove link', 'Hapus tautan')} onClick={() => setEdges((all) => all.filter((_, k) => k !== i))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                  </li>
                ))}
              </ul>
            </Section>
          </div>

          <div className="mt-6 flex flex-col gap-4 lg:mt-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Seg label={tx('View', 'Tampilan')} value={view} onChange={setView} options={[
                { value: 'flow', label: tx('Flow', 'Alur') },
                { value: 'tree', label: tx('Sitemap tree', 'Pohon peta situs') },
              ]} />
              <div className="flex flex-wrap gap-2">
                <Btn size="sm" onClick={exportSvg} disabled={nodes.length === 0}><Download className="h-3.5 w-3.5" aria-hidden />SVG</Btn>
                <Btn size="sm" onClick={exportPng} disabled={nodes.length === 0}><Download className="h-3.5 w-3.5" aria-hidden />PNG</Btn>
                <Btn size="sm" onClick={exportOpml} disabled={nodes.length === 0}><Download className="h-3.5 w-3.5" aria-hidden />OPML</Btn>
              </div>
            </div>
            {nodes.length === 0 ? (
              <Empty title={tx('Add a screen to see the map', 'Tambah layar untuk melihat peta')} />
            ) : view === 'flow' ? (
              <div className="overflow-auto rounded-d border border-d-border bg-white p-2">
                <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} alt={tx('User flow diagram', 'Diagram alur pengguna')} className="mx-auto block max-w-none" />
              </div>
            ) : (
              <div className="rounded-d border border-d-border bg-d-raised p-4">
                <Tree nodes={tree} />
              </div>
            )}
            <p className="text-xs text-d-muted">{tx('Layers go left to right by the longest path from a start screen. A link that loops back is drawn as an arrow but does not move screens.', 'Lapisan dari kiri ke kanan mengikuti jalur terpanjang dari layar awal. Tautan yang kembali memutar digambar sebagai panah, tetapi tidak memindahkan layar.')}</p>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
