// Algorithm Visualizer: pure step generators. No DOM.

export type SortAlgo = 'bubble' | 'insertion' | 'selection' | 'merge' | 'quick' | 'heap'
export type SearchAlgo = 'linear' | 'binary'
export type GraphAlgo = 'bfs' | 'dfs' | 'dijkstra'

export interface Step {
  arr: number[]
  hi: number[] // indices being compared / probed
  sw: number[] // indices swapped / written
  done: number[] // finished indices
  line: number // active pseudocode line
  cmp: number
  swp: number
  range?: [number, number]
  note?: string
}

export function makeRng(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

export type Preset = 'random' | 'sorted' | 'reversed' | 'nearly' | 'few'

export function makeArray(kind: Preset, n: number, seed = 1): number[] {
  const r = makeRng(seed)
  const size = Math.max(1, Math.min(60, Math.floor(n)))
  const base = Array.from({ length: size }, (_, i) => i + 1)
  if (kind === 'sorted') return base
  if (kind === 'reversed') return base.reverse()
  if (kind === 'nearly') {
    const a = base
    for (let k = 0; k < Math.max(1, Math.floor(size / 10)); k++) {
      const i = Math.floor(r() * size)
      const j = Math.min(size - 1, i + 1 + Math.floor(r() * 2))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }
  if (kind === 'few') return Array.from({ length: size }, () => 1 + Math.floor(r() * 4) * Math.max(1, Math.floor(size / 4)))
  for (let i = size - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[base[i], base[j]] = [base[j], base[i]]
  }
  return base
}

export function sortSteps(algo: SortAlgo, input: number[]): Step[] {
  const a = [...input]
  const n = a.length
  const steps: Step[] = []
  const done = new Set<number>()
  let cmp = 0
  let swp = 0
  const snap = (line: number, hi: number[] = [], sw: number[] = []) =>
    steps.push({ arr: [...a], hi, sw, done: [...done], line, cmp, swp })
  const swap = (i: number, j: number) => {
    ;[a[i], a[j]] = [a[j], a[i]]
    swp++
  }
  snap(0)
  if (algo === 'bubble') {
    for (let i = n - 1; i > 0; i--) {
      for (let j = 0; j < i; j++) {
        cmp++
        snap(2, [j, j + 1])
        if (a[j] > a[j + 1]) {
          swap(j, j + 1)
          snap(3, [], [j, j + 1])
        }
      }
      done.add(i)
    }
  } else if (algo === 'insertion') {
    for (let i = 1; i < n; i++) {
      let j = i
      while (j > 0) {
        cmp++
        snap(3, [j - 1, j])
        if (a[j - 1] > a[j]) {
          swap(j - 1, j)
          snap(4, [], [j - 1, j])
          j--
        } else break
      }
    }
  } else if (algo === 'selection') {
    for (let i = 0; i < n - 1; i++) {
      let m = i
      for (let j = i + 1; j < n; j++) {
        cmp++
        snap(3, [m, j])
        if (a[j] < a[m]) m = j
      }
      if (m !== i) {
        swap(i, m)
        snap(5, [], [i, m])
      }
      done.add(i)
    }
  } else if (algo === 'merge') {
    const tmp = [...a]
    const ms = (lo: number, hi: number) => {
      if (hi - lo < 1) return
      const mid = (lo + hi) >> 1
      snap(2, [lo, hi])
      ms(lo, mid)
      ms(mid + 1, hi)
      let i = lo
      let j = mid + 1
      let k = lo
      while (i <= mid && j <= hi) {
        cmp++
        snap(5, [i, j])
        tmp[k++] = a[i] <= a[j] ? a[i++] : a[j++]
      }
      while (i <= mid) tmp[k++] = a[i++]
      while (j <= hi) tmp[k++] = a[j++]
      for (let x = lo; x <= hi; x++) {
        a[x] = tmp[x]
        swp++
      }
      snap(6, [], Array.from({ length: hi - lo + 1 }, (_, x) => lo + x))
    }
    ms(0, n - 1)
  } else if (algo === 'quick') {
    const qs = (lo: number, hi: number) => {
      if (lo >= hi) {
        if (lo === hi) done.add(lo)
        return
      }
      const p = a[hi]
      let i = lo
      for (let j = lo; j < hi; j++) {
        cmp++
        snap(4, [j, hi])
        if (a[j] < p) {
          if (i !== j) {
            swap(i, j)
            snap(5, [], [i, j])
          }
          i++
        }
      }
      if (i !== hi) {
        swap(i, hi)
        snap(6, [], [i, hi])
      }
      done.add(i)
      qs(lo, i - 1)
      qs(i + 1, hi)
    }
    qs(0, n - 1)
  } else {
    const sift = (start: number, end: number) => {
      let root = start
      for (;;) {
        let c = 2 * root + 1
        if (c > end) break
        if (c + 1 <= end) {
          cmp++
          snap(3, [c, c + 1])
          if (a[c] < a[c + 1]) c++
        }
        cmp++
        snap(4, [root, c])
        if (a[root] < a[c]) {
          swap(root, c)
          snap(5, [], [root, c])
          root = c
        } else break
      }
    }
    for (let s = (n >> 1) - 1; s >= 0; s--) sift(s, n - 1)
    for (let end = n - 1; end > 0; end--) {
      swap(0, end)
      done.add(end)
      snap(7, [], [0, end])
      sift(0, end - 1)
    }
  }
  for (let i = 0; i < n; i++) done.add(i)
  snap(-1)
  return steps
}

export function searchSteps(algo: SearchAlgo, input: number[], target: number): Step[] {
  const a = algo === 'binary' ? [...input].sort((x, y) => x - y) : [...input]
  const steps: Step[] = []
  let cmp = 0
  const snap = (line: number, hi: number[], done: number[], note?: string, range?: [number, number]) =>
    steps.push({ arr: a, hi, sw: [], done, line, cmp, swp: 0, note, range })
  if (algo === 'linear') {
    for (let i = 0; i < a.length; i++) {
      cmp++
      snap(1, [i], [])
      if (a[i] === target) {
        snap(2, [], [i], `found@${i}`)
        return steps
      }
    }
    snap(3, [], [], 'not-found')
    return steps
  }
  let lo = 0
  let hi = a.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    cmp++
    snap(2, [mid], [], undefined, [lo, hi])
    if (a[mid] === target) {
      snap(3, [], [mid], `found@${mid}`, [lo, hi])
      return steps
    }
    if (a[mid] < target) lo = mid + 1
    else hi = mid - 1
  }
  snap(6, [], [], 'not-found')
  return steps
}

export interface Edge { from: string; to: string; w: number }

/** "A-B:4" per line or comma; weight defaults to 1. */
export function parseEdges(text: string): Edge[] {
  const out: Edge[] = []
  for (const tok of text.split(/[\n,;]+/)) {
    const m = tok.trim().match(/^([^\s:-]+)\s*-\s*([^\s:-]+)(?:\s*:\s*(\d+(?:\.\d+)?))?$/)
    if (m) out.push({ from: m[1], to: m[2], w: m[3] ? Number(m[3]) : 1 })
  }
  return out
}

export interface GStep {
  visited: string[]
  current: string | null
  frontier: string[]
  dist: Record<string, number>
  line: number
  note?: string
}

export function graphNodes(edges: Edge[]): string[] {
  const s: string[] = []
  for (const e of edges) for (const v of [e.from, e.to]) if (!s.includes(v)) s.push(v)
  return s
}

export function graphSteps(algo: GraphAlgo, edges: Edge[], start: string, directed = false): GStep[] {
  const adj = new Map<string, { to: string; w: number }[]>()
  for (const v of graphNodes(edges)) adj.set(v, [])
  for (const e of edges) {
    adj.get(e.from)!.push({ to: e.to, w: e.w })
    if (!directed) adj.get(e.to)!.push({ to: e.from, w: e.w })
  }
  const steps: GStep[] = []
  if (!adj.has(start)) return steps
  const visited: string[] = []
  const dist: Record<string, number> = {}
  const snap = (cur: string | null, frontier: string[], line: number, note?: string) =>
    steps.push({ visited: [...visited], current: cur, frontier: [...frontier], dist: { ...dist }, line, note })
  if (algo === 'dijkstra') {
    for (const v of adj.keys()) dist[v] = Infinity
    dist[start] = 0
    const pending = new Set(adj.keys())
    snap(null, [start], 0)
    for (;;) {
      let u: string | null = null
      for (const v of pending) if (dist[v] < Infinity && (u === null || dist[v] < dist[u])) u = v
      if (u === null) break
      pending.delete(u)
      visited.push(u)
      snap(u, [], 3)
      for (const { to, w } of adj.get(u)!) {
        if (pending.has(to) && dist[u] + w < dist[to]) {
          dist[to] = dist[u] + w
          snap(u, [to], 5, `relax ${to}`)
        }
      }
    }
    snap(null, [], -1)
    return steps
  }
  if (algo === 'bfs') {
    const q = [start]
    const seen = new Set([start])
    snap(null, q, 0)
    while (q.length) {
      const u = q.shift()!
      visited.push(u)
      snap(u, q, 2)
      for (const { to } of adj.get(u)!) {
        if (!seen.has(to)) {
          seen.add(to)
          q.push(to)
          snap(u, q, 4)
        }
      }
    }
  } else {
    const seen = new Set<string>()
    const st = [start]
    snap(null, st, 0)
    while (st.length) {
      const u = st.pop()!
      if (seen.has(u)) continue
      seen.add(u)
      visited.push(u)
      snap(u, st, 3)
      const nb = adj.get(u)!
      for (let i = nb.length - 1; i >= 0; i--) if (!seen.has(nb[i].to)) st.push(nb[i].to)
      snap(u, st, 5)
    }
  }
  snap(null, [], -1)
  return steps
}

export const PSEUDO: Record<string, string[]> = {
  bubble: ['bubbleSort(a):', 'for i = n-1 down to 1', '  for j = 0 to i-1: compare a[j], a[j+1]', '    if a[j] > a[j+1]: swap', 'a[i] is now in place'],
  insertion: ['insertionSort(a):', 'for i = 1 to n-1', '  j = i', '  while j > 0 and a[j-1] > a[j]', '    swap a[j-1], a[j]; j = j-1'],
  selection: ['selectionSort(a):', 'for i = 0 to n-2', '  m = i', '  for j = i+1 to n-1: if a[j] < a[m] then m = j', 'a[0..i] is sorted', '  swap a[i], a[m]'],
  merge: ['mergeSort(a, lo, hi):', 'if lo >= hi return', '  mid = (lo+hi)/2; sort both halves', '  merge: i = lo, j = mid+1', '  while both halves non-empty', '    take the smaller of a[i], a[j]', '  copy merged run back to a[lo..hi]'],
  quick: ['quickSort(a, lo, hi):', 'if lo >= hi return', 'pivot = a[hi]; i = lo', 'for j = lo to hi-1', '  if a[j] < pivot', '    swap a[i], a[j]; i = i+1', 'swap a[i], a[hi]; recurse on both sides'],
  heap: ['heapSort(a):', 'build a max-heap', 'siftDown(root, end):', '  pick larger child c', '  if a[root] < a[c]', '    swap, continue down', 'move max to end, shrink heap, siftDown'],
  linear: ['linearSearch(a, x):', 'for i = 0 to n-1: compare a[i] with x', '  if a[i] == x: return i', 'return not found'],
  binary: ['binarySearch(a, x):', 'lo = 0, hi = n-1', 'while lo <= hi: mid = (lo+hi)/2', '  if a[mid] == x: return mid', '  if a[mid] < x: lo = mid+1', '  else hi = mid-1', 'return not found'],
  bfs: ['BFS(start):', 'queue = [start]', 'while queue not empty:', '  u = dequeue; visit u', '  enqueue unseen neighbours'],
  dfs: ['DFS(start):', 'stack = [start]', 'while stack not empty:', '  u = pop; skip if seen; visit u', '  push unseen neighbours'],
  dijkstra: ['Dijkstra(start):', 'dist[start] = 0, others = inf', 'repeat:', '  u = unvisited node with smallest dist', '  visit u', '  for each neighbour v: dist[v] = min(dist[v], dist[u] + w)'],
}

export const COMPLEXITY: Record<string, { best: string; avg: string; worst: string; space: string }> = {
  bubble: { best: 'O(n^2)', avg: 'O(n^2)', worst: 'O(n^2)', space: 'O(1)' },
  insertion: { best: 'O(n)', avg: 'O(n^2)', worst: 'O(n^2)', space: 'O(1)' },
  selection: { best: 'O(n^2)', avg: 'O(n^2)', worst: 'O(n^2)', space: 'O(1)' },
  merge: { best: 'O(n log n)', avg: 'O(n log n)', worst: 'O(n log n)', space: 'O(n)' },
  quick: { best: 'O(n log n)', avg: 'O(n log n)', worst: 'O(n^2)', space: 'O(log n)' },
  heap: { best: 'O(n log n)', avg: 'O(n log n)', worst: 'O(n log n)', space: 'O(1)' },
  linear: { best: 'O(1)', avg: 'O(n)', worst: 'O(n)', space: 'O(1)' },
  binary: { best: 'O(1)', avg: 'O(log n)', worst: 'O(log n)', space: 'O(1)' },
  bfs: { best: 'O(V+E)', avg: 'O(V+E)', worst: 'O(V+E)', space: 'O(V)' },
  dfs: { best: 'O(V+E)', avg: 'O(V+E)', worst: 'O(V+E)', space: 'O(V)' },
  dijkstra: { best: 'O(V^2)', avg: 'O(V^2)', worst: 'O(V^2)', space: 'O(V)' },
}
