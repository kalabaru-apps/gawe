import { toCsv } from './csv.ts'

export interface EvidenceRow {
  no: number
  fileName: string
  size: number
  sha256: string
  description: string
  source: string
  date: string
  custodian: string
  note: string
}

/** SHA-256 of file bytes as lowercase hex, via the Web Crypto API (no upload). */
export async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buf)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const EVIDENCE_HEADER = ['no', 'file', 'size_bytes', 'sha256', 'description', 'source', 'date', 'custodian', 'note']

export function evidenceCsv(rows: EvidenceRow[]): string {
  return toCsv(
    EVIDENCE_HEADER,
    rows.map((r) => [r.no, r.fileName, r.size, r.sha256, r.description, r.source, r.date, r.custodian, r.note]),
  )
}

export function evidenceJson(rows: EvidenceRow[]): string {
  return JSON.stringify({ generatedBy: 'gawe-evidence-log', hashAlgorithm: 'SHA-256', items: rows }, null, 2)
}
