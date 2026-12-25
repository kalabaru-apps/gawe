// Certificate bundle checks: decoded names, dates, CA flag and chain order. Pure apart from crypto.subtle for SHA-256.
// Signatures are NOT verified. Nothing here checks revocation, trust anchors or host names.
import { decodeCertificate, fingerprintSha256 } from './asn1.ts'
import { fromPem, type PemBlock } from './pem.ts'

export const SOON_DAYS = 30

export interface Bilingual { en: string; id: string }

export interface ChainCert {
  index: number
  subject: string
  issuer: string
  notBefore: Date
  notAfter: Date
  isCa: boolean
  selfSigned: boolean
  expiry: 'ok' | 'expires-soon' | 'expired' | 'not-yet-valid'
  publicKeyAlg: string
  signatureAlg: string
  sha256: string
}

export interface ChainFinding extends Bilingual {
  level: 'error' | 'warning' | 'info'
  /** Zero-based index into the certificate list, or null for the whole bundle. */
  index: number | null
}

export interface BundleResult {
  certs: ChainCert[]
  findings: ChainFinding[]
  notes: Bilingual[]
}

export function expiryState(c: { notBefore: Date; notAfter: Date }, now: Date): ChainCert['expiry'] {
  if (now < c.notBefore) return 'not-yet-valid'
  if (now > c.notAfter) return 'expired'
  if (c.notAfter.getTime() - now.getTime() <= SOON_DAYS * 86_400_000) return 'expires-soon'
  return 'ok'
}

export interface ChainLink {
  subject: string
  issuer: string
  isCa: boolean
  selfSigned: boolean
}

const finding = (level: ChainFinding['level'], index: number | null, en: string, id: string): ChainFinding => ({ level, index, en, id })

/** Order and completeness on decoded names. Input is in bundle order: leaf first, root last. */
export function checkChain(certs: ChainLink[]): ChainFinding[] {
  if (certs.length === 0) return [finding('error', null, 'No certificate in the bundle.', 'Tidak ada sertifikat dalam bundel.')]
  const out: ChainFinding[] = []
  const n = (i: number) => i + 1

  certs.forEach((c, i) => {
    if (c.selfSigned) {
      out.push(finding('info', i, `Certificate ${n(i)} is self-signed (subject equals issuer).`, `Sertifikat ${n(i)} ditandatangani sendiri (subjek sama dengan penerbit).`))
    }
    // A certificate that issues another one in this bundle must be a CA.
    const issuesOther = certs.some((o, j) => j !== i && !o.selfSigned && o.issuer === c.subject)
    if (issuesOther && !c.isCa) {
      out.push(finding('error', i,
        `Certificate ${n(i)} issues another certificate here but its basic constraints do not say CA: yes.`,
        `Sertifikat ${n(i)} menerbitkan sertifikat lain di sini, tetapi basic constraints-nya tidak menyatakan CA: yes.`))
    }
  })

  certs.forEach((c, i) => {
    if (c.selfSigned) return
    const next = certs[i + 1]
    if (next && next.subject === c.issuer) return
    const elsewhere = certs.findIndex((o, j) => j !== i && o.subject === c.issuer)
    if (elsewhere >= 0) {
      out.push(finding('error', i,
        `Wrong order: certificate ${n(i)} is issued by certificate ${n(elsewhere)}, which is not next in the bundle.`,
        `Urutan salah: sertifikat ${n(i)} diterbitkan oleh sertifikat ${n(elsewhere)}, yang tidak berada tepat setelahnya dalam bundel.`))
    } else if (!next) {
      out.push(finding('error', i,
        `Missing root: the issuer of certificate ${n(i)} (${c.issuer || 'no issuer name'}) is not in the bundle.`,
        `Root hilang: penerbit sertifikat ${n(i)} (${c.issuer || 'tanpa nama penerbit'}) tidak ada dalam bundel.`))
    } else {
      out.push(finding('error', i,
        `Chain break: the issuer of certificate ${n(i)} is not the subject of certificate ${n(i + 1)}.`,
        `Rantai putus: penerbit sertifikat ${n(i)} bukan subjek sertifikat ${n(i + 1)}.`))
    }
  })

  const last = certs[certs.length - 1]
  if (last.selfSigned && !out.some((f) => f.level === 'error')) {
    out.push(finding('info', null,
      'The chain ends at a self-signed root and every link matches by name.',
      'Rantai berakhir pada root yang ditandatangani sendiri dan setiap tautan cocok berdasarkan nama.'))
  }
  return out
}

/** Decode every CERTIFICATE block, fingerprint it, and run the date and chain checks. */
export async function analyseBundle(text: string, now: Date): Promise<BundleResult> {
  const notes: Bilingual[] = []
  let blocks: PemBlock[]
  try {
    blocks = fromPem(text)
  } catch {
    return {
      certs: [],
      findings: [finding('error', null, 'A PEM block holds data that is not valid base64.', 'Blok PEM berisi data yang bukan base64 valid.')],
      notes,
    }
  }
  const certs: ChainCert[] = []
  for (const b of blocks) {
    if (b.label !== 'CERTIFICATE') {
      notes.push({ en: `Skipped a ${b.label} block; only CERTIFICATE blocks are read.`, id: `Blok ${b.label} dilewati; hanya blok CERTIFICATE yang dibaca.` })
      continue
    }
    let info: ReturnType<typeof decodeCertificate>
    try {
      info = decodeCertificate(b.der)
    } catch {
      const k = certs.length + 1
      return {
        certs: [],
        findings: [finding('error', certs.length,
          `Certificate ${k} could not be decoded as X.509. The chain is not checked.`,
          `Sertifikat ${k} tidak bisa dibaca sebagai X.509. Rantai tidak diperiksa.`)],
        notes,
      }
    }
    certs.push({
      index: certs.length,
      subject: info.subject,
      issuer: info.issuer,
      notBefore: info.notBefore,
      notAfter: info.notAfter,
      isCa: info.basicConstraints.startsWith('CA: yes'),
      selfSigned: info.selfSigned,
      expiry: expiryState(info, now),
      publicKeyAlg: info.publicKeyAlg,
      signatureAlg: info.signatureAlg,
      sha256: await fingerprintSha256(b.der),
    })
  }
  if (certs.length === 0) {
    return { certs, findings: [finding('error', null, 'No CERTIFICATE block found.', 'Tidak ada blok CERTIFICATE.')], notes }
  }
  const dates: ChainFinding[] = []
  certs.forEach((c) => {
    const k = c.index + 1
    const on = c.notAfter.toISOString().slice(0, 10)
    if (c.expiry === 'expired') dates.push(finding('error', c.index, `Certificate ${k} expired on ${on}.`, `Sertifikat ${k} kedaluwarsa pada ${on}.`))
    if (c.expiry === 'not-yet-valid') {
      const from = c.notBefore.toISOString().slice(0, 10)
      dates.push(finding('warning', c.index, `Certificate ${k} is not valid until ${from}.`, `Sertifikat ${k} belum berlaku sampai ${from}.`))
    }
    if (c.expiry === 'expires-soon') {
      dates.push(finding('warning', c.index, `Certificate ${k} expires within ${SOON_DAYS} days, on ${on}.`, `Sertifikat ${k} kedaluwarsa dalam ${SOON_DAYS} hari, pada ${on}.`))
    }
  })
  return { certs, findings: [...dates, ...checkChain(certs)], notes }
}
