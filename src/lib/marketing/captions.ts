/** Caption counting per platform. Counts code points, not UTF-16 units, so emoji count as one. */
import { data } from '../../data/social-limits.ts'

export type PlatformKey = keyof typeof data.values.platforms
export const PLATFORM_KEYS = Object.keys(data.values.platforms) as PlatformKey[]

export function countChars(text: string): number {
  return [...text].length
}

export function hashtags(text: string): string[] {
  return text.match(/#[\p{L}\p{N}_]+/gu) ?? []
}

export function analyzeCaption(text: string, platform: PlatformKey) {
  // ponytail: X counts URLs as 23 characters and some CJK as 2; this counts code points. Add a weighted counter when a user reports a mismatch.
  const p = data.values.platforms[platform]
  const chars = countChars(text)
  const tags = hashtags(text).length
  const cut = p.previewCut ?? null
  return {
    label: p.label,
    chars,
    limit: p.maxChars,
    left: p.maxChars - chars,
    over: chars > p.maxChars,
    tags,
    tagLimit: p.hashtagMax ?? null,
    tagOver: p.hashtagMax != null && tags > p.hashtagMax,
    cut,
    truncated: cut != null && chars > cut,
    visible: cut == null ? text : [...text].slice(0, cut).join(''),
    verify: p.verify,
    note: p.note,
  }
}
