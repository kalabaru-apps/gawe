// Grade-1 (uncontracted) Unicode braille. Dot n sets bit n-1 on U+2800.

const LETTER_DOTS: Record<string, string> = {
  a: '1', b: '12', c: '14', d: '145', e: '15', f: '124', g: '1245', h: '125',
  i: '24', j: '245', k: '13', l: '123', m: '134', n: '1345', o: '135', p: '1234',
  q: '12345', r: '1235', s: '234', t: '2345', u: '136', v: '1236', w: '2456',
  x: '1346', y: '13456', z: '1356',
}

const DIGIT_TO_LETTER: Record<string, string> = {
  '1': 'a', '2': 'b', '3': 'c', '4': 'd', '5': 'e', '6': 'f', '7': 'g', '8': 'h', '9': 'i', '0': 'j',
}

const PUNCT_DOTS: Record<string, string> = {
  '.': '256', ',': '2', ';': '23', '?': '26', '!': '235', "'": '3', '-': '36', ' ': '',
}

const NUMBER_SIGN = '\u283C' // dots 3456, prefixes digits

export function dotsToChar(dots: string): string {
  let bits = 0
  for (const d of dots) bits |= 1 << (Number(d) - 1)
  return String.fromCodePoint(0x2800 + bits)
}

const BRAILLE_TO_TEXT = new Map<string, string>()
for (const [ch, dots] of Object.entries(LETTER_DOTS)) BRAILLE_TO_TEXT.set(dotsToChar(dots), ch)
for (const [ch, dots] of Object.entries(PUNCT_DOTS)) {
  if (ch !== ' ') BRAILLE_TO_TEXT.set(dotsToChar(dots), ch)
}
BRAILLE_TO_TEXT.set(' ', ' ')
// Unicode braille blank (U+2800) is a space in practice.
BRAILLE_TO_TEXT.set('\u2800', ' ')
const DIGIT_BY_LETTER = Object.fromEntries(Object.entries(DIGIT_TO_LETTER).map(([d, l]) => [l, d]))

/** Text to Unicode braille. Unknown characters are dropped. */
export function textToBraille(text: string): string {
  let out = ''
  let inNumber = false
  for (const raw of text) {
    const ch = raw.toLowerCase()
    if (/[0-9]/.test(ch)) {
      if (!inNumber) out += NUMBER_SIGN
      inNumber = true
      out += dotsToChar(LETTER_DOTS[DIGIT_TO_LETTER[ch]])
      continue
    }
    inNumber = false
    if (LETTER_DOTS[ch]) out += dotsToChar(LETTER_DOTS[ch])
    else if (ch in PUNCT_DOTS) out += dotsToChar(PUNCT_DOTS[ch])
  }
  return out
}

/** Unicode braille to text. Number sign switches the next letters to digits. Unknown chars ignored. */
export function brailleToText(braille: string): string {
  let out = ''
  let numeric = false
  for (const ch of braille) {
    if (ch === NUMBER_SIGN) { numeric = true; continue }
    const v = BRAILLE_TO_TEXT.get(ch)
    if (v === undefined) continue
    if (numeric && /[a-j]/.test(v)) {
      out += DIGIT_BY_LETTER[v]
    } else {
      out += v
      if (v !== ' ') numeric = false
    }
    if (v === ' ') numeric = false
  }
  return out
}

/** Dot set for a letter (e.g. "a" -> "1"), or undefined. */
export function letterDots(letter: string): string | undefined {
  return LETTER_DOTS[letter.toLowerCase()]
}

/** Letter for a dot set (e.g. "12" -> "b"), or undefined. */
export function dotsToLetter(dots: string): string | undefined {
  const sorted = [...new Set(dots)].sort().join('')
  return Object.entries(LETTER_DOTS).find(([, d]) => d === sorted)?.[0]
}

// ponytail: NATO phonetic lives here only as a plain lookup; reverse lookup is a ~5-line add if needed.
export const NATO: Record<string, string> = {
  a: 'alpha', b: 'bravo', c: 'charlie', d: 'delta', e: 'echo', f: 'foxtrot', g: 'golf', h: 'hotel',
  i: 'india', j: 'juliett', k: 'kilo', l: 'lima', m: 'mike', n: 'november', o: 'oscar', p: 'papa',
  q: 'quebec', r: 'romeo', s: 'sierra', t: 'tango', u: 'uniform', v: 'victor', w: 'whiskey',
  x: 'x-ray', y: 'yankee', z: 'zulu',
  '0': 'zero', '1': 'one', '2': 'two', '3': 'three', '4': 'four',
  '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine',
}

/** Text to NATO words; unknown chars skipped. */
export function toNato(text: string): string[] {
  const out: string[] = []
  for (const ch of text.toLowerCase()) if (NATO[ch]) out.push(NATO[ch])
  return out
}
