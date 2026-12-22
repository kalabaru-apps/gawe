// Pure page-organizer model: ordered items, selection ops, undo history, and pdf-lib export. No DOM.
import { PDFDocument, degrees } from 'pdf-lib'

export type Rot = 0 | 90 | 180 | 270
export interface Item { id: number; src: number; rot: Rot; copy?: boolean }
export type Sel = ReadonlySet<number> // item ids

export const initialItems = (pageCount: number): Item[] =>
  Array.from({ length: pageCount }, (_, i) => ({ id: i, src: i, rot: 0 as Rot }))

const nextId = (items: Item[]) => items.reduce((m, it) => Math.max(m, it.id), -1) + 1

/** Move selected items (keeping their relative order) so they sit before the item currently at `to` (items.length = end). */
export function move(items: Item[], sel: Sel, to: number): Item[] {
  const picked = items.filter((i) => sel.has(i.id))
  if (!picked.length) return items
  const before = items.slice(0, Math.max(0, Math.min(to, items.length))).filter((i) => !sel.has(i.id)).length
  const rest = items.filter((i) => !sel.has(i.id))
  return [...rest.slice(0, before), ...picked, ...rest.slice(before)]
}

/** Shift the selection one step earlier (-1) or later (+1). Blocks stack against the edge. */
export function moveBy(items: Item[], sel: Sel, delta: -1 | 1): Item[] {
  const out = items.slice()
  if (delta < 0) {
    for (let i = 1; i < out.length; i++) if (sel.has(out[i].id) && !sel.has(out[i - 1].id)) [out[i - 1], out[i]] = [out[i], out[i - 1]]
  } else {
    for (let i = out.length - 2; i >= 0; i--) if (sel.has(out[i].id) && !sel.has(out[i + 1].id)) [out[i + 1], out[i]] = [out[i], out[i + 1]]
  }
  return out
}

export function rotate(items: Item[], sel: Sel, delta: 90 | -90 | 180): Item[] {
  return items.map((i) => (sel.has(i.id) ? { ...i, rot: ((((i.rot + delta) % 360) + 360) % 360) as Rot } : i))
}

export const remove = (items: Item[], sel: Sel): Item[] => items.filter((i) => !sel.has(i.id))

/** A copy of each selected item is inserted right after it. */
export function duplicate(items: Item[], sel: Sel): Item[] {
  let id = nextId(items)
  return items.flatMap((i) => (sel.has(i.id) ? [i, { ...i, id: id++, copy: true }] : [i]))
}

export const reverse = (items: Item[]): Item[] => items.slice().reverse()

/** Positions 1, 3, 5 ... (human numbering). */
export const selectOdd = (items: Item[]): Set<number> => new Set(items.filter((_, i) => i % 2 === 0).map((i) => i.id))
export const selectEven = (items: Item[]): Set<number> => new Set(items.filter((_, i) => i % 2 === 1).map((i) => i.id))

/** Ids of the items at the given zero-based positions. */
export const idsAt = (items: Item[], positions: number[]): Set<number> => new Set(positions.filter((p) => p >= 0 && p < items.length).map((p) => items[p].id))

export interface History<T> { past: T[]; present: T; future: T[] }
export const newHistory = <T,>(present: T): History<T> => ({ past: [], present, future: [] })
export function commit<T>(h: History<T>, next: T): History<T> {
  if (next === h.present) return h
  return { past: [...h.past.slice(-99), h.present], present: next, future: [] }
}
export const undo = <T,>(h: History<T>): History<T> => (h.past.length ? { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] } : h)
export const redo = <T,>(h: History<T>): History<T> => (h.future.length ? { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) } : h)

/** Build the new document. Throws if the source cannot be opened (encrypted or corrupt). */
export async function exportOrganized(bytes: Uint8Array, items: Item[]): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes)
  const out = await PDFDocument.create()
  const pages = await out.copyPages(src, items.map((i) => i.src))
  pages.forEach((page, k) => {
    page.setRotation(degrees((page.getRotation().angle + items[k].rot) % 360))
    out.addPage(page)
  })
  const title = src.getTitle()
  if (title) out.setTitle(title)
  const author = src.getAuthor()
  if (author) out.setAuthor(author)
  return out.save()
}
