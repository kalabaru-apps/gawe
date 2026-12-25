// BIND-style zone file reader and checks. Pure; no DNS lookups, nothing is sent.
// ponytail: tolerant reader for the common record types only; $INCLUDE and $GENERATE are refused, and unknown types are kept as raw text. Add full RFC 1035 rdata parsing when DNSSEC or other types are needed.

export interface ZoneRecord {
  line: number
  /** Absolute owner name, lowercase, with trailing dot. */
  owner: string
  /** Explicit TTL, or the $TTL default, or null when neither is set. */
  ttl: number | null
  type: string
  /** Normalised rdata: absolute names, TXT strings as written. */
  data: string
}

export interface ZoneIssue {
  level: 'error' | 'warning'
  line: number | null
  code: 'parse' | 'cname-conflict' | 'no-trailing-dot' | 'mx-cname' | 'txt-too-long' | 'bad-ip' | 'dup-soa' | 'no-apex-ns' | 'unknown-type'
  en: string
  id: string
}

export interface ZoneResult {
  origin: string
  records: ZoneRecord[]
  issues: ZoneIssue[]
  /** Normalised zone text: $ORIGIN, then one absolute record per line. */
  text: string
}

interface Logical { line: number; lead: boolean; tokens: string[] }

/** Split into logical records: parentheses join lines, ';' starts a comment outside quotes, a leading blank means same owner. */
function tokenize(src: string): Logical[] {
  const out: Logical[] = []
  let tokens: string[] = []
  let tok = ''
  let hasTok = false
  let inQ = false
  let depth = 0
  let line = 1
  let startLine = 1
  let lead = false
  let atLineStart = true
  const endTok = () => { if (hasTok) { tokens.push(tok); tok = ''; hasTok = false } }
  const endRecord = () => {
    endTok()
    if (tokens.length) out.push({ line: startLine, lead, tokens })
    tokens = []
    lead = false
  }
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (c === '\n') {
      line++
      atLineStart = true
      if (inQ) { tok += c; continue }
      if (depth === 0) endRecord(); else endTok()
      continue
    }
    if (atLineStart && tokens.length === 0 && !hasTok && (c === ' ' || c === '\t')) lead = true
    if (c !== ' ' && c !== '\t' && c !== '\r') atLineStart = false
    if (inQ) {
      if (c === '\\') { tok += c + (src[i + 1] ?? ''); i++; continue }
      if (c === '"') inQ = false
      tok += c
      continue
    }
    if (c === ';') { while (i + 1 < src.length && src[i + 1] !== '\n') i++; continue }
    if (c === '"') {
      if (tokens.length === 0 && !hasTok) startLine = line
      hasTok = true
      inQ = true
      tok += c
      continue
    }
    if (c === '(') { depth++; endTok(); continue }
    if (c === ')') { depth = Math.max(0, depth - 1); endTok(); continue }
    if (c === ' ' || c === '\t' || c === '\r') { endTok(); continue }
    if (tokens.length === 0 && !hasTok) startLine = line
    hasTok = true
    tok += c
  }
  endRecord()
  return out
}

const TTL_RE = /^(\d+[smhdw]?)+$/i
const CLASS_RE = /^(IN|CH|HS|CS)$/i
const IPV4_RE = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/

export function isIPv4(s: string): boolean {
  return IPV4_RE.test(s)
}

export function isIPv6(s: string): boolean {
  let t = s
  // An embedded IPv4 tail counts as two 16-bit groups.
  const v4 = t.match(/(\d+\.\d+\.\d+\.\d+)$/)
  if (v4) {
    if (!isIPv4(v4[1])) return false
    t = t.slice(0, -v4[1].length) + '0:0'
  }
  const halves = t.split('::')
  if (halves.length > 2) return false
  const groups = (part: string) => (part === '' ? [] : part.split(':'))
  const all = [...groups(halves[0]), ...(halves.length === 2 ? groups(halves[1]) : [])]
  if (!all.every((g) => /^[0-9a-f]{1,4}$/i.test(g))) return false
  if (halves.length === 2) return all.length <= 7
  return all.length === 8
}

/** Byte length of a TXT string as written, with \" and \\ counted as one byte. */
export function txtBytes(token: string): number {
  const quoted = token.startsWith('"') && token.endsWith('"') && token.length >= 2
  const body = quoted ? token.slice(1, -1) : token
  const unescaped = body.replace(/\\(.)/g, '$1')
  return new TextEncoder().encode(unescaped).length
}

function fqdn(name: string, origin: string): string {
  const n = name.toLowerCase()
  if (n === '@') return origin || '.'
  if (n.endsWith('.')) return n
  return origin && origin !== '.' ? `${n}.${origin}` : `${n}.`
}

const bare = (s: string) => s.toLowerCase().replace(/\.$/, '')

/** Parse a zone file. Never throws; problems are reported as issues. */
export function checkZone(src: string): ZoneResult {
  const issues: ZoneIssue[] = []
  const records: ZoneRecord[] = []
  let origin = ''
  let defaultTtl: number | null = null
  let lastOwner = ''
  let soaCount = 0

  const add = (level: ZoneIssue['level'], line: number | null, code: ZoneIssue['code'], en: string, id: string) =>
    issues.push({ level, line, code, en, id })

  // Relative names that already end with the origin are almost always a missing trailing dot.
  const dotCheck = (raw: string, line: number) => {
    if (raw === '@' || raw.endsWith('.') || !origin || origin === '.') return
    const o = bare(origin)
    const r = bare(raw)
    if (r === o || r.endsWith(`.${o}`)) {
      add('warning', line, 'no-trailing-dot',
        `"${raw}" ends with the zone name but has no trailing dot, so it becomes "${r}.${o}.". Add the dot if you meant the absolute name.`,
        `"${raw}" berakhir dengan nama zona tetapi tidak ada titik di akhir, sehingga dibaca menjadi "${r}.${o}.". Tambahkan titik jika maksudnya nama absolut.`)
    }
  }

  for (const rec of tokenize(src)) {
    const { line } = rec
    let t = rec.tokens

    if (t[0].startsWith('$')) {
      const d = t[0].toUpperCase()
      if (d === '$ORIGIN' && t[1]) {
        dotCheck(t[1], line)
        origin = fqdn(t[1], origin)
      } else if (d === '$TTL' && t[1] && TTL_RE.test(t[1])) {
        defaultTtl = parseTtl(t[1])
      } else {
        add('error', line, 'parse', `Directive ${t[0]} is not supported or has no value.`, `Direktif ${t[0]} tidak didukung atau tidak punya nilai.`)
      }
      continue
    }

    let owner: string
    if (rec.lead) {
      if (!lastOwner) {
        add('error', line, 'parse', 'Line starts with a blank owner but no earlier owner exists.', 'Baris diawali owner kosong, tetapi belum ada owner sebelumnya.')
        continue
      }
      owner = lastOwner
    } else {
      dotCheck(t[0], line)
      owner = fqdn(t[0], origin)
      lastOwner = owner
      t = t.slice(1)
    }

    let ttl: number | null = null
    let i = 0
    while (i < t.length && (TTL_RE.test(t[i]) || CLASS_RE.test(t[i]))) {
      if (TTL_RE.test(t[i]) && ttl === null) ttl = parseTtl(t[i])
      i++
    }
    if (i >= t.length) { add('error', line, 'parse', 'No record type on this line.', 'Tidak ada tipe rekaman di baris ini.'); continue }
    const type = t[i].toUpperCase()
    const args = t.slice(i + 1)
    const need = (n: number) => args.length >= n
    const name = (raw: string) => { dotCheck(raw, line); return fqdn(raw, origin) }
    let data: string | null = null

    switch (type) {
      case 'A':
      case 'AAAA': {
        if (!need(1)) break
        const ok = type === 'A' ? isIPv4(args[0]) : isIPv6(args[0])
        if (!ok) {
          const fam = type === 'A' ? 'IPv4' : 'IPv6'
          add('error', line, 'bad-ip', `"${args[0]}" is not a valid ${fam} address.`, `"${args[0]}" bukan alamat ${fam} yang valid.`)
        }
        data = args[0]
        break
      }
      case 'CNAME':
      case 'NS':
      case 'PTR':
        if (need(1)) data = name(args[0])
        break
      case 'MX':
        if (need(2)) data = `${args[0]} ${name(args[1])}`
        break
      case 'SRV':
        if (need(4)) data = `${args[0]} ${args[1]} ${args[2]} ${name(args[3])}`
        break
      case 'CAA':
        if (need(3)) data = `${args[0]} ${args[1]} ${args.slice(2).join(' ')}`
        break
      case 'TXT':
        if (need(1)) {
          for (const s of args) {
            if (txtBytes(s) > 255) {
              add('error', line, 'txt-too-long',
                `A TXT string is ${txtBytes(s)} bytes; each string must be 255 bytes or less. Split it into several quoted strings.`,
                `Satu string TXT berukuran ${txtBytes(s)} byte; tiap string maksimal 255 byte. Pecah menjadi beberapa string dalam tanda kutip.`)
            }
          }
          data = args.join(' ')
        }
        break
      case 'SOA':
        if (need(7)) {
          soaCount++
          if (soaCount > 1) add('error', line, 'dup-soa', 'More than one SOA record in this zone.', 'Ada lebih dari satu rekaman SOA di zona ini.')
          data = `${name(args[0])} ${name(args[1])} ${args.slice(2, 7).join(' ')}`
        }
        break
      default:
        add('warning', line, 'unknown-type', `Record type ${type} is not checked; the text is kept as written.`, `Tipe rekaman ${type} tidak diperiksa; teksnya disimpan apa adanya.`)
        data = args.join(' ')
    }

    if (data === null) {
      add('error', line, 'parse', `${type} record is missing fields.`, `Rekaman ${type} kekurangan isian.`)
      continue
    }
    records.push({ line, owner, ttl: ttl ?? defaultTtl, type, data })
  }

  // Owners that carry a CNAME must have nothing else.
  const byOwner = new Map<string, ZoneRecord[]>()
  for (const r of records) byOwner.set(r.owner, [...(byOwner.get(r.owner) ?? []), r])
  const cnameOwners = new Set<string>()
  for (const [owner, rs] of byOwner) {
    const cname = rs.find((r) => r.type === 'CNAME')
    if (!cname) continue
    cnameOwners.add(owner)
    if (rs.length > 1) {
      add('error', cname.line, 'cname-conflict',
        `${owner} has a CNAME and other records. A CNAME cannot share a name with any other data.`,
        `${owner} punya CNAME dan rekaman lain. CNAME tidak boleh berbagi nama dengan data lain.`)
    }
  }

  for (const r of records) {
    if (r.type !== 'MX') continue
    const target = r.data.split(' ')[1]
    if (target && cnameOwners.has(target)) {
      add('error', r.line, 'mx-cname',
        `MX points to ${target}, which is a CNAME. MX targets must be address names.`,
        `MX mengarah ke ${target}, yang berupa CNAME. Target MX harus nama host yang punya alamat, bukan CNAME.`)
    }
  }

  const apex = origin || (records.find((r) => r.type === 'SOA')?.owner ?? '')
  if (apex && !records.some((r) => r.type === 'NS' && r.owner === apex)) {
    add('warning', null, 'no-apex-ns', `No NS record at the zone apex ${apex}.`, `Tidak ada rekaman NS di apex zona ${apex}.`)
  }

  const text = [
    origin ? `$ORIGIN ${origin}` : null,
    defaultTtl !== null ? `$TTL ${defaultTtl}` : null,
    ...records.map((r) => [r.owner, r.ttl, 'IN', r.type, r.data].filter((x) => x !== null && x !== '').join('\t')),
  ].filter((x) => x !== null).join('\n')

  return { origin, records, issues, text }
}

/** "3600", "1h", "1h30m" -> seconds. */
export function parseTtl(s: string): number {
  const units: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400, w: 604800 }
  let total = 0
  for (const [, n, u] of s.matchAll(/(\d+)([smhdw]?)/gi)) total += Number(n) * (units[u.toLowerCase()] ?? 1)
  return total
}
