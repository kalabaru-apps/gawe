// Encrypted local vault core: PBKDF2-SHA256 -> AES-256-GCM via WebCrypto only. Pure, no DOM; runs in browser and Node 24.
// The file header is bound to the ciphertext as AES-GCM additional data, so editing the iteration count also fails.

export const KDF_ITERATIONS = 600000
const MIN_ITERATIONS = 600000
const MAX_ITERATIONS = 5000000 // refuse hostile files that would freeze the tab

export interface VaultEntry { id: string; title: string; username: string; secret: string; note: string }

export interface VaultFile {
  format: 'gawe-vault'
  version: 1
  kdf: 'PBKDF2-SHA256'
  iterations: number
  salt: string // base64, 16 bytes
  iv: string // base64, 12 bytes, new on every save
  data: string // base64 AES-GCM ciphertext + tag
}

/** Derived key lives only in memory; extractable: false so it cannot be read back out. */
export interface Session { key: CryptoKey; salt: Uint8Array; iterations: number }

export class VaultError extends Error {}

const enc = new TextEncoder()
const dec = new TextDecoder()

function b64(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s)
}

/** Decode base64; a length of -1 accepts any size. Malformed input is a VaultError, never a crash. */
function unb64(s: string, len = -1): Uint8Array {
  let bin: string
  try { bin = atob(s) } catch { throw new VaultError('Not a Gawe vault file.') }
  if (len >= 0 && bin.length !== len) throw new VaultError('Not a Gawe vault file.')
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

export function newEntryId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('')
}

async function deriveKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  if (!passphrase) throw new VaultError('Enter a passphrase.')
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

/** New vault: fresh random salt, key derived from the passphrase. */
export async function newSession(passphrase: string, iterations = KDF_ITERATIONS): Promise<Session> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return { key: await deriveKey(passphrase, salt, iterations), salt, iterations }
}

const aad = (iterations: number) => enc.encode(`gawe-vault|1|PBKDF2-SHA256|${iterations}`)

/** Encrypt the whole entry list with the session key and a new IV. */
export async function sealVault(s: Session, entries: VaultEntry[]): Promise<VaultFile> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad(s.iterations) },
    s.key,
    enc.encode(JSON.stringify({ entries })),
  )
  return {
    format: 'gawe-vault', version: 1, kdf: 'PBKDF2-SHA256', iterations: s.iterations,
    salt: b64(s.salt), iv: b64(iv), data: b64(new Uint8Array(ct)),
  }
}

/** Check the shape of a parsed file (from disk or IndexedDB). Throws VaultError. */
export function toVaultFile(value: unknown): VaultFile {
  const v = value as Partial<VaultFile> | null
  if (!v || typeof v !== 'object' || v.format !== 'gawe-vault' || v.version !== 1 || v.kdf !== 'PBKDF2-SHA256') {
    throw new VaultError('Not a Gawe vault file.')
  }
  if (!Number.isInteger(v.iterations) || (v.iterations as number) < MIN_ITERATIONS || (v.iterations as number) > MAX_ITERATIONS) {
    throw new VaultError('Vault iteration count is outside the allowed range.')
  }
  if (typeof v.salt !== 'string' || typeof v.iv !== 'string' || typeof v.data !== 'string') throw new VaultError('Not a Gawe vault file.')
  try {
    unb64(v.salt, 16)
    unb64(v.iv, 12)
  } catch {
    throw new VaultError('Not a Gawe vault file.')
  }
  return { format: 'gawe-vault', version: 1, kdf: 'PBKDF2-SHA256', iterations: v.iterations as number, salt: v.salt, iv: v.iv, data: v.data }
}

export function parseVaultText(text: string): VaultFile {
  let value: unknown
  try { value = JSON.parse(text) } catch { throw new VaultError('Not a Gawe vault file.') }
  return toVaultFile(value)
}

const isEntry = (e: unknown): e is VaultEntry => {
  const x = e as VaultEntry
  return !!x && typeof x === 'object' && ['id', 'title', 'username', 'secret', 'note'].every((k) => typeof x[k as keyof VaultEntry] === 'string')
}

/** Decrypt with a passphrase. Wrong passphrase and tampered data give the same clean error. */
export async function openVault(file: VaultFile, passphrase: string): Promise<{ session: Session; entries: VaultEntry[] }> {
  const salt = unb64(file.salt, 16)
  const iv = unb64(file.iv, 12)
  const data = unb64(file.data)
  const key = await deriveKey(passphrase, salt, file.iterations)
  let plain: string
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv as BufferSource, additionalData: aad(file.iterations) }, key, data as BufferSource)
    plain = dec.decode(pt)
  } catch {
    throw new VaultError('Wrong passphrase, or the vault is damaged.')
  }
  const parsed = JSON.parse(plain) as { entries?: unknown }
  if (!Array.isArray(parsed.entries) || !parsed.entries.every(isEntry)) throw new VaultError('Vault contents are damaged.')
  return { session: { key, salt, iterations: file.iterations }, entries: parsed.entries }
}
