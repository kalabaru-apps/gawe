// Duplicate grouping and CSV report for the duplicate finder. Pure: no file access here.

/** Group by exact size. Only groups with 2+ files are returned (a unique size cannot be a duplicate). */
export function sizeGroups<T extends { size: number }>(files: T[]): T[][] {
  const m = new Map<number, T[]>()
  for (const f of files) m.set(f.size, [...(m.get(f.size) ?? []), f])
  return [...m.values()].filter((g) => g.length > 1)
}

/** Group by hash. Only groups with 2+ files are returned. */
export function hashGroups<T extends { hash: string }>(files: T[]): T[][] {
  const m = new Map<string, T[]>()
  for (const f of files) m.set(f.hash, [...(m.get(f.hash) ?? []), f])
  return [...m.values()].filter((g) => g.length > 1)
}

/** Bytes that would be freed by keeping one copy of each group. */
export function reclaimable(groups: { size: number; count: number }[]): number {
  return groups.reduce((n, g) => n + g.size * (g.count - 1), 0)
}

/** RFC 4180 cell: quote when it holds a comma, quote or line break. */
export function csvCell(v: string | number): string {
  const s = String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows: (string | number)[][]): string {
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
}
