'use client'

import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2, Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { Scroll, Column, Field, TextInput, TextArea, Btn, IconBtn, Notice, Section, CopyBtn } from '@/components/domain/kit'
import { band, compare, costPerEngagement, engagements, parsePosts, rateCard, roi, toCsv, type Creator } from '@/lib/marketing/influencer'

interface Row { id: string; name: string; followers: string; fee: string; posts: string }
let uid = 0
const nid = () => `c${++uid}`
const num = (s: string) => (Number.isFinite(Number(s)) && s.trim() !== '' ? Number(s) : 0)
const f = (n: number, d = 2) => new Intl.NumberFormat('en-US', { maximumFractionDigits: d }).format(n)

const EXAMPLE: Row[] = [
  { id: nid(), name: 'Creator A', followers: '50000', fee: '5000000', posts: '1800,120,40,60,22000,15000\n2100,150,55,80,26000,18000\n1500,90,30,45,18000,12500' },
  { id: nid(), name: 'Creator B', followers: '200000', fee: '15000000', posts: '3500,200,60,90,60000,45000\n2800,150,40,70,52000,40000' },
]

export default function InfluencerCalc({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [rows, setRows] = useState<Row[]>(EXAMPLE)
  const [bands, setBands] = useState({ low: '1', good: '3', high: '6' })
  const [a, setA] = useState({ cpm: String(initialState?.cpm ?? '50000'), cpe: String(initialState?.cpe ?? '1000'), flat: '0' })
  const [r, setR] = useState({ ctr: '1', conv: '2', aov: '150000' })

  const creators: Creator[] = useMemo(() => rows.map((x) => ({ name: x.name || '-', followers: num(x.followers), fee: num(x.fee), posts: parsePosts(x.posts) })), [rows])
  const ranked = useMemo(() => compare(creators), [creators])
  const b = { low: num(bands.low), good: num(bands.good), high: num(bands.high) }
  useEffect(() => { onOutput({ cpm: a.cpm, cpe: a.cpe }, { creators: ranked.length }) }, [a.cpm, a.cpe, ranked.length, onOutput])
  const bandLabel = { low: tx('Low', 'Rendah'), average: tx('Average', 'Rata-rata'), good: tx('Good', 'Baik'), excellent: tx('Excellent', 'Sangat baik') }
  const upd = (id: string, p: Partial<Row>) => setRows((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const csv = toCsv(ranked)

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Compare creators by engagement rate, cost per engagement and a rough rate card. ', 'Bandingkan kreator lewat engagement rate, biaya per engagement, dan perkiraan tarif. ')}
          {tx('Benchmarks and rates are your own assumptions, not market data.', 'Patokan dan tarif adalah asumsi Anda sendiri, bukan data pasar.')}
        </p>
        <div className="mt-4 lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-6">
          <div>
            <Section title={tx('Creators (up to 6)', 'Kreator (maks. 6)')} actions={<Btn size="sm" disabled={rows.length >= 6} onClick={() => setRows((l) => [...l, { id: nid(), name: '', followers: '', fee: '', posts: '' }])}><Plus className="h-4 w-4" aria-hidden />{tx('Add', 'Tambah')}</Btn>}>
              <div className="flex flex-col gap-3">
                {rows.map((x, n) => {
                  const ps = parsePosts(x.posts)
                  return (
                    <fieldset key={x.id} className="rounded-d border border-d-border bg-d-raised p-3">
                      <legend className="px-1 text-xs text-d-muted">{tx('Creator', 'Kreator')} {n + 1}</legend>
                      <div className="grid grid-cols-3 gap-2">
                        <Field id={`${x.id}-n`} label={tx('Name', 'Nama')}><TextInput id={`${x.id}-n`} value={x.name} onChange={(e) => upd(x.id, { name: e.target.value })} /></Field>
                        <Field id={`${x.id}-f`} label={tx('Followers', 'Pengikut')}><TextInput id={`${x.id}-f`} inputMode="numeric" value={x.followers} onChange={(e) => upd(x.id, { followers: e.target.value })} /></Field>
                        <Field id={`${x.id}-p`} label={tx('Fee', 'Tarif')}><TextInput id={`${x.id}-p`} inputMode="numeric" value={x.fee} onChange={(e) => upd(x.id, { fee: e.target.value })} /></Field>
                      </div>
                      <Field id={`${x.id}-posts`} label={tx('Posts: likes, comments, shares, saves, views, reach', 'Unggahan: suka, komentar, bagikan, simpan, tayangan, jangkauan')} hint={tx('One post per line. Reach is optional.', 'Satu unggahan per baris. Jangkauan opsional.')} className="mt-2">
                        <TextArea id={`${x.id}-posts`} rows={3} mono value={x.posts} onChange={(e) => upd(x.id, { posts: e.target.value })} />
                      </Field>
                      <div className="mt-2 flex items-center justify-between text-xs text-d-muted">
                        <span>{ps.length} {tx('posts read', 'unggahan terbaca')}</span>
                        <IconBtn label={tx('Remove creator', 'Hapus kreator')} className="h-11 w-11" onClick={() => setRows((l) => l.filter((y) => y.id !== x.id))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                      </div>
                    </fieldset>
                  )
                })}
              </div>
            </Section>
          </div>
          <div className="mt-4 lg:mt-0">
            <Section title={tx('Assumptions (editable)', 'Asumsi (bisa diubah)')}>
              <div className="grid grid-cols-3 gap-2">
                <Field id="ic-low" label={tx('Low below %', 'Rendah di bawah %')}><TextInput id="ic-low" inputMode="decimal" value={bands.low} onChange={(e) => setBands({ ...bands, low: e.target.value })} /></Field>
                <Field id="ic-good" label={tx('Good from %', 'Baik mulai %')}><TextInput id="ic-good" inputMode="decimal" value={bands.good} onChange={(e) => setBands({ ...bands, good: e.target.value })} /></Field>
                <Field id="ic-high" label={tx('Excellent from %', 'Sangat baik mulai %')}><TextInput id="ic-high" inputMode="decimal" value={bands.high} onChange={(e) => setBands({ ...bands, high: e.target.value })} /></Field>
                <Field id="ic-cpm" label="CPM"><TextInput id="ic-cpm" inputMode="decimal" value={a.cpm} onChange={(e) => setA({ ...a, cpm: e.target.value })} /></Field>
                <Field id="ic-cpe" label="CPE"><TextInput id="ic-cpe" inputMode="decimal" value={a.cpe} onChange={(e) => setA({ ...a, cpe: e.target.value })} /></Field>
                <Field id="ic-flat" label={tx('Flat fee', 'Tarif flat')}><TextInput id="ic-flat" inputMode="decimal" value={a.flat} onChange={(e) => setA({ ...a, flat: e.target.value })} /></Field>
                <Field id="ic-ctr" label={tx('Click rate %', 'Klik %')}><TextInput id="ic-ctr" inputMode="decimal" value={r.ctr} onChange={(e) => setR({ ...r, ctr: e.target.value })} /></Field>
                <Field id="ic-conv" label={tx('Conversion %', 'Konversi %')}><TextInput id="ic-conv" inputMode="decimal" value={r.conv} onChange={(e) => setR({ ...r, conv: e.target.value })} /></Field>
                <Field id="ic-aov" label={tx('Order value', 'Nilai pesanan')}><TextInput id="ic-aov" inputMode="decimal" value={r.aov} onChange={(e) => setR({ ...r, aov: e.target.value })} /></Field>
              </div>
              <p className="mt-2 text-xs text-d-muted">{tx('Bands are rules of thumb and differ by platform and audience size. CPM = cost per 1,000 views, CPE = cost per engagement.', 'Rentang adalah patokan kasar dan berbeda per platform dan ukuran audiens. CPM = biaya per 1.000 tayangan, CPE = biaya per engagement.')}</p>
            </Section>
          </div>
        </div>
        <Section title={tx('Ranking', 'Peringkat')} actions={<div className="flex gap-2"><Btn size="sm" onClick={() => downloadBlob(new Blob([csv], { type: 'text/csv' }), 'creators.csv')}><Download className="h-4 w-4" aria-hidden />CSV</Btn><CopyBtn value={csv} label={tx('Copy CSV', 'Salin CSV')} /></div>}>
          {ranked.every((x) => x.er === 0 && x.erReach === 0) && <Notice tone="info">{tx('Add followers and at least one post to see rates.', 'Isi pengikut dan minimal satu unggahan untuk melihat angka.')}</Notice>}
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[640px] text-right text-sm text-d-ink">
              <caption className="sr-only">{tx('Creator comparison', 'Perbandingan kreator')}</caption>
              <thead><tr className="border-b border-d-border text-xs text-d-muted">
                <th scope="col" className="py-1 text-left">#</th><th scope="col" className="text-left">{tx('Creator', 'Kreator')}</th>
                <th scope="col">ER {tx('followers', 'pengikut')}</th><th scope="col">ER {tx('reach', 'jangkauan')}</th><th scope="col">{tx('Band', 'Rentang')}</th>
                <th scope="col">{tx('Avg eng.', 'Rata2 eng.')}</th><th scope="col">{tx('Cost/eng.', 'Biaya/eng.')}</th>
                <th scope="col">{tx('Rate by CPM', 'Tarif CPM')}</th><th scope="col">{tx('Rate by CPE', 'Tarif CPE')}</th><th scope="col">ROI %</th>
              </tr></thead>
              <tbody>
                {ranked.map((x) => {
                  const c = creators[x.index]
                  const n = c.posts.length || 1
                  const avgViews = c.posts.reduce((s, p) => s + p.views, 0) / n
                  const avgReach = c.posts.reduce((s, p) => s + (p.reach || p.views), 0) / n
                  const rc = rateCard(avgViews, x.avgEng, { cpm: num(a.cpm), cpe: num(a.cpe), flat: num(a.flat) })
                  const ro = roi({ reach: avgReach * c.posts.length, ctrPct: num(r.ctr), convPct: num(r.conv), orderValue: num(r.aov), fee: c.fee })
                  const er = x.erReach > 0 ? x.erReach : x.er
                  const tot = c.posts.reduce((s, p) => s + engagements(p), 0)
                  return (
                    <tr key={x.index} className="border-b border-d-border/50 font-mono text-xs">
                      <td className="py-1.5 text-left">{x.rank}</td><td className="text-left font-sans text-sm">{x.name}</td>
                      <td>{f(x.er)}%</td><td>{x.erReach ? `${f(x.erReach)}%` : '-'}</td><td className="font-sans">{bandLabel[band(er, b)]}</td>
                      <td>{f(x.avgEng, 0)}</td><td>{c.fee ? f(costPerEngagement(c.fee, tot)) : '-'}</td>
                      <td>{f(rc.byCpm, 0)}</td><td>{f(rc.byCpe, 0)}</td><td>{c.fee ? f(ro.roiPct, 0) : '-'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-3 rounded-d border border-d-border bg-d-raised p-3 font-mono text-xs text-d-ink">
            <p>ER = (likes + comments + shares + saves) / followers x 100, {tx('averaged over posts', 'dirata-rata per unggahan')}</p>
            <p>ER {tx('reach', 'jangkauan')} = {tx('same engagements', 'engagement sama')} / reach x 100</p>
            <p>{tx('Rate by CPM', 'Tarif CPM')} = avg views / 1000 x CPM | {tx('by CPE', 'CPE')} = avg engagements x CPE</p>
            <p>ROI = (clicks x conversion x order value - fee) / fee x 100, {tx('clicks = reach x click rate', 'klik = jangkauan x persen klik')}</p>
          </div>
          <p className="mt-2 text-xs text-d-muted">{tx('Band uses reach-based ER when reach is given, otherwise follower-based ER. Ranking sorts by follower ER, then lower cost per engagement.', 'Rentang memakai ER jangkauan bila ada, jika tidak ER pengikut. Peringkat berdasarkan ER pengikut, lalu biaya per engagement terendah.')}</p>
        </Section>
      </Column>
    </Scroll>
  )
}
