// Export size table and Xcode Contents.json for the multi-platform asset exporter. Pure, no DOM.

export interface AssetTarget { path: string; size: number }

/** Android launcher sizes in px for a 48 dp icon: mdpi 1x through xxxhdpi 4x. */
export const ANDROID_DENSITIES: { name: string; size: number }[] = [
  { name: 'mdpi', size: 48 },
  { name: 'hdpi', size: 72 },
  { name: 'xhdpi', size: 96 },
  { name: 'xxhdpi', size: 144 },
  { name: 'xxxhdpi', size: 192 },
]

/** Web icon sizes: favicon, Apple touch icon, PWA manifest icons. */
export const WEB_SIZES: { path: string; size: number }[] = [
  { path: 'web/favicon-16.png', size: 16 },
  { path: 'web/favicon-32.png', size: 32 },
  { path: 'web/apple-touch-icon-180.png', size: 180 },
  { path: 'web/icon-192.png', size: 192 },
  { path: 'web/icon-512.png', size: 512 },
]

export interface ExportOpts {
  /** iOS logical size in points; @1x, @2x, @3x give 1, 2, 3 times this */
  iosPt: number
  ios: boolean
  android: boolean
  web: boolean
}

/** Every PNG to write, with the zip path it goes to. */
export function assetPlan(opts: ExportOpts): AssetTarget[] {
  const out: AssetTarget[] = []
  if (opts.ios) {
    const name = iosSetName(opts.iosPt)
    for (const s of [1, 2, 3]) out.push({ path: `ios/${name}.imageset/${name}@${s}x.png`, size: Math.round(opts.iosPt * s) })
  }
  if (opts.android) {
    for (const d of ANDROID_DENSITIES) out.push({ path: `android/drawable-${d.name}/ic_launcher.png`, size: d.size })
  }
  if (opts.web) out.push(...WEB_SIZES.map((w) => ({ ...w })))
  return out
}

export function iosSetName(pt: number): string {
  return `icon-${pt}pt`
}

/** Xcode imageset Contents.json for the three scales of one icon. */
export function iosContentsJson(pt: number): string {
  const name = iosSetName(pt)
  const images = [1, 2, 3].map((s) => ({ idiom: 'universal', filename: `${name}@${s}x.png`, scale: `${s}x` }))
  return JSON.stringify({ images, info: { version: 1, author: 'xcode' } }, null, 2) + '\n'
}

/** Paths the zip will contain, Contents.json included when iOS is selected. */
export function zipPaths(opts: ExportOpts): string[] {
  const paths = assetPlan(opts).map((t) => t.path)
  if (opts.ios) paths.push(`ios/${iosSetName(opts.iosPt)}.imageset/Contents.json`)
  return paths
}
