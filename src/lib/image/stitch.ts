// Long-screenshot overlap search and vertical layout. Pure, no DOM.
export interface Pix { w: number; h: number; data: Uint8ClampedArray } // RGBA, row-major

export const MAX_SIDE = 16384

/** FNV-1a hash of one RGBA row. Equal rows hash equal; the hash only prunes candidates. */
function rowHash(p: Pix, y: number): number {
  let h = 0x811c9dc5
  const base = y * p.w * 4
  for (let i = base; i < base + p.w * 4; i++) h = Math.imul(h ^ p.data[i], 0x01000193)
  return h >>> 0
}

function rowsEqual(a: Pix, ay: number, b: Pix, by: number): boolean {
  const ao = ay * a.w * 4, bo = by * b.w * 4, n = a.w * 4
  for (let i = 0; i < n; i++) if (a.data[ao + i] !== b.data[bo + i]) return false
  return true
}

/**
 * Overlap in px between the bottom of `top` and the top of `bottom`: the last `o` rows of top
 * equal the first `o` rows of bottom, exactly. Largest match wins. Returns 0 when nothing matches.
 * Uniform blocks (all one colour) are skipped, otherwise blank page edges match everywhere.
 * ponytail: exact match only; screenshots with scaling, JPEG noise or a moving cursor miss. Add a
 * tolerance per row when that shows up. The UI's manual slider covers the gap.
 */
export function findOverlap(top: Pix, bottom: Pix, min = 8): { overlap: number; matched: boolean } {
  if (top.w !== bottom.w || top.h < 1 || bottom.h < 1) return { overlap: 0, matched: false }
  const maxO = Math.min(top.h, bottom.h)
  const topHash = (y: number) => rowHash(top, y)
  const firstHash = rowHash(bottom, 0)
  for (let o = maxO; o >= min; o--) {
    if (topHash(top.h - o) !== firstHash) continue
    let ok = true
    for (let i = 0; i < o && ok; i++) ok = rowsEqual(top, top.h - o + i, bottom, i)
    if (!ok) continue
    const distinct = new Set<number>()
    for (let i = 0; i < o; i++) distinct.add(rowHash(bottom, i))
    if (distinct.size < 2) continue
    return { overlap: o, matched: true }
  }
  return { overlap: 0, matched: false }
}

/** Top offset of each image when stacked, and total height. Overlap is clamped to the smaller neighbour. */
export function stackLayout(heights: number[], overlaps: number[]): { y: number[]; total: number } {
  const y: number[] = []
  let top = 0
  heights.forEach((h, i) => {
    y.push(top)
    if (i < heights.length - 1) {
      const o = Math.min(Math.max(0, Math.floor(overlaps[i] ?? 0)), h, heights[i + 1])
      top += h - o
    }
  })
  return { y, total: heights.length ? y[y.length - 1] + heights[heights.length - 1] : 0 }
}

export function commonWidth(widths: number[]): number {
  return widths.reduce((m, w) => Math.max(m, w), 0)
}

/** True when a side is over what most browsers can encode to PNG or JPEG. */
export function tooLarge(w: number, h: number): boolean {
  return w > MAX_SIDE || h > MAX_SIDE
}
