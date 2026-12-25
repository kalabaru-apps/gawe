// Typing trainer maths and practice text. Pure, no DOM.

export type CharState = 'correct' | 'wrong' | 'current' | 'pending'

export function compare(target: string, typed: string): { states: CharState[]; correct: number; wrong: number } {
  const states: CharState[] = []
  let correct = 0, wrong = 0
  for (let i = 0; i < target.length; i++) {
    if (i < typed.length) {
      if (typed[i] === target[i]) { states.push('correct'); correct++ } else { states.push('wrong'); wrong++ }
    } else states.push(i === typed.length ? 'current' : 'pending')
  }
  return { states, correct, wrong }
}

/** Words per minute with the standard 5-character word. */
export const wpm = (chars: number, ms: number): number => (ms > 0 ? chars / 5 / (ms / 60000) : 0)
/** Percent of key presses that were right; 100 when nothing typed. */
export const accuracy = (right: number, total: number): number => (total > 0 ? (right / total) * 100 : 100)

export interface KeyStat { hits: number; misses: number }
export interface Stats { typed: string; presses: number; errors: number; keys: Record<string, KeyStat> }
export const initStats = (): Stats => ({ typed: '', presses: 0, errors: 0, keys: {} })
export const keyLabel = (ch: string): string => (ch === ' ' ? 'space' : ch.toLowerCase())

/**
 * Apply the new textarea value. Only appends (counted per key press, keyed by the
 * character that was expected) and, when allowed, deletions from the end are accepted.
 * Anything else (paste in the middle, cursor edits) is ignored.
 */
export function applyInput(s: Stats, target: string, value: string, allowBackspace: boolean): Stats {
  const v = value.slice(0, target.length)
  if (v === s.typed) return s
  if (v.length > s.typed.length && v.startsWith(s.typed)) {
    const keys = { ...s.keys }
    let errors = s.errors
    for (let p = s.typed.length; p < v.length; p++) {
      const k = keyLabel(target[p])
      const cur = keys[k] ?? { hits: 0, misses: 0 }
      if (v[p] === target[p]) keys[k] = { ...cur, hits: cur.hits + 1 }
      else { keys[k] = { ...cur, misses: cur.misses + 1 }; errors++ }
    }
    return { typed: v, presses: s.presses + (v.length - s.typed.length), errors, keys }
  }
  if (v.length < s.typed.length && s.typed.startsWith(v) && allowBackspace) return { ...s, typed: v }
  return s
}

export function problemKeys(s: Stats, limit = 8): { key: string; hits: number; misses: number; rate: number }[] {
  return Object.entries(s.keys)
    .filter(([, k]) => k.misses > 0)
    .map(([key, k]) => ({ key, hits: k.hits, misses: k.misses, rate: k.misses / (k.hits + k.misses) }))
    .sort((a, b) => b.misses - a.misses || b.rate - a.rate || a.key.localeCompare(b.key))
    .slice(0, limit)
}

export interface Summary { wpm: number; gross: number; accuracy: number; seconds: number; chars: number; errors: number }
export function summarize(target: string, typed: string, s: Stats, ms: number): Summary {
  const { correct } = compare(target, typed)
  return { wpm: wpm(correct, ms), gross: wpm(typed.length, ms), accuracy: accuracy(s.presses - s.errors, s.presses), seconds: ms / 1000, chars: typed.length, errors: s.errors }
}

export const normalizeText = (t: string): string => t.replace(/\s+/g, ' ').trim()
/** Repeat text until at least minLen characters (for timed modes). */
export function fillTarget(text: string, minLen: number): string {
  const t = normalizeText(text)
  if (!t) return ''
  let out = t
  while (out.length < minLen) out += ' ' + t
  return out
}

// All sentences below are original.
export interface PracticeSet { id: string; lang: 'en' | 'id'; en: string; idn: string; text: string }
export const PRACTICE_SETS: PracticeSet[] = [
  { id: 'en-home', lang: 'en', en: 'English: home row', idn: 'Inggris: baris tengah',
    text: 'ask a lad; dad had a flask; sad lads fall; all glass shall flash; a salad as a gala; jak slags dash; has half a hall; flags glad all fall' },
  { id: 'en-words', lang: 'en', en: 'English: common words', idn: 'Inggris: kata umum',
    text: 'the and for with this that from have they will about would there their what which when make time people work first after other water year place right small large point house world still every again before' },
  { id: 'en-para', lang: 'en', en: 'English: short paragraph', idn: 'Inggris: paragraf pendek',
    text: 'On quiet mornings the market opens before the sun is fully up. Vendors stack fruit in neat rows, and the smell of fresh bread drifts down the lane. By noon the street is loud, bright and full of people.' },
  { id: 'id-words', lang: 'id', en: 'Indonesian: common words', idn: 'Indonesia: kata umum',
    text: 'yang dan untuk dengan dari ini itu pada dalam akan sudah tidak bisa saya kami mereka kerja waktu rumah jalan orang tahun hari besar kecil baru lama banyak setiap kembali sekolah makan minum' },
  { id: 'id-para', lang: 'id', en: 'Indonesian: short paragraph', idn: 'Indonesia: paragraf pendek',
    text: 'Setiap pagi, warung di ujung gang sudah ramai. Ibu penjual menyiapkan nasi hangat dan teh manis untuk para pekerja. Sebelum matahari tinggi, jalanan mulai penuh dan hari yang panjang pun dimulai.' },
]
