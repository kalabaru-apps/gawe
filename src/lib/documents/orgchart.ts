// Org chart: parent links -> tree -> positioned boxes -> SVG / CSV. Pure.
import { escapeHtml } from './markup.ts'
import { toCsv } from './csv.ts'

export interface Person { id: string; name: string; role: string; parentId: string | null }
export interface OrgNode { id: string; name: string; role: string; depth: number; x: number; y: number }
export interface OrgLayout { nodes: OrgNode[]; links: [number, number][]; width: number; height: number; warnings: string[] }

export const BOX = { w: 168, h: 56, gapX: 24, gapY: 48, pad: 24 }

/**
 * Tidy tree: leaves take consecutive columns, parents sit centred over their first and last child,
 * several roots sit side by side. Broken links (missing parent, self, cycle) become roots and are reported.
 */
export function layoutOrg(people: Person[]): OrgLayout {
  const warnings: string[] = []
  const ids = new Set(people.map((p) => p.id))
  const parent = new Map<string, string | null>()
  for (const p of people) {
    if (p.parentId && p.parentId === p.id) { warnings.push(`${p.name || p.id}: reports to self, treated as top level`); parent.set(p.id, null) }
    else if (p.parentId && !ids.has(p.parentId)) { warnings.push(`${p.name || p.id}: parent not in list, treated as top level`); parent.set(p.id, null) }
    else parent.set(p.id, p.parentId || null)
  }
  // Cycle break: walk each chain; if it re-enters the current stack, cut the link at the re-entry point.
  const state = new Map<string, 1 | 2>()
  for (const p of people) {
    let cur: string | null = p.id
    const stack: string[] = []
    while (cur !== null && state.get(cur) !== 2) {
      if (state.get(cur) === 1) {
        const name = people.find((x) => x.id === cur)?.name || cur
        warnings.push(`${name}: reporting loop, link removed`)
        parent.set(cur, null)
        break
      }
      state.set(cur, 1)
      stack.push(cur)
      cur = parent.get(cur) ?? null
    }
    for (const s of stack) state.set(s, 2)
  }

  const children = new Map<string, string[]>()
  for (const p of people) {
    const par = parent.get(p.id)
    if (par) children.set(par, [...(children.get(par) ?? []), p.id])
  }
  const slot = new Map<string, { x: number; depth: number }>()
  let nextSlot = 0
  const place = (id: string, depth: number): number => {
    const kids = children.get(id) ?? []
    let x: number
    if (kids.length === 0) x = nextSlot++
    else {
      const xs = kids.map((k) => place(k, depth + 1))
      x = (xs[0] + xs[xs.length - 1]) / 2
    }
    slot.set(id, { x, depth })
    return x
  }
  for (const p of people) if (parent.get(p.id) === null) place(p.id, 0)

  const colW = BOX.w + BOX.gapX
  const rowH = BOX.h + BOX.gapY
  const nodes: OrgNode[] = people.map((p) => {
    const s = slot.get(p.id)!
    return { id: p.id, name: p.name, role: p.role, depth: s.depth, x: BOX.pad + s.x * colW, y: BOX.pad + s.depth * rowH }
  })
  const index = new Map(nodes.map((n, i) => [n.id, i]))
  const links: [number, number][] = []
  for (const p of people) {
    const par = parent.get(p.id)
    if (par) links.push([index.get(par)!, index.get(p.id)!])
  }
  const width = nextSlot === 0 ? 0 : BOX.pad * 2 + nextSlot * colW - BOX.gapX
  const height = nodes.length === 0 ? 0 : BOX.pad * 2 + (Math.max(0, ...nodes.map((n) => n.depth)) + 1) * rowH - BOX.gapY
  return { nodes, links, width, height, warnings }
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

/** Standalone SVG string; all text escaped. ponytail: names clipped to 24 chars in the box, add wrapping when long names matter. */
export function orgSvg(l: OrgLayout): string {
  const parts: string[] = []
  for (const [a, b] of l.links) {
    const p = l.nodes[a]
    const c = l.nodes[b]
    const x1 = p.x + BOX.w / 2
    const y1 = p.y + BOX.h
    const x2 = c.x + BOX.w / 2
    const y2 = c.y
    const my = y1 + BOX.gapY / 2
    parts.push(`<path d="M${x1} ${y1} V${my} H${x2} V${y2}" fill="none" stroke="#7a7a7a" stroke-width="1.5"/>`)
  }
  for (const n of l.nodes) {
    parts.push(`<g><rect x="${n.x}" y="${n.y}" width="${BOX.w}" height="${BOX.h}" rx="8" fill="#ffffff" stroke="#1f3a5f" stroke-width="1.5"/>` +
      `<text x="${n.x + BOX.w / 2}" y="${n.y + 24}" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="14" font-weight="700" fill="#111">${escapeHtml(clip(n.name, 24))}</text>` +
      `<text x="${n.x + BOX.w / 2}" y="${n.y + 42}" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="12" fill="#444">${escapeHtml(clip(n.role, 26))}</text></g>`)
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${l.width}" height="${l.height}" viewBox="0 0 ${l.width} ${l.height}"><rect width="100%" height="100%" fill="#ffffff"/>${parts.join('')}</svg>`
}

export function hierarchyCsv(people: Person[]): string {
  const byId = new Map(people.map((p) => [p.id, p]))
  const rows: unknown[][] = [['name', 'role', 'reports_to']]
  for (const p of people) rows.push([p.name, p.role, p.parentId && byId.has(p.parentId) ? byId.get(p.parentId)!.name : ''])
  return toCsv(rows)
}
