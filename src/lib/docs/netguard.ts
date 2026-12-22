// Address checks used by the citation lookup route to refuse non-public targets. Pure.
import net from 'node:net'

/** Eight 16-bit groups of an IPv6 address, or null if it cannot be parsed. Handles :: and a trailing dotted IPv4. */
export function expandV6(ip: string): number[] | null {
  let x = ip.toLowerCase().split('%')[0]
  const v4 = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(x)
  if (v4) x = x.slice(0, v4.index) + ((Number(v4[1]) << 8) | Number(v4[2])).toString(16) + ':' + ((Number(v4[3]) << 8) | Number(v4[4])).toString(16)
  const [head, tail, extra] = x.split('::')
  if (extra !== undefined) return null
  const h = head ? head.split(':') : []
  const t = tail !== undefined && tail ? tail.split(':') : []
  const fill = tail === undefined ? 0 : 8 - h.length - t.length
  if (fill < 0 || (tail === undefined && h.length !== 8)) return null
  const out = [...h, ...Array(fill).fill('0'), ...t].map((p) => parseInt(p, 16))
  return out.length === 8 && out.every((n) => Number.isInteger(n) && n >= 0 && n <= 0xffff) ? out : null
}

export function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b, c] = ip.split('.').map(Number)
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0 && c === 0) || (a === 198 && (b === 18 || b === 19))
  }
  if (net.isIPv6(ip)) {
    const g = expandV6(ip)
    if (!g) return true
    if (g.every((n) => n === 0) || (g.slice(0, 7).every((n) => n === 0) && g[7] === 1)) return true // :: and ::1
    if ((g[0] & 0xfe00) === 0xfc00 || (g[0] & 0xffc0) === 0xfe80) return true // unique local, link local
    const embedded = `${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`
    const mappedOrCompat = g.slice(0, 5).every((n) => n === 0) && (g[5] === 0xffff || g[5] === 0) // ::ffff:a.b.c.d and ::a.b.c.d
    const nat64 = g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((n) => n === 0) // 64:ff9b::a.b.c.d
    if (mappedOrCompat || nat64) return isPrivateIp(embedded)
    return false
  }
  return true
}
