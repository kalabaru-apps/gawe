'use client'

/** Searchable port and service reference. Shows what a port is usually used for. Does not scan and does not say whether a port is open. */
import { useState } from 'react'
import { Scroll, Column, Section, Field, TextInput, Chip, Notice, Empty } from '@/components/domain/kit'
import { DataStamp } from '@/components/domain/DataStamp'
import { useInlineText } from '@/lib/i18n/inline'
import { searchPorts } from '@/lib/network/ports'
import { data as portData } from '@/data/ports'

const EXAMPLES = ['443', 'ssh', 'database', 'mail']

export default function PortReference() {
  const tx = useInlineText()
  const [query, setQuery] = useState('')
  const rows = searchPorts(portData.values.ports, query)

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx(
            'Searchable list of well-known and common ports: the service name and what it is usually used for.',
            'Daftar port umum dan well-known yang bisa dicari: nama layanan dan kegunaannya yang lazim.',
          )}
        </p>
        <p className="text-xs text-d-muted">
          {tx(
            'It does not scan anything and does not say whether a port is open on any machine.',
            'Tidak memindai apa pun dan tidak menyatakan apakah sebuah port terbuka di mesin mana pun.',
          )}
        </p>

        <Section title={tx('Search', 'Cari')}>
          <Field id="port-q" label={tx('Port number or name', 'Nomor port atau nama')} hint={tx('Type 443, or a word such as ssh, mail or database', 'Ketik 443, atau kata seperti ssh, mail, atau database')}>
            <TextInput id="port-q" mono value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" spellCheck={false} />
          </Field>
          <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Examples', 'Contoh')}>
            {EXAMPLES.map((ex) => (
              <Chip key={ex} on={query === ex} onClick={() => setQuery(ex)}>{ex}</Chip>
            ))}
            <Chip on={query === ''} onClick={() => setQuery('')}>{tx('All ports', 'Semua port')}</Chip>
          </div>
        </Section>

        <Section title={tx(`${rows.length} result${rows.length === 1 ? '' : 's'}`, `${rows.length} hasil`)}>
          {rows.length === 0 ? (
            <Empty title={tx('No match', 'Tidak ada yang cocok')}>
              {tx('Try a port number or a shorter word.', 'Coba nomor port atau kata yang lebih pendek.')}
            </Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[32rem] text-left text-sm">
                <thead className="border-b border-d-border text-xs text-d-muted">
                  <tr>
                    <th scope="col" className="py-2 pr-3 font-medium">{tx('Port', 'Port')}</th>
                    <th scope="col" className="py-2 pr-3 font-medium">{tx('Protocol', 'Protokol')}</th>
                    <th scope="col" className="py-2 pr-3 font-medium">{tx('Service', 'Layanan')}</th>
                    <th scope="col" className="py-2 font-medium">{tx('Usually used for', 'Biasanya untuk')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={`${r.port}/${r.proto}`} className="border-b border-d-border align-top">
                      <td className="py-2 pr-3 font-mono">{r.port}</td>
                      <td className="py-2 pr-3 font-mono text-xs">{r.proto}</td>
                      <td className="py-2 pr-3 font-mono text-xs">
                        {r.service}
                        {r.common && <span className="mt-1 block font-sans text-[11px] text-d-muted">{tx('common default, not an IANA name', 'default umum, bukan nama IANA')}</span>}
                      </td>
                      <td className="py-2">{tx(r.en, r.id)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        <Section title={tx('On a laptop', 'Di laptop')}>
          <p className="text-sm">
            {tx(
              'Your browser connects out on 443 and 80. A laptop only listens on the ports above when you run that service yourself: a dev server, a database, or file sharing. Ports 135, 137 to 139 and 445 are Windows sharing and RPC; a firewall should block them on public Wi-Fi.',
              'Browser Anda terhubung keluar lewat 443 dan 80. Laptop hanya mendengarkan port di atas jika Anda sendiri menjalankan layanannya: server pengembangan, database, atau berbagi file. Port 135, 137 sampai 139, dan 445 adalah berbagi dan RPC Windows; firewall sebaiknya memblokirnya di Wi-Fi publik.',
            )}
          </p>
        </Section>

        <Notice tone="info">
          {tx(
            'Names and numbers come from the IANA registry as far as known. Entries marked common are widely used defaults and may differ from the registry.',
            'Nama dan nomor berasal dari registri IANA sejauh yang diketahui. Entri bertanda default umum adalah default yang banyak dipakai dan bisa berbeda dari registri.',
          )}
        </Notice>
        <DataStamp data={portData} />
      </Column>
    </Scroll>
  )
}
