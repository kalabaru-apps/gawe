/** Headline and description checks for search results. Widths are measured by the caller (canvas). */

// ponytail: approximate Google desktop title width (px) and description length; Google changes these. Verify before relying on them.
export const TITLE_PX = 600
export const DESC_MAX = 160

const POWER_EN = ['free', 'new', 'proven', 'guaranteed', 'now', 'easy', 'best', 'save', 'top', 'simple', 'ultimate', 'you']
const POWER_ID = ['gratis', 'baru', 'terbukti', 'terpercaya', 'mudah', 'hemat', 'sekarang', 'terbaik', 'murah', 'cara', 'panduan', 'bonus']

export interface SerpCheck {
  titleChars: number
  titlePx: number
  titleOk: boolean
  titlePxLeft: number
  descChars: number
  descOk: boolean
  powerWords: string[]
}

export function analyzeSerp(title: string, description: string, titlePx: number): SerpCheck {
  const t = title.trim()
  const d = description.trim()
  const hay = `${t} ${d}`
  const powerWords = [...POWER_EN, ...POWER_ID].filter((w) => new RegExp(`(^|[^\\p{L}])${w}($|[^\\p{L}])`, 'iu').test(hay))
  const descChars = [...d].length
  return {
    titleChars: [...t].length,
    titlePx: Math.round(titlePx),
    titleOk: titlePx <= TITLE_PX,
    titlePxLeft: Math.round(TITLE_PX - titlePx),
    descChars,
    descOk: descChars > 0 && descChars <= DESC_MAX,
    powerWords,
  }
}
