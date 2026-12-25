'use client'

/**
 * MTU & Tunnel Overhead Calculator. Works out the inner MTU and TCP MSS behind a tunnel, with working.
 * Does not measure the path or test whether packets fragment.
 */

import { useState } from 'react'
import { useInlineText } from '@/lib/i18n/inline'
import { DataStamp } from '@/components/domain/DataStamp'
import { Scroll, Column, Field, TextInput, Select, Seg, Chip, Section, Notice, Row, CopyBtn } from '@/components/domain/kit'
import { computeMtu, type Encap, type MtuInput } from '@/lib/network/mtu'
import { data } from '@/data/tunnel-overhead'

const DEFAULT: MtuInput = { linkMtu: 1500, encap: 'wireguard', outerIp: 4, innerIp: 4, espBytes: data.values.espDefaultBytes, customBytes: 0 }

const PRESETS: { label: [string, string]; value: Partial<MtuInput> }[] = [
  { label: ['WireGuard over IPv4', 'WireGuard di atas IPv4'], value: { encap: 'wireguard', outerIp: 4, innerIp: 4 } },
  { label: ['WireGuard over IPv6 (1420)', 'WireGuard di atas IPv6 (1420)'], value: { encap: 'wireguard', outerIp: 6, innerIp: 4 } },
  { label: ['VXLAN over IPv4', 'VXLAN di atas IPv4'], value: { encap: 'vxlan', outerIp: 4, innerIp: 4 } },
  { label: ['PPPoE', 'PPPoE'], value: { encap: 'pppoe', innerIp: 4 } },
]

const ENCAPS: { value: Encap; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'ipsec-esp', label: 'IPsec ESP tunnel' },
  { value: 'wireguard', label: 'WireGuard' },
  { value: 'vxlan', label: 'VXLAN' },
  { value: 'gre', label: 'GRE' },
  { value: 'pppoe', label: 'PPPoE' },
  { value: 'custom', label: 'Custom bytes' },
]

const OUTER_IP_ENCAPS: Encap[] = ['wireguard', 'vxlan', 'gre']
const IP_OPTS = [
  { value: '4', label: 'IPv4' },
  { value: '6', label: 'IPv6' },
]

// Nothing persisted: all inputs are small, but the tool has no state worth restoring.
export default function MtuOverhead() {
  const tx = useInlineText()
  const [input, setInput] = useState<MtuInput>(DEFAULT)
  const set = <K extends keyof MtuInput>(k: K, v: MtuInput[K]) => setInput((s) => ({ ...s, [k]: v }))
  const result = computeMtu(input)
  const working = result.error
    ? ''
    : [
        `${tx('Link MTU', 'MTU link')} ${input.linkMtu}`,
        ...result.parts.map((p) => `- ${p.label} ${p.bytes}`),
        `= ${tx('Inner MTU', 'MTU dalam')} ${result.innerMtu}`,
        `- ${result.mssHeaders.map((p) => `${p.label} ${p.bytes}`).join(' - ')}`,
        `= MSS ${result.mss}`,
      ].join('\n')

  return (
    <Scroll>
      <Column width="lg">
        <header className="space-y-2">
          <h1 className="text-2xl font-semibold text-d-ink">{tx('MTU & Tunnel Overhead Calculator', 'Kalkulator MTU & Overhead Tunnel')}</h1>
          <p className="text-sm text-d-muted">
            {tx(
              'Computes the inner MTU and TCP MSS after tunnel headers, with each header shown on its own line.',
              'Menghitung MTU dalam dan MSS TCP setelah header tunnel, dengan setiap header ditampilkan di baris sendiri.',
            )}
          </p>
          <p className="text-sm text-d-muted">
            {tx('It does not test the path, detect fragmentation, or check your devices. ESP overhead depends on your cipher and must be entered.', 'Tool ini tidak menguji jalur, tidak mendeteksi fragmentasi, dan tidak memeriksa perangkat Anda. Overhead ESP bergantung pada cipher dan harus dimasukkan.')}
          </p>
        </header>

        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <Chip key={p.label[0]} on={false} onClick={() => setInput((s) => ({ ...s, ...p.value }))}>
              {tx(p.label[0], p.label[1])}
            </Chip>
          ))}
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6 space-y-6 lg:space-y-0">
          <Section title={tx('Settings', 'Pengaturan')} className="space-y-4">
            <Field id="mtu-link" label={tx('Link MTU (bytes)', 'MTU link (byte)')}>
              <TextInput id="mtu-link" type="number" min={576} max={9000} value={input.linkMtu} onChange={(e) => set('linkMtu', Number(e.target.value))} />
            </Field>
            <Field id="mtu-encap" label={tx('Encapsulation', 'Enkapsulasi')}>
              <Select id="mtu-encap" value={input.encap} onChange={(e) => set('encap', e.target.value as Encap)}>
                {ENCAPS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </Select>
            </Field>
            {OUTER_IP_ENCAPS.includes(input.encap) && (
              <Seg label={tx('Outer (tunnel) IP version', 'Versi IP luar (tunnel)')} value={String(input.outerIp)} onChange={(v) => set('outerIp', v === '6' ? 6 : 4)} options={IP_OPTS} />
            )}
            <Seg label={tx('Inner (traffic) IP version', 'Versi IP dalam (trafik)')} value={String(input.innerIp)} onChange={(v) => set('innerIp', v === '6' ? 6 : 4)} options={IP_OPTS} />
            {input.encap === 'ipsec-esp' && (
              <Field id="mtu-esp" label={tx('ESP overhead, outer IP included (bytes)', 'Overhead ESP, termasuk IP luar (byte)')} hint={tx('Depends on cipher, IV, padding and ICV. 73 is a default assumption.', 'Bergantung pada cipher, IV, padding dan ICV. 73 adalah asumsi awal.')}>
                <TextInput id="mtu-esp" type="number" min={0} max={500} value={input.espBytes} onChange={(e) => set('espBytes', Number(e.target.value))} />
              </Field>
            )}
            {input.encap === 'custom' && (
              <Field id="mtu-custom" label={tx('Total overhead (bytes)', 'Total overhead (byte)')}>
                <TextInput id="mtu-custom" type="number" min={0} max={500} value={input.customBytes} onChange={(e) => set('customBytes', Number(e.target.value))} />
              </Field>
            )}
            <DataStamp data={data} />
          </Section>

          <Section title={tx('Result', 'Hasil')} className="space-y-4">
            {result.error && <Notice tone="error">{result.error}</Notice>}
            {!result.error && (
              <>
                <ul className="space-y-1 font-mono text-sm">
                  {result.parts.length === 0 && <li className="text-d-muted">{tx('No encapsulation: no overhead.', 'Tanpa enkapsulasi: tanpa overhead.')}</li>}
                  {result.parts.map((p) => (
                    <li key={p.label} className="flex justify-between gap-4 border-b border-d-border py-1">
                      <span>{p.label}</span>
                      <span>{p.bytes}</span>
                    </li>
                  ))}
                </ul>
                <Row label={tx('Total overhead', 'Total overhead')} value={`${result.overhead} B`} mono />
                <Row label={tx('Inner MTU', 'MTU dalam')} value={`${result.innerMtu} B`} mono />
                <Row label={`MSS (TCP IPv${input.innerIp})`} value={`${result.mss} B`} mono />
                <Row label={tx('MSS headers', 'Header MSS')} value={result.mssHeaders.map((p) => `${p.label} ${p.bytes}`).join(' + ')} />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm text-d-muted">{tx('Working', 'Perhitungan')}</span>
                  <CopyBtn value={working} label={tx('Copy working', 'Salin perhitungan')} size="sm" />
                </div>
                <pre className="whitespace-pre-wrap rounded-d border border-d-border p-3 font-mono text-sm">{working}</pre>
                {result.warnings.map((w) => (
                  <Notice key={w} tone="info">{w}</Notice>
                ))}
              </>
            )}
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
