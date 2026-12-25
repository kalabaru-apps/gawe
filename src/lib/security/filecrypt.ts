/**
 * Local file encryption: PBKDF2-SHA256 -> AES-256-GCM, with the container header as AAD. Pure, WebCrypto only.
 *
 * Container (.gawe):
 *   0..3    magic "GAWE"
 *   4       version 1
 *   5..8    PBKDF2 iterations, uint32 big-endian
 *   9..24   salt (16 bytes)
 *   25..36  IV (12 bytes)
 *   37..38  metadata length, uint16 big-endian
 *   39..    metadata JSON {name, type, size} (readable without the passphrase, authenticated)
 *   rest    AES-GCM ciphertext + 16-byte tag
 * Every failure after the magic check gives one message, so a wrong passphrase and a changed file look the same.
 */
import type { Bi } from './strength.ts'

export const EXT = '.gawe'
export const KDF_ITERATIONS = 600000
const MIN_ITERATIONS = 600000
const MAX_ITERATIONS = 5000000 // refuse hostile headers that would freeze the tab
const HEADER_FIXED = 39
// ponytail: whole file in memory, 100 MB ceiling. Add streaming (chunked GCM) when larger files are needed.
export const MAX_BYTES = 100 * 1024 * 1024
export const FAIL_MESSAGE: Bi = { en: 'Wrong passphrase, or the file is damaged or was changed.', id: 'Kata sandi salah, atau file rusak atau telah diubah.' }

export interface FileMeta {
  name: string
  type: string
  size: number
}

/** message is the English text; bi carries both languages for the component. */
export class CryptError extends Error {
  readonly bi: Bi
  constructor(bi: Bi) {
    super(bi.en)
    this.bi = bi
  }
}

const enc = new TextEncoder()
const dec = new TextDecoder()
const MAGIC = enc.encode('GAWE')

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  if (!passphrase) throw new CryptError({ en: 'Enter a passphrase.', id: 'Masukkan kata sandi.' })
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function encryptFile(data: Uint8Array<ArrayBuffer>, meta: FileMeta, passphrase: string, iterations = KDF_ITERATIONS): Promise<Uint8Array<ArrayBuffer>> {
  if (data.length > MAX_BYTES) throw new CryptError({ en: 'This file is over 100 MB. Split it first.', id: 'File ini lebih dari 100 MB. Pisahkan dulu.' })
  const metaBytes = enc.encode(JSON.stringify({ name: meta.name.slice(0, 200), type: meta.type.slice(0, 100), size: meta.size }))
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const header = new Uint8Array(HEADER_FIXED + metaBytes.length)
  header.set(MAGIC, 0)
  header[4] = 1
  new DataView(header.buffer).setUint32(5, iterations)
  header.set(salt, 9)
  header.set(iv, 25)
  new DataView(header.buffer).setUint16(37, metaBytes.length)
  header.set(metaBytes, HEADER_FIXED)

  const key = await deriveKey(passphrase, salt, iterations)
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: header }, key, data))
  const out = new Uint8Array(header.length + ct.length)
  out.set(header, 0)
  out.set(ct, header.length)
  return out
}

export async function decryptFile(file: Uint8Array<ArrayBuffer>, passphrase: string): Promise<{ data: Uint8Array<ArrayBuffer>; meta: FileMeta }> {
  if (file.length < HEADER_FIXED + 16 || !MAGIC.every((b, i) => file[i] === b) || file[4] !== 1) {
    throw new CryptError({ en: 'This is not a .gawe file.', id: 'Ini bukan file .gawe.' })
  }
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength)
  const iterations = view.getUint32(5)
  const metaLen = view.getUint16(37)
  const headerLen = HEADER_FIXED + metaLen
  if (file.length < headerLen + 16) throw new CryptError(FAIL_MESSAGE)
  if (iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) throw new CryptError(FAIL_MESSAGE)

  const salt = file.slice(9, 25)
  const iv = file.slice(25, 37)
  const header = file.slice(0, headerLen)
  const ct = file.slice(headerLen)

  let meta: FileMeta
  try {
    const parsed = JSON.parse(dec.decode(header.slice(HEADER_FIXED)))
    meta = { name: String(parsed.name), type: String(parsed.type), size: Number(parsed.size) }
  } catch {
    throw new CryptError(FAIL_MESSAGE)
  }

  const key = await deriveKey(passphrase, salt, iterations)
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: header }, key, ct)
    return { data: new Uint8Array(pt), meta }
  } catch {
    throw new CryptError(FAIL_MESSAGE)
  }
}
