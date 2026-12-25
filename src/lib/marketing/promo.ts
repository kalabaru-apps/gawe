/** Random promo codes. Uses crypto.getRandomValues with rejection sampling (no modulo bias). */

// Excludes look-alikes: 0 O 1 I (and L, to keep codes easy to read aloud).
export const CODE_CHARSET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

const RANGE = 0x100000000

export function randomInt(n: number, fill: (a: Uint32Array) => void = (a) => crypto.getRandomValues(a)): number {
  const lim = RANGE - (RANGE % n)
  const a = new Uint32Array(1)
  do { fill(a) } while (a[0] >= lim)
  return a[0] % n
}

export function makeCodes(opts: { count: number; prefix: string; length: number; fill?: (a: Uint32Array) => void }) {
  const count = Math.min(5000, Math.max(1, Math.floor(opts.count) || 1))
  const length = Math.min(24, Math.max(4, Math.floor(opts.length) || 8))
  const prefix = opts.prefix.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const seen = new Set<string>()
  const codes: string[] = []
  for (let guard = 0; codes.length < count && guard < count * 20; guard++) {
    let body = ''
    for (let i = 0; i < length; i++) body += CODE_CHARSET[randomInt(CODE_CHARSET.length, opts.fill)]
    const code = prefix ? `${prefix}-${body}` : body
    if (!seen.has(code)) { seen.add(code); codes.push(code) }
  }
  return { codes, requested: count, complete: codes.length === count }
}
