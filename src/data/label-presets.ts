import type { DataFile } from '@/lib/data'

export interface SheetPreset {
  id: string
  name: string
  /** sheet: grid of labels on a page. envelope: one address block per page. */
  kind: 'sheet' | 'envelope'
  pageW: number
  pageH: number
  cols: number
  rows: number
  labelW: number
  labelH: number
  /** envelope: left and top of the address block */
  marginLeft: number
  marginTop: number
  gapX: number
  gapY: number
  note: string
}

/**
 * Label geometry from manufacturer template names. Label sizes are the printed dimensions; margins and gaps
 * are best readings and must be confirmed on the printed test page before using a full box of labels.
 */
export const data: DataFile<SheetPreset[]> = {
  id: 'documents/label-presets',
  asOf: '2026-12-25',
  status: 'draft',
  sources: [
    { title: 'Avery L7160 template (63.5 x 38.1 mm, 3 x 7 on A4)', note: 'Avery page returned 404, not confirmed. Grid and label size agree across third-party sites; top 15.15 mm, left 7.2 to 7.5 mm, pitch 66 mm. Draft: user must confirm on test page' },
    { title: 'Avery L7163 template (99.1 x 38.1 mm, 2 x 7 on A4)', note: 'Avery page returned 404, not confirmed. One third-party source: top 15.2 mm, side 4.7 mm, pitch 101.6 mm. Draft: user must confirm on test page' },
    { title: 'DL envelope 220 x 110 mm (common size)', note: 'address block position is an editable starting point' },
  ],
  values: [
    { id: 'avery-l7160', name: 'Avery L7160 (3 x 7, 63.5 x 38.1 mm)', kind: 'sheet', pageW: 210, pageH: 297, cols: 3, rows: 7, labelW: 63.5, labelH: 38.1, marginLeft: 7.75, marginTop: 15.15, gapX: 2.5, gapY: 0, note: 'Template L7160' },
    { id: 'avery-l7163', name: 'Avery L7163 (2 x 7, 99.1 x 38.1 mm)', kind: 'sheet', pageW: 210, pageH: 297, cols: 2, rows: 7, labelW: 99.1, labelH: 38.1, marginLeft: 4.65, marginTop: 15.15, gapX: 2.5, gapY: 0, note: 'Template L7163' },
    { id: 'dl-envelope', name: 'DL envelope (220 x 110 mm)', kind: 'envelope', pageW: 220, pageH: 110, cols: 1, rows: 1, labelW: 110, labelH: 50, marginLeft: 110, marginTop: 40, gapX: 0, gapY: 0, note: 'Address block start, adjust to your printer' },
  ],
}
