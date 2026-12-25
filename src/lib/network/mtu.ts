// MTU, tunnel overhead and TCP MSS arithmetic. Pure logic.
import { data } from '../../data/tunnel-overhead.ts'

export type Encap = 'none' | 'wireguard' | 'vxlan' | 'gre' | 'pppoe' | 'ipsec-esp' | 'custom'

export interface MtuInput {
  linkMtu: number
  encap: Encap
  /** IP version of the outer (tunnel) header. Not used by PPPoE or ESP (ESP input includes it). */
  outerIp: 4 | 6
  /** IP version of the inner traffic, which sets the MSS formula */
  innerIp: 4 | 6
  /** Total ESP overhead in bytes, outer IP header included */
  espBytes: number
  /** Total custom overhead in bytes */
  customBytes: number
}

export interface Part {
  label: string
  bytes: number
}

export interface MtuResult {
  parts: Part[]
  overhead: number
  innerMtu: number
  mss: number
  mssHeaders: Part[]
  warnings: string[]
  error?: string
}

const B = data.values.bytes

function outerIpBytes(v: 4 | 6): number {
  return v === 4 ? B.ipv4 : B.ipv6
}

export function overheadParts(input: MtuInput): Part[] {
  const ip = { label: `Outer IPv${input.outerIp} header`, bytes: outerIpBytes(input.outerIp) }
  switch (input.encap) {
    case 'none':
      return []
    case 'wireguard':
      return [ip, { label: 'UDP header', bytes: B.udp }, { label: 'WireGuard data header and tag', bytes: B.wireguard }]
    case 'vxlan':
      return [ip, { label: 'UDP header', bytes: B.udp }, { label: 'VXLAN header', bytes: B.vxlan }, { label: 'Inner Ethernet header', bytes: B.ethernet }]
    case 'gre':
      return [ip, { label: 'GRE header (no options)', bytes: B.gre }]
    case 'pppoe':
      return [{ label: 'PPPoE header and PPP protocol', bytes: B.pppoe }]
    case 'ipsec-esp':
      return [{ label: 'ESP overhead incl. outer IP (input)', bytes: input.espBytes }]
    case 'custom':
      return [{ label: 'Custom overhead (input)', bytes: input.customBytes }]
  }
}

function isWhole(n: number, min: number, max: number): boolean {
  return Number.isInteger(n) && n >= min && n <= max
}

export function computeMtu(input: MtuInput): MtuResult {
  const warnings: string[] = []
  const mssHeaders: Part[] = [
    { label: `IPv${input.innerIp} header`, bytes: outerIpBytes(input.innerIp) },
    { label: 'TCP header', bytes: B.tcp },
  ]
  const mssHeaderSum = mssHeaders.reduce((a, p) => a + p.bytes, 0)
  const empty = { parts: [], overhead: 0, innerMtu: 0, mss: 0, mssHeaders, warnings }

  if (!isWhole(input.linkMtu, 576, 9000)) return { ...empty, error: 'Link MTU must be a whole number from 576 to 9000.' }
  if (!isWhole(input.espBytes, 0, 500)) return { ...empty, error: 'ESP overhead must be a whole number from 0 to 500.' }
  if (!isWhole(input.customBytes, 0, 500)) return { ...empty, error: 'Custom overhead must be a whole number from 0 to 500.' }

  const parts = overheadParts(input)
  const overhead = parts.reduce((a, p) => a + p.bytes, 0)
  const innerMtu = input.linkMtu - overhead
  if (innerMtu <= 0) return { ...empty, parts, overhead, error: 'Overhead is larger than the link MTU.' }
  if (innerMtu < 1280) warnings.push('Inner MTU is below 1280, the IPv6 minimum link MTU. Check the path.')
  const mss = innerMtu - mssHeaderSum
  if (mss <= 0) warnings.push('MSS is zero or negative.')
  if (overhead > 0 && innerMtu < input.linkMtu) {
    warnings.push('Set the tunnel interface MTU to the inner MTU, or enable MSS clamping on the gateway.')
  }

  return { parts, overhead, innerMtu, mss, mssHeaders, warnings }
}

// ponytail: no fragmentation or PMTUD modelling, add it when a black-hole path must be diagnosed.
