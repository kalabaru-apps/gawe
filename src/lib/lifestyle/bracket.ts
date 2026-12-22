// Tournament logic: knockout bracket, round-robin fixtures, Swiss pairing. Pure.

export const MAX_PLAYERS = 32
export const MIN_PLAYERS = 2

/** Parse a textarea: one name per line, blanks dropped, 2 to 32 names required. */
export function parsePlayers(text: string): string[] {
  const names = text.split('\n').map((s) => s.trim()).filter(Boolean)
  if (names.length < MIN_PLAYERS) throw new Error('Add at least 2 players, one per line.')
  if (names.length > MAX_PLAYERS) throw new Error(`Use at most ${MAX_PLAYERS} players.`)
  return names
}

// ---------- Knockout ----------

export type Side = 'a' | 'b'
export interface KnockoutMatch { a: string | null; b: string | null; winner: string | null; key: string }

/**
 * Seeds in list order, padded with byes (null) to the next power of two.
 * picks maps match key "round.index" to the winning side. A bye advances the other player automatically.
 */
export function knockout(players: string[], picks: Record<string, Side> = {}): KnockoutMatch[][] {
  let size = 1
  while (size < players.length) size *= 2
  const slots: (string | null)[] = [...players, ...Array(size - players.length).fill(null)]
  const rounds: KnockoutMatch[][] = []
  let current = slots
  let r = 0
  while (current.length > 1) {
    const matches: KnockoutMatch[] = []
    const next: (string | null)[] = []
    for (let i = 0; i < current.length; i += 2) {
      const a = current[i]
      const b = current[i + 1]
      const key = `${r}.${i / 2}`
      let winner: string | null = null
      if (a && !b) winner = a
      else if (!a && b) winner = b
      else if (a && b && picks[key]) winner = picks[key] === 'a' ? a : b
      matches.push({ a, b, winner, key })
      next.push(winner)
    }
    rounds.push(matches)
    current = next
    r++
  }
  return rounds
}

// ---------- Round robin ----------

export interface Fixture { a: number; b: number | null } // null b = bye for a
export type RRResult = 'a' | 'b' | 'draw' | null

/** Circle method. Returns rounds of fixtures by player index. Odd counts get a bye each round. */
export function roundRobin(n: number): Fixture[][] {
  const ids: (number | null)[] = Array.from({ length: n }, (_, i) => i)
  if (n % 2 === 1) ids.push(null)
  const m = ids.length
  const rounds: Fixture[][] = []
  const rot = [...ids]
  for (let r = 0; r < m - 1; r++) {
    const fx: Fixture[] = []
    for (let i = 0; i < m / 2; i++) {
      const x = rot[i]
      const y = rot[m - 1 - i]
      if (x === null && y === null) continue
      if (x === null) fx.push({ a: y as number, b: null })
      else if (y === null) fx.push({ a: x, b: null })
      else fx.push({ a: x, b: y })
    }
    rounds.push(fx)
    // rotate all but the first element
    rot.splice(1, 0, rot.pop() as number | null)
  }
  return rounds
}

export interface Row { name: string; pts: number; w: number; d: number; l: number }

/** Round-robin table: win 3, draw 1. Tiebreak is points, then wins, then list order.
 * ponytail: no head-to-head tiebreak yet, add it when two players tie on points often. */
export function rrStandings(players: string[], results: Record<string, RRResult>): Row[] {
  const rows: Row[] = players.map((name) => ({ name, pts: 0, w: 0, d: 0, l: 0 }))
  for (const [key, res] of Object.entries(results)) {
    if (!res) continue
    const [ai, bi] = key.split('|').map(Number)
    if (res === 'draw') { rows[ai].pts += 1; rows[bi].pts += 1; rows[ai].d++; rows[bi].d++ }
    else if (res === 'a') { rows[ai].pts += 3; rows[ai].w++; rows[bi].l++ }
    else { rows[bi].pts += 3; rows[bi].w++; rows[ai].l++ }
  }
  return rows
    .map((r, i) => ({ ...r, i }))
    .sort((x, y) => y.pts - x.pts || y.w - x.w || x.i - y.i)
    .map((x) => ({ name: x.name, pts: x.pts, w: x.w, d: x.d, l: x.l }))
}

// ---------- Swiss ----------

export interface SwissGame { a: number; b: number | null; result: RRResult }
export interface SwissPairing { pairs: [number, number][]; bye: number | null; repeat: boolean }

/** Default round count: ceil(log2 n). */
export function swissRounds(n: number): number {
  return Math.max(1, Math.ceil(Math.log2(n)))
}

/** Swiss scores: win 1, draw 0.5, loss 0, bye 1. */
export function swissScores(n: number, rounds: SwissGame[][]): number[] {
  const s = Array(n).fill(0)
  for (const round of rounds) for (const g of round) {
    if (g.b === null) { s[g.a] += 1; continue }
    if (g.result === 'a') s[g.a] += 1
    else if (g.result === 'b') s[g.b] += 1
    else if (g.result === 'draw') { s[g.a] += 0.5; s[g.b!] += 0.5 }
  }
  return s
}

/** Pair the next round. Players sorted by score, highest first, then list order.
 * Greedy with backtracking to avoid rematches. If impossible, allow a rematch and set repeat=true. */
export function swissPair(n: number, rounds: SwissGame[][]): SwissPairing {
  const scores = swissScores(n, rounds)
  const played = new Set<string>()
  const hadBye = new Set<number>()
  for (const round of rounds) for (const g of round) {
    if (g.b === null) hadBye.add(g.a)
    else played.add(`${Math.min(g.a, g.b)}|${Math.max(g.a, g.b)}`)
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((x, y) => scores[y] - scores[x] || x - y)
  let bye: number | null = null
  let pool = order
  if (n % 2 === 1) {
    // bye goes to the lowest-ranked player who has not had one yet
    for (let k = pool.length - 1; k >= 0; k--) if (!hadBye.has(pool[k])) { bye = pool[k]; break }
    if (bye === null) bye = pool[pool.length - 1]
    pool = pool.filter((p) => p !== bye)
  }
  const solve = (allowRepeat: boolean): [number, number][] | null => {
    const used = new Set<number>()
    const out: [number, number][] = []
    const rec = (): boolean => {
      const p = pool.find((x) => !used.has(x))
      if (p === undefined) return true
      used.add(p)
      for (const q of pool) {
        if (used.has(q)) continue
        const key = `${Math.min(p, q)}|${Math.max(p, q)}`
        if (!allowRepeat && played.has(key)) continue
        used.add(q)
        out.push([p, q])
        if (rec()) return true
        out.pop()
        used.delete(q)
      }
      used.delete(p)
      return false
    }
    return rec() ? out : null
  }
  const strict = solve(false)
  if (strict) return { pairs: strict, bye, repeat: false }
  return { pairs: solve(true) ?? [], bye, repeat: true }
}

/** Buchholz: sum of final scores of each opponent faced (byes do not count). */
export function buchholz(n: number, rounds: SwissGame[][]): number[] {
  const scores = swissScores(n, rounds)
  const b = Array(n).fill(0)
  for (const round of rounds) for (const g of round) {
    if (g.b === null) continue
    b[g.a] += scores[g.b]
    b[g.b] += scores[g.a]
  }
  return b
}

export interface SwissRow { name: string; pts: number; buchholz: number }

/** Standings: points, then Buchholz, then list order. */
export function swissStandings(players: string[], rounds: SwissGame[][]): SwissRow[] {
  const n = players.length
  const pts = swissScores(n, rounds)
  const bz = buchholz(n, rounds)
  return players
    .map((name, i) => ({ name, pts: pts[i], buchholz: bz[i], i }))
    .sort((x, y) => y.pts - x.pts || y.buchholz - x.buchholz || x.i - y.i)
    .map(({ name, pts, buchholz }) => ({ name, pts, buchholz }))
}
