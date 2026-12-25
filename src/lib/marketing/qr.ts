/** QR matrix for a text payload. Returns modules as booleans; the component draws the SVG. */
import QRCode from 'qrcode'

export function qrModules(text: string): boolean[][] {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' })
  const rows: boolean[][] = []
  for (let r = 0; r < modules.size; r++) {
    const row: boolean[] = []
    for (let c = 0; c < modules.size; c++) row.push(Boolean(modules.get(r, c)))
    rows.push(row)
  }
  return rows
}
