/**
 * Dated reference data (tax rates, holidays, fees). Every figure carries its sources and a status,
 * so the UI can show "data as of" and nobody mistakes a draft for reviewed law.
 */
export interface DataSource { title: string; url?: string; note?: string }

export interface DataFile<T> {
  /** Stable id, e.g. "tax/pph21" */
  id: string
  /** Date the figures were last checked, ISO yyyy-mm-dd */
  asOf: string
  /** Last year/date the figures apply to, ISO. Past this date the stamp warns. */
  validTo?: string
  /** draft: not yet checked by a reviewer. reviewed: checked. stale: out of date. */
  status: 'draft' | 'reviewed' | 'stale'
  sources: DataSource[]
  values: T
}

export function isPastValid(d: DataFile<unknown>, today = new Date()): boolean {
  if (!d.validTo) return false
  return today.toISOString().slice(0, 10) > d.validTo
}
