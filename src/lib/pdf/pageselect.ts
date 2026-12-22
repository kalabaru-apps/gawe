// Page selection helpers (zero-based indices). Pure.

export type Shortcut = 'all' | 'none' | 'odd' | 'even' | 'first' | 'last' | 'invert'

/** Selection after a shortcut button. "odd" means pages 1, 3, 5 (human numbering). */
export function applyShortcut(kind: Shortcut, count: number, current: ReadonlySet<number>): Set<number> {
  const all = Array.from({ length: count }, (_, i) => i)
  switch (kind) {
    case 'all': return new Set(all)
    case 'none': return new Set()
    case 'odd': return new Set(all.filter((i) => i % 2 === 0))
    case 'even': return new Set(all.filter((i) => i % 2 === 1))
    case 'first': return new Set(count > 0 ? [0] : [])
    case 'last': return new Set(count > 0 ? [count - 1] : [])
    case 'invert': return new Set(all.filter((i) => !current.has(i)))
  }
}

/** Click on a thumbnail. Shift+click adds everything between the anchor and the click. */
export function clickSelect(current: ReadonlySet<number>, index: number, anchor: number | null, shift: boolean): { next: Set<number>; anchor: number } {
  const next = new Set(current)
  if (shift && anchor !== null) {
    const [a, b] = anchor < index ? [anchor, index] : [index, anchor]
    for (let i = a; i <= b; i++) next.add(i)
    return { next, anchor }
  }
  if (next.has(index)) next.delete(index)
  else next.add(index)
  return { next, anchor: index }
}
