/** Responsive search ad limits. Limits come from src/data/social-limits.ts (draft). */
import { data } from '../../data/social-limits.ts'

const G = data.values.googleSearchAds

export function checkText(text: string, max: number) {
  const t = text.trim()
  const chars = [...t].length
  return { text: t, chars, max, over: chars > max, left: max - chars }
}

/** Ordered picks: k slots from n items, no repeats. */
export function ordered(n: number, k: number): number {
  if (n < k) return 0
  let r = 1
  for (let i = 0; i < k; i++) r *= n - i
  return r
}

/** Slot orderings: up to 3 headline slots and 2 description slots. Rough count, not what Google will show. */
export function analyzeAd(headlines: string[], descriptions: string[]) {
  const hs = headlines.map((h) => h.trim()).filter(Boolean)
  const ds = descriptions.map((d) => d.trim()).filter(Boolean)
  return {
    headlines: hs.map((h) => checkText(h, G.headlineMax)),
    descriptions: ds.map((d) => checkText(d, G.descriptionMax)),
    hCount: hs.length,
    dCount: ds.length,
    hCountOk: hs.length >= G.headlinesMin && hs.length <= G.headlinesMax,
    dCountOk: ds.length >= G.descriptionsMin && ds.length <= G.descriptionsMax,
    orderings: ordered(hs.length, Math.min(3, hs.length)) * ordered(ds.length, Math.min(2, ds.length)),
    limits: G,
  }
}
