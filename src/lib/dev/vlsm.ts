/** VLSM planner for IPv4: allocate largest host count first, aligned blocks. Pure, no DOM. */

export const v4ToInt = (s: string): number | null => {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s.trim())
  if (!m) return null
  const o = m.slice(1).map(Number)
  if (o.some((x) => x > 255)) return null
  return ((o[0] * 256 + o[1]) * 256 + o[2]) * 256 + o[3]
}
export const intToV4 = (n: number): string => [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join('.')

export interface VlsmAlloc {
  index: number // position in the request list
  hosts: number
  prefix: number
  network: string
  first: string
  last: string
  broadcast: string
  size: number
  usable: number
}

export type VlsmResult = { ok: true; allocs: VlsmAlloc[]; unusedFrom: string | null; free: number } | { ok: false; error: string }

export function planVlsm(parent: string, hosts: number[]): VlsmResult {
  const m = /^([\d.]+)\/(\d{1,2})$/.exec(parent.trim())
  const base = m ? v4ToInt(m[1]) : null
  if (!m || base === null) return { ok: false, error: 'Parent must look like 192.168.1.0/24' }
  const pp = Number(m[2])
  if (pp > 30) return { ok: false, error: 'Parent prefix must be /30 or shorter' }
  if (!hosts.length) return { ok: false, error: 'Add at least one host count' }
  if (hosts.some((h) => !Number.isInteger(h) || h < 1 || h > 2 ** 31)) return { ok: false, error: 'Host counts must be whole numbers of 1 or more' }
  const total = 2 ** (32 - pp)
  const start = base - (base % total)
  const order = hosts.map((h, index) => ({ h, index })).sort((a, b) => b.h - a.h || a.index - b.index)
  let cursor = 0
  const allocs: VlsmAlloc[] = []
  for (const { h, index } of order) {
    let bitsNeeded = 2 // hosts + network + broadcast, smallest block is /30
    while (2 ** bitsNeeded < h + 2) bitsNeeded++
    const size = 2 ** bitsNeeded
    const prefix = 32 - bitsNeeded
    if (cursor % size) cursor += size - (cursor % size)
    if (cursor + size > total) return { ok: false, error: `Does not fit: ${h} hosts need a /${prefix} (${size} addresses) but only ${total - Math.min(cursor, total)} addresses are left in the parent` }
    const net = start + cursor
    allocs.push({ index, hosts: h, prefix, network: intToV4(net), first: intToV4(net + 1), last: intToV4(net + size - 2), broadcast: intToV4(net + size - 1), size, usable: size - 2 })
    cursor += size
  }
  return { ok: true, allocs, unusedFrom: cursor < total ? intToV4(start + cursor) : null, free: total - cursor }
}
