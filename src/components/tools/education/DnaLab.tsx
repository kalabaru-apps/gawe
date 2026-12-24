'use client'

import { useEffect, useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { cn } from '@/lib/utils'
import { Scroll, Column, Field, TextArea, TextInput, Seg, Btn, Chip, Notice, CopyBtn } from '@/components/domain'
import { downloadBlob } from '@/lib/image/util'
import * as D from '@/lib/education/dna'

type Tab = 'overview' | 'strands' | 'translate' | 'orfs' | 'restriction' | 'codons' | 'protein'
const TABS: { value: Tab; label: string }[] = [
  { value: 'overview', label: 'Overview' }, { value: 'strands', label: 'Strands' }, { value: 'translate', label: '6 frames' },
  { value: 'orfs', label: 'ORFs' }, { value: 'restriction', label: 'Restriction' }, { value: 'codons', label: 'Codons' }, { value: 'protein', label: 'Protein' },
]
const LINE = 60
const SHOW_MAX = 3000

const fmt = (n: number, d = 2) => String(Number(n.toFixed(d)))

function Block({ title, text, filename }: { title: string; text: string; filename?: string }) {
  return (
    <div className="rounded-d border border-d-border bg-d-surface p-3">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{title} <span className="text-xs font-normal text-d-muted">({text.length} letters)</span></h3>
        <div className="flex gap-2">
          <CopyBtn value={text} />
          {filename && <Btn size="sm" onClick={() => downloadBlob(new Blob([D.toFasta(title, text)], { type: 'text/plain' }), filename)}><Download className="h-3.5 w-3.5" aria-hidden />FASTA</Btn>}
        </div>
      </div>
      <p className="max-h-40 overflow-auto break-all font-mono text-[13px] leading-relaxed">{text.slice(0, SHOW_MAX)}{text.length > SHOW_MAX ? ` ... (first ${SHOW_MAX} shown, copy has all)` : ''}</p>
    </div>
  )
}

export default function DnaLab({ onOutput, initialState }: ToolProps) {
  const saved = typeof initialState?.raw === 'string' ? initialState.raw : ''
  const [raw, setRaw] = useState<string>(saved || D.SAMPLES[0].text)
  const [tab, setTab] = useState<Tab>('overview')
  const [three, setThree] = useState<'one' | 'three'>('one')
  const [minAa, setMinAa] = useState('30')
  const [picked, setPicked] = useState<number | null>(null)
  const [enz, setEnz] = useState<string[]>(['EcoRI', 'BamHI', 'HindIII'])
  const [offset, setOffset] = useState<0 | 1 | 2>(0)

  const parsed = useMemo(() => D.parseSequence(raw), [raw])
  const seq = parsed.seq
  const minN = Math.max(1, Math.floor(Number(minAa)) || 1)
  const orfs = useMemo(() => (seq ? D.findOrfs(seq, minN) : []), [seq, minN])
  const orf = picked !== null ? orfs[picked] ?? null : null

  useEffect(() => {
    const t = setTimeout(() => onOutput({ raw: raw.length <= 3000 ? raw : '' }, { length: seq.length }), 800)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw])

  const gc = seq ? D.gcPercent(seq) : null
  const counts = D.baseCounts(seq)
  const tm = seq ? D.meltingTemp(seq) : null
  const rc = useMemo(() => D.reverseComplement(seq), [seq])

  return (
    <Scroll>
      <Column width="xl">
        <div className="max-w-3xl">
          <p className="text-sm">Paste a DNA or RNA sequence to get base counts, reverse complement, six-frame translation, ORFs and restriction sites.</p>
          <p className="text-xs text-d-muted">Teaching tool: the Tm formulas are rough estimates, ORFs need a stop codon, and enzyme cutting ignores methylation and star activity. Sequences stay in your browser.</p>
        </div>
        <div className="grid gap-5 lg:grid-cols-[22rem_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-3 self-start rounded-d border border-d-border bg-d-surface p-4">
            <Field id="dna-in" label="Sequence (FASTA or plain letters)" hint="Spaces, numbers and a > header line are ignored." error={parsed.error ?? undefined}>
              <TextArea id="dna-in" mono rows={9} value={raw} onChange={(e) => { setRaw(e.target.value); setPicked(null) }} spellCheck={false} />
            </Field>
            <div className="flex flex-wrap gap-1.5">
              <span className="self-center text-xs text-d-muted">Try:</span>
              {D.SAMPLES.map((s) => <Chip key={s.id} on={raw === s.text} onClick={() => { setRaw(s.text); setPicked(null) }}>{s.label}</Chip>)}
            </div>
            <div className="flex flex-wrap gap-2">
              <Btn size="sm" disabled={!seq} onClick={() => downloadBlob(new Blob([D.toFasta(parsed.header || 'sequence', seq)], { type: 'text/plain' }), 'dna-sequence.fasta')}><Download className="h-3.5 w-3.5" aria-hidden />Download FASTA</Btn>
              <Btn size="sm" variant="quiet" onClick={() => { setRaw(''); setPicked(null) }}>Clear</Btn>
            </div>
            {parsed.wasRna && !parsed.error && <Notice tone="info">RNA detected: U is treated as T inside the tool.</Notice>}
            {seq && <SeqView seq={seq} orf={orf} />}
          </div>

          <div className="flex min-w-0 flex-col gap-3">
            <div className="overflow-x-auto pb-1"><Seg label="Result" value={tab} onChange={setTab} options={TABS} /></div>
            {!seq ? <Notice tone="info">{parsed.error ? 'Fix the letter shown on the left.' : 'Paste a sequence on the left, or pick an example.'}</Notice> : (
              <>
                {tab === 'overview' && (
                  <div className="flex flex-col gap-3">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <Metric label="Length" value={`${seq.length} nt`} />
                      <Metric label="GC content" value={gc === null ? 'n/a' : `${fmt(gc)}%`} />
                      <Metric label="Melting temp (Tm)" value={tm ? `${fmt(tm.tm, 1)} C` : 'n/a'} />
                      <Metric label="Longest ORF" value={orfs[0] ? `${orfs[0].lengthAa} aa` : 'none'} />
                    </div>
                    {tm && <p className="text-xs text-d-muted">Tm method: {tm.method}.</p>}
                    <table className="w-full max-w-md text-sm">
                      <thead className="text-left text-xs text-d-muted"><tr><th className="py-1">Base</th><th>Count</th><th>Percent</th></tr></thead>
                      <tbody>
                        {(['A', 'C', 'G', 'T', 'other'] as const).map((b) => (
                          <tr key={b} className="border-t border-d-border/70"><td className="py-1 font-mono">{b === 'other' ? 'Other (ambiguous)' : b}</td><td className="tabular-nums">{counts[b]}</td><td className="tabular-nums">{fmt((counts[b] / seq.length) * 100)}%</td></tr>
                        ))}
                      </tbody>
                    </table>
                    <Notice tone="info">GC% counts only A, C, G, T. In RNA, T is shown as U in the Strands tab.</Notice>
                  </div>
                )}

                {tab === 'strands' && (
                  <div className="flex flex-col gap-3">
                    <Block title="Original (5' to 3')" text={seq} />
                    <Block title="Complement (3' to 5')" text={D.complement(seq)} />
                    <Block title="Reverse (3' to 5')" text={D.reverse(seq)} />
                    <Block title="Reverse complement (5' to 3')" text={rc} filename="dna-reverse-complement.fasta" />
                    <Block title="RNA transcript of this strand (5' to 3')" text={D.transcribe(seq)} />
                  </div>
                )}

                {tab === 'translate' && (
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <Seg label="Amino acid style" value={three} onChange={setThree} options={[{ value: 'one', label: 'One letter' }, { value: 'three', label: 'Three letter' }]} />
                      <p className="text-xs text-d-muted">M (start) is underlined, stop is shown as a boxed *. Frames -1 to -3 read the reverse complement.</p>
                    </div>
                    {D.FRAMES.map((f) => <FrameRow key={f} frame={f} protein={D.translateFrame(seq, f)} three={three === 'three'} />)}
                  </div>
                )}

                {tab === 'orfs' && (
                  <div className="flex flex-col gap-3">
                    <Field id="orf-min" label="Minimum length (amino acids)" className="w-56"><TextInput id="orf-min" inputMode="numeric" value={minAa} onChange={(e) => { setMinAa(e.target.value); setPicked(null) }} /></Field>
                    <p className="text-xs text-d-muted">ATG to the first stop codon, both strands, all frames. Coordinates are positions on the forward sequence. Select a row to highlight it on the left.</p>
                    {orfs.length === 0 ? <Notice tone="info">No ORF of at least {minN} amino acids with a stop codon. Try a smaller minimum.</Notice> : (
                      <div className="max-h-96 overflow-auto rounded-d border border-d-border">
                        <table className="w-full text-sm">
                          <thead className="sticky top-0 bg-d-raised text-left text-xs text-d-muted"><tr><th className="px-2 py-1.5">Strand</th><th>Frame</th><th>Start</th><th>End</th><th>Length (nt)</th><th>Length (aa)</th><th /></tr></thead>
                          <tbody>
                            {orfs.slice(0, 500).map((o, i) => (
                              <tr key={i} className={cn('border-t border-d-border/70', picked === i && 'bg-d-accent/15')}>
                                <td className="px-2 py-1">{o.strand}</td><td>{o.frame}</td><td className="tabular-nums">{o.start}</td><td className="tabular-nums">{o.end}</td><td className="tabular-nums">{o.lengthNt}</td><td className="tabular-nums">{o.lengthAa}</td>
                                <td className="py-1 pr-2"><Btn size="sm" variant={picked === i ? 'primary' : 'secondary'} aria-pressed={picked === i} onClick={() => setPicked(picked === i ? null : i)}>{picked === i ? 'Selected' : 'Highlight'}</Btn></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {orf && <Block title={`ORF protein ${orf.start}-${orf.end} (${orf.strand})`} text={orf.protein} />}
                  </div>
                )}

                {tab === 'restriction' && <Restriction seq={seq} enz={enz} setEnz={setEnz} />}

                {tab === 'codons' && (
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <Seg label="Reading frame" value={String(offset) as '0' | '1' | '2'} onChange={(v) => setOffset(Number(v) as 0 | 1 | 2)} options={[{ value: '0', label: 'Frame +1' }, { value: '1', label: 'Frame +2' }, { value: '2', label: 'Frame +3' }]} />
                      <p className="text-xs text-d-muted">Counts every codon in this frame, not only inside ORFs.</p>
                    </div>
                    <CodonTable rows={D.codonUsage(seq, offset)} />
                  </div>
                )}

                {tab === 'protein' && <ProteinPanel seq={seq} orf={orfs[0] ?? null} />}
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-d border border-d-border bg-d-surface p-3"><p className="text-xs text-d-muted">{label}</p><p className="font-display text-xl font-semibold tabular-nums">{value}</p></div>
}

function SeqView({ seq, orf }: { seq: string; orf: D.Orf | null }) {
  const lines: { n: number; text: string }[] = []
  const limit = Math.min(seq.length, 6000)
  for (let i = 0; i < limit; i += LINE) lines.push({ n: i, text: seq.slice(i, i + LINE) })
  const a = orf ? orf.start - 1 : -1
  const b = orf ? orf.end : -1
  return (
    <div>
      <p className="mb-1 text-xs font-medium">Sequence view {orf && <span className="font-normal text-d-muted">(ORF {orf.start}-{orf.end} highlighted)</span>}</p>
      <div className="max-h-56 overflow-auto rounded-d border border-d-border bg-d-raised p-2 font-mono text-[12px] leading-5">
        {lines.map((l) => {
          const s = Math.max(a, l.n) - l.n
          const e = Math.min(b, l.n + LINE) - l.n
          const has = orf && e > s && s < l.text.length
          return (
            <div key={l.n} className="flex gap-2">
              <span className="w-10 shrink-0 select-none text-right text-d-muted">{l.n + 1}</span>
              <span className="break-all">
                {has ? <>{l.text.slice(0, s)}<mark className="rounded-sm bg-d-accent/30 text-d-ink underline decoration-2 underline-offset-2">{l.text.slice(s, e)}</mark>{l.text.slice(e)}</> : l.text}
              </span>
            </div>
          )
        })}
        {seq.length > limit && <p className="mt-1 text-d-muted">First {limit} of {seq.length} letters shown.</p>}
      </div>
    </div>
  )
}

function FrameRow({ frame, protein, three }: { frame: string; protein: string; three: boolean }) {
  const shown = protein.slice(0, 3000)
  const parts = shown.split(/(M|\*)/).filter((x) => x !== '')
  const conv = (s: string) => (three ? s.split('').map((c) => D.THREE[c] ?? c).join('-') : s)
  return (
    <div className="rounded-d border border-d-border bg-d-surface p-3">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Frame {frame} <span className="text-xs font-normal text-d-muted">({protein.length} codons)</span></h3>
        <CopyBtn value={protein} />
      </div>
      <p className="max-h-32 overflow-auto break-all font-mono text-[13px] leading-relaxed">
        {parts.map((p, i) => p === 'M'
          ? <span key={i} className="underline decoration-2 underline-offset-2">{conv('M')}{three ? '-' : ''}</span>
          : p === '*' ? <span key={i} className="mx-px rounded-sm border border-d-ink px-0.5" title="Stop codon">{three ? 'Stop' : '*'}{three ? '-' : ''}</span>
          : <span key={i}>{conv(p)}{three ? '-' : ''}</span>)}
        {protein.length > 3000 && <span className="text-d-muted"> ... (first 3000 shown, copy has all)</span>}
      </p>
    </div>
  )
}

function Restriction({ seq, enz, setEnz }: { seq: string; enz: string[]; setEnz: (e: string[]) => void }) {
  const all = D.findCuts(seq, D.ENZYMES)
  const sel = D.ENZYMES.filter((e) => enz.includes(e.name))
  const cuts = D.findCuts(seq, sel)
  const frs = D.fragments(seq.length, cuts)
  const W = 640
  const x = (p: number) => 20 + (p / seq.length) * (W - 40)
  const uniq = [...new Map(cuts.map((c) => [c.cutAfter, c])).values()].slice(0, 80)
  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="mb-1.5 text-xs font-medium">Digest with (select enzymes)</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Enzymes">
          {D.ENZYMES.map((e) => <Chip key={e.name} on={enz.includes(e.name)} onClick={() => setEnz(enz.includes(e.name) ? enz.filter((n) => n !== e.name) : [...enz, e.name])}>{e.name}</Chip>)}
        </div>
      </div>
      <div className="overflow-x-auto rounded-d border border-d-border bg-d-surface p-2">
        <svg viewBox={`0 0 ${W} 110`} className="min-w-[30rem]" role="img" aria-label={`Linear map of ${seq.length} base pairs with ${cuts.length} cut sites`}>
          <line x1={20} y1={70} x2={W - 20} y2={70} stroke="currentColor" strokeWidth={4} className="text-d-muted" />
          <text x={20} y={100} fontSize={11} fill="currentColor">1</text>
          <text x={W - 20} y={100} fontSize={11} fill="currentColor" textAnchor="end">{seq.length}</text>
          {uniq.map((c, i) => (
            <g key={`${c.enzyme}${c.cutAfter}`}>
              <line x1={x(c.cutAfter)} y1={62} x2={x(c.cutAfter)} y2={78} stroke="currentColor" strokeWidth={1.5} />
              <text x={x(c.cutAfter)} y={56 - (i % 3) * 13} fontSize={10} fill="currentColor" textAnchor="middle">{c.enzyme}</text>
            </g>
          ))}
        </svg>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <h3 className="mb-1 text-sm font-medium">Fragments ({frs.length})</h3>
          <div className="max-h-64 overflow-auto rounded-d border border-d-border">
            <table className="w-full text-sm"><thead className="sticky top-0 bg-d-raised text-left text-xs text-d-muted"><tr><th className="px-2 py-1.5">#</th><th>From</th><th>To</th><th>Length (bp)</th></tr></thead>
              <tbody>{frs.map((f, i) => <tr key={i} className="border-t border-d-border/70"><td className="px-2 py-1">{i + 1}</td><td className="tabular-nums">{f.start}</td><td className="tabular-nums">{f.end}</td><td className="tabular-nums">{f.length}</td></tr>)}</tbody></table>
          </div>
          <div className="mt-2"><CopyBtn label="Copy lengths" value={frs.map((f) => f.length).join(', ')} /></div>
        </div>
        <div>
          <h3 className="mb-1 text-sm font-medium">Sites in this sequence</h3>
          <div className="max-h-64 overflow-auto rounded-d border border-d-border">
            <table className="w-full text-sm"><thead className="sticky top-0 bg-d-raised text-left text-xs text-d-muted"><tr><th className="px-2 py-1.5">Enzyme</th><th>Site (cut at ^)</th><th>Cuts</th><th>Cut after base</th></tr></thead>
              <tbody>{D.ENZYMES.map((e) => {
                const mine = all.filter((c) => c.enzyme === e.name)
                return <tr key={e.name} className="border-t border-d-border/70"><td className="px-2 py-1 font-medium">{e.name}</td><td className="font-mono text-xs">{e.site.slice(0, e.cut)}^{e.site.slice(e.cut)}</td><td className="tabular-nums">{mine.length}</td><td className="tabular-nums">{mine.map((m) => m.cutAfter).slice(0, 12).join(', ') || '-'}</td></tr>
              })}</tbody></table>
          </div>
        </div>
      </div>
      <p className="text-xs text-d-muted">Positions are the top-strand cut: the number of bases to the left of the cut. Linear DNA only; for a circular plasmid the first and last fragments join.</p>
    </div>
  )
}

function CodonTable({ rows }: { rows: ReturnType<typeof D.codonUsage> }) {
  const total = rows.reduce((a, r) => a + r.count, 0)
  if (!total) return <Notice tone="info">Sequence is shorter than one codon.</Notice>
  const csv = 'codon,amino_acid,count,fraction\n' + rows.map((r) => `${r.codon},${r.aa},${r.count},${r.fraction.toFixed(4)}`).join('\n')
  return (
    <div className="flex flex-col gap-2">
      <div className="max-h-96 overflow-auto rounded-d border border-d-border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-d-raised text-left text-xs text-d-muted"><tr><th className="px-2 py-1.5">Codon</th><th>Amino acid</th><th>Count</th><th>Fraction of its amino acid</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.codon} className="border-t border-d-border/70"><td className="px-2 py-1 font-mono">{r.codon}</td><td>{r.aa === '*' ? 'Stop' : `${D.THREE[r.aa] ?? r.aa} (${r.aa})`}</td><td className="tabular-nums">{r.count}</td><td className="tabular-nums">{r.fraction.toFixed(2)}</td></tr>)}</tbody>
        </table>
      </div>
      <div><CopyBtn label="Copy CSV" value={csv} /></div>
    </div>
  )
}

function ProteinPanel({ seq, orf }: { seq: string; orf: D.Orf | null }) {
  const prot = orf ? orf.protein : D.translate(seq, 0).split('*')[0]
  const m = D.proteinMass(prot)
  const comp: Record<string, number> = {}
  for (const a of prot) comp[a] = (comp[a] ?? 0) + 1
  const keys = Object.keys(comp).sort((a, b) => comp[b] - comp[a])
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-d-muted">{orf ? `Longest ORF (${orf.strand} strand, ${orf.start}-${orf.end}).` : 'No ORF found with the current minimum, so frame +1 is translated up to the first stop.'} Mass is the average sum of residue masses plus one water; no modifications. Isoelectric point is not estimated.</p>
      {prot.length === 0 ? <Notice tone="info">No protein to show.</Notice> : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Metric label="Length" value={`${prot.length} aa`} />
            <Metric label="Approx. mass" value={`${fmt(m.mass / 1000, 3)} kDa`} />
            <Metric label="Mass (Da)" value={fmt(m.mass, 1)} />
          </div>
          {m.unknown > 0 && <Notice tone="info">{m.unknown} unknown residue(s) (X) were left out of the mass.</Notice>}
          <Block title="Protein sequence" text={prot} filename="dna-protein.fasta" />
          <div className="max-h-64 overflow-auto rounded-d border border-d-border">
            <table className="w-full text-sm"><thead className="sticky top-0 bg-d-raised text-left text-xs text-d-muted"><tr><th className="px-2 py-1.5">Residue</th><th>Count</th><th>Percent</th></tr></thead>
              <tbody>{keys.map((k) => <tr key={k} className="border-t border-d-border/70"><td className="px-2 py-1">{D.THREE[k] ?? k} ({k})</td><td className="tabular-nums">{comp[k]}</td><td className="tabular-nums">{fmt((comp[k] / prot.length) * 100)}%</td></tr>)}</tbody></table>
          </div>
        </>
      )}
    </div>
  )
}
