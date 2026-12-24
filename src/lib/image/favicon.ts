/** Pure favicon-pack logic: ICO container, web manifest, HTML snippet. DOM-free. */

export interface IcoImage { size: number; data: Uint8Array }

/** ICO with embedded PNG images (Vista+ format). Sizes of 256 are written as 0 per spec. */
export function buildIco(images: IcoImage[]): Uint8Array {
  const n = images.length
  const head = 6 + 16 * n
  const out = new Uint8Array(head + images.reduce((s, i) => s + i.data.length, 0))
  const dv = new DataView(out.buffer)
  dv.setUint16(0, 0, true)
  dv.setUint16(2, 1, true)
  dv.setUint16(4, n, true)
  let off = head
  images.forEach((im, i) => {
    const p = 6 + 16 * i
    out[p] = im.size >= 256 ? 0 : im.size
    out[p + 1] = im.size >= 256 ? 0 : im.size
    dv.setUint16(p + 4, 1, true)
    dv.setUint16(p + 6, 32, true)
    dv.setUint32(p + 8, im.data.length, true)
    dv.setUint32(p + 12, off, true)
    out.set(im.data, off)
    off += im.data.length
  })
  return out
}

export interface PackMeta { name: string; shortName: string; themeColor: string; backgroundColor: string }

export function buildManifest(m: PackMeta): string {
  return JSON.stringify({
    name: m.name,
    short_name: m.shortName,
    icons: [
      { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
      { src: '/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    theme_color: m.themeColor,
    background_color: m.backgroundColor,
    display: 'standalone',
  }, null, 2) + '\n'
}

export function buildSnippet(themeColor: string): string {
  return [
    '<link rel="icon" href="/favicon.ico" sizes="48x48">',
    '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">',
    '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">',
    '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">',
    '<link rel="manifest" href="/site.webmanifest">',
    `<meta name="theme-color" content="${themeColor}">`,
    '',
  ].join('\n')
}

/** Content box (fraction of canvas side) for an icon. Maskable keeps content inside the 80% safe circle. */
export function contentBox(paddingPct: number, maskable: boolean): number {
  const p = Math.min(40, Math.max(0, paddingPct)) / 100
  const base = 1 - 2 * p
  return maskable ? base * 0.62 : base
}

export const isHex = (s: string) => /^#[0-9a-f]{6}$/i.test(s)
