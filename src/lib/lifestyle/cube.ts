// 3x3 Rubik's cube as 54 stickers. Pure.
// Each sticker has a fixed 3D home location (position + outward normal). A face turn rotates the
// outer layer's stickers about that face axis, so every move is a sticker permutation derived from geometry.
// ponytail: 3x3 only, 2D net instead of 3D orbit, no 2x2 and no auto-solve. Add three.js orbit when a 3D view is wanted.

export const FACES = ['U', 'R', 'F', 'D', 'L', 'B'] as const
export type Face = (typeof FACES)[number]
export type Move = `${Face}` | `${Face}'` | `${Face}2`
export type State = Face[] // length 54: sticker colour (= home face letter) per location

type V = [number, number, number]

const NORMAL: Record<Face, V> = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] }
// Right and down directions as seen from outside each face (used for the 3x3 grid order).
const RIGHT: Record<Face, V> = { U: [1, 0, 0], R: [0, 0, -1], F: [1, 0, 0], D: [1, 0, 0], L: [0, 0, 1], B: [-1, 0, 0] }
const DOWN: Record<Face, V> = { U: [0, 0, 1], R: [0, -1, 0], F: [0, -1, 0], D: [0, 0, -1], L: [0, -1, 0], B: [0, -1, 0] }

const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scale = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const key = (p: V, n: V) => `${p.join(',')}|${n.join(',')}`

/** Quarter turn about unit axis n. sign -1 is clockwise when viewed from n. */
function turn(v: V, n: V, sign: 1 | -1): V {
  return add(scale(cross(n, v), sign), scale(n, dot(n, v)))
}

// Location index = faceIndex * 9 + row * 3 + col, row 0 at the top of each face in the net.
const LOC: { pos: V; normal: V }[] = []
for (const face of FACES) {
  const n = NORMAL[face]
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const pos = add(add(n, scale(RIGHT[face], c - 1)), scale(DOWN[face], r - 1))
    LOC.push({ pos, normal: n })
  }
}
const INDEX = new Map(LOC.map((l, i) => [key(l.pos, l.normal), i]))

/** Permutation for one clockwise quarter turn: next[k] = prev[perm[k]]. */
const CW_PERM: Record<Face, number[]> = Object.fromEntries(FACES.map((face) => {
  const n = NORMAL[face]
  const perm = LOC.map((_, i) => i)
  LOC.forEach((l, i) => {
    if (dot(l.pos, n) !== 1) return // only the outer layer turns
    const to = INDEX.get(key(turn(l.pos, n, -1), turn(l.normal, n, -1)))!
    perm[to] = i
  })
  return [face, perm]
})) as Record<Face, number[]>

export function solvedState(): State {
  return LOC.map((_, i) => FACES[Math.floor(i / 9)])
}

export function isSolved(s: State): boolean {
  return s.every((c, i) => c === FACES[Math.floor(i / 9)])
}

export function parseMove(m: string): { face: Face; turns: 1 | 2 | 3 } {
  const face = m[0] as Face
  if (!FACES.includes(face)) throw new Error(`Unknown move ${m}`)
  const turns = m[1] === "'" ? 3 : m[1] === '2' ? 2 : 1
  return { face, turns }
}

export function applyMove(s: State, m: string): State {
  const { face, turns } = parseMove(m)
  let cur = s
  for (let t = 0; t < turns; t++) {
    const p = CW_PERM[face]
    cur = p.map((from) => cur[from])
  }
  return cur
}

export function applySeq(s: State, moves: string[]): State {
  return moves.reduce((acc, m) => applyMove(acc, m), s)
}

export function invertMove(m: string): Move {
  const { face, turns } = parseMove(m)
  if (turns === 2) return `${face}2`
  return turns === 1 ? `${face}'` : face
}

export const ALL_MOVES: Move[] = FACES.flatMap((f) => [f, `${f}'`, `${f}2`] as Move[])

/** Random scramble, no same-face repeat in a row. rand(n) returns an int in [0, n). */
export function scramble(len: number, rand: (n: number) => number = cryptoInt): Move[] {
  const out: Move[] = []
  let lastFace: Face | null = null
  while (out.length < len) {
    const m = ALL_MOVES[rand(ALL_MOVES.length)]
    const { face } = parseMove(m)
    if (face === lastFace) continue
    out.push(m)
    lastFace = face
  }
  return out
}

function cryptoInt(n: number): number {
  const max = 0x100000000 - (0x100000000 % n)
  const buf = new Uint32Array(1)
  let x: number
  do {
    globalThis.crypto.getRandomValues(buf)
    x = buf[0]
  } while (x >= max)
  return x % n
}

/** Net layout: cross shape. Returns the 54-index for each cell, or null for empty grid spots. */
export const NET: (Face | null)[][] = [
  [null, 'U', null, null],
  ['L', 'F', 'R', 'B'],
  [null, 'D', null, null],
]
