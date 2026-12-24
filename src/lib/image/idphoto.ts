/** Passport / ID photo math. DOM-free. */

export const mmToPx = (mm: number, dpi: number) => Math.max(1, Math.round((mm / 25.4) * dpi))
export const inToMm = (i: number) => i * 25.4

export interface IdPreset { id: string; label: string; wMm: number; hMm: number; dpi: number }

export const ID_PRESETS: IdPreset[] = [
  { id: 'us', label: 'US passport 2x2 in', wMm: 50.8, hMm: 50.8, dpi: 300 },
  { id: 'eu', label: 'EU / UK / India 35x45 mm', wMm: 35, hMm: 45, dpi: 300 },
  { id: 'schengen', label: 'Schengen visa 35x45 mm', wMm: 35, hMm: 45, dpi: 300 },
  { id: 'jp', label: 'Japan 35x45 mm', wMm: 35, hMm: 45, dpi: 300 },
  { id: 'ca', label: 'Canada 50x70 mm', wMm: 50, hMm: 70, dpi: 300 },
  { id: 'cn', label: 'China visa 33x48 mm', wMm: 33, hMm: 48, dpi: 300 },
  { id: 'id23', label: 'Indonesia 2x3 cm', wMm: 20, hMm: 30, dpi: 300 },
  { id: 'id34', label: 'Indonesia 3x4 cm', wMm: 30, hMm: 40, dpi: 300 },
  { id: 'id46', label: 'Indonesia 4x6 cm', wMm: 40, hMm: 60, dpi: 300 },
]

export interface Place { scale: number; dx: number; dy: number }

/**
 * Where to draw the source on the output canvas. zoom 1 = image just covers the frame.
 * (cx, cy) is the source point shown at the frame centre, in source pixels.
 */
export function placement(imgW: number, imgH: number, outW: number, outH: number, zoom: number, cx: number, cy: number): Place {
  const scale = Math.max(outW / imgW, outH / imgH) * zoom
  return { scale, dx: outW / 2 - cx * scale, dy: outH / 2 - cy * scale }
}

/** Keep the frame inside the image when it can be (zoom >= 1); otherwise centre on that axis. */
export function clampCenter(imgW: number, imgH: number, outW: number, outH: number, zoom: number, cx: number, cy: number): { cx: number; cy: number } {
  const s = Math.max(outW / imgW, outH / imgH) * zoom
  const hw = outW / s / 2, hh = outH / s / 2
  const fix = (c: number, half: number, size: number) => (half * 2 >= size ? size / 2 : Math.min(size - half, Math.max(half, c)))
  return { cx: fix(cx, hw, imgW), cy: fix(cy, hh, imgH) }
}

export interface SheetPos { x: number; y: number; w: number; h: number; rotated: boolean }
export interface Sheet { cols: number; rows: number; capacity: number; count: number; rotated: boolean; positions: SheetPos[] }

function grid(paperW: number, paperH: number, pw: number, ph: number, margin: number, gap: number) {
  const cols = Math.max(0, Math.floor((paperW - 2 * margin + gap) / (pw + gap)))
  const rows = Math.max(0, Math.floor((paperH - 2 * margin + gap) / (ph + gap)))
  return { cols, rows }
}

/**
 * Pack identical photos on a sheet (all units equal, e.g. px). Tries both photo orientations and keeps the one
 * that fits more. `copies` = 0 means fill the sheet. The block is centred on the paper.
 */
export function packSheet(paperW: number, paperH: number, photoW: number, photoH: number, margin: number, gap: number, copies = 0): Sheet {
  const a = grid(paperW, paperH, photoW, photoH, margin, gap)
  const b = grid(paperW, paperH, photoH, photoW, margin, gap)
  const rotated = b.cols * b.rows > a.cols * a.rows
  const { cols, rows } = rotated ? b : a
  const pw = rotated ? photoH : photoW, ph = rotated ? photoW : photoH
  const capacity = cols * rows
  const count = copies > 0 ? Math.min(copies, capacity) : capacity
  const usedCols = Math.min(cols, count), usedRows = Math.ceil(count / Math.max(1, cols))
  const bw = usedCols * pw + Math.max(0, usedCols - 1) * gap
  const bh = usedRows * ph + Math.max(0, usedRows - 1) * gap
  const ox = (paperW - bw) / 2, oy = (paperH - bh) / 2
  const positions: SheetPos[] = []
  for (let i = 0; i < count; i++) {
    positions.push({ x: ox + (i % cols) * (pw + gap), y: oy + Math.floor(i / cols) * (ph + gap), w: pw, h: ph, rotated })
  }
  return { cols, rows, capacity, count, rotated, positions }
}

export const PAPERS = [
  { id: '4x6', label: '4x6 in', wMm: 101.6, hMm: 152.4 },
  { id: 'a4', label: 'A4', wMm: 210, hMm: 297 },
  { id: '10x15', label: '10x15 cm', wMm: 100, hMm: 150 },
] as const
