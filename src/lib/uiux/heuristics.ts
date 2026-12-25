// Nielsen's 10 usability heuristics, Nielsen 0-4 severity scale, and evaluator-averaged scores. Pure, no DOM.
import { toCsv } from '../documents/csv.ts'

export interface Heuristic { id: string; name: string; nameId: string }
export const HEURISTICS: Heuristic[] = [
  { id: 'H1', name: 'Visibility of system status', nameId: 'Visibilitas status sistem' },
  { id: 'H2', name: 'Match between system and the real world', nameId: 'Kesesuaian dengan dunia nyata' },
  { id: 'H3', name: 'User control and freedom', nameId: 'Kontrol dan kebebasan pengguna' },
  { id: 'H4', name: 'Consistency and standards', nameId: 'Konsistensi dan standar' },
  { id: 'H5', name: 'Error prevention', nameId: 'Pencegahan kesalahan' },
  { id: 'H6', name: 'Recognition rather than recall', nameId: 'Pengenalan, bukan mengingat' },
  { id: 'H7', name: 'Flexibility and efficiency of use', nameId: 'Fleksibilitas dan efisiensi' },
  { id: 'H8', name: 'Aesthetic and minimalist design', nameId: 'Desain estetis dan minimalis' },
  { id: 'H9', name: 'Help users recognize, diagnose, and recover from errors', nameId: 'Bantu pengguna pulih dari kesalahan' },
  { id: 'H10', name: 'Help and documentation', nameId: 'Bantuan dan dokumentasi' },
]

/** Nielsen severity: 0 not a problem, 1 cosmetic, 2 minor, 3 major, 4 usability catastrophe. */
export const SEVERITY_LABEL = ['None', 'Cosmetic', 'Minor', 'Major', 'Catastrophe'] as const
export const SEVERITY_LABEL_ID = ['Bukan masalah', 'Kosmetik', 'Kecil', 'Besar', 'Bencana'] as const

export interface Finding { evaluator: string; heuristic: string; severity: number; description: string; shot?: string }

export const evaluatorKey = (name: string) => name.trim() || '(unnamed)'

/** Highest severity each evaluator logged per heuristic, averaged over all evaluators (no finding = 0). */
export function scoreHeuristics(findings: Finding[]) {
  const evaluators = [...new Set(findings.map((f) => evaluatorKey(f.evaluator)))]
  return HEURISTICS.map((h) => {
    const mine = findings.filter((f) => f.heuristic === h.id)
    const worst = evaluators.map((e) => Math.max(0, ...mine.filter((f) => evaluatorKey(f.evaluator) === e).map((f) => f.severity)))
    const avg = evaluators.length ? worst.reduce((a, b) => a + b, 0) / evaluators.length : 0
    return { ...h, count: mine.length, average: avg, evaluators: evaluators.length }
  })
}

/** Stable sort, most severe first. */
export function sortBySeverity<T extends Finding>(findings: T[]): T[] {
  return findings.map((f, i) => ({ f, i })).sort((a, b) => b.f.severity - a.f.severity || a.i - b.i).map((x) => x.f)
}

export function findingsCsv(findings: Finding[]): string {
  const name = (id: string) => HEURISTICS.find((h) => h.id === id)?.name ?? id
  return toCsv([
    ['Evaluator', 'Heuristic', 'Severity', 'Severity label', 'Description'],
    ...sortBySeverity(findings).map((f) => [evaluatorKey(f.evaluator), `${f.heuristic} ${name(f.heuristic)}`, f.severity, SEVERITY_LABEL[f.severity] ?? '', f.description]),
  ])
}

export function scoresCsv(findings: Finding[]): string {
  return toCsv([
    ['Heuristic', 'Name', 'Findings', 'Average severity (across evaluators)'],
    ...scoreHeuristics(findings).map((s) => [s.id, s.name, s.count, Number(s.average.toFixed(2))]),
  ])
}
