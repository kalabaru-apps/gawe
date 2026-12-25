// RFC 6902 JSON Patch: diff by value (key order ignored), apply, inverse. Pure; no DOM.
// ponytail: arrays are diffed by index, not with an LCS, so one insert at the front shows as many replaces. Add an LCS pass when reviewing reordered lists.

export type Op =
  | { op: 'add' | 'replace' | 'test'; path: string; value: unknown }
  | { op: 'remove'; path: string }
  | { op: 'move' | 'copy'; from: string; path: string }

export interface Change { type: 'added' | 'removed' | 'changed'; path: string; before?: unknown; after?: unknown }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export function escapeToken(k: string | number): string {
  return String(k).replace(/~/g, '~0').replace(/\//g, '~1')
}

export function pointer(path: (string | number)[]): string {
  return path.map((p) => `/${escapeToken(p)}`).join('')
}

export function parsePointer(ptr: string): string[] {
  if (ptr === '') return []
  if (!ptr.startsWith('/')) throw new Error(`Pointer "${ptr}" must start with / (or be empty for the whole document).`)
  return ptr.slice(1).split('/').map((t) => t.replace(/~1/g, '/').replace(/~0/g, '~'))
}

export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]))
  const ka = Object.keys(a as object)
  const kb = Object.keys(b as object)
  return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

/** Patch that turns a into b, plus a human list of changes. */
export function diff(a: unknown, b: unknown): { patch: Op[]; changes: Change[] } {
  const patch: Op[] = []
  const changes: Change[] = []
  const walk = (x: unknown, y: unknown, path: (string | number)[]) => {
    const here = pointer(path)
    if (deepEqual(x, y)) return
    if (isObj(x) && isObj(y)) {
      for (const k of Object.keys(x)) {
        if (!Object.prototype.hasOwnProperty.call(y, k)) {
          patch.push({ op: 'remove', path: pointer([...path, k]) })
          changes.push({ type: 'removed', path: pointer([...path, k]), before: x[k] })
        }
      }
      for (const k of Object.keys(x)) {
        if (Object.prototype.hasOwnProperty.call(y, k)) walk(x[k], y[k], [...path, k])
      }
      for (const k of Object.keys(y)) {
        if (!Object.prototype.hasOwnProperty.call(x, k)) {
          patch.push({ op: 'add', path: pointer([...path, k]), value: y[k] })
          changes.push({ type: 'added', path: pointer([...path, k]), after: y[k] })
        }
      }
      return
    }
    if (Array.isArray(x) && Array.isArray(y)) {
      const common = Math.min(x.length, y.length)
      for (let i = 0; i < common; i++) walk(x[i], y[i], [...path, i])
      for (let i = x.length - 1; i >= y.length; i--) {
        patch.push({ op: 'remove', path: pointer([...path, i]) })
        changes.push({ type: 'removed', path: pointer([...path, i]), before: x[i] })
      }
      for (let i = x.length; i < y.length; i++) {
        patch.push({ op: 'add', path: pointer([...path, i]), value: y[i] })
        changes.push({ type: 'added', path: pointer([...path, i]), after: y[i] })
      }
      return
    }
    patch.push({ op: 'replace', path: here, value: y })
    changes.push({ type: 'changed', path: here, before: x, after: y })
  }
  walk(a, b, [])
  return { patch, changes }
}

/** Apply RFC 6902 operations to a deep copy of doc. Throws with the failing op index. */
export function applyPatch(doc: unknown, ops: Op[]): unknown {
  let root: unknown = structuredClone(doc)
  ops.forEach((o, idx) => {
    const fail = (msg: string) => { throw new Error(`Operation ${idx + 1} (${o.op}): ${msg}`) }
    const get = (ptr: string) => {
      let cur: unknown = root
      for (const t of parsePointer(ptr)) {
        if (Array.isArray(cur)) {
          const i = Number(t)
          if (!/^\d+$/.test(t) || i >= cur.length) fail(`index ${t} does not exist at ${ptr}`)
          cur = cur[i]
        } else if (isObj(cur) && Object.prototype.hasOwnProperty.call(cur, t)) cur = cur[t]
        else fail(`path ${ptr} does not exist`)
      }
      return cur
    }
    /** Insert/replace/remove at a pointer, returning the value removed (for move). */
    const write = (ptr: string, kind: 'add' | 'replace' | 'remove', value?: unknown): unknown => {
      const toks = parsePointer(ptr)
      if (toks.length === 0) {
        if (kind === 'remove') fail('cannot remove the whole document')
        const prev = root
        root = value
        return prev
      }
      const parentPtr = pointer(toks.slice(0, -1))
      const last = toks[toks.length - 1]
      const parent = get(parentPtr)
      if (Array.isArray(parent)) {
        if (kind === 'add') {
          if (last === '-') { parent.push(value); return undefined }
          const i = Number(last)
          if (!/^\d+$/.test(last) || i > parent.length) fail(`index ${last} is out of range`)
          parent.splice(i, 0, value)
          return undefined
        }
        const i = Number(last)
        if (!/^\d+$/.test(last) || i >= parent.length) fail(`index ${last} does not exist`)
        if (kind === 'replace') { const prev = parent[i]; parent[i] = value; return prev }
        return parent.splice(i, 1)[0]
      }
      if (!isObj(parent)) fail(`parent of ${ptr} is not an object or array`)
      const p = parent as Record<string, unknown>
      const has = Object.prototype.hasOwnProperty.call(p, last)
      if (kind === 'add') { p[last] = value; return undefined }
      if (!has) fail(`key ${last} does not exist`)
      const prev = p[last]
      if (kind === 'replace') p[last] = value
      else delete p[last]
      return prev
    }

    switch (o.op) {
      case 'add': write(o.path, 'add', o.value); break
      case 'replace': get(o.path); write(o.path, 'replace', o.value); break
      case 'remove': get(o.path); write(o.path, 'remove'); break
      case 'copy': write(o.path, 'add', structuredClone(get(o.from))); break
      case 'move': {
        const v = get(o.from)
        if (o.path.startsWith(`${o.from}/`)) fail('cannot move a value into one of its own children')
        write(o.from, 'remove')
        write(o.path, 'add', v)
        break
      }
      case 'test': {
        const v = get(o.path)
        if (!deepEqual(v, o.value)) fail(`value at ${o.path} is ${JSON.stringify(v)}, expected ${JSON.stringify(o.value)}`)
        break
      }
    }
  })
  return root
}

/** Patch that undoes `patch` applied to a: the diff from b back to a. */
export function inversePatch(a: unknown, b: unknown): Op[] {
  return diff(b, a).patch
}
