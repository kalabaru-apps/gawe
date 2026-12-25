// PDF unlock decision logic (pure) plus image-PDF rebuild. pdf-lib loads lazily; pdf.js stays in the component.
// pdf-lib cannot decrypt, so any encrypted input is rebuilt from rendered page images.

export const RASTER_DPI = 150

/** pdf.js PasswordResponses: NEED_PASSWORD = 1, INCORRECT_PASSWORD = 2. */
export type PasswordError = 'need' | 'wrong' | 'other'
export function passwordErrorKind(e: unknown): PasswordError {
  const err = e as { name?: string; code?: number } | null
  if (!err || err.name !== 'PasswordException') return 'other'
  if (err.code === 1) return 'need'
  if (err.code === 2) return 'wrong'
  return 'other'
}

export interface Probe {
  parsed: boolean         // pdf.js opened the file (with the given password when one was checked)
  encrypted: boolean      // pdf-lib reports an Encrypt dictionary
  needsPassword: boolean  // pdf.js asked for a user password
  passwordGiven: boolean
  passwordOk: boolean | null // null = no password checked yet
}

export type Plan =
  | { kind: 'none' }
  | { kind: 'ask-password' }
  | { kind: 'wrong-password' }
  | { kind: 'rebuild'; reason: 'user-password' | 'owner-restricted' }
  | { kind: 'repair' }

export function decideUnlock(p: Probe): Plan {
  if (p.needsPassword) {
    if (!p.passwordGiven || p.passwordOk === null) return { kind: 'ask-password' }
    if (!p.passwordOk) return { kind: 'wrong-password' }
    return { kind: 'rebuild', reason: 'user-password' }
  }
  if (!p.parsed) return { kind: 'repair' }
  // Owner-only restriction: opens without a password, but still encrypted for pdf-lib.
  if (p.encrypted) return { kind: 'rebuild', reason: 'owner-restricted' }
  return { kind: 'none' }
}

/** True when pdf-lib refuses to load the bytes because of encryption. */
export async function probeEncrypted(bytes: Uint8Array): Promise<boolean> {
  const { PDFDocument } = await import('pdf-lib')
  try {
    await PDFDocument.load(bytes, { updateMetadata: false })
    return false
  } catch (e) {
    const err = e as Error
    return err?.constructor?.name === 'EncryptedPDFError' || /encrypted/i.test(err?.message ?? '')
  }
}

export function rebuildSummary(total: number, failed: number): string {
  if (failed === 0) return `All ${total} pages rebuilt. Check every page before you share the file.`
  return `${total - failed} of ${total} pages rebuilt. ${failed} page(s) could not be drawn and are blank in the output.`
}

/** Pixels to PDF points: a 150 dpi raster of an A4 page is 1240 px wide and 595 pt wide. */
export function ptFromPx(px: number, dpi = RASTER_DPI): number {
  return (px * 72) / dpi
}

export interface RebuildPage { kind: 'jpg' | 'png' | 'blank'; bytes?: Uint8Array; w: number; h: number }

/** Build a PDF where each page is one image (or a blank page of the given pixel size). */
export async function imagePdfBytes(pages: RebuildPage[], dpi = RASTER_DPI): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib')
  const doc = await PDFDocument.create()
  for (const p of pages) {
    const w = ptFromPx(p.w, dpi)
    const h = ptFromPx(p.h, dpi)
    const page = doc.addPage([w, h])
    if (p.kind === 'blank' || !p.bytes) continue
    const img = p.kind === 'jpg' ? await doc.embedJpg(p.bytes) : await doc.embedPng(p.bytes)
    page.drawImage(img, { x: 0, y: 0, width: w, height: h })
  }
  return doc.save()
}
