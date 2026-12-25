export type Sep = 'line' | 'comma' | 'semicolon' | 'tab'
export interface SetOpts { sep: Sep; trim: boolean; ignoreCase: boolean; ignoreEmpty: boolean }

const SPLIT: Record<Sep, RegExp> = { line: /\r?\n/, comma: /,|\r?\n/, semicolon: /;|\r?\n/, tab: /\t|\r?\n/ }

export function parseList(raw: string, o: SetOpts): string[] {
  let items = raw.split(SPLIT[o.sep])
  if (o.trim) items = items.map((s) => s.trim())
  if (o.ignoreEmpty) items = items.filter((s) => s !== '')
  return items
}

const keyOf = (s: string, o: SetOpts) => (o.ignoreCase ? s.toLowerCase() : s)

/** First-seen unique items (original spelling kept). */
export function uniq(items: string[], o: SetOpts): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const s of items) {
    const k = keyOf(s, o)
    if (!seen.has(k)) { seen.add(k); out.push(s) }
  }
  return out
}

export function duplicates(items: string[], o: SetOpts): { item: string; count: number }[] {
  const m = new Map<string, { item: string; count: number }>()
  for (const s of items) {
    const k = keyOf(s, o)
    const e = m.get(k)
    if (e) e.count++
    else m.set(k, { item: s, count: 1 })
  }
  return [...m.values()].filter((e) => e.count > 1)
}

export interface SetResult {
  union: string[]; intersection: string[]; aMinusB: string[]; bMinusA: string[]; symmetric: string[]
  dupA: { item: string; count: number }[]; dupB: { item: string; count: number }[]
  countA: number; countB: number
}

export function setOps(aRaw: string, bRaw: string, o: SetOpts): SetResult {
  const a = parseList(aRaw, o), b = parseList(bRaw, o)
  const ua = uniq(a, o), ub = uniq(b, o)
  const ka = new Set(ua.map((s) => keyOf(s, o))), kb = new Set(ub.map((s) => keyOf(s, o)))
  const aMinusB = ua.filter((s) => !kb.has(keyOf(s, o)))
  const bMinusA = ub.filter((s) => !ka.has(keyOf(s, o)))
  return {
    union: uniq([...ua, ...ub], o),
    intersection: ua.filter((s) => kb.has(keyOf(s, o))),
    aMinusB, bMinusA, symmetric: [...aMinusB, ...bMinusA],
    dupA: duplicates(a, o), dupB: duplicates(b, o),
    countA: ua.length, countB: ub.length,
  }
}
