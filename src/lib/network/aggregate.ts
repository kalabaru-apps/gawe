// IPv4 CIDR aggregation: exact minimal cover, redundancy flags, and single-supernet extra count.
// Pure logic: no DOM, no network.

export interface Prefix {
  raw: string
  ok: boolean
  error?: string
  /** Network address as integer */
  start: number
  /** Last address as integer */
  end: number
  len: number
  cidr: string
  /** Host bits were set in the input, so the network address was used */
  hostBitsSet: boolean
}

export interface AggregateResult {
  prefixes: Prefix[]
  errors: string[]
  /** Input prefixes fully inside another input prefix (or duplicates) */
  redundant: { cidr: string; by: string }[]
  /** Minimal exact cover of the union: adds no addresses */
  exact: string[]
  /** Addresses in the union of the valid inputs */
  unionCount: number
  /** Smallest single prefix covering all inputs, and how many extra addresses it adds */
  single: { cidr: string; size: number; extra: number } | null
}

const IP_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/

export function ipToInt(ip: string): number | null {
  const m = ip.match(IP_RE)
  if (!m) return null
  const oct = m.slice(1).map(Number)
  if (oct.some((o) => o > 255)) return null
  return ((oct[0] * 256 + oct[1]) * 256 + oct[2]) * 256 + oct[3]
}

export function intToIp(n: number): string {
  return [Math.floor(n / 16777216) % 256, Math.floor(n / 65536) % 256, Math.floor(n / 256) % 256, n % 256].join('.')
}

function blockSize(len: number): number {
  return 2 ** (32 - len)
}

export function parsePrefix(raw: string): Prefix {
  const s = raw.trim()
  const [ipPart, lenPart] = s.split('/')
  const base = { raw, ok: false, start: 0, end: 0, len: 0, cidr: '', hostBitsSet: false }
  const ip = ipToInt(ipPart ?? '')
  if (ip === null) return { ...base, error: 'Not an IPv4 address.' }
  const len = lenPart === undefined ? 32 : /^\d{1,2}$/.test(lenPart) ? Number(lenPart) : NaN
  if (!(len >= 0 && len <= 32)) return { ...base, error: 'Prefix length must be 0 to 32.' }
  const block = blockSize(len)
  const start = Math.floor(ip / block) * block
  return {
    raw,
    ok: true,
    start,
    end: start + block - 1,
    len,
    cidr: `${intToIp(start)}/${len}`,
    hostBitsSet: start !== ip,
  }
}

/** Minimal list of aligned blocks exactly covering [start, end]. */
export function rangeToCidrs(start: number, end: number): { start: number; len: number }[] {
  const out: { start: number; len: number }[] = []
  let cur = start
  while (cur <= end) {
    const lowbit = cur === 0 ? 4294967296 : (cur & -cur) >>> 0
    let size = Math.min(lowbit, 4294967296)
    while (size > end - cur + 1) size /= 2
    out.push({ start: cur, len: 32 - Math.log2(size) })
    cur += size
  }
  return out
}

export function aggregate(text: string): AggregateResult {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/#.*$/, '').trim())
    .filter((l) => l !== '')
  const prefixes = lines.map(parsePrefix)
  const errors = prefixes.filter((p) => !p.ok).map((p) => `${p.raw}: ${p.error}`)
  const valid = prefixes.filter((p) => p.ok)

  const redundant: AggregateResult['redundant'] = []
  valid.forEach((p, i) => {
    const by = valid.find((q, j) => j !== i && q.start <= p.start && p.end <= q.end && (q.start !== p.start || q.end !== p.end || j < i))
    if (by) redundant.push({ cidr: p.cidr, by: by.cidr })
  })

  const sorted = [...valid].sort((a, b) => a.start - b.start || a.end - b.end)
  const merged: { start: number; end: number }[] = []
  for (const p of sorted) {
    const last = merged[merged.length - 1]
    if (last && p.start <= last.end + 1) last.end = Math.max(last.end, p.end)
    else merged.push({ start: p.start, end: p.end })
  }
  const exact = merged.flatMap((m) => rangeToCidrs(m.start, m.end)).map((b) => `${intToIp(b.start)}/${b.len}`)
  const unionCount = merged.reduce((acc, m) => acc + (m.end - m.start + 1), 0)

  let single: AggregateResult['single'] = null
  if (valid.length) {
    const lo = Math.min(...valid.map((p) => p.start))
    const hi = Math.max(...valid.map((p) => p.end))
    for (let len = 32; len >= 0; len--) {
      const size = blockSize(len)
      const aligned = Math.floor(lo / size) * size
      if (aligned + size - 1 >= hi) {
        single = { cidr: `${intToIp(aligned)}/${len}`, size, extra: size - unionCount }
        break
      }
    }
  }

  return { prefixes, errors, redundant, exact, unionCount, single }
}
