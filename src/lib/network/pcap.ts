// Classic libpcap reader and a small frame builder for samples and tests. No dependencies. Pure; runs in browser and Node.
// Reads Ethernet (linktype 1) and raw IP (101) captures. pcapng is refused with a message.
// ponytail: whole file is read into memory and IPv6 extension headers are not walked; add a streaming reader and extension header walk when captures exceed browser memory or IPv6 traffic is mostly fragmented.

export interface PcapPacket {
  no: number
  /** Seconds since the Unix epoch, fractional. */
  time: number
  capLen: number
  origLen: number
  /** TCP, UDP, ICMP, ICMPv6, IPv4, IPv6, ARP, or other. */
  proto: string
  src: string
  dst: string
  sport: number | null
  dport: number | null
  info: string
}

export interface PcapFlow {
  proto: string
  src: string
  sport: number | null
  dst: string
  dport: number | null
  packets: number
  bytes: number
}

export interface PcapSummary {
  byteOrder: 'little' | 'big'
  precision: 'microseconds' | 'nanoseconds'
  linkType: number
  packets: PcapPacket[]
  /** The file ended inside a record; the packets before it are still listed. */
  truncated: boolean
  first: number | null
  last: number | null
  protocols: Record<string, number>
  /** Sorted by bytes, largest first. */
  flows: PcapFlow[]
}

const u16 = (d: Uint8Array, o: number) => (d[o] << 8) | d[o + 1]

function ip4(d: Uint8Array, o: number): string {
  return `${d[o]}.${d[o + 1]}.${d[o + 2]}.${d[o + 3]}`
}

/** IPv6 text with the longest run of zero groups (two or more) compressed. */
function ip6(d: Uint8Array, o: number): string {
  const g: string[] = []
  for (let i = 0; i < 8; i++) g.push(u16(d, o + 2 * i).toString(16))
  let best = -1
  let bestLen = 0
  for (let i = 0; i < 8;) {
    if (g[i] !== '0') { i++; continue }
    let j = i
    while (j < 8 && g[j] === '0') j++
    if (j - i >= 2 && j - i > bestLen) { best = i; bestLen = j - i }
    i = j
  }
  if (best < 0) return g.join(':')
  return `${g.slice(0, best).join(':')}::${g.slice(best + bestLen).join(':')}`
}

const TCP_FLAGS: [number, string][] = [[0x02, 'SYN'], [0x10, 'ACK'], [0x01, 'FIN'], [0x04, 'RST'], [0x08, 'PSH']]

function tcpInfo(p: Uint8Array): string {
  const flags = TCP_FLAGS.filter(([bit]) => (p[13] & bit) !== 0).map(([, name]) => name)
  return flags.length ? flags.join(' ') : 'no flags'
}

function blank(no: number, time: number, capLen: number, origLen: number): PcapPacket {
  return { no, time, capLen, origLen, proto: 'other', src: '', dst: '', sport: null, dport: null, info: '' }
}

/** Layer 4 decode shared by IPv4 and IPv6. */
function l4(pk: PcapPacket, proto: number, p: Uint8Array, v6: boolean): void {
  if (proto === 6 && p.length >= 14) {
    pk.proto = 'TCP'; pk.sport = u16(p, 0); pk.dport = u16(p, 2); pk.info = tcpInfo(p)
  } else if (proto === 17 && p.length >= 8) {
    pk.proto = 'UDP'; pk.sport = u16(p, 0); pk.dport = u16(p, 2); pk.info = `length ${u16(p, 4)}`
  } else if (proto === 1 && !v6 && p.length >= 1) {
    pk.proto = 'ICMP'; pk.info = `type ${p[0]}`
  } else if (proto === 58 && v6 && p.length >= 1) {
    pk.proto = 'ICMPv6'; pk.info = `type ${p[0]}`
  } else {
    pk.proto = 'other'; pk.info = `${v6 ? 'IPv6' : 'IPv4'} protocol ${proto}`
  }
}

function decodeIp4(pk: PcapPacket, d: Uint8Array): void {
  if (d.length < 20 || d[0] >> 4 !== 4) { pk.proto = 'other'; pk.info = 'bad IPv4 header'; return }
  const ihl = (d[0] & 0x0f) * 4
  if (ihl < 20 || d.length < ihl) { pk.proto = 'other'; pk.info = 'bad IPv4 header length'; return }
  pk.proto = 'IPv4'
  pk.src = ip4(d, 12)
  pk.dst = ip4(d, 16)
  if ((u16(d, 6) & 0x1fff) !== 0) { pk.info = 'non-first fragment, no ports'; return }
  l4(pk, d[9], d.subarray(ihl), false)
}

function decodeIp6(pk: PcapPacket, d: Uint8Array): void {
  if (d.length < 40 || d[0] >> 4 !== 6) { pk.proto = 'other'; pk.info = 'bad IPv6 header'; return }
  pk.proto = 'IPv6'
  pk.src = ip6(d, 8)
  pk.dst = ip6(d, 24)
  l4(pk, d[6], d.subarray(40), true)
}

function decodeFrame(no: number, time: number, d: Uint8Array, origLen: number, linkType: number): PcapPacket {
  const pk = blank(no, time, d.length, origLen)
  if (linkType === 101) {
    if (d.length > 0 && d[0] >> 4 === 6) decodeIp6(pk, d)
    else decodeIp4(pk, d)
    return pk
  }
  if (d.length < 14) { pk.info = 'shorter than an Ethernet header'; return pk }
  let et = u16(d, 12)
  let p = 14
  if (et === 0x8100) {
    // 802.1Q VLAN tag: skip the 4-byte tag and read the inner EtherType.
    if (d.length < 18) { pk.info = 'truncated VLAN tag'; return pk }
    et = u16(d, 16)
    p = 18
  }
  const body = d.subarray(p)
  if (et === 0x0800) decodeIp4(pk, body)
  else if (et === 0x86dd) decodeIp6(pk, body)
  else if (et === 0x0806 && body.length >= 28) {
    pk.proto = 'ARP'
    pk.src = ip4(body, 14)
    pk.dst = ip4(body, 24)
    pk.info = u16(body, 6) === 1 ? 'request' : u16(body, 6) === 2 ? 'reply' : `opcode ${u16(body, 6)}`
  } else pk.info = `EtherType 0x${et.toString(16).padStart(4, '0')}`
  return pk
}

/** Parse a classic pcap file. Throws a plain Error for pcapng, unknown magic or unsupported link types. */
export function parsePcap(buf: ArrayBufferLike): PcapSummary {
  if (buf.byteLength < 24) throw new Error('File is shorter than a pcap header (24 bytes).')
  const view = new DataView(buf)
  const magic = view.getUint32(0, true)
  let le: boolean
  let nano: boolean
  switch (magic) {
    case 0xa1b2c3d4: le = true; nano = false; break
    case 0xd4c3b2a1: le = false; nano = false; break
    case 0xa1b23c4d: le = true; nano = true; break
    case 0x4d3cb2a1: le = false; nano = true; break
    case 0x0a0d0d0a: throw new Error('pcapng is not supported. Save the capture as classic pcap (libpcap), for example in Wireshark: File > Save As > "Wireshark/tcpdump/... - pcap".')
    default: throw new Error('Not a classic pcap file: the magic number is not recognised.')
  }
  const linkType = view.getUint32(20, le)
  if (linkType !== 1 && linkType !== 101) throw new Error(`Link type ${linkType} is not supported. Use Ethernet (1) or raw IP (101).`)

  const packets: PcapPacket[] = []
  const protocols: Record<string, number> = {}
  const flowMap = new Map<string, PcapFlow>()
  const bytes = new Uint8Array(buf)
  const divisor = nano ? 1e9 : 1e6
  let off = 24
  let truncated = false
  while (off < buf.byteLength) {
    if (off + 16 > buf.byteLength) { truncated = true; break }
    const sec = view.getUint32(off, le)
    const frac = view.getUint32(off + 4, le)
    const capLen = view.getUint32(off + 8, le)
    const origLen = view.getUint32(off + 12, le)
    off += 16
    if (off + capLen > buf.byteLength) { truncated = true; break }
    const pk = decodeFrame(packets.length + 1, sec + frac / divisor, bytes.subarray(off, off + capLen), origLen, linkType)
    off += capLen
    packets.push(pk)
    protocols[pk.proto] = (protocols[pk.proto] ?? 0) + 1
    if (pk.src || pk.dst) {
      const key = `${pk.proto} ${pk.src}:${pk.sport ?? ''} ${pk.dst}:${pk.dport ?? ''}`
      const f = flowMap.get(key) ?? { proto: pk.proto, src: pk.src, sport: pk.sport, dst: pk.dst, dport: pk.dport, packets: 0, bytes: 0 }
      f.packets++
      f.bytes += pk.origLen
      flowMap.set(key, f)
    }
  }
  const flows = [...flowMap.values()].sort((a, b) => b.bytes - a.bytes)
  return {
    byteOrder: le ? 'little' : 'big',
    precision: nano ? 'nanoseconds' : 'microseconds',
    linkType,
    packets,
    truncated,
    first: packets[0]?.time ?? null,
    last: packets[packets.length - 1]?.time ?? null,
    protocols,
    flows,
  }
}

/** Display form of an endpoint: addr, addr:port, or [v6addr]:port. */
export function endpoint(addr: string, port: number | null): string {
  if (!addr) return '-'
  if (port === null) return addr
  return addr.includes(':') ? `[${addr}]:${port}` : `${addr}:${port}`
}

// ---- builders (used by the sample capture and by the check script) ----

export function ethernet(etherType: number, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(14 + body.length)
  out.set([0x02, 0, 0, 0, 0, 0x01, 0x02, 0, 0, 0, 0, 0x02], 0)
  out[12] = etherType >> 8
  out[13] = etherType & 0xff
  out.set(body, 14)
  return out
}

/** IPv4 header (20 bytes, no options) followed by the layer 4 bytes. */
export function ipv4(src: string, dst: string, proto: number, l4bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(20 + l4bytes.length)
  const total = out.length
  out[0] = 0x45
  out[2] = total >> 8
  out[3] = total & 0xff
  out[8] = 64
  out[9] = proto
  src.split('.').forEach((n, i) => { out[12 + i] = Number(n) })
  dst.split('.').forEach((n, i) => { out[16 + i] = Number(n) })
  out.set(l4bytes, 20)
  return out
}

/** TCP header, 20 bytes, flags as the usual bit mask (SYN 0x02, ACK 0x10). */
export function tcp(sport: number, dport: number, flags: number): Uint8Array {
  const out = new Uint8Array(20)
  out[0] = sport >> 8; out[1] = sport & 0xff
  out[2] = dport >> 8; out[3] = dport & 0xff
  out[12] = 0x50
  out[13] = flags
  return out
}

/** UDP header (8 bytes) followed by the payload. */
export function udp(sport: number, dport: number, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + payload.length)
  const len = out.length
  out[0] = sport >> 8; out[1] = sport & 0xff
  out[2] = dport >> 8; out[3] = dport & 0xff
  out[4] = len >> 8; out[5] = len & 0xff
  out.set(payload, 8)
  return out
}

/** Classic little-endian microsecond pcap with Ethernet linktype. */
export function buildPcap(packets: { time: number; data: Uint8Array }[]): Uint8Array {
  const total = 24 + packets.reduce((s, p) => s + 16 + p.data.length, 0)
  const out = new Uint8Array(total)
  const v = new DataView(out.buffer)
  v.setUint32(0, 0xa1b2c3d4, true)
  v.setUint16(4, 2, true)
  v.setUint16(6, 4, true)
  v.setUint32(16, 65535, true)
  v.setUint32(20, 1, true)
  let off = 24
  for (const p of packets) {
    const sec = Math.floor(p.time)
    v.setUint32(off, sec, true)
    v.setUint32(off + 4, Math.round((p.time - sec) * 1e6), true)
    v.setUint32(off + 8, p.data.length, true)
    v.setUint32(off + 12, p.data.length, true)
    out.set(p.data, off + 16)
    off += 16 + p.data.length
  }
  return out
}

/** Four packets on documentation addresses (RFC 5737, RFC 3849): TCP handshake, DNS query, ARP. */
export function sampleCapture(): Uint8Array {
  const dns = new TextEncoder().encode('example-query-bytes-here')
  return buildPcap([
    { time: 1767225600.000001, data: ethernet(0x0800, ipv4('192.0.2.10', '198.51.100.7', 6, tcp(51234, 443, 0x02))) },
    { time: 1767225600.012500, data: ethernet(0x0800, ipv4('198.51.100.7', '192.0.2.10', 6, tcp(443, 51234, 0x12))) },
    { time: 1767225601.250000, data: ethernet(0x0800, ipv4('192.0.2.10', '192.0.2.1', 17, udp(53001, 53, dns))) },
    // ARP request: htype 1, ptype 0x0800, hlen 6, plen 4, op 1, sender MAC and IP, target MAC and IP
    { time: 1767225602.000000, data: ethernet(0x0806, Uint8Array.from([0, 1, 8, 0, 6, 4, 0, 1, 2, 0, 0, 0, 0, 1, 192, 0, 2, 1, 0, 0, 0, 0, 0, 0, 192, 0, 2, 10])) },
  ])
}
