/**
 * Video/audio engine: ffmpeg compiled to WebAssembly (single-thread core, no special server headers).
 * The core (about 31 MB) is served from our own origin at /ffmpeg/ and downloaded only when a tool asks for it.
 * After the first download the service worker keeps it, so the tools work offline.
 */
import type { FFmpeg } from '@ffmpeg/ffmpeg'

export const ENGINE_MB = 31
const BASE = '/ffmpeg'

let instance: FFmpeg | null = null
let loading: Promise<FFmpeg> | null = null

export function engineLoaded(): boolean {
  return instance !== null
}

/** Download (if needed) and start the engine. Safe to call many times. */
export function loadEngine(onDownload?: (ratio: number) => void): Promise<FFmpeg> {
  if (instance) return Promise.resolve(instance)
  if (loading) return loading
  loading = (async () => {
    const [{ FFmpeg: FF }, { toBlobURL }] = await Promise.all([import('@ffmpeg/ffmpeg'), import('@ffmpeg/util')])
    const coreURL = await toBlobURL(`${BASE}/ffmpeg-core.js`, 'text/javascript')
    const wasmURL = await toBlobURL(`${BASE}/ffmpeg-core.wasm`, 'application/wasm', true, ({ received, total }) => {
      if (onDownload && total > 0) onDownload(Math.min(1, received / total))
    })
    const ff = new FF()
    await ff.load({ coreURL, wasmURL })
    instance = ff
    return ff
  })().finally(() => { loading = null })
  return loading
}

/** Free the engine's memory (call when leaving a tool that processed large files). */
export function disposeEngine(): void {
  if (instance) { instance.terminate(); instance = null }
}

export interface FfmpegFile { name: string; data: Uint8Array }

export interface RunOptions {
  inputs: FfmpegFile[]
  /** Arguments after the input flags, e.g. ['-i', 'in.mp4', '-c:v', 'libx264', 'out.mp4'] */
  args: string[]
  outputs: string[]
  onProgress?: (ratio: number) => void
}

export class FfmpegError extends Error {
  constructor(message: string, readonly log: string) { super(message) }
}

/** Run one ffmpeg command on in-memory files and return the output files. */
export async function runFfmpeg(opts: RunOptions): Promise<FfmpegFile[]> {
  const ff = await loadEngine()
  const lines: string[] = []
  const onLog = ({ message }: { message: string }) => { lines.push(message); if (lines.length > 200) lines.shift() }
  const onProg = ({ progress }: { progress: number }) => opts.onProgress?.(Math.max(0, Math.min(1, progress)))
  ff.on('log', onLog)
  ff.on('progress', onProg)
  try {
    for (const f of opts.inputs) await ff.writeFile(f.name, f.data)
    const code = await ff.exec(opts.args)
    if (code !== 0) throw new FfmpegError(`ffmpeg exited with code ${code}`, lines.join('\n'))
    const out: FfmpegFile[] = []
    for (const name of opts.outputs) {
      const data = await ff.readFile(name)
      out.push({ name, data: typeof data === 'string' ? new TextEncoder().encode(data) : data })
    }
    return out
  } finally {
    ff.off('log', onLog)
    ff.off('progress', onProg)
    for (const f of [...opts.inputs.map((i) => i.name), ...opts.outputs]) {
      try { await ff.deleteFile(f) } catch { /* not created */ }
    }
  }
}

/** Plain-language reason from an ffmpeg log, for the error notice. */
export function explainFailure(log: string): { en: string; id: string } {
  if (/Invalid data found|moov atom not found/i.test(log)) return { en: 'This file looks damaged or is not a media file.', id: 'File ini tampak rusak atau bukan file media.' }
  if (/Unknown encoder|Encoder .* not found/i.test(log)) return { en: 'This engine cannot write that format.', id: 'Mesin ini tidak bisa menulis format itu.' }
  if (/out of bounds|abort|unreachable/i.test(log)) return { en: 'The video engine crashed on this file or setting. Try another format or quality.', id: 'Mesin video berhenti bekerja pada file atau pengaturan ini. Coba format atau kualitas lain.' }
  if (/cannot allocate|out of memory|alloc/i.test(log)) return { en: 'The file is too large for the browser to process. Try a shorter or smaller file.', id: 'File terlalu besar untuk diproses browser. Coba file yang lebih pendek atau kecil.' }
  return { en: 'The conversion failed. Try a different format or file.', id: 'Konversi gagal. Coba format atau file lain.' }
}
