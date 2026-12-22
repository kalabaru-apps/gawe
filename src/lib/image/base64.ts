const MAGIC: [string, string][] = [['iVBOR', 'image/png'], ['/9j/', 'image/jpeg'], ['R0lGO', 'image/gif'], ['UklGR', 'image/webp'], ['PHN2', 'image/svg+xml'], ['PD94', 'image/svg+xml'], ['Qk', 'image/bmp'], ['AAAAI', 'image/avif'], ['AAAAH', 'image/avif'], ['AAAAG', 'image/avif']]

/** Accepts a data URI or bare base64. Returns mime + clean base64, or an error in plain words. */
export function parseBase64Image(input: string): { mime: string; b64: string; error: '' } | { mime: ''; b64: ''; error: string } {
  let s = input.trim()
  let mime = ''
  const m = /^data:([^;,]*)((?:;[^;,]*)*),/i.exec(s)
  if (m) {
    mime = m[1].toLowerCase()
    if (!/;base64/i.test(m[2])) return { mime: '', b64: '', error: 'This data URI is not base64 encoded.' }
    s = s.slice(m[0].length)
  }
  s = s.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/')
  if (!s) return { mime: '', b64: '', error: '' }
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(s)) return { mime: '', b64: '', error: 'This is not valid base64. Check for stray characters or a truncated paste.' }
  while (s.length % 4) s += '='
  if (!mime || !mime.startsWith('image/')) mime = MAGIC.find(([p]) => s.startsWith(p))?.[1] ?? ''
  if (!mime) return { mime: '', b64: '', error: 'Decoded, but this does not look like an image (unknown file signature).' }
  return { mime, b64: s, error: '' }
}

export type EncodeFormat = 'datauri' | 'bare' | 'css' | 'html'
export function formatEncoded(fmt: EncodeFormat, dataUri: string, alt: string): string {
  const bare = dataUri.slice(dataUri.indexOf(',') + 1)
  if (fmt === 'bare') return bare
  if (fmt === 'css') return `background-image: url('${dataUri}');`
  if (fmt === 'html') return `<img src="${dataUri}" alt="${alt.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}" />`
  return dataUri
}
