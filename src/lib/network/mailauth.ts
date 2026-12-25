/**
 * SPF, DMARC and DKIM record builder and checker. Pure logic, no DNS, no network, no React.
 * Lookup counting follows RFC 7208 section 4.6.4 for the record text itself. Nested includes are not resolved.
 */

export interface Msg { en: string; id: string }
export interface Issue { level: 'error' | 'warn'; msg: Msg }
export type Qualifier = '+' | '-' | '~' | '?'
export type SpfMech = 'include' | 'ip4' | 'ip6' | 'a' | 'mx' | 'all'

export interface SpfTerm {
  mech: SpfMech
  qualifier?: Qualifier
  value?: string
}

const DOMAIN = /^(?=.{1,253}$)([a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z]{2,}$/i
const QUAL_WORD: Record<Qualifier, Msg> = {
  '+': { en: 'pass', id: 'lulus' },
  '-': { en: 'fail', id: 'gagal' },
  '~': { en: 'softfail', id: 'gagal lunak' },
  '?': { en: 'neutral', id: 'netral' },
}

const isIpv4Cidr = (v: string) => {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:\/(\d{1,2}))?$/.exec(v)
  if (!m) return false
  if (m.slice(1, 5).some((o) => Number(o) > 255)) return false
  return m[5] === undefined || Number(m[5]) <= 32
}
const isIpv6 = (v: string) => /^[0-9a-f:.]+(\/\d{1,3})?$/i.test(v) && v.includes(':')

/** Build an SPF record from terms. The all mechanism goes last. */
export function buildSpf(terms: SpfTerm[]): { ok: boolean; record: string; errors: Msg[]; lookups: number } {
  const errors: Msg[] = []
  const parts: string[] = []
  let allTerm: SpfTerm | null = null
  for (const t of terms) {
    const q = t.qualifier && t.qualifier !== '+' ? t.qualifier : ''
    const v = (t.value ?? '').trim()
    if (t.mech === 'all') {
      if (allTerm) errors.push({ en: 'Only one all mechanism is allowed', id: 'Hanya satu mekanisme all yang boleh' })
      allTerm = t
      continue
    }
    if (t.mech === 'include' && !DOMAIN.test(v)) errors.push({ en: `include needs a domain: "${v}"`, id: `include perlu domain: "${v}"` })
    if (t.mech === 'ip4' && !isIpv4Cidr(v)) errors.push({ en: `ip4 needs an IPv4 address or CIDR: "${v}"`, id: `ip4 perlu alamat IPv4 atau CIDR: "${v}"` })
    if (t.mech === 'ip6' && !isIpv6(v)) errors.push({ en: `ip6 needs an IPv6 address or CIDR: "${v}"`, id: `ip6 perlu alamat IPv6 atau CIDR: "${v}"` })
    if ((t.mech === 'a' || t.mech === 'mx') && v && !DOMAIN.test(v)) errors.push({ en: `${t.mech} domain is not valid: "${v}"`, id: `domain ${t.mech} tidak valid: "${v}"` })
    const body = t.mech === 'include' || t.mech === 'a' || t.mech === 'mx'
      ? (v ? `${t.mech}:${v}` : t.mech)
      : `${t.mech}:${v}`
    parts.push(`${q}${body}`)
  }
  if (allTerm) {
    const t = allTerm as SpfTerm
    // "+all" is kept explicit: it is written on purpose, not as a default.
    parts.push(`${t.qualifier ?? '+'}all`)
  }
  const record = ['v=spf1', ...parts].join(' ')
  return { ok: errors.length === 0, record, errors, lookups: checkSpf(record).lookups }
}

export interface SpfTermInfo { raw: string; mech: string; qualifier: Qualifier | ''; value: string; explain: Msg }
export interface SpfCheck { terms: SpfTermInfo[]; lookups: number; issues: Issue[] }

/** Parse and check an SPF TXT value. */
export function checkSpf(text: string): SpfCheck {
  const issues: Issue[] = []
  const src = text.trim()
  if (!/^v=spf1(\s|$)/i.test(src)) {
    issues.push({ level: 'error', msg: { en: 'Record must start with "v=spf1"', id: 'Rekaman harus diawali "v=spf1"' } })
    return { terms: [], lookups: 0, issues }
  }
  const tokens = src.split(/\s+/).slice(1)
  const terms: SpfTermInfo[] = []
  let lookups = 0
  let allIndex = -1
  tokens.forEach((raw, i) => {
    const m = /^([+\-~?]?)([a-z0-9]+)(.*)$/i.exec(raw)
    if (!m) {
      issues.push({ level: 'error', msg: { en: `Cannot read term: ${raw}`, id: `Tidak bisa membaca term: ${raw}` } })
      return
    }
    const qualifier = (m[1] || '') as Qualifier | ''
    const mech = m[2].toLowerCase()
    const value = m[3].replace(/^[:=]/, '')
    const q = qualifier || '+'
    let explain: Msg
    if (mech === 'all') {
      allIndex = i
      explain = { en: `Anything not matched above: ${QUAL_WORD[q as Qualifier].en}`, id: `Yang tidak cocok di atas: ${QUAL_WORD[q as Qualifier].id}` }
      if (q === '+') issues.push({ level: 'error', msg: { en: '+all lets any server send as this domain', id: '+all membolehkan server mana pun mengirim atas nama domain ini' } })
      if (q === '?') issues.push({ level: 'warn', msg: { en: '?all is neutral: it does nothing to forged mail', id: '?all netral: tidak menghentikan surel palsu' } })
    } else if (mech === 'include') {
      lookups++
      explain = { en: `Also check the SPF record of ${value} (${QUAL_WORD[q as Qualifier].en} if it matches)`, id: `Periksa juga rekaman SPF ${value} (${QUAL_WORD[q as Qualifier].id} jika cocok)` }
    } else if (mech === 'a' || mech === 'mx') {
      lookups++
      explain = { en: `Sender IP must match the ${mech === 'a' ? 'A/AAAA records' : 'MX hosts'} of ${value || 'this domain'}`, id: `IP pengirim harus cocok dengan rekaman ${mech === 'a' ? 'A/AAAA' : 'MX'} dari ${value || 'domain ini'}` }
    } else if (mech === 'ip4' || mech === 'ip6') {
      explain = { en: `Sender IP inside ${value} (no DNS lookup)`, id: `IP pengirim ada di dalam ${value} (tanpa lookup DNS)` }
    } else if (mech === 'ptr') {
      lookups++
      explain = { en: 'Reverse DNS match. Slow and discouraged by RFC 7208', id: 'Cocok dengan reverse DNS. Lambat dan tidak dianjurkan RFC 7208' }
      issues.push({ level: 'warn', msg: { en: 'ptr is discouraged (RFC 7208)', id: 'ptr tidak dianjurkan (RFC 7208)' } })
    } else if (mech === 'exists' || mech === 'redirect') {
      lookups++
      explain = { en: `${mech} ${value}: DNS lookup`, id: `${mech} ${value}: lookup DNS` }
    } else if (mech === 'exp') {
      explain = { en: 'Explanation text (modifier)', id: 'Teks penjelasan (modifier)' }
    } else {
      explain = { en: `Unknown mechanism: ${mech}`, id: `Mekanisme tidak dikenal: ${mech}` }
      issues.push({ level: 'error', msg: { en: `Unknown mechanism: ${mech}`, id: `Mekanisme tidak dikenal: ${mech}` } })
    }
    terms.push({ raw, mech, qualifier, value, explain })
  })

  if (lookups > 10) issues.push({ level: 'error', msg: { en: `${lookups} DNS lookups in this record. The limit is 10 (permerror). Nested includes add more and are not counted here.`, id: `${lookups} lookup DNS di rekaman ini. Batasnya 10 (permerror). Include bertingkat menambah lagi dan tidak dihitung di sini.` } })
  else if (lookups >= 9) issues.push({ level: 'warn', msg: { en: `${lookups} DNS lookups: close to the limit of 10. Nested includes count too.`, id: `${lookups} lookup DNS: mendekati batas 10. Include bertingkat juga dihitung.` } })

  if (allIndex < 0 && !tokens.some((t) => /^redirect=/i.test(t))) {
    issues.push({ level: 'warn', msg: { en: 'No all or redirect: unlisted senders get neutral', id: 'Tidak ada all atau redirect: pengirim tak terdaftar mendapat netral' } })
  }
  if (allIndex >= 0 && allIndex < tokens.length - 1) {
    issues.push({ level: 'warn', msg: { en: 'Terms after all are ignored', id: 'Term setelah all diabaikan' } })
  }
  const dup = tokens.filter((t, i) => tokens.findIndex((u) => u.toLowerCase() === t.toLowerCase()) !== i)
  if (dup.length) issues.push({ level: 'warn', msg: { en: `Duplicate term: ${dup[0]}`, id: `Term ganda: ${dup[0]}` } })

  return { terms, lookups, issues }
}

export interface DmarcFields {
  p: 'none' | 'quarantine' | 'reject'
  sp?: 'none' | 'quarantine' | 'reject' | ''
  /** Comma-separated addresses. "mailto:" is added when missing. */
  rua?: string
  ruf?: string
  pct?: number
  adkim?: 'r' | 's'
  aspf?: 'r' | 's'
}

const mailtoList = (s: string) =>
  s.split(',').map((x) => x.trim()).filter(Boolean).map((x) => (x.startsWith('mailto:') ? x : `mailto:${x}`))

export function buildDmarc(f: DmarcFields): { ok: boolean; record: string; errors: Msg[] } {
  const errors: Msg[] = []
  const parts = [`v=DMARC1`, `p=${f.p}`]
  if (f.sp) parts.push(`sp=${f.sp}`)
  const rua = mailtoList(f.rua ?? '')
  const ruf = mailtoList(f.ruf ?? '')
  const addrOk = (a: string) => /^mailto:[^\s@,;]+@[^\s@,;]+$/.test(a)
  for (const a of [...rua, ...ruf]) if (!addrOk(a)) errors.push({ en: `Not an email address: ${a}`, id: `Bukan alamat surel: ${a}` })
  if (rua.length) parts.push(`rua=${rua.join(',')}`)
  if (ruf.length) parts.push(`ruf=${ruf.join(',')}`)
  const pct = f.pct ?? 100
  if (!Number.isInteger(pct) || pct < 0 || pct > 100) errors.push({ en: 'pct must be a whole number from 0 to 100', id: 'pct harus bilangan bulat 0 sampai 100' })
  else if (pct !== 100) parts.push(`pct=${pct}`)
  if (f.adkim === 's') parts.push('adkim=s')
  if (f.aspf === 's') parts.push('aspf=s')
  return { ok: errors.length === 0, record: parts.join('; '), errors }
}

export const DMARC_TAGS: Record<string, Msg> = {
  v: { en: 'Version. Must be DMARC1 and come first.', id: 'Versi. Harus DMARC1 dan di awal.' },
  p: { en: 'Policy for the domain: none (watch only), quarantine (spam folder), reject (block).', id: 'Kebijakan domain: none (hanya pantau), quarantine (folder spam), reject (tolak).' },
  sp: { en: 'Policy for subdomains. Falls back to p when missing.', id: 'Kebijakan untuk subdomain. Mengikuti p jika tidak ada.' },
  rua: { en: 'Where daily aggregate XML reports go (mailto addresses).', id: 'Tempat laporan agregat XML harian dikirim (alamat mailto).' },
  ruf: { en: 'Where per-failure forensic reports go. Few providers send them.', id: 'Tempat laporan kegagalan per surel. Sedikit penyedia yang mengirimnya.' },
  pct: { en: 'Percent of failing mail the policy applies to. Default 100.', id: 'Persen surel gagal yang terkena kebijakan. Default 100.' },
  adkim: { en: 'DKIM alignment: r relaxed (default, subdomains ok) or s strict.', id: 'Penyelarasan DKIM: r longgar (default, subdomain boleh) atau s ketat.' },
  aspf: { en: 'SPF alignment: r relaxed (default) or s strict.', id: 'Penyelarasan SPF: r longgar (default) atau s ketat.' },
}

/** Parse a DMARC TXT value and check tags. */
export function checkDmarc(text: string): { tags: { key: string; value: string; explain: Msg }[]; issues: Issue[] } {
  const issues: Issue[] = []
  const tags = text.trim().split(';').map((t) => t.trim()).filter(Boolean).map((t) => {
    const i = t.indexOf('=')
    const key = (i < 0 ? t : t.slice(0, i)).trim().toLowerCase()
    const value = i < 0 ? '' : t.slice(i + 1).trim()
    return { key, value, explain: DMARC_TAGS[key] ?? { en: `Unknown tag: ${key}`, id: `Tag tidak dikenal: ${key}` } }
  })
  const map = new Map(tags.map((t) => [t.key, t.value]))
  if (tags[0]?.key !== 'v' || map.get('v') !== 'DMARC1') {
    issues.push({ level: 'error', msg: { en: 'Record must start with v=DMARC1', id: 'Rekaman harus diawali v=DMARC1' } })
  }
  const p = map.get('p')
  if (p === undefined) issues.push({ level: 'error', msg: { en: 'Missing p= policy', id: 'p= tidak ada' } })
  else if (!['none', 'quarantine', 'reject'].includes(p.toLowerCase())) issues.push({ level: 'error', msg: { en: `Unknown policy p=${p}`, id: `Kebijakan p=${p} tidak dikenal` } })
  else if (p.toLowerCase() === 'none') issues.push({ level: 'warn', msg: { en: 'p=none only monitors. Mail that fails is still delivered.', id: 'p=none hanya memantau. Surel yang gagal tetap dikirim.' } })
  const pct = map.get('pct')
  if (pct !== undefined && !(/^\d{1,3}$/.test(pct) && Number(pct) <= 100)) issues.push({ level: 'error', msg: { en: `pct must be 0 to 100, got ${pct}`, id: `pct harus 0 sampai 100, dapat ${pct}` } })
  if (!map.has('rua')) issues.push({ level: 'warn', msg: { en: 'No rua=: you will get no aggregate reports', id: 'Tidak ada rua=: Anda tidak mendapat laporan agregat' } })
  return { tags, issues }
}

/** DKIM record name and a template value. The p= value is a placeholder, not a key. */
export function dkimTemplate(selector: string, domain: string): { ok: boolean; name: string; value: string; errors: Msg[] } {
  const errors: Msg[] = []
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(selector)) errors.push({ en: 'Selector: letters, digits and hyphens', id: 'Selector: huruf, angka dan tanda hubung' })
  if (!DOMAIN.test(domain)) errors.push({ en: 'Domain is not valid', id: 'Domain tidak valid' })
  return {
    ok: errors.length === 0,
    name: `${selector}._domainkey.${domain}`,
    value: 'v=DKIM1; k=rsa; p=PASTE_PUBLIC_KEY_BASE64',
    errors,
  }
}
