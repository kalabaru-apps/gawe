/**
 * Encrypted note link. The note is sealed in the browser and the whole payload lives in the URL fragment,
 * which browsers never send to the server.
 *   key mode:        #k.<base64url(iv || ciphertext)>.<base64url(AES key)>
 *   passphrase mode: #p.<base64url(salt || iv || ciphertext)>   (PBKDF2-SHA256, 600000 iterations)
 * Pure logic, WebCrypto only. No storage anywhere.
 * Errors carry {en, id} (type Bi) in NoteError.bi; the component picks one with tx().
 */
import type { Bi } from './strength.ts'

export const MAX_CHARS = 20000
const ITERATIONS = 600000
const AAD = new TextEncoder().encode('gawe-note|1')
const enc = new TextEncoder()
const dec = new TextDecoder()

/** message is the English text; bi carries both languages for the component. */
export class NoteError extends Error {
  readonly bi: Bi
  constructor(bi: Bi) {
    super(bi.en)
    this.bi = bi
  }
}
export const OPEN_FAIL: Bi = { en: 'Could not open this note. The link is incomplete, wrong, or was changed.', id: 'Catatan tidak bisa dibuka. Tautan tidak lengkap, salah, atau telah diubah.' }

export function b64urlEncode(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function b64urlDecode(text: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) throw new NoteError(OPEN_FAIL)
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

async function passKey(passphrase: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

/** Returns the fragment without the leading #. Passphrase is optional; without it a random key is generated. */
export async function sealNote(text: string, passphrase = ''): Promise<string> {
  if (!text.trim()) throw new NoteError({ en: 'Write a note first.', id: 'Tulis catatan dulu.' })
  if ([...text].length > MAX_CHARS) {
    throw new NoteError({ en: `The note is too long for a link. Keep it under ${MAX_CHARS} characters.`, id: `Catatan terlalu panjang untuk tautan. Batasi di bawah ${MAX_CHARS} karakter.` })
  }
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const pt = enc.encode(text)
  if (passphrase) {
    const salt = crypto.getRandomValues(new Uint8Array(16))
    const key = await passKey(passphrase, salt)
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: AAD }, key, pt))
    return `p.${b64urlEncode(concat(salt, iv, ct))}`
  }
  const raw = crypto.getRandomValues(new Uint8Array(32))
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt'])
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: AAD }, key, pt))
  return `k.${b64urlEncode(concat(iv, ct))}.${b64urlEncode(raw)}`
}

export function needsPassphrase(fragment: string): boolean {
  return fragment.replace(/^#/, '').startsWith('p.')
}

/** Opens a fragment. Wrong key, wrong passphrase and any change to the payload give the same error. */
export async function openNote(fragment: string, passphrase = ''): Promise<string> {
  const f = fragment.replace(/^#/, '')
  try {
    if (f.startsWith('k.')) {
      const parts = f.split('.')
      if (parts.length !== 3) throw new NoteError(OPEN_FAIL)
      const payload = b64urlDecode(parts[1])
      const raw = b64urlDecode(parts[2])
      if (payload.length < 28 || raw.length !== 32) throw new NoteError(OPEN_FAIL)
      const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt'])
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: payload.slice(0, 12), additionalData: AAD }, key, payload.slice(12))
      return dec.decode(pt)
    }
    if (f.startsWith('p.')) {
      if (!passphrase) throw new NoteError({ en: 'Enter the passphrase for this note.', id: 'Masukkan kata sandi untuk catatan ini.' })
      const payload = b64urlDecode(f.slice(2))
      if (payload.length < 44) throw new NoteError(OPEN_FAIL)
      const key = await passKey(passphrase, payload.slice(0, 16))
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: payload.slice(16, 28), additionalData: AAD }, key, payload.slice(28))
      return dec.decode(pt)
    }
  } catch (e) {
    if (e instanceof NoteError && e.bi !== OPEN_FAIL) throw e
    throw new NoteError(OPEN_FAIL)
  }
  throw new NoteError(OPEN_FAIL)
}

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}
