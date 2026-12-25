import type { DataFile } from '@/lib/data'

export interface SocialPreset {
  id: string
  label: string
  w: number
  h: number
  /** Guide inset as a fraction of width (x) and height (y) where text and logos should stay. Design guide, not a platform spec. */
  safe: { x: number; y: number }
}

/** Output sizes per platform. Draft: check each size on the platform's own help page before publishing. */
export const data: DataFile<{ presets: SocialPreset[] }> = {
  id: 'social/sizes',
  asOf: '2026-12-25',
  status: 'draft',
  sources: [
    { title: 'Instagram image sizes (Meta Help Center)', note: 'feed 1:1 and 4:5, story and Reels 9:16' },
    { title: 'Facebook image sizes (Meta Business Help Center)', note: 'link post 1200x630' },
    { title: 'X media sizes (X Help Center)', note: 'post image 16:9' },
    { title: 'LinkedIn image sizes (LinkedIn Help Center)', note: 'shared image 1200x627' },
    { title: 'YouTube thumbnail specifications (YouTube Help)', note: '1280x720, 16:9' },
    { title: 'WhatsApp Status media (WhatsApp Help Center)', note: 'full-screen 9:16' },
    { title: 'Open Graph image convention (ogp.me)', note: 'share card 1200x630 is the common size' },
  ],
  values: {
    presets: [
      { id: 'ig-post-square', label: 'Instagram post 1:1', w: 1080, h: 1080, safe: { x: 0.05, y: 0.05 } },
      { id: 'ig-post-portrait', label: 'Instagram post 4:5', w: 1080, h: 1350, safe: { x: 0.05, y: 0.05 } },
      { id: 'ig-story', label: 'Instagram story / Reels', w: 1080, h: 1920, safe: { x: 0.06, y: 0.14 } },
      { id: 'fb-post', label: 'Facebook post', w: 1200, h: 630, safe: { x: 0.05, y: 0.1 } },
      { id: 'x-post', label: 'X post', w: 1600, h: 900, safe: { x: 0.05, y: 0.05 } },
      { id: 'linkedin-post', label: 'LinkedIn post', w: 1200, h: 627, safe: { x: 0.05, y: 0.05 } },
      { id: 'yt-thumb', label: 'YouTube thumbnail', w: 1280, h: 720, safe: { x: 0.05, y: 0.1 } },
      { id: 'wa-status', label: 'WhatsApp status', w: 1080, h: 1920, safe: { x: 0.06, y: 0.14 } },
      { id: 'og-card', label: 'Link share card (OG)', w: 1200, h: 630, safe: { x: 0.05, y: 0.1 } },
    ],
  },
}
