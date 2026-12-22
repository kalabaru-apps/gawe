/** Certificate roster parsing and per-row overrides. No React, no DOM. */
import Papa from 'papaparse'

export const MAX_ROWS = 300

export interface RosterRow { name: string; reason?: string; date?: string }
export interface Roster { rows: RosterRow[]; total: number; tooMany: boolean; error: string }

export function parseRoster(text: string, limit = MAX_ROWS): Roster {
  const clean = text.replace(/^\uFEFF/, '')
  if (clean.trim() === '') return { rows: [], total: 0, tooMany: false, error: '' }
  const first = clean.split(/\r?\n/).find((l) => l.trim() !== '') ?? ''
  const delimiter = first.includes('\t') ? '\t' : first.includes(';') && !first.includes(',') ? ';' : ','
  const res = Papa.parse<Record<string, string>>(clean, { header: true, skipEmptyLines: 'greedy', delimiter, transformHeader: (h) => h.trim().toLowerCase() })
  const fields = res.meta.fields ?? []
  if (!fields.includes('name')) return { rows: [], total: 0, tooMany: false, error: 'The first row needs a "name" column (any capitals). Optional columns: reason, date.' }
  const all: RosterRow[] = []
  for (const r of res.data) {
    const name = String(r.name ?? '').trim()
    if (!name) continue
    const row: RosterRow = { name }
    const reason = String(r.reason ?? '').trim()
    const date = String(r.date ?? '').trim()
    if (reason) row.reason = reason
    if (date) row.date = date
    all.push(row)
  }
  const tooMany = all.length > limit
  return {
    rows: tooMany ? [] : all,
    total: all.length,
    tooMany,
    error: tooMany ? `${all.length} names is more than the ${limit} limit. Split the list into smaller files so the browser stays responsive.` : '',
  }
}

export interface CertFields { recipient: string; reason: string; date: string }

/** Row values replace the global fields when present. */
export function resolveCert(globals: { reason: string; date: string }, row?: RosterRow, single = ''): CertFields {
  if (!row) return { recipient: single, reason: globals.reason, date: globals.date }
  return { recipient: row.name, reason: row.reason ?? globals.reason, date: row.date ?? globals.date }
}

export const SAMPLE_ROSTER = 'name,reason,date\nSiti Rahma,Outstanding teamwork,\nAndi Wijaya,,2026-03-01\nMei Lin,,\n'
