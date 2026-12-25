/** Email subject and HTML size checks. Heuristics, not a spam filter. */

// ponytail: visible subject length and Gmail clip size are approximate; verify before relying on them.
export const SUBJECT_VISIBLE = 40
export const GMAIL_CLIP_KB = 102

export const SPAM_EN = ['free', 'winner', 'guaranteed', 'act now', 'urgent', 'risk-free', 'cash bonus', 'limited time', '100%', '!!!', '$$$']
export const SPAM_ID = ['gratis', 'menang', 'pemenang', 'jaminan', 'buruan', 'segera klik', 'klik di sini', 'uang tunai', 'promo terbatas', 'bonus besar']

const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function spamHits(text: string): string[] {
  const s = text.toLowerCase()
  return [...SPAM_EN, ...SPAM_ID].filter((w) => {
    if (!/[a-z]/i.test(w)) return s.includes(w)
    return new RegExp(`(^|[^\\p{L}])${esc(w)}($|[^\\p{L}])`, 'iu').test(s)
  })
}

export function checkSubject(subject: string) {
  const chars = [...subject.trim()].length
  return { chars, visibleOk: chars <= SUBJECT_VISIBLE, hits: spamHits(subject) }
}

export function checkHtmlSize(html: string) {
  const bytes = new TextEncoder().encode(html).length
  const kb = bytes / 1024
  return { bytes, kb, clipped: kb > GMAIL_CLIP_KB, pct: (kb / GMAIL_CLIP_KB) * 100 }
}
