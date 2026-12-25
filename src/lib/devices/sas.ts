// Pure: short verification code (SAS) from both DTLS fingerprints in the SDPs.
// Sorting the two sides makes the code identical on both devices, whichever side is local.

export function fingerprints(sdp: string): string[] {
  const out = sdp
    .split(/\r?\n/)
    .filter((l) => l.startsWith('a=fingerprint:'))
    .map((l) => l.slice('a=fingerprint:'.length).trim().toUpperCase())
  if (out.length === 0) throw new Error('No DTLS fingerprint in SDP')
  return out
}

/** Returns "123 456". Same result for (a, b) and (b, a). */
export async function verificationCode(localSdp: string, remoteSdp: string): Promise<string> {
  const pair = [fingerprints(localSdp).join(','), fingerprints(remoteSdp).join(',')].sort()
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pair.join('|'))))
  const n = ((digest[0] << 24) | (digest[1] << 16) | (digest[2] << 8) | digest[3]) >>> 0
  const code = String(n % 1_000_000).padStart(6, '0')
  return `${code.slice(0, 3)} ${code.slice(3)}`
}
