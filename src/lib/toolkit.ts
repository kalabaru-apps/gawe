// Pure logic for the newer tools. No DOM, no React: keep it testable with scripts/check-toolkit.ts.

// ─── Subnet calculator (IPv4) ────────────────────────────────────────────────

export interface SubnetInfo {
  network: string
  broadcast: string
  netmask: string
  wildcard: string
  prefix: number
  firstHost: string
  lastHost: string
  totalAddresses: number
  usableHosts: number
}

const ipToInt = (ip: string): number => {
  const parts = ip.split('.')
  if (parts.length !== 4 || parts.some((p) => !/^\d{1,3}$/.test(p) || Number(p) > 255)) {
    throw new Error('Invalid IPv4 address')
  }
  return parts.reduce((acc, p) => acc * 256 + Number(p), 0)
}

const intToIp = (n: number): string =>
  [24, 16, 8, 0].map((s) => (n >>> s) & 255).join('.')

const maskOf = (prefix: number): number => (prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0)

/** Accepts "192.168.1.10/24" or "192.168.1.10 255.255.255.0". */
export function subnetInfo(input: string): SubnetInfo {
  const trimmed = input.trim()
  const m = trimmed.match(/^(\S+?)(?:\/(\d{1,2})|\s+(\S+))$/)
  if (!m) throw new Error('Use CIDR form like 192.168.1.10/24')
  const ip = ipToInt(m[1])
  let prefix: number
  if (m[2] !== undefined) {
    prefix = Number(m[2])
  } else {
    const mask = ipToInt(m[3])
    prefix = mask.toString(2).padStart(32, '0').split('').filter((b) => b === '1').length
    if (intToIp(maskOf(prefix)) !== m[3]) throw new Error('Netmask is not contiguous')
  }
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) throw new Error('Prefix must be 0–32')

  const mask = maskOf(prefix)
  const network = (ip & mask) >>> 0
  const broadcast = (network | (~mask >>> 0)) >>> 0
  const total = 2 ** (32 - prefix)
  // /31 is a point-to-point pair (RFC 3021), /32 is a single host: both use every address.
  const usable = prefix >= 31 ? total : total - 2
  return {
    network: intToIp(network),
    broadcast: intToIp(broadcast),
    netmask: intToIp(mask),
    wildcard: intToIp(~mask >>> 0),
    prefix,
    firstHost: intToIp(prefix >= 31 ? network : network + 1),
    lastHost: intToIp(prefix >= 31 ? broadcast : broadcast - 1),
    totalAddresses: total,
    usableHosts: usable,
  }
}

// ─── Morse code ──────────────────────────────────────────────────────────────

const MORSE: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---',
  K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-',
  U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-',
  '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.', '!': '-.-.--', '/': '-..-.',
  '(': '-.--.', ')': '-.--.-', '&': '.-...', ':': '---...', ';': '-.-.-.', '=': '-...-',
  '+': '.-.-.', '-': '-....-', '_': '..--.-', '"': '.-..-.', '@': '.--.-.',
}
const FROM_MORSE = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]))

/** Letters separated by one space, words by " / ". Unknown characters become "?". */
export function morseEncode(text: string): string {
  return text
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => [...word].map((c) => MORSE[c] ?? '?').join(' '))
    .join(' / ')
}

export function morseDecode(morse: string): string {
  return morse
    .trim()
    .split(/\s*\/\s*/)
    .filter(Boolean)
    .map((word) => word.split(/\s+/).map((code) => FROM_MORSE[code] ?? '?').join(''))
    .join(' ')
}

// ─── Fractions ───────────────────────────────────────────────────────────────

export interface Fraction { num: number; den: number }

const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b))

export function reduce({ num, den }: Fraction): Fraction {
  if (den === 0) throw new Error('Denominator cannot be zero')
  const sign = den < 0 ? -1 : 1
  const g = gcd(num, den) || 1
  return { num: (sign * num) / g, den: (sign * den) / g }
}

/** Accepts "3/4", "-2/5", "7" or "0.75". */
export function parseFraction(input: string): Fraction {
  const s = input.trim()
  const frac = s.match(/^(-?\d+)\s*\/\s*(-?\d+)$/)
  if (frac) return reduce({ num: Number(frac[1]), den: Number(frac[2]) })
  if (/^-?\d+$/.test(s)) return { num: Number(s), den: 1 }
  if (/^-?\d*\.\d+$/.test(s)) {
    const decimals = s.split('.')[1].length
    return reduce({ num: Math.round(Number(s) * 10 ** decimals), den: 10 ** decimals })
  }
  throw new Error('Use a/b, a whole number, or a decimal')
}

export type FractionOp = '+' | '-' | '*' | '/'

export function fractionOp(a: Fraction, op: FractionOp, b: Fraction): Fraction {
  switch (op) {
    case '+': return reduce({ num: a.num * b.den + b.num * a.den, den: a.den * b.den })
    case '-': return reduce({ num: a.num * b.den - b.num * a.den, den: a.den * b.den })
    case '*': return reduce({ num: a.num * b.num, den: a.den * b.den })
    case '/': return reduce({ num: a.num * b.den, den: a.den * b.num })
  }
}

// ─── Chmod (Unix permissions) ────────────────────────────────────────────────

/** "755" → "rwxr-xr-x". Accepts three octal digits. */
export function octalToSymbolic(octal: string): string {
  if (!/^[0-7]{3}$/.test(octal)) throw new Error('Use three octal digits, e.g. 755')
  return [...octal].map((d) => ['---', '--x', '-w-', '-wx', 'r--', 'r-x', 'rw-', 'rwx'][Number(d)]).join('')
}

/** "rwxr-xr-x" → "755". */
export function symbolicToOctal(sym: string): string {
  if (!/^[r-][w-][x-][r-][w-][x-][r-][w-][x-]$/.test(sym)) throw new Error('Expected 9 characters like rwxr-xr-x')
  return [0, 3, 6].map((i) => {
    const bits = sym.slice(i, i + 3)
    return String((bits[0] === 'r' ? 4 : 0) + (bits[1] === 'w' ? 2 : 0) + (bits[2] === 'x' ? 1 : 0))
  }).join('')
}

// ─── Loan / amortization ─────────────────────────────────────────────────────

export interface LoanRow { month: number; payment: number; principal: number; interest: number; balance: number }

export interface LoanResult {
  monthlyPayment: number
  totalPaid: number
  totalInterest: number
  schedule: LoanRow[]
}

/** Fixed-rate loan. annualRatePct is a percent (e.g. 8.5). Schedule is capped at 600 months to keep the DOM small. */
export function amortize(principal: number, annualRatePct: number, months: number): LoanResult {
  if (principal <= 0 || months <= 0 || !Number.isInteger(months)) throw new Error('Principal and term must be positive')
  const r = annualRatePct / 100 / 12
  const payment = r === 0 ? principal / months : (principal * r) / (1 - (1 + r) ** -months)
  let balance = principal
  const schedule: LoanRow[] = []
  for (let m = 1; m <= months; m++) {
    const interest = balance * r
    const principalPart = m === months ? balance : payment - interest
    balance = Math.max(0, balance - principalPart)
    if (m <= 600) schedule.push({ month: m, payment: principalPart + interest, principal: principalPart, interest, balance })
  }
  const totalPaid = payment * months
  return { monthlyPayment: payment, totalPaid, totalInterest: totalPaid - principal, schedule }
}

// ─── Bill splitter ───────────────────────────────────────────────────────────

export function splitBill(subtotal: number, tipPct: number, people: number) {
  if (people < 1 || !Number.isInteger(people)) throw new Error('People must be a whole number ≥ 1')
  const tip = subtotal * (tipPct / 100)
  const total = subtotal + tip
  return { tip, total, perPerson: total / people }
}
