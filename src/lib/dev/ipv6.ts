/** IPv6 parse, compress/expand, prefix ranges, splitting, classification (BigInt). Pure, no DOM. */
// ponytail: existing network helpers (zone.isIPv6, netguard.expandV6) only validate / return number[]; none give BigInt math, so this file is standalone.

const ONE = BigInt(1)

export function parseV6(input: string): bigint | null {
  let s = input.trim()
  const z = s.indexOf('%')
  if (z >= 0) s = s.slice(0, z)
  if (!s || /[^0-9a-fA-F:.]/.test(s)) return null
  let tail: number[] = []
  const lastColon = s.lastIndexOf(':')
  if (s.includes('.')) {
    const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s.slice(lastColon + 1))
    if (!m) return null
    const o = m.slice(1).map(Number)
    if (o.some((x) => x > 255)) return null
    tail = [(o[0] << 8) | o[1], (o[2] << 8) | o[3]]
    s = s.slice(0, lastColon + 1) + '0:0'
  }
  const halves = s.split('::')
  if (halves.length > 2) return null
  const parse = (p: string): number[] | null => {
    if (p === '') return []
    const out: number[] = []
    for (const g of p.split(':')) {
      if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return null
      out.push(parseInt(g, 16))
    }
    return out
  }
  const head = parse(halves[0])
  const rest = halves.length === 2 ? parse(halves[1]) : []
  if (!head || !rest) return null
  let groups: number[]
  if (halves.length === 2) {
    const fill = 8 - head.length - rest.length
    if (fill < 1) return null
    groups = [...head, ...new Array<number>(fill).fill(0), ...rest]
  } else {
    if (head.length !== 8) return null
    groups = head
  }
  if (tail.length) { groups[6] = tail[0]; groups[7] = tail[1] }
  return groups.reduce((acc, g) => (acc << BigInt(16)) | BigInt(g), BigInt(0))
}

const groupsOf = (v: bigint): number[] => Array.from({ length: 8 }, (_, i) => Number((v >> BigInt((7 - i) * 16)) & BigInt('0xffff')))

export const expandV6 = (v: bigint): string => groupsOf(v).map((g) => g.toString(16).padStart(4, '0')).join(':')

/** RFC 5952: longest run (>=2) of zero groups becomes ::, first run wins ties. */
export function compressV6(v: bigint): string {
  const g = groupsOf(v)
  let bestS = -1, bestL = 0
  for (let i = 0; i < 8; ) {
    if (g[i] !== 0) { i++; continue }
    let j = i
    while (j < 8 && g[j] === 0) j++
    if (j - i > bestL) { bestS = i; bestL = j - i }
    i = j
  }
  const h = g.map((x) => x.toString(16))
  if (bestL < 2) return h.join(':')
  return h.slice(0, bestS).join(':') + '::' + h.slice(bestS + bestL).join(':')
}

export interface V6Cidr { addr: bigint; prefix: number }

export function parseV6Cidr(s: string): V6Cidr | null {
  const [a, p, ...extra] = s.trim().split('/')
  if (extra.length) return null
  const addr = parseV6(a)
  if (addr === null) return null
  if (p === undefined || p === '') return { addr, prefix: 128 }
  if (!/^\d{1,3}$/.test(p)) return null
  const prefix = Number(p)
  return prefix > 128 ? null : { addr, prefix }
}

const ALL = (ONE << BigInt(128)) - ONE
export const netmaskV6 = (prefix: number): bigint => (prefix === 0 ? BigInt(0) : (ALL << BigInt(128 - prefix)) & ALL)

export function rangeV6(addr: bigint, prefix: number) {
  const first = addr & netmaskV6(prefix)
  const total = ONE << BigInt(128 - prefix)
  return { first, last: first + total - ONE, total }
}

/** Subnets of size newPrefix inside addr/prefix; capped to `limit` items. count is exact. */
export function splitV6(addr: bigint, prefix: number, newPrefix: number, limit = 64) {
  if (newPrefix < prefix || newPrefix > 128) return null
  const { first } = rangeV6(addr, prefix)
  const count = ONE << BigInt(newPrefix - prefix)
  const step = ONE << BigInt(128 - newPrefix)
  const subnets: bigint[] = []
  for (let i = BigInt(0); i < count && subnets.length < limit; i++) subnets.push(first + i * step)
  return { count, subnets, step }
}

export type V6Type = 'unspecified' | 'loopback' | 'multicast' | 'link-local' | 'unique-local' | 'documentation' | 'ipv4-mapped' | 'global-unicast' | 'reserved'

const inNet = (v: bigint, base: string, p: number) => (v & netmaskV6(p)) === parseV6(base)!

export function classifyV6(v: bigint): V6Type {
  if (v === BigInt(0)) return 'unspecified'
  if (v === BigInt(1)) return 'loopback'
  if (inNet(v, 'ff00::', 8)) return 'multicast'
  if (inNet(v, 'fe80::', 10)) return 'link-local'
  if (inNet(v, 'fc00::', 7)) return 'unique-local'
  if (inNet(v, '2001:db8::', 32)) return 'documentation'
  if (inNet(v, '::ffff:0:0', 96)) return 'ipv4-mapped'
  if (inNet(v, '2000::', 3)) return 'global-unicast'
  return 'reserved'
}

export const V6_TYPE_TEXT: Record<V6Type, [string, string]> = {
  unspecified: ['Unspecified (::/128)', 'Tidak ditentukan (::/128)'],
  loopback: ['Loopback (::1/128)', 'Loopback (::1/128)'],
  multicast: ['Multicast (ff00::/8)', 'Multicast (ff00::/8)'],
  'link-local': ['Link-local unicast (fe80::/10)', 'Unicast link-local (fe80::/10)'],
  'unique-local': ['Unique local (fc00::/7)', 'Unique local / privat (fc00::/7)'],
  documentation: ['Documentation (2001:db8::/32)', 'Dokumentasi (2001:db8::/32)'],
  'ipv4-mapped': ['IPv4-mapped (::ffff:0:0/96)', 'IPv4-mapped (::ffff:0:0/96)'],
  'global-unicast': ['Global unicast (2000::/3)', 'Global unicast (2000::/3)'],
  reserved: ['Reserved / other', 'Cadangan / lainnya'],
}
