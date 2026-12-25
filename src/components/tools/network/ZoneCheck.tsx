'use client'

/** DNS zone file checker: reads BIND-style zone text, lists the records, flags common mistakes and prints a normalised zone. */
import { useMemo, useState } from 'react'
import { Scroll, Column, Section, Field, TextArea, Chip, Notice, CopyBtn, Stat } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { checkZone } from '@/lib/network/zone'

// Example zone on reserved names (example.test). The mail MX target lacks its trailing dot, so the checker warns.
const SAMPLE = `$ORIGIN example.test.
$TTL 3600
@       IN SOA ns1.example.test. hostmaster.example.test. (
            2026122501 7200 3600 1209600 300 )
@       IN NS  ns1.example.test.
@       IN NS  ns2.example.test.
www     IN A   192.0.2.10
mail    IN A   192.0.2.25
@       IN MX  10 mail.example.test
@       IN TXT "v=spf1 ip4:192.0.2.0/24 -all"
`

export default function ZoneCheck() {
  const tx = useInlineText()
  const [text, setText] = useState(SAMPLE)
  const result = useMemo(() => checkZone(text), [text])
  const errors = result.issues.filter((i) => i.level === 'error')
  const warnings = result.issues.filter((i) => i.level === 'warning')

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx(
            'Reads a BIND-style zone file, lists its records, flags common mistakes, and prints a normalised zone with absolute names.',
            'Membaca file zona gaya BIND, menampilkan rekaman, menandai kesalahan umum, dan mencetak zona yang dinormalisasi dengan nama absolut.',
          )}
        </p>
        <p className="text-xs text-d-muted">
          {tx(
            'It makes no DNS lookups and does not check that the name servers answer or that DNSSEC is valid. It checks only the text you paste.',
            'Tidak melakukan pencarian DNS dan tidak memeriksa apakah name server menjawab atau DNSSEC valid. Hanya memeriksa teks yang Anda tempel.',
          )}
        </p>

        <Section title={tx('Zone file', 'File zona')}>
          <Field id="zone-text" label={tx('Paste the zone text', 'Tempel teks zona')} hint={tx('Supports $ORIGIN, $TTL, parentheses and ; comments', 'Mendukung $ORIGIN, $TTL, tanda kurung, dan komentar ;')}>
            <TextArea id="zone-text" mono rows={12} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Chip on={text === SAMPLE} onClick={() => setText(SAMPLE)}>{tx('Sample zone', 'Contoh zona')}</Chip>
            <Chip on={text === ''} onClick={() => setText('')}>{tx('Clear', 'Kosongkan')}</Chip>
          </div>
        </Section>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label={tx('Records', 'Rekaman')} value={String(result.records.length)} />
          <Stat label={tx('Origin', 'Origin')} value={result.origin || '-'} tone="mono" />
          <Stat label={tx('Errors', 'Galat')} value={String(errors.length)} />
          <Stat label={tx('Warnings', 'Peringatan')} value={String(warnings.length)} />
        </div>

        {result.issues.length === 0 && result.records.length > 0 && (
          <Notice tone="ok">{tx('No issues found by these checks.', 'Tidak ada masalah menurut pemeriksaan ini.')}</Notice>
        )}
        {result.issues.map((i, k) => (
          <Notice key={k} tone={i.level === 'error' ? 'error' : 'info'}>
            <span className="font-medium">
              {i.level === 'error' ? tx('Error', 'Galat') : tx('Warning', 'Peringatan')}
              {i.line !== null && ` · ${tx('line', 'baris')} ${i.line}`}
            </span>
            <span className="block">{tx(i.en, i.id)}</span>
          </Notice>
        ))}

        {result.records.length > 0 && (
          <Section title={tx('Records', 'Rekaman')}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[36rem] text-left text-xs">
                <thead className="border-b border-d-border text-d-muted">
                  <tr>
                    <th scope="col" className="py-2 pr-3 font-medium">{tx('Line', 'Baris')}</th>
                    <th scope="col" className="py-2 pr-3 font-medium">{tx('Owner', 'Owner')}</th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">TTL</th>
                    <th scope="col" className="py-2 pr-3 font-medium">{tx('Type', 'Tipe')}</th>
                    <th scope="col" className="py-2 font-medium">{tx('Data', 'Data')}</th>
                  </tr>
                </thead>
                <tbody>
                  {result.records.map((r, k) => (
                    <tr key={k} className="border-b border-d-border align-top">
                      <td className="py-1.5 pr-3 font-mono">{r.line}</td>
                      <td className="py-1.5 pr-3 font-mono break-all">{r.owner}</td>
                      <td className="py-1.5 pr-3 text-right font-mono">{r.ttl ?? '-'}</td>
                      <td className="py-1.5 pr-3 font-mono">{r.type}</td>
                      <td className="py-1.5 font-mono break-all">{r.data}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        )}

        {result.records.length > 0 && (
          <Section
            title={tx('Normalised zone', 'Zona yang dinormalisasi')}
            actions={<CopyBtn value={result.text} label={tx('Copy zone', 'Salin zona')} />}
          >
            <pre className="overflow-x-auto rounded-d border border-d-border bg-d-raised p-3 font-mono text-[12px] whitespace-pre">{result.text}</pre>
          </Section>
        )}
      </Column>
    </Scroll>
  )
}
