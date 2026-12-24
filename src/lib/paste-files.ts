/** Does a file satisfy an <input accept="..."> list? Empty accept matches everything. */
export function matchesAccept(file: { name: string; type: string }, accept: string): boolean {
  const tokens = accept.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean)
  if (!tokens.length) return true
  const name = file.name.toLowerCase()
  const type = (file.type || '').toLowerCase()
  return tokens.some((t) => {
    if (t.startsWith('.')) return name.endsWith(t)
    if (t.endsWith('/*')) return type.startsWith(t.slice(0, -1))
    return type === t
  })
}

/** Keep only files the input takes (all of them if `multiple`, else the first match). */
export function filesFor(files: File[], accept: string, multiple: boolean): File[] {
  const ok = files.filter((f) => matchesAccept(f, accept))
  return multiple ? ok : ok.slice(0, 1)
}

/** Number of shared ancestors; higher = closer in the DOM. */
export function sharedDepth(a: Node, b: Node): number {
  const chain = (n: Node | null) => { const out: Node[] = []; for (; n; n = n.parentNode) out.unshift(n); return out }
  const x = chain(a), y = chain(b)
  let i = 0
  while (i < x.length && i < y.length && x[i] === y[i]) i++
  return i
}
