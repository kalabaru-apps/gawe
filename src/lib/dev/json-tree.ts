// Helpers for the lazy JSON tree: node types, children, previews, node count, search. Pure; no DOM.
import { formatPath } from './jsonpath.ts'

export type Kind = 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null'
export type Key = string | number

export function kindOf(v: unknown): Kind {
  if (v === null) return 'null'
  if (Array.isArray(v)) return 'array'
  if (typeof v === 'object') return 'object'
  if (typeof v === 'string') return 'string'
  if (typeof v === 'number') return 'number'
  return 'boolean'
}

/** Direct children as [key, value] pairs. Arrays use numeric keys. */
export function childrenOf(v: unknown): [Key, unknown][] {
  if (Array.isArray(v)) return v.map((x, i) => [i, x])
  if (v && typeof v === 'object') return Object.entries(v as Record<string, unknown>)
  return []
}

/** Short label for a collapsed container or a primitive. */
export function preview(v: unknown, max = 60): string {
  const k = kindOf(v)
  if (k === 'array') return `[${(v as unknown[]).length} items]`
  if (k === 'object') return `{${Object.keys(v as object).length} keys}`
  const s = JSON.stringify(v) ?? 'undefined'
  return s.length > max ? `${s.slice(0, max)}...` : s
}

/** Total number of JSON values in the document, iterative so deep or wide inputs do not overflow the stack. */
export function countNodes(root: unknown): number {
  let n = 0
  const stack: unknown[] = [root]
  while (stack.length) {
    const v = stack.pop()
    n++
    for (const [, c] of childrenOf(v)) stack.push(c)
  }
  return n
}

/** Stable id for a node: the JSON array of its path, used as React key and for the open set. */
export const nodeId = (path: Key[]) => JSON.stringify(path)

/** Every ancestor id of a path, root first, so a match can be revealed. */
export function ancestorIds(path: Key[]): string[] {
  const out: string[] = []
  for (let i = 0; i <= path.length; i++) out.push(nodeId(path.slice(0, i)))
  return out
}

export interface Match { path: Key[]; key: string; preview: string }

/** Find nodes whose key or primitive value contains the query (case-insensitive). Stops at limit. */
export function search(root: unknown, query: string, mode: 'key' | 'value' | 'both', limit = 200): { matches: Match[]; truncated: boolean } {
  const q = query.trim().toLowerCase()
  const matches: Match[] = []
  if (!q) return { matches, truncated: false }
  const stack: { path: Key[]; key: string; value: unknown }[] = [{ path: [], key: '$', value: root }]
  while (stack.length) {
    const cur = stack.pop()!
    const isLeaf = kindOf(cur.value) !== 'object' && kindOf(cur.value) !== 'array'
    const keyHit = mode !== 'value' && cur.path.length > 0 && String(cur.path[cur.path.length - 1]).toLowerCase().includes(q)
    const valHit = mode !== 'key' && isLeaf && String(cur.value).toLowerCase().includes(q)
    if (keyHit || valHit) {
      if (matches.length >= limit) return { matches, truncated: true }
      matches.push({ path: cur.path, key: formatPath(cur.path), preview: preview(cur.value, 80) })
    }
    const kids = childrenOf(cur.value)
    for (let i = kids.length - 1; i >= 0; i--) {
      const [k, v] = kids[i]
      stack.push({ path: [...cur.path, k], key: String(k), value: v })
    }
  }
  return { matches, truncated: false }
}

/** Value at a path, or undefined. */
export function valueAt(root: unknown, path: Key[]): unknown {
  let cur: unknown = root
  for (const k of path) {
    if (Array.isArray(cur)) cur = cur[Number(k)]
    else if (cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, k)) cur = (cur as Record<string, unknown>)[String(k)]
    else return undefined
  }
  return cur
}
