import type { DataFile } from '../lib/data.ts'

/**
 * Fixed header sizes in bytes for MTU and MSS arithmetic. ESP overhead is not fixed: it depends on
 * cipher, IV, padding and ICV, so the tool takes it as an input (default is an assumption, not a standard).
 */
export const data: DataFile<{
  bytes: {
    ipv4: number
    ipv6: number
    tcp: number
    udp: number
    ethernet: number
    vxlan: number
    wireguard: number
    gre: number
    pppoe: number
  }
  espDefaultBytes: number
}> = {
  id: 'network/tunnel-overhead',
  asOf: '2026-12-25',
  status: 'draft',
  sources: [
    { title: 'RFC 791 (IPv4 header, 20 bytes minimum)', url: 'https://www.rfc-editor.org/rfc/rfc791' },
    { title: 'RFC 8200 (IPv6 fixed header, 40 bytes)', url: 'https://www.rfc-editor.org/rfc/rfc8200' },
    { title: 'RFC 9293 (TCP header, 20 bytes minimum)', url: 'https://www.rfc-editor.org/rfc/rfc9293' },
    { title: 'RFC 768 (UDP header, 8 bytes)', url: 'https://www.rfc-editor.org/rfc/rfc768' },
    { title: 'RFC 7348 (VXLAN header, 8 bytes; inner Ethernet header 14 bytes)', url: 'https://www.rfc-editor.org/rfc/rfc7348' },
    { title: 'WireGuard protocol whitepaper (data message: 16-byte header plus 16-byte tag)', url: 'https://www.wireguard.com/papers/wireguard.pdf' },
    { title: 'RFC 2784 (GRE basic header, 4 bytes, no options)', url: 'https://www.rfc-editor.org/rfc/rfc2784' },
    { title: 'RFC 2516 (PPPoE header 6 bytes plus PPP protocol field 2 bytes)', url: 'https://www.rfc-editor.org/rfc/rfc2516' },
    { title: 'RFC 4303 (ESP): overhead depends on cipher and options, entered by the user', note: 'default 73 B is an assumption, verify for your setup' },
  ],
  values: {
    bytes: { ipv4: 20, ipv6: 40, tcp: 20, udp: 8, ethernet: 14, vxlan: 8, wireguard: 32, gre: 4, pppoe: 8 },
    espDefaultBytes: 73,
  },
}
