// ponytail: offline heuristic, +-15% band; add a real tokenizer (per model) when exact counts matter.
export interface TokenEstimate { mid: number; low: number; high: number; chars: number; words: number; lines: number }

const CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uf900-\ufaff]/
const PUNCT = /[!-/:-@[-`{-~]/

/** Weighted token count: Latin letters/spaces 1 per 4 chars, digits 1 per 3, punctuation 0.4, CJK 1 each, other scripts 1 per 2, emoji 2. */
export function estimateTokens(text: string): TokenEstimate {
  let t = 0
  for (const ch of text) {
    const cp = ch.codePointAt(0) as number
    if (ch === '\n' || ch === '\r') t += 0.25
    else if (cp > 0xffff) t += 2
    else if (CJK.test(ch)) t += 1
    else if (cp > 0x024f && !/[\u2000-\u206f]/.test(ch)) t += 0.5
    else if (/[0-9]/.test(ch)) t += 1 / 3
    else if (PUNCT.test(ch)) t += 0.4
    else t += 0.25
  }
  const mid = Math.ceil(t)
  const trimmed = text.trim()
  return {
    mid, low: Math.floor(t * 0.85), high: Math.ceil(t * 1.15),
    chars: Array.from(text).length,
    words: trimmed ? trimmed.split(/\s+/).length : 0,
    lines: text === '' ? 0 : text.split(/\r?\n/).length,
  }
}

/** Fraction of the context window used (0..n, can exceed 1). 0 when window is unknown. */
export function contextUse(tokens: number, windowSize: number): number {
  return windowSize > 0 ? tokens / windowSize : 0
}

export interface CostIn { inTokens: number; outTokens: number; priceIn: number; priceOut: number; requests: number }
/** Prices are per million tokens, in one currency. Returns total in that currency. */
export function cost(c: CostIn) {
  const input = (c.inTokens * c.priceIn) / 1e6 * c.requests
  const output = (c.outTokens * c.priceOut) / 1e6 * c.requests
  return { input, output, total: input + output }
}
