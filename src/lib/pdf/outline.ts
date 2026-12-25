// PDF bookmark tree: immutable edits, flat list for display, and the writer that builds /Outlines with pdf-lib low-level objects. Pure except writeOutline (dynamic import).
// ponytail: destinations are /Fit on the page top. Zoom and scroll position are not kept. Add /XYZ when a user needs a saved view.

import type { PDFRef } from 'pdf-lib'

export interface BookmarkNode { id: string; title: string; page: number; children: BookmarkNode[] }

export interface FlatNode { id: string; title: string; page: number; depth: number; parentId: string | null }

/** Outline as read from a PDF, with destinations already resolved to 1-based pages. */
export interface RawOutline { title: string; page: number | null; items?: RawOutline[] }

let seq = 0
/** Ids are only used inside the editor, so a counter is enough. */
export function newId(): string {
  return `bm${Date.now().toString(36)}${(seq++).toString(36)}`
}

export function makeNode(title: string, page: number, makeId: () => string = newId): BookmarkNode {
  return { id: makeId(), title, page, children: [] }
}

/** Add a node under parentId (null = top level). Returns a new tree. */
export function addChild(tree: BookmarkNode[], parentId: string | null, node: BookmarkNode): BookmarkNode[] {
  if (parentId === null) return [...tree, node]
  return tree.map((n) => (n.id === parentId
    ? { ...n, children: [...n.children, node] }
    : { ...n, children: addChild(n.children, parentId, node) }))
}

/** Change title and/or page of one node. */
export function updateNode(tree: BookmarkNode[], id: string, patch: { title?: string; page?: number }): BookmarkNode[] {
  return tree.map((n) => (n.id === id
    ? { ...n, ...patch }
    : { ...n, children: updateNode(n.children, id, patch) }))
}

/** Remove a node and everything under it. */
export function removeNode(tree: BookmarkNode[], id: string): BookmarkNode[] {
  return tree.filter((n) => n.id !== id).map((n) => ({ ...n, children: removeNode(n.children, id) }))
}

/** Move a node one step up or down among its siblings. Unknown id or edge of the list returns the tree unchanged. */
export function moveNode(tree: BookmarkNode[], id: string, dir: -1 | 1): BookmarkNode[] {
  const i = tree.findIndex((n) => n.id === id)
  if (i >= 0) {
    const j = i + dir
    if (j < 0 || j >= tree.length) return tree
    const next = [...tree]
    ;[next[i], next[j]] = [next[j], next[i]]
    return next
  }
  return tree.map((n) => ({ ...n, children: moveNode(n.children, id, dir) }))
}

/** True when the node has a sibling in that direction. Used to disable the move buttons. */
export function canMove(tree: BookmarkNode[], id: string, dir: -1 | 1): boolean {
  const i = tree.findIndex((n) => n.id === id)
  if (i >= 0) return i + dir >= 0 && i + dir < tree.length
  return tree.some((n) => canMove(n.children, id, dir))
}

/** Depth-first list with depth for indentation. */
export function flatten(tree: BookmarkNode[], depth = 0, parentId: string | null = null): FlatNode[] {
  return tree.flatMap((n) => [
    { id: n.id, title: n.title, page: n.page, depth, parentId },
    ...flatten(n.children, depth + 1, n.id),
  ])
}

/** Total nodes under and including the list. */
export function countNodes(tree: BookmarkNode[]): number {
  return tree.reduce((sum, n) => sum + 1 + countNodes(n.children), 0)
}

/** Null when the page is usable, otherwise a plain-words message. */
export function pageError(page: number, total: number): string | null {
  if (!Number.isInteger(page)) return 'Page must be a whole number.'
  if (page < 1 || page > total) return `Page must be between 1 and ${total}.`
  return null
}

/** Build the editable tree from a PDF outline. Missing destinations fall back to page 1. */
export function fromRaw(raw: RawOutline[], makeId: () => string = newId): BookmarkNode[] {
  return raw.map((r) => ({
    id: makeId(),
    title: r.title.trim() || 'Untitled',
    page: r.page ?? 1,
    children: fromRaw(r.items ?? [], makeId),
  }))
}

/** Write /Outlines into a copy of the PDF. An empty tree removes the outline. */
export async function writeOutline(bytes: Uint8Array, tree: BookmarkNode[]): Promise<Uint8Array> {
  const pl = await import('pdf-lib')
  const doc = await pl.PDFDocument.load(bytes, { updateMetadata: false })
  const ctx = doc.context
  const pageRefs = doc.getPages().map((p) => p.ref)
  const N = (s: string) => pl.PDFName.of(s)

  // Each level gets its refs first so Next and Prev can point forward and back.
  const writeLevel = (nodes: BookmarkNode[], parent: PDFRef): { first: PDFRef; last: PDFRef } => {
    const refs = nodes.map(() => ctx.nextRef())
    nodes.forEach((node, i) => {
      const dict = pl.PDFDict.withContext(ctx)
      dict.set(N('Title'), pl.PDFHexString.fromText(node.title))
      dict.set(N('Parent'), parent)
      const dest = pl.PDFArray.withContext(ctx)
      dest.push(pageRefs[node.page - 1])
      dest.push(N('Fit'))
      dict.set(N('Dest'), dest)
      if (i > 0) dict.set(N('Prev'), refs[i - 1])
      if (i < nodes.length - 1) dict.set(N('Next'), refs[i + 1])
      if (node.children.length > 0) {
        const kids = writeLevel(node.children, refs[i])
        dict.set(N('First'), kids.first)
        dict.set(N('Last'), kids.last)
        dict.set(N('Count'), pl.PDFNumber.of(countNodes(node.children)))
      }
      ctx.assign(refs[i], dict)
    })
    return { first: refs[0], last: refs[refs.length - 1] }
  }

  if (tree.length === 0) {
    doc.catalog.delete(N('Outlines'))
  } else {
    const root = ctx.nextRef()
    const top = writeLevel(tree, root)
    const dict = pl.PDFDict.withContext(ctx)
    dict.set(N('Type'), N('Outlines'))
    dict.set(N('First'), top.first)
    dict.set(N('Last'), top.last)
    dict.set(N('Count'), pl.PDFNumber.of(countNodes(tree)))
    ctx.assign(root, dict)
    doc.catalog.set(N('Outlines'), root)
    doc.catalog.set(N('PageMode'), N('UseOutlines'))
  }
  return doc.save({ useObjectStreams: false })
}
