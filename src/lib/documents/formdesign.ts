// Printable form model and layout. Pure: blocks in, positioned draw operations (mm, top-left origin) out.

export type BlockKind = 'heading' | 'text' | 'box' | 'checkbox' | 'date' | 'signature'
export interface Block { id: string; kind: BlockKind; label: string; options: string[]; lines: number }

export const KIND_NAMES: Record<BlockKind, string> = {
  heading: 'Heading', text: 'Text line', box: 'Multi-line box', checkbox: 'Checkbox group', date: 'Date', signature: 'Signature',
}

export type Op =
  | { t: 'text'; x: number; y: number; size: number; bold?: boolean; muted?: boolean; text: string }
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number }
  | { t: 'rect'; x: number; y: number; w: number; h: number }
  | { t: 'box'; x: number; y: number; s: number }

export interface Page { size: [number, number]; margin: number }
export const A4: Page = { size: [210, 297], margin: 15 }

let seq = 0
export const newId = () => `b${Date.now().toString(36)}${(seq++).toString(36)}`

export function makeBlock(kind: BlockKind): Block {
  const label = {
    heading: 'Section title', text: 'Full name', box: 'Notes', checkbox: 'Choose one', date: 'Date of birth', signature: 'Signature of applicant',
  }[kind]
  return { id: newId(), kind, label, options: kind === 'checkbox' ? ['Option 1', 'Option 2', 'Option 3'] : [], lines: kind === 'box' ? 4 : 0 }
}

export const addBlock = (list: Block[], kind: BlockKind): Block[] => [...list, makeBlock(kind)]
export const removeBlock = (list: Block[], id: string): Block[] => list.filter((b) => b.id !== id)
export const updateBlock = (list: Block[], id: string, patch: Partial<Block>): Block[] => list.map((b) => (b.id === id ? { ...b, ...patch } : b))
export function moveBlock(list: Block[], id: string, dir: -1 | 1): Block[] {
  const i = list.findIndex((b) => b.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= list.length) return list
  const next = [...list]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

/** Height in mm. Heights are fixed per kind; a block is never split across pages. */
export function blockHeight(b: Block): number {
  switch (b.kind) {
    case 'heading': return 14
    case 'text': return 14
    case 'box': return 8 + Math.max(1, b.lines) * 8
    case 'checkbox': return 8 + Math.ceil(Math.max(1, b.options.length) / 3) * 7
    case 'date': return 16
    case 'signature': return 26
  }
}

/** Lays blocks top to bottom, starting a new page when the next block does not fit. */
export function layoutForm(blocks: Block[], page: Page = A4): Op[][] {
  const [pw, ph] = page.size
  const m = page.margin
  const w = pw - 2 * m
  const pages: Op[][] = [[]]
  let y = m
  for (const b of blocks) {
    const h = blockHeight(b)
    if (y + h > ph - m && pages[pages.length - 1].length > 0) {
      pages.push([])
      y = m
    }
    const ops = pages[pages.length - 1]
    switch (b.kind) {
      case 'heading':
        ops.push({ t: 'text', x: m, y: y + 9, size: 15, bold: true, text: b.label })
        ops.push({ t: 'line', x1: m, y1: y + h - 1, x2: m + w, y2: y + h - 1 })
        break
      case 'text':
        ops.push({ t: 'text', x: m, y: y + 4, size: 10, text: b.label })
        ops.push({ t: 'line', x1: m, y1: y + h - 1, x2: m + w, y2: y + h - 1 })
        break
      case 'box': {
        ops.push({ t: 'text', x: m, y: y + 4, size: 10, text: b.label })
        const top = y + 8
        const bottom = top + Math.max(1, b.lines) * 8
        ops.push({ t: 'rect', x: m, y: top, w, h: bottom - top })
        for (let k = 1; k < Math.max(1, b.lines); k++) ops.push({ t: 'line', x1: m, y1: top + k * 8, x2: m + w, y2: top + k * 8 })
        break
      }
      case 'checkbox': {
        ops.push({ t: 'text', x: m, y: y + 4, size: 10, text: b.label })
        const colW = w / 3
        b.options.forEach((opt, i) => {
          const cx = m + (i % 3) * colW
          const cy = y + 8 + Math.floor(i / 3) * 7
          ops.push({ t: 'box', x: cx, y: cy, s: 3.5 })
          ops.push({ t: 'text', x: cx + 5.5, y: cy + 2.9, size: 10, text: opt })
        })
        break
      }
      case 'date':
        ops.push({ t: 'text', x: m, y: y + 4, size: 10, text: b.label })
        ops.push({ t: 'line', x1: m, y1: y + 13, x2: m + 70, y2: y + 13 })
        ops.push({ t: 'text', x: m, y: y + 16, size: 8, muted: true, text: 'DD / MM / YYYY' })
        break
      case 'signature':
        ops.push({ t: 'line', x1: m, y1: y + 18, x2: m + 90, y2: y + 18 })
        ops.push({ t: 'text', x: m, y: y + 22, size: 9, muted: true, text: b.label })
        break
    }
    y += h
  }
  return pages
}

export const SAMPLE_FORMS: Record<string, Block[]> = {
  leave: [
    { ...makeBlock('heading'), label: 'Leave request form' },
    { ...makeBlock('text'), label: 'Full name' },
    { ...makeBlock('checkbox'), label: 'Leave type', options: ['Annual', 'Sick', 'Other'] },
    { ...makeBlock('date'), label: 'Start date' },
    { ...makeBlock('box'), label: 'Reason', lines: 3 },
    { ...makeBlock('signature'), label: 'Employee signature' },
  ],
  visitor: [
    { ...makeBlock('heading'), label: 'Visitor log' },
    { ...makeBlock('text'), label: 'Visitor name' },
    { ...makeBlock('text'), label: 'Company' },
    { ...makeBlock('text'), label: 'Person visited' },
    { ...makeBlock('checkbox'), label: 'Purpose', options: ['Meeting', 'Delivery', 'Interview'] },
    { ...makeBlock('signature'), label: 'Visitor signature' },
  ],
  consent: [
    { ...makeBlock('heading'), label: 'Consent form' },
    { ...makeBlock('box'), label: 'Statement', lines: 3 },
    { ...makeBlock('checkbox'), label: 'I agree', options: ['Yes', 'No'] },
    { ...makeBlock('date'), label: 'Date' },
    { ...makeBlock('signature'), label: 'Signature' },
  ],
}
