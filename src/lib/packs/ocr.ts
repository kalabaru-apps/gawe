// Shared OCR helper (tesseract.js). Browser only for recognize(); the pure functions run in Node.
// tesseract.js is imported lazily so no tool pays for it until the user runs OCR.
import type { Block, Worker } from 'tesseract.js'

export type OcrLang = 'eng' | 'ind' | 'eng+ind'
export interface OcrBox { x0: number; y0: number; x1: number; y1: number }
export interface OcrWord { text: string; confidence: number; bbox: OcrBox }
export interface OcrResult { text: string; words: OcrWord[] }
export type OcrProgress = (p: number, status: string) => void

/** Words below this confidence (0 to 100) are highlighted as unreliable. */
export const LOW_CONFIDENCE = 60

/** Approximate traineddata sizes. Labelled as approximate in the UI. */
export const OCR_PACK_MB: Record<string, number> = { eng: 10, ind: 20 }

export function confidenceBucket(conf: number): 'low' | 'ok' {
  return Number.isFinite(conf) && conf >= LOW_CONFIDENCE ? 'ok' : 'low'
}

/** Flatten tesseract blocks > paragraphs > lines > words into a reading-order word list. Empty words are dropped. */
export function flattenWords(blocks: Pick<Block, 'paragraphs'>[] | null | undefined): OcrWord[] {
  const out: OcrWord[] = []
  for (const b of blocks ?? []) {
    for (const p of b.paragraphs ?? []) {
      for (const l of p.lines ?? []) {
        for (const w of l.words ?? []) {
          const text = (w.text ?? '').trim()
          if (text) out.push({ text, confidence: w.confidence, bbox: w.bbox })
        }
      }
    }
  }
  return out
}

// ponytail: pack status is in memory, so a reload asks consent again (library reuses its IndexedDB copy). Add a cache probe when that prompt matters.
const loaded = new Set<string>()
let active: { lang: string; worker: Promise<Worker> } | null = null
let progressCb: OcrProgress | undefined

/** Language packs used by this session: cached once a recognize() with that pack succeeded. */
export function ocrPackStatus(lang: OcrLang | string): { cached: boolean; approxMb: number; label: string } {
  const packs = lang.split('+').filter(Boolean)
  const missing = packs.filter((p) => !loaded.has(p))
  const approxMb = missing.reduce((sum, p) => sum + (OCR_PACK_MB[p] ?? 0), 0)
  return { cached: missing.length === 0, approxMb, label: `about ${approxMb} MB` }
}

async function getWorker(lang: string) {
  if (active && active.lang === lang) return active.worker
  if (active) { const old = active.worker; active = null; old.then((w) => w.terminate()).catch(() => {}) }
  const { createWorker, OEM } = await import('tesseract.js')
  // langPath is left at the tesseract.js default CDN. Language data is cached by the library after the first download.
  const worker = createWorker(lang, OEM.LSTM_ONLY, { logger: (m) => progressCb?.(m.progress, m.status) })
  active = { lang, worker }
  worker.catch(() => { if (active?.worker === worker) active = null })
  return worker
}

/** OCR one image or canvas. Creates the worker on first use. Nothing is uploaded: the library runs locally. */
export async function recognize(source: Blob | HTMLCanvasElement, opts: { lang: string; onProgress?: OcrProgress }): Promise<OcrResult> {
  progressCb = opts.onProgress
  try {
    const worker = await getWorker(opts.lang)
    const { data } = await worker.recognize(source, {}, { text: true, blocks: true })
    for (const p of opts.lang.split('+')) loaded.add(p)
    return { text: data.text ?? '', words: flattenWords(data.blocks) }
  } finally {
    progressCb = undefined
  }
}

/** Terminate the worker. Call when the tool unmounts. */
export async function disposeOcr(): Promise<void> {
  const old = active
  active = null
  if (old) await old.worker.then((w) => w.terminate()).catch(() => {})
}
