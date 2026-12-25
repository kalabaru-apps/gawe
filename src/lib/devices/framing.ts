// Pure: split and join file chunks, control messages, SHA-256.
// Chunk frame: uint32 index, uint32 total, payload. Control messages are JSON strings.
// ponytail: whole file is held in memory on both ends, ceiling about 1 GB, add streaming to disk when files get bigger.

export const CHUNK_SIZE = 16 * 1024
export const MAX_FILE_BYTES = 1024 ** 3
export const MAX_TEXT_CHARS = 200_000
const HEAD = 8

export interface Chunk { index: number; total: number; data: Uint8Array }

export type Control =
  | { k: 'text'; body: string }
  | { k: 'file'; name: string; size: number; type: string; sha256: string; chunks: number }
  | { k: 'accept' }
  | { k: 'reject' }
  | { k: 'confirm' }

export function chunkCount(size: number, chunkSize = CHUNK_SIZE): number {
  return Math.ceil(size / chunkSize)
}

export function splitFile(bytes: Uint8Array, chunkSize = CHUNK_SIZE): Chunk[] {
  const total = chunkCount(bytes.length, chunkSize)
  const out: Chunk[] = []
  for (let i = 0; i < total; i++) {
    out.push({ index: i, total, data: bytes.subarray(i * chunkSize, (i + 1) * chunkSize) })
  }
  return out
}

export function encodeChunk(c: Chunk): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(HEAD + c.data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, c.index)
  view.setUint32(4, c.total)
  out.set(c.data, HEAD)
  return out
}

export function decodeChunk(buf: ArrayBuffer | Uint8Array): Chunk {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  if (bytes.byteLength < HEAD) throw new Error('Short chunk')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const index = view.getUint32(0)
  const total = view.getUint32(4)
  if (total === 0 || index >= total) throw new Error('Bad chunk index')
  return { index, total, data: bytes.subarray(HEAD) }
}

/** Order-independent join. Throws if any chunk is missing, duplicated or from another file. */
export function joinChunks(chunks: Chunk[], expectedSize?: number): Uint8Array {
  if (chunks.length === 0) {
    if (expectedSize) throw new Error('Missing chunks')
    return new Uint8Array(0)
  }
  const total = chunks[0].total
  if (chunks.length !== total) throw new Error(`Missing chunks: got ${chunks.length} of ${total}`)
  const sorted = [...chunks].sort((a, b) => a.index - b.index)
  sorted.forEach((c, i) => {
    if (c.total !== total || c.index !== i) throw new Error('Chunk set is incomplete or mixed')
  })
  const size = sorted.reduce((n, c) => n + c.data.length, 0)
  if (expectedSize !== undefined && size !== expectedSize) throw new Error('Size mismatch')
  const out = new Uint8Array(size)
  let o = 0
  for (const c of sorted) { out.set(c.data, o); o += c.data.length }
  return out
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Keeps only printable, non-path characters. Never returns an empty name. */
export function safeName(name: string): string {
  const cleaned = [...name].filter((ch) => ch.charCodeAt(0) >= 32 && !'\\/:*?"<>|'.includes(ch)).join('').trim().slice(0, 200)
  return cleaned || 'file'
}

export function encodeControl(c: Control): string {
  return JSON.stringify(c)
}

export function parseControl(raw: string): Control | null {
  let o: Record<string, unknown>
  try { o = JSON.parse(raw) as Record<string, unknown> } catch { return null }
  if (!o || typeof o !== 'object') return null
  switch (o.k) {
    case 'text':
      return typeof o.body === 'string' && o.body.length <= MAX_TEXT_CHARS ? { k: 'text', body: o.body } : null
    case 'file': {
      const { name, size, sha256, chunks } = o
      if (typeof name !== 'string' || !Number.isSafeInteger(size) || (size as number) < 0 || (size as number) > MAX_FILE_BYTES) return null
      if (typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256)) return null
      if (chunks !== chunkCount(size as number)) return null
      return {
        k: 'file',
        name: safeName(name),
        size: size as number,
        type: typeof o.type === 'string' ? o.type.slice(0, 200) : '',
        sha256,
        chunks: chunks as number,
      }
    }
    case 'accept':
      return { k: 'accept' }
    case 'reject':
      return { k: 'reject' }
    case 'confirm':
      return { k: 'confirm' }
    default:
      return null
  }
}
