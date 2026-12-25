// Find invisible characters, bidi controls and mixed-script lookalike words. Pure; runs in browser and Node 24.

export const ZERO_WIDTH: Record<number, string> = {
  0x200b: 'ZERO WIDTH SPACE', 0x200c: 'ZERO WIDTH NON-JOINER', 0x200d: 'ZERO WIDTH JOINER', 0x2060: 'WORD JOINER', 0xfeff: 'ZERO WIDTH NO-BREAK SPACE (BOM)',
}

export const BIDI_CONTROLS: Record<number, string> = {
  0x202a: 'LEFT-TO-RIGHT EMBEDDING', 0x202b: 'RIGHT-TO-LEFT EMBEDDING', 0x202c: 'POP DIRECTIONAL FORMATTING',
  0x202d: 'LEFT-TO-RIGHT OVERRIDE', 0x202e: 'RIGHT-TO-LEFT OVERRIDE',
  0x2066: 'LEFT-TO-RIGHT ISOLATE', 0x2067: 'RIGHT-TO-LEFT ISOLATE', 0x2068: 'FIRST STRONG ISOLATE', 0x2069: 'POP DIRECTIONAL ISOLATE',
}

export interface Hit { index: number; cp: number; name: string }
export interface LookalikeWord { word: string; index: number; scripts: string[] }

export interface ScanResult {
  zeroWidth: Hit[]
  bidi: Hit[]
  lookalikes: LookalikeWord[]
  sanitized: string
}

const LATIN = /\p{Script=Latin}/u
const CYRILLIC = /\p{Script=Cyrillic}/u
const GREEK = /\p{Script=Greek}/u

/** Iterate code points with their UTF-16 index, so surrogate pairs are handled. */
function* codePoints(text: string): Generator<{ index: number; cp: number; ch: string }> {
  let i = 0
  for (const ch of text) {
    yield { index: i, cp: ch.codePointAt(0) ?? 0, ch }
    i += ch.length
  }
}

/** A word is flagged when Latin letters share it with Cyrillic or Greek letters, the usual spoofing pattern (for example Cyrillic "а" in "pаypal"). */
export function findLookalikes(text: string): LookalikeWord[] {
  const out: LookalikeWord[] = []
  for (const m of text.matchAll(/\p{L}+/gu)) {
    const word = m[0]
    const hasLatin = LATIN.test(word)
    const other = [CYRILLIC.test(word) && 'Cyrillic', GREEK.test(word) && 'Greek'].filter(Boolean) as string[]
    if (hasLatin && other.length > 0) out.push({ word, index: m.index ?? 0, scripts: ['Latin', ...other] })
  }
  return out
}

export function scanText(text: string): ScanResult {
  const zeroWidth: Hit[] = []
  const bidi: Hit[] = []
  let sanitized = ''
  for (const { index, cp, ch } of codePoints(text)) {
    if (ZERO_WIDTH[cp]) zeroWidth.push({ index, cp, name: ZERO_WIDTH[cp] })
    else if (BIDI_CONTROLS[cp]) bidi.push({ index, cp, name: BIDI_CONTROLS[cp] })
    else sanitized += ch
  }
  // ponytail: the sanitized copy also drops ZWJ, which can split emoji sequences. Keep ZWJ when an emoji case needs it.
  return { zeroWidth, bidi, lookalikes: findLookalikes(text), sanitized }
}

export function hexCp(cp: number): string {
  return `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`
}
