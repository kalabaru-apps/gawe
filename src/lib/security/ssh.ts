// OpenSSH public key lines, SHA256 fingerprints and known_hosts entries. Pure apart from crypto.subtle; runs in browser and Node 24.
import { base64ToBytes, bytesToBase64 } from './pem.ts'
import { bitLength } from './asn1.ts'

export interface SshKey {
  type: string
  bits: number | null
  curve: string | null
  fingerprint: string
  comment: string
}

const CURVE_BITS: Record<string, number> = { nistp256: 256, nistp384: 384, nistp521: 521 }
const TYPE_TOKEN =/^(ssh-(ed25519|rsa|dss)|ecdsa-sha2-nistp(256|384|521)|sk-ssh-ed25519@openssh\.com|sk-ecdsa-sha2-nistp256@openssh\.com)$/

/** Read one SSH "string" (uint32 length + bytes) at offset. */
export function readSshString(blob: Uint8Array, offset: number): { value: Uint8Array; next: number } {
  if (offset + 4 > blob.length) throw new Error('Key data ends early.')
  const len = new DataView(blob.buffer, blob.byteOffset + offset, 4).getUint32(0)
  const start = offset + 4
  if (start + len > blob.length) throw new Error('Key data ends early.')
  return { value: blob.subarray(start, start + len), next: start + len }
}

export async function sha256Fingerprint(blob: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', blob as BufferSource))
  return 'SHA256:' + bytesToBase64(digest).replace(/=+$/, '')
}

/** Parse "ssh-ed25519 AAAA... comment" (options such as from="..." before the type are skipped). */
export async function parsePublicKey(line: string): Promise<SshKey> {
  const tokens = line.trim().split(/\s+/)
  const idx = tokens.findIndex((t) => TYPE_TOKEN.test(t))
  if (idx < 0 || !tokens[idx + 1]) throw new Error('Not an OpenSSH public key. Expected a line like "ssh-ed25519 AAAA... comment".')
  const declared = tokens[idx]
  const blob = base64ToBytes(tokens[idx + 1])
  const comment = tokens.slice(idx + 2).join(' ')
  const first = readSshString(blob, 0)
  const inside = new TextDecoder().decode(first.value)
  if (inside !== declared) throw new Error(`Key type mismatch: the line says ${declared} but the data says ${inside}.`)

  let bits: number | null = null
  let curve: string | null = null
  if (declared === 'ssh-ed25519') {
    bits = 256
  } else if (declared === 'ssh-rsa') {
    const e = readSshString(blob, first.next)
    const n = readSshString(blob, e.next)
    bits = bitLength(n.value)
  } else if (declared.startsWith('ecdsa-sha2-')) {
    const c = readSshString(blob, first.next)
    curve = new TextDecoder().decode(c.value)
    bits = CURVE_BITS[curve] ?? null
  }
  return { type: declared, bits, curve, fingerprint: await sha256Fingerprint(blob), comment }
}

export interface KnownHostEntry {
  line: number
  marker: string
  hosts: string[]
  hashed: boolean
  key?: SshKey
  error?: string
}

/** Parse known_hosts text. Hashed hosts (|1|salt|hash) are shown as hashed and not reversed. */
export async function parseKnownHosts(text: string): Promise<KnownHostEntry[]> {
  const out: KnownHostEntry[] = []
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim()
    if (raw === '' || raw.startsWith('#')) continue
    const tokens = raw.split(/\s+/)
    const marker = tokens[0].startsWith('@') ? tokens.shift() ?? '' : ''
    const hostField = tokens[0] ?? ''
    const hosts = hostField.split(',')
    const hashed = hostField.startsWith('|1|')
    const entry: KnownHostEntry = { line: i + 1, marker, hosts, hashed }
    try {
      entry.key = await parsePublicKey(tokens.slice(1).join(' '))
    } catch (e) {
      entry.error = e instanceof Error ? e.message : 'Could not read this line.'
    }
    out.push(entry)
  }
  return out
}
