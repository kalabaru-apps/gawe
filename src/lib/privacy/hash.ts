// SHA-256 helpers on Web Crypto. Works in the browser and in Node 19+ (globalThis.crypto).

export async function sha256(data: Uint8Array | string): Promise<Uint8Array> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource))
}

export async function sha256Hex(data: Uint8Array | string): Promise<string> {
  const d = await sha256(data)
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('')
}
