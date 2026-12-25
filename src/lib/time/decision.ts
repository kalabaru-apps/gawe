// Weighted decision matrix with weight-sensitivity check. Pure, no DOM.
import { csvCell } from './local.ts'

export interface Criterion { id: string; name: string; weight: number }
export interface Option { id: string; name: string; scores: Record<string, number>; notes: string }

/** Weights scaled to sum 1. Negative or non-finite count as 0; all zero = equal weights. */
export function normalise(weights: number[]): number[] {
  const w = weights.map((x) => (Number.isFinite(x) && x > 0 ? x : 0))
  const sum = w.reduce((a, b) => a + b, 0)
  return sum === 0 ? w.map(() => (w.length ? 1 / w.length : 0)) : w.map((x) => x / sum)
}

export function totals(options: Option[], criteria: Criterion[], weights = criteria.map((c) => c.weight)): number[] {
  const w = normalise(weights)
  return options.map((o) => criteria.reduce((a, c, i) => a + w[i] * (Number.isFinite(o.scores[c.id]) ? o.scores[c.id] : 0), 0))
}

/** Competition ranking: equal totals share a rank (1, 2, 2, 4). Compares at 1e-9. */
export function ranks(t: number[]): number[] {
  return t.map((v) => 1 + t.filter((x) => x > v + 1e-9).length)
}

export const winners = (t: number[]): number[] => {
  const r = ranks(t)
  return r.map((x, i) => (x === 1 ? i : -1)).filter((i) => i >= 0)
}

export interface Sensitivity { criterion: string; steps: { pct: number; winners: string[] }[]; stable: boolean }

/** For each criterion, scale its weight by -50%..+50% and see who wins. Stable = same winner set at every step. */
export function sensitivity(options: Option[], criteria: Criterion[], pcts = [-50, -25, 0, 25, 50]): Sensitivity[] {
  const names = (t: number[]) => winners(t).map((i) => options[i].name).sort()
  const base = names(totals(options, criteria)).join('|')
  return criteria.map((c, ci) => {
    const steps = pcts.map((pct) => {
      const w = criteria.map((x, i) => (i === ci ? x.weight * (1 + pct / 100) : x.weight))
      return { pct, winners: names(totals(options, criteria, w)) }
    })
    return { criterion: c.name, steps, stable: steps.every((s) => s.winners.join('|') === base) }
  })
}

export function toCsv(options: Option[], criteria: Criterion[]): string {
  const t = totals(options, criteria)
  const r = ranks(t)
  const head = ['option', ...criteria.map((c) => `${c.name} (w ${c.weight})`), 'total', 'rank', 'notes']
  const rows = options.map((o, i) => [o.name, ...criteria.map((c) => o.scores[c.id] ?? ''), t[i].toFixed(3), r[i], o.notes].map(csvCell).join(','))
  return [head.map(csvCell).join(','), ...rows].join('\r\n') + '\r\n'
}

export function toMarkdown(options: Option[], criteria: Criterion[]): string {
  const t = totals(options, criteria)
  const r = ranks(t)
  const head = `| Option | ${criteria.map((c) => `${c.name} (w ${c.weight})`).join(' | ')} | Total | Rank |`
  const sep = `|${' --- |'.repeat(criteria.length + 3)}`
  const rows = options.map((o, i) => `| ${o.name} | ${criteria.map((c) => o.scores[c.id] ?? '').join(' | ')} | ${t[i].toFixed(2)} | ${r[i]} |`)
  return [head, sep, ...rows].join('\n') + '\n'
}
