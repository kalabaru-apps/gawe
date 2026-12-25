'use client'

/** PCAP summary: packet count, time span, protocols, top flows and the first packets of a classic .pcap file. Parsed in this page; nothing is uploaded or run. */
import { useState } from 'react'
import { Scroll, Column, Section, Row, Notice, Stat, Chip } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { parsePcap, sampleCapture, endpoint, type PcapSummary as Summary } from '@/lib/network/pcap'

const ROW_LIMIT = 500
const FLOW_LIMIT = 10

type Loaded =
  | { name: string; summary: Summary; error?: undefined }
  | { name: string; summary?: undefined; error: string }

function sampleLoaded(): Loaded {
  return { name: 'sample-capture.pcap', summary: parsePcap(sampleCapture().buffer) }
}

export default function PcapSummary() {
  const tx = useInlineText()
  const [loaded, setLoaded] = useState<Loaded>(sampleLoaded)

  async function handle(file: File) {
    try {
      setLoaded({ name: file.name, summary: parsePcap(await file.arrayBuffer()) })
    } catch (e) {
      setLoaded({ name: file.name, error: e instanceof Error ? e.message : String(e) })
    }
  }

  const s = loaded.summary
  const span = s && s.first !== null && s.last !== null ? s.last - s.first : 0

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx(
            'Summarises a classic .pcap capture: packet count, time span, protocols, the largest flows and the first 500 packets.',
            'Merangkum tangkapan .pcap klasik: jumlah paket, rentang waktu, protokol, aliran terbesar, dan 500 paket pertama.',
          )}
        </p>
        <p className="text-xs text-d-muted">
          {tx(
            'It does not decode payloads, rebuild TCP streams or run anything. pcapng is not supported; save as classic pcap.',
            'Tidak membaca isi payload, tidak menyusun ulang aliran TCP, dan tidak menjalankan apa pun. pcapng tidak didukung; simpan sebagai pcap klasik.',
          )}
        </p>

        <Section title={tx('Capture file', 'File tangkapan')}>
          <FilePicker
            accept=".pcap,.cap,application/vnd.tcpdump.pcap"
            onFiles={(files) => files[0] && handle(files[0])}
            label={tx('Choose a .pcap file', 'Pilih file .pcap')}
            hint={tx('Little or big endian, microsecond or nanosecond timestamps', 'Urutan byte little atau big endian, stempel waktu mikrodetik atau nanodetik')}
          />
          <div className="flex flex-wrap gap-2">
            <Chip on={loaded.name === 'sample-capture.pcap'} onClick={() => setLoaded(sampleLoaded())}>
              {tx('Load sample capture', 'Muat contoh tangkapan')}
            </Chip>
          </div>
          <p className="text-xs text-d-muted">{tx('Loaded', 'Dimuat')}: {loaded.name}</p>
        </Section>

        {loaded.error !== undefined && (
          <Notice tone="error">
            {tx('This file could not be read as classic pcap.', 'File ini tidak bisa dibaca sebagai pcap klasik.')}
            <span className="mt-1 block font-mono text-xs">{loaded.error}</span>
          </Notice>
        )}

        {s && (
          <>
            {s.truncated && (
              <Notice tone="info">
                {tx('The file ends in the middle of a packet. Packets before the cut are listed.', 'File berakhir di tengah sebuah paket. Paket sebelum potongan tetap ditampilkan.')}
              </Notice>
            )}

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Stat label={tx('Packets', 'Paket')} value={String(s.packets.length)} />
              <Stat label={tx('Time span', 'Rentang waktu')} value={`${span.toFixed(6)} s`} />
              <Stat label={tx('Flows', 'Aliran')} value={String(s.flows.length)} />
              <Stat label={tx('Format', 'Format')} value={`${s.byteOrder}-endian, ${s.precision === 'microseconds' ? 'µs' : 'ns'}`} note={`linktype ${s.linkType}`} />
            </div>

            <Section title={tx('Protocols', 'Protokol')}>
              {Object.entries(s.protocols).length === 0 && <p className="text-sm text-d-muted">{tx('No packets.', 'Tidak ada paket.')}</p>}
              <dl>
                {Object.entries(s.protocols)
                  .sort((a, b) => b[1] - a[1])
                  .map(([proto, n]) => (
                    <Row key={proto} label={proto} value={String(n)} />
                  ))}
              </dl>
            </Section>

            <Section title={tx(`Top flows by bytes (${Math.min(FLOW_LIMIT, s.flows.length)} of ${s.flows.length})`, `Aliran teratas menurut byte (${Math.min(FLOW_LIMIT, s.flows.length)} dari ${s.flows.length})`)}>
              {s.flows.length === 0 ? (
                <p className="text-sm text-d-muted">{tx('No flows with addresses.', 'Tidak ada aliran dengan alamat.')}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[32rem] text-left text-sm">
                    <thead className="border-b border-d-border text-xs text-d-muted">
                      <tr>
                        <th scope="col" className="py-2 pr-3 font-medium">{tx('Protocol', 'Protokol')}</th>
                        <th scope="col" className="py-2 pr-3 font-medium">{tx('Source to destination', 'Sumber ke tujuan')}</th>
                        <th scope="col" className="py-2 pr-3 text-right font-medium">{tx('Packets', 'Paket')}</th>
                        <th scope="col" className="py-2 text-right font-medium">{tx('Bytes', 'Byte')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {s.flows.slice(0, FLOW_LIMIT).map((f, i) => (
                        <tr key={i} className="border-b border-d-border">
                          <td className="py-2 pr-3 font-mono text-xs">{f.proto}</td>
                          <td className="py-2 pr-3 font-mono text-xs break-all">{endpoint(f.src, f.sport)} to {endpoint(f.dst, f.dport)}</td>
                          <td className="py-2 pr-3 text-right font-mono">{f.packets}</td>
                          <td className="py-2 text-right font-mono">{f.bytes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>

            <Section title={tx(`Packets (first ${Math.min(ROW_LIMIT, s.packets.length)} of ${s.packets.length})`, `Paket (${Math.min(ROW_LIMIT, s.packets.length)} pertama dari ${s.packets.length})`)}>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[40rem] text-left text-xs">
                  <thead className="border-b border-d-border text-d-muted">
                    <tr>
                      <th scope="col" className="py-2 pr-3 font-medium">#</th>
                      <th scope="col" className="py-2 pr-3 font-medium">{tx('Time (s)', 'Waktu (d)')}</th>
                      <th scope="col" className="py-2 pr-3 font-medium">{tx('Protocol', 'Protokol')}</th>
                      <th scope="col" className="py-2 pr-3 font-medium">{tx('Source', 'Sumber')}</th>
                      <th scope="col" className="py-2 pr-3 font-medium">{tx('Destination', 'Tujuan')}</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">{tx('Length', 'Panjang')}</th>
                      <th scope="col" className="py-2 font-medium">Info</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.packets.slice(0, ROW_LIMIT).map((p) => (
                      <tr key={p.no} className="border-b border-d-border align-top">
                        <td className="py-1.5 pr-3 font-mono">{p.no}</td>
                        <td className="py-1.5 pr-3 font-mono">{(p.time - (s.first ?? 0)).toFixed(6)}</td>
                        <td className="py-1.5 pr-3 font-mono">{p.proto}</td>
                        <td className="py-1.5 pr-3 font-mono break-all">{endpoint(p.src, p.sport)}</td>
                        <td className="py-1.5 pr-3 font-mono break-all">{endpoint(p.dst, p.dport)}</td>
                        <td className="py-1.5 pr-3 text-right font-mono">{p.origLen}</td>
                        <td className="py-1.5 font-mono">{p.info}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>
          </>
        )}
      </Column>
    </Scroll>
  )
}
