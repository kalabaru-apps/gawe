import type { DataFile } from '@/lib/data'

export interface SocialPreset {
  id: string
  label: string
  w: number
  h: number
  /**
   * Guide inset as a fraction of width (x) and height (y) where text and logos should stay. Design guide, not a platform spec.
   * y is the top inset; bottom overrides the bottom inset when a platform gives a different one.
   */
  safe: { x: number; y: number; bottom?: number }
}

/**
 * Output sizes per platform. Draft: check each size on the platform's own help page before publishing.
 * Confirmed 2026-12-25: Reels 9:16 with 14% top, 35% bottom, 6% sides (Meta Ads Guide, see source list);
 * LinkedIn 1200x627 (LinkedIn Help); YouTube thumbnail 16:9 (YouTube Help); WhatsApp Status 9:16 not fetched.
 * Not confirmed, kept as estimates: all other pixel sizes and every safe inset except ig-story.
 */
export const data: DataFile<{ presets: SocialPreset[] }> = {
  id: 'social/sizes',
  asOf: '2026-12-25',
  status: 'draft',
  sources: [
    { title: 'Instagram Reels image ad guide (Meta Ads Guide)', url: 'https://www.facebook.com/business/ads-guide/update/image/instagram-reels', note: '1440x2560 9:16; keep 14% top, 35% bottom, 6% sides clear. Stories video guide says 20% bottom: check per placement' },
    { title: 'Instagram image sizes (Meta Help Center)', note: 'feed 1:1 and 4:5, story and Reels 9:16. Help page not reachable, feed sizes are estimates' },
    { title: 'Facebook image sizes (Meta Business Help Center)', note: 'link post 1200x630. Estimate, not fetched' },
    { title: 'X media sizes (X Help Center)', url: 'https://help.x.com/en/business-and-advertising/creative-ad-specifications', note: 'X gives 1920x1080 for 16:9 ads and no single post size. 1600x900 is an estimate' },
    { title: 'LinkedIn image sizes (LinkedIn Help Center)', url: 'https://www.linkedin.com/help/linkedin/answer/a521928/making-your-website-shareable-on-linkedin?lang=en', note: 'shared link image minimum 1200x627, ratio 1.91:1 (confirmed)' },
    { title: 'YouTube thumbnail specifications (YouTube Help)', url: 'https://support.google.com/youtube/answer/72431', note: '16:9 and JPG or PNG confirmed. 1280x720 is the common size, not restated on that page' },
    { title: 'WhatsApp Status media (WhatsApp Help Center)', note: 'full-screen 9:16 per search snippet of faq.whatsapp.com, not confirmed on the page. 1080x1920 is an estimate' },
    { title: 'Open Graph image convention (ogp.me)', note: 'share card 1200x630 is the common size. Estimate, not fetched' },
  ],
  values: {
    presets: [
      { id: 'ig-post-square', label: 'Instagram post 1:1', w: 1080, h: 1080, safe: { x: 0.05, y: 0.05 } },
      { id: 'ig-post-portrait', label: 'Instagram post 4:5', w: 1080, h: 1350, safe: { x: 0.05, y: 0.05 } },
      { id: 'ig-story', label: 'Instagram story / Reels', w: 1080, h: 1920, safe: { x: 0.06, y: 0.14, bottom: 0.35 } },
      { id: 'fb-post', label: 'Facebook post', w: 1200, h: 630, safe: { x: 0.05, y: 0.1 } },
      { id: 'x-post', label: 'X post', w: 1600, h: 900, safe: { x: 0.05, y: 0.05 } },
      { id: 'linkedin-post', label: 'LinkedIn post', w: 1200, h: 627, safe: { x: 0.05, y: 0.05 } },
      { id: 'yt-thumb', label: 'YouTube thumbnail', w: 1280, h: 720, safe: { x: 0.05, y: 0.1 } },
      { id: 'wa-status', label: 'WhatsApp status', w: 1080, h: 1920, safe: { x: 0.06, y: 0.14 } },
      { id: 'og-card', label: 'Link share card (OG)', w: 1200, h: 630, safe: { x: 0.05, y: 0.1 } },
    ],
  },
}
