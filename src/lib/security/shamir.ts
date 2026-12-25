// Shamir secret sharing over GF(256) (AES polynomial 0x11B). Byte-wise, so any byte string works. Pure; runs in browser and Node 24.

export interface Share { x: number; y: Uint8Array }

// ---- GF(256) arithmetic via log/exp tables (generator 3) ----
function slowMul(a: number, b: number): number {
  let p = 0
  for (let i = 0; i < 8; i++) {
    if (b & 1) p ^= a
    const hi = a & 0x80
    a = (a << 1) & 0xff
    if (hi) a ^= 0x1b
    b >>= 1
  }
  return p
}

const EXP = new Uint8Array(512)
const LOG = new Uint8Array(256)
{
  let v = 1
  for (let i = 0; i < 255; i++) {
    EXP[i] = v
    LOG[v] = i
    v = slowMul(v, 3)
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]
}

export function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0
  return EXP[LOG[a] + LOG[b]]
}

export function gfInv(a: number): number {
  if (a === 0) throw new Error('No inverse for 0.')
  return EXP[255 - LOG[a]]
}

function validateMN(m: number, n: number) {
  if (!Number.isInteger(m) || !Number.isInteger(n) || m < 2 || n < m || n > 255) {
    throw new Error('Use whole numbers with 2 <= M <= N <= 255.')
  }
}

/** Split bytes into n shares; any m of them rebuild the secret. */
export function splitBytes(secret: Uint8Array, m: number, n: number): Share[] {
  validateMN(m, n)
  if (secret.length === 0) throw new Error('The secret is empty.')
  const shares: Share[] = Array.from({ length: n }, (_, i) => ({ x: i + 1, y: new Uint8Array(secret.length) }))
  // Random coefficients for degree m-1; getRandomValues is limited to 64 KiB per call.
  const rnd = new Uint8Array(secret.length * (m - 1))
  for (let o = 0; o < rnd.length; o += 65536) crypto.getRandomValues(rnd.subarray(o, Math.min(o + 65536, rnd.length)))
  for (let b = 0; b < secret.length; b++) {
    const coef = [secret[b], ...rnd.subarray(b * (m - 1), (b + 1) * (m - 1))]
    for (const s of shares) {
      let y = 0
      for (let k = coef.length - 1; k >= 0; k--) y = gfMul(y, s.x) ^ coef[k]
      s.y[b] = y
    }
  }
  return shares
}

/** Lagrange interpolation at x = 0. Only meaningful with at least m distinct shares. */
export function interpolateAt0(shares: Share[]): Uint8Array {
  if (shares.length === 0) throw new Error('No shares.')
  const len = shares[0].y.length
  if (shares.some((s) => s.y.length !== len)) throw new Error('Shares have different lengths.')
  if (new Set(shares.map((s) => s.x)).size !== shares.length) throw new Error('Duplicate share index.')
  const out = new Uint8Array(len)
  shares.forEach((si, i) => {
    let num = 1
    let den = 1
    shares.forEach((sj, j) => {
      if (i === j) return
      num = gfMul(num, sj.x)
      den = gfMul(den, si.x ^ sj.x)
    })
    const basis = gfMul(num, gfInv(den))
    for (let b = 0; b < len; b++) out[b] ^= gfMul(si.y[b], basis)
  })
  return out
}

// ---- Text format: one line per share, with the threshold, index and a CRC-32 ----
function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (const b of bytes) {
    c ^= b
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
  }
  return (c ^ 0xffffffff) >>> 0
}

const LINE = /^SS1-(\d+)of(\d+)-(\d+)-([0-9a-f]+)-([0-9a-f]{8})$/i

export function formatShare(share: Share, m: number, n: number): string {
  const body = new Uint8Array([share.x, ...share.y])
  const hex = Array.from(share.y, (b) => b.toString(16).padStart(2, '0')).join('')
  return `SS1-${m}of${n}-${share.x}-${hex}-${crc32(body).toString(16).padStart(8, '0')}`
}

export interface ParsedShare { share: Share; m: number; n: number }

export function parseShare(line: string): ParsedShare {
  const match = line.trim().match(LINE)
  if (!match) throw new Error('Not a share line. Expected SS1-MofN-index-hex-checksum.')
  const m = Number(match[1])
  const n = Number(match[2])
  const x = Number(match[3])
  if (x < 1 || x > 255 || x > n) throw new Error(`Share index ${x} is out of range.`)
  const hex = match[4]
  if (hex.length % 2 !== 0) throw new Error(`Share ${x} is cut off (odd hex length).`)
  const y = Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16))
  const body = new Uint8Array([x, ...y])
  if (crc32(body).toString(16).padStart(8, '0') !== match[5].toLowerCase()) throw new Error(`Share ${x} fails its checksum. Check for a typo.`)
  return { share: { x, y }, m, n }
}

export function splitText(secret: string, m: number, n: number): string[] {
  const shares = splitBytes(new TextEncoder().encode(secret), m, n)
  return shares.map((s) => formatShare(s, m, n))
}

/** Rebuild the text from share lines. Throws with a plain message when shares are missing, mixed or damaged. */
export function combineText(lines: string[]): { text: string; have: number; need: number } {
  const parsed = lines.filter((l) => l.trim() !== '').map(parseShare)
  if (parsed.length === 0) throw new Error('No share lines found.')
  const { m, n } = parsed[0]
  if (parsed.some((p) => p.m !== m || p.n !== n)) throw new Error('Shares come from different splits (their M-of-N differs).')
  const unique = new Map<number, Share>()
  for (const p of parsed) {
    if (unique.has(p.share.x)) throw new Error(`Share ${p.share.x} appears twice.`)
    unique.set(p.share.x, p.share)
  }
  const have = unique.size
  if (have < m) throw new Error(`Need ${m} different shares to rebuild this secret. You have ${have}.`)
  const bytes = interpolateAt0([...unique.values()].slice(0, m))
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), have, need: m }
  } catch {
    throw new Error('The shares do not rebuild a text secret. Some shares may come from another split.')
  }
}

// ponytail: shares are not authenticated beyond a per-share CRC-32. Add a keyed MAC or secret hash to catch mixed splits when that case matters.
