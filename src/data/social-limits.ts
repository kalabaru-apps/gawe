import type { DataFile } from '@/lib/data'

/**
 * Character limits for social posts and Google Responsive Search Ads.
 * Draft: nobody has checked these against the live help pages yet. Entries with verify: true are
 * recalled from memory or approximate (preview cut-offs change with app updates) and must be checked.
 */
export interface PlatformLimit {
  label: string
  /** Hard maximum characters for the post or caption */
  maxChars: number
  /** Maximum hashtags, when the platform states one */
  hashtagMax?: number
  /** Characters visible before "more" in a typical feed, approximate */
  previewCut?: number
  verify: boolean
  note: string
}

export const data: DataFile<{
  platforms: Record<'x' | 'instagram' | 'linkedin' | 'tiktok' | 'facebook' | 'wa_status', PlatformLimit>
  googleSearchAds: {
    headlineMax: number
    descriptionMax: number
    headlinesMin: number
    headlinesMax: number
    descriptionsMin: number
    descriptionsMax: number
    verify: boolean
  }
}> = {
  id: 'marketing/social-limits',
  asOf: '2026-12-25',
  status: 'draft',
  sources: [
    { title: 'X Help Center: post character limits', note: 'standard account 280; longer posts need a paid plan, not modelled' },
    { title: 'Instagram Help Center: captions and hashtags', note: 'caption 2,200 characters; hashtag cap and feed cut-off to verify' },
    { title: 'LinkedIn Help: posts', note: 'post text 3,000 characters; "see more" cut-off to verify' },
    { title: 'TikTok Newsroom and creator help: video description', note: 'description 2,200 characters; to verify' },
    { title: 'Meta Business Help: Facebook post length', note: '63,206 characters; feed cut-off to verify' },
    { title: 'WhatsApp Status help', note: 'text status 700 characters; to verify' },
    { title: 'Google Ads Help: About responsive search ads', note: 'headline 30, description 90, 3 to 15 headlines, 2 to 4 descriptions; to verify' },
  ],
  values: {
    platforms: {
      x: { label: 'X', maxChars: 280, verify: false, note: 'Standard account limit.' },
      instagram: { label: 'Instagram', maxChars: 2200, hashtagMax: 30, previewCut: 125, verify: true, note: 'Feed cut-off approximate.' },
      linkedin: { label: 'LinkedIn', maxChars: 3000, previewCut: 210, verify: true, note: 'See-more cut-off differs by device.' },
      tiktok: { label: 'TikTok', maxChars: 2200, verify: true, note: 'Description limit; no hashtag cap stated here.' },
      facebook: { label: 'Facebook', maxChars: 63206, previewCut: 477, verify: true, note: 'Feed cut-off approximate.' },
      wa_status: { label: 'WhatsApp Status (text)', maxChars: 700, verify: true, note: 'Text status only; media captions differ.' },
    },
    googleSearchAds: {
      headlineMax: 30,
      descriptionMax: 90,
      headlinesMin: 3,
      headlinesMax: 15,
      descriptionsMin: 2,
      descriptionsMax: 4,
      verify: true,
    },
  },
}
