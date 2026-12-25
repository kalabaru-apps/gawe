// Copies the single-thread ffmpeg core into public/ffmpeg so the browser can fetch it from our own origin
// (opt-in download, then cached by the service worker). Runs before dev and build; the files are gitignored.
import { copyFileSync, mkdirSync, existsSync } from 'node:fs'

const src = new URL('../node_modules/@ffmpeg/core/dist/umd/', import.meta.url)
const dst = new URL('../public/ffmpeg/', import.meta.url)
mkdirSync(dst, { recursive: true })
for (const f of ['ffmpeg-core.js', 'ffmpeg-core.wasm']) {
  const from = new URL(f, src)
  if (!existsSync(from)) throw new Error(`Missing ${f}: run pnpm install first`)
  copyFileSync(from, new URL(f, dst))
}
console.log('ffmpeg core copied to public/ffmpeg')
