'use client'

/**
 * Route Summarisation (CIDR Aggregation). Turns pasted IPv4 prefixes into an exact minimal cover
 * and a single covering prefix. Does not touch any router or network.
 */

import { useMemo, useState } from 'react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextArea, Btn, Chip, Section, Notice, Row, Empty, CopyBtn } from '@/components/domain/kit'
import { aggregate } from '@/lib/network/aggregate'

const EXAMPLES = {
  split: '10.0.0.0/25\n10.0.0.128/25',
  adjacent: '10.0.0.0/24\n10.0.1.0/24',
  gap: '10.0.0.0/25\n10.0.1.0/25\n# gap: summary covers extra space',
}

export default function RouteSummary() {
  const tx = useInlineText()
  const [text, setText] = useState(EXAMPLES.split)
  const result = useMemo(() => (text.trim() ? aggregate(text) : null), [text])
  const exactText = result ? result.exact.join('\n') : ''

  return (
    <Scroll>
      <Column width="lg">
        <header className="space-y-2">
          <h1 className="text-2xl font-semibold text-d-ink">{tx('Route Summarisation (CIDR Aggregation)', 'Ringkasan Rute (Agregasi CIDR)')}</h1>
          <p className="text-sm text-d-muted">
            {tx(
              'Merges IPv4 prefixes into the fewest prefixes that cover exactly the same addresses, flags redundant entries, and shows the single-prefix summary with any extra addresses it would add.',
              'Menggabungkan prefix IPv4 menjadi prefix paling sedikit yang menutup alamat yang sama persis, menandai entri berlebih, dan menampilkan ringkasan satu prefix beserta alamat tambahan.',
            )}
          </p>
          <p className="text-sm text-d-muted">
            {tx('It does not read or change any router. IPv4 only, one prefix per line.', 'Tool ini tidak membaca atau mengubah router apa pun. Hanya IPv4, satu prefix per baris.')}
          </p>
        </header>

        <div className="flex flex-wrap gap-2">
          <Chip on={false} onClick={() => setText(EXAMPLES.split)}>{tx('Two halves make a /24', 'Dua belahan menjadi /24')}</Chip>
          <Chip on={false} onClick={() => setText(EXAMPLES.adjacent)}>{tx('Adjacent /24s make a /23', '/24 berdampingan menjadi /23')}</Chip>
          <Chip on={false} onClick={() => setText(EXAMPLES.gap)}>{tx('Gap: extra addresses', 'Celah: alamat tambahan')}</Chip>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6 space-y-6 lg:space-y-0">
          <Section title={tx('Prefixes', 'Prefix')} className="space-y-4">
            <Field id="route-text" label={tx('IPv4 prefixes', 'Prefix IPv4')} hint={tx('One per line, CIDR form. A bare address counts as /32. Text after # is ignored.', 'Satu per baris, format CIDR. Alamat tanpa panjang dihitung /32. Teks setelah # diabaikan.')}>
              <TextArea id="route-text" mono rows={10} value={text} onChange={(e) => setText(e.target.value)} />
            </Field>
            <Btn variant="secondary" onClick={() => setText('')}>{tx('Clear', 'Bersihkan')}</Btn>
          </Section>

          <Section title={tx('Result', 'Hasil')} className="space-y-4">
            {!result && <Empty title={tx('Enter prefixes', 'Masukkan prefix')}>{tx('The summary appears here.', 'Ringkasan akan tampil di sini.')}</Empty>}
            {result && (
              <>
                {result.errors.map((e) => (
                  <Notice key={e} tone="error">{e}</Notice>
                ))}
                {result.prefixes.some((p) => p.ok && p.hostBitsSet) && (
                  <Notice tone="info">{tx('Some prefixes had host bits set. The network address was used.', 'Beberapa prefix punya bit host terisi. Alamat jaringan yang dipakai.')}</Notice>
                )}
                {result.exact.length > 0 && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-medium text-d-ink">{tx('Exact minimal cover', 'Penutup minimal yang tepat')}</h3>
                      <CopyBtn value={exactText} label={tx('Copy', 'Salin')} size="sm" />
                    </div>
                    <ul className="space-y-1 font-mono text-sm">
                      {result.exact.map((c) => (
                        <li key={c} className="rounded-d border border-d-border px-3 py-2">{c}</li>
                      ))}
                    </ul>
                    <Row label={tx('Addresses covered', 'Alamat tercakup')} value={result.unionCount.toLocaleString('en-US')} mono />
                  </>
                )}
                {result.single && (
                  <>
                    <Row label={tx('Single covering prefix', 'Satu prefix penutup')} value={result.single.cidr} mono />
                    {result.single.extra > 0 ? (
                      <Notice tone="error">
                        {tx(
                          `Summarising to ${result.single.cidr} also covers ${result.single.extra.toLocaleString('en-US')} addresses that are not in your list.`,
                          `Meringkas menjadi ${result.single.cidr} juga menutup ${result.single.extra.toLocaleString('en-US')} alamat yang tidak ada di daftar Anda.`,
                        )}
                      </Notice>
                    ) : (
                      <Notice tone="ok">{tx('The single prefix adds no extra addresses.', 'Prefix tunggal ini tidak menambah alamat.')}</Notice>
                    )}
                  </>
                )}
                {result.redundant.length > 0 && (
                  <Section title={tx('Redundant prefixes', 'Prefix berlebih')} className="space-y-2">
                    {result.redundant.map((r) => (
                      <p key={`${r.cidr}-${r.by}`} className="font-mono text-sm">
                        {r.cidr} {tx('is inside', 'ada di dalam')} {r.by}
                      </p>
                    ))}
                  </Section>
                )}
              </>
            )}
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
