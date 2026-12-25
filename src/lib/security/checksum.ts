/**
 * File checksum helpers: WebCrypto digests, parsing of pasted published checksums, manifest text. Pure, no DOM.
 * Parse errors are {en, id} objects (type Bi); the component picks one with tx().
 */
import type { Bi } from './strength.ts'

export type Algo = 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512'
export const ALGOS: Algo[] = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512']
export const HEX_LENGTH: Record<Algo, number> = { 'SHA-1': 40, 'SHA-256': 64, 'SHA-384': 96, 'SHA-512': 128 }

const HEX_RE = /^[0-9a-f]+$/i

export function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function digestHex(data: Uint8Array<ArrayBuffer>, algo: Algo): Promise<string> {
  return toHex(await crypto.subtle.digest(algo, data))
}

export async function hashAll(data: Uint8Array<ArrayBuffer>): Promise<Record<Algo, string>> {
  const out = {} as Record<Algo, string>
  for (const a of ALGOS) out[a] = await digestHex(data, a)
  return out
}

/** Algorithm name from a BSD-style tag such as SHA256 or SHA-512. */
function algoFromTag(tag: string): Algo | null {
  const t = tag.toUpperCase().replace('-', '')
  return ALGOS.find((a) => a.replace('-', '') === t) ?? null
}

export interface Expected {
  hex: string
  algo: Algo
  name?: string
}

/**
 * Read a pasted checksum. Accepts bare hex (spaces allowed), GNU "sha256sum" lines
 * ("hash  name" or "hash *name"), and BSD lines ("SHA256 (name) = hash").
 * Several lines: picks the one whose name matches fileName, else returns an error.
 */
export function parseExpected(text: string, fileName = ''): { expected?: Expected; error?: Bi } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
  if (lines.length === 0) return { error: { en: 'Paste a checksum first.', id: 'Tempel checksum dulu.' } }

  const candidates: Expected[] = []
  for (const line of lines) {
    const bsd = line.match(/^(SHA-?\d{1,3})\s*\((.*)\)\s*=\s*([0-9a-fA-F\s]+)$/i)
    if (bsd) {
      const algo = algoFromTag(bsd[1])
      const hex = bsd[3].replace(/\s+/g, '').toLowerCase()
      if (algo && hex.length === HEX_LENGTH[algo] && HEX_RE.test(hex)) candidates.push({ hex, algo, name: bsd[2] })
      continue
    }
    const gnu = line.match(/^([0-9a-fA-F]{40}|[0-9a-fA-F]{64}|[0-9a-fA-F]{96}|[0-9a-fA-F]{128})\s[ *]?(.+)$/)
    if (gnu) {
      const hex = gnu[1].toLowerCase()
      candidates.push({ hex, algo: lengthToAlgo(hex.length), name: gnu[2].trim() })
      continue
    }
    const bare = line.replace(/\s+/g, '').toLowerCase()
    if (HEX_RE.test(bare) && ALGOS.some((a) => HEX_LENGTH[a] === bare.length)) {
      candidates.push({ hex: bare, algo: lengthToAlgo(bare.length) })
    }
  }

  if (candidates.length === 0) {
    return { error: { en: 'No checksum found. Paste a hex hash of 40, 64, 96 or 128 characters.', id: 'Checksum tidak ditemukan. Tempel hash hex 40, 64, 96, atau 128 karakter.' } }
  }
  if (candidates.length === 1) return { expected: candidates[0] }
  const named = candidates.find((c) => c.name && fileName && c.name.split(/[\\/]/).pop() === fileName)
  if (named) return { expected: named }
  return { error: { en: 'Several checksums found. Paste only the line for this file.', id: 'Ada beberapa checksum. Tempel hanya baris untuk file ini.' } }
}

function lengthToAlgo(len: number): Algo {
  return ALGOS.find((a) => HEX_LENGTH[a] === len) ?? 'SHA-256'
}

export function matches(expectedHex: string, actualHex: string): boolean {
  return expectedHex.trim().toLowerCase() === actualHex.trim().toLowerCase()
}

/** Plain text manifest: name, size and all four hashes. */
export function manifestText(name: string, size: number, hashes: Record<Algo, string>, when: string): string {
  return [
    `file: ${name}`,
    `size: ${size} bytes`,
    `generated: ${when}`,
    ...ALGOS.map((a) => `${a}: ${hashes[a]}`),
    '',
  ].join('\n')
}
