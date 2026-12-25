/**
 * Password strength: entropy from character classes, a short common-password list, pattern checks,
 * and a crack-time estimate. Pure, no DOM. The password never leaves the function.
 * ponytail: entropy is length x log2(pool) with pattern caps, not zxcvbn. Add zxcvbn when the estimate must match real attackers.
 */

// Short list (about 200) of widely known common passwords. Not complete: a miss does not mean strong.
const COMMON_LIST = `
123456 password 12345678 qwerty 123456789 12345 1234 111111 1234567 dragon 123123 baseball abc123
football monkey letmein 696969 shadow master 666666 qwertyuiop 123321 mustang 1234567890 michael
654321 superman 1qaz2wsx 7777777 121212 000000 qazwsx 123qwe killer trustno1 jordan jennifer
zxcvbnm asdfgh hunter buster soccer harley batman andrew tigger sunshine iloveyou 2000 charlie
robert thomas hockey ranger daniel starwars 112233 george computer michelle jessica pepper 1111
zxcvbn 555555 11111111 131313 freedom 777777 pass maggie 159753 aaaaaa ginger princess joshua
cheese amanda summer love ashley 6969 nicole chelsea biteme matthew access yankees 987654321
dallas austin thunder taylor matrix mobilemail mom monkey1 password1 password123 qwerty123
admin admin123 welcome login guest root toor test pass123 letmein1 secret changeme default
1q2w3e4r 1q2w3e p@ssw0rd p@ssword passw0rd abc12345 123abc qwe123 asdasd asd123 zaq12wsx
1234abcd indonesia jakarta bandung surabaya rahasia kucing sayang bismillah password12
football1 baseball1 dragon1 superman1 batman1 welcome1 rahasia123 sayangku cintaku 12345a
1a2b3c 000000000 11223344 qwertz 1q2w3e4r5t iloveu love123 abcdef abcd1234 qwerty1 summer1
asdf1234 snoopy blink182 mercedes porsche ferrari 1313 password!1 hello hello123 whatever
computer1 internet dolphin orange banana cookie ninja samsung google facebook myspace
`
export const COMMON = new Set(COMMON_LIST.trim().split(/\s+/))

const KEYBOARD_ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm']

/** English and Indonesian text for the same message. */
export interface Bi { en: string; id: string }

export interface Report {
  score: 0 | 1 | 2 | 3 | 4
  label: string
  rawBits: number
  effBits: number
  poolSize: number
  length: number
  flags: string[]
  crack: Bi
  suggestions: Bi[]
}

export function poolSize(pw: string): number {
  let pool = 0
  if (/[a-z]/.test(pw)) pool += 26
  if (/[A-Z]/.test(pw)) pool += 26
  if (/[0-9]/.test(pw)) pool += 10
  if (/[\x20-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e]/.test(pw)) pool += 33
  if (/[^\x20-\x7e]/.test(pw)) pool += 100
  return pool
}

export function hasRepeats(pw: string): boolean {
  return /(.)\1{2,}/.test(pw)
}

/** Three or more characters in a row that count up or down, or a run of 4 on a keyboard row. */
export function hasSequence(pw: string): boolean {
  const s = pw.toLowerCase()
  for (let i = 0; i + 4 <= s.length; i++) {
    const w = s.slice(i, i + 4)
    if (KEYBOARD_ROWS.some((r) => r.includes(w) || r.split('').reverse().join('').includes(w))) return true
    const codes = [...w].map((c) => c.charCodeAt(0))
    const up = codes.every((c, j) => j === 0 || c === codes[j - 1] + 1)
    const down = codes.every((c, j) => j === 0 || c === codes[j - 1] - 1)
    if (up || down) return true
  }
  return false
}

const SECOND = 1
const MINUTE = 60
const HOUR = 3600
const DAY = 86400
const YEAR = 365.25 * DAY
export const GUESSES_PER_SECOND = 1e10 // offline attack on a fast hash, a stated assumption

/** Average time to find the password at 10 billion guesses per second. */
export function crackText(effBits: number): Bi {
  const seconds = 2 ** effBits / 2 / GUESSES_PER_SECOND
  if (!Number.isFinite(seconds)) return { en: 'far beyond practical limits', id: 'jauh di luar batas praktis' }
  if (seconds < 1) return { en: 'under a second', id: 'kurang dari satu detik' }
  if (seconds >= YEAR && seconds / YEAR >= 1_000_000) return { en: 'over a million years', id: 'lebih dari satu juta tahun' }
  const units: Array<[number, string, string]> = [[YEAR, 'year', 'tahun'], [DAY, 'day', 'hari'], [HOUR, 'hour', 'jam'], [MINUTE, 'minute', 'menit'], [SECOND, 'second', 'detik']]
  for (const [size, name, id] of units) {
    if (seconds >= size) {
      const n = Math.round(seconds / size)
      return { en: `about ${n} ${name}${n === 1 ? '' : 's'}`, id: `sekitar ${n} ${id}` }
    }
  }
  return { en: 'under a second', id: 'kurang dari satu detik' }
}

const LABELS = ['Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'] as const

export function analyze(pw: string): Report {
  const length = [...pw].length
  if (length === 0) {
    return { score: 0, label: LABELS[0], rawBits: 0, effBits: 0, poolSize: 0, length: 0, flags: [], crack: { en: 'instant', id: 'seketika' }, suggestions: [{ en: 'Type a password to start.', id: 'Ketik kata sandi untuk memulai.' }] }
  }
  const pool = poolSize(pw)
  const rawBits = length * Math.log2(pool)
  const flags: string[] = []
  let effBits = rawBits

  const common = COMMON.has(pw.toLowerCase())
  if (common) {
    flags.push('common')
    effBits = Math.min(effBits, Math.log2(COMMON.size))
  }
  if (hasRepeats(pw)) {
    flags.push('repeats')
    effBits = Math.min(effBits, rawBits / 2)
  }
  if (hasSequence(pw)) {
    flags.push('sequence')
    effBits = Math.min(effBits, rawBits / 2)
  }

  let score: Report['score'] = effBits < 28 ? 0 : effBits < 36 ? 1 : effBits < 60 ? 2 : effBits < 80 ? 3 : 4
  if (common) score = 0

  const suggestions: Bi[] = []
  if (common) suggestions.push({ en: 'Avoid well-known passwords. Use a random or long passphrase instead.', id: 'Hindari sandi yang sudah terkenal. Pakai frasa sandi acak yang panjang.' })
  if (hasRepeats(pw)) suggestions.push({ en: 'Avoid runs of the same character.', id: 'Hindari karakter yang sama berulang.' })
  if (hasSequence(pw)) suggestions.push({ en: 'Avoid counting or keyboard-row sequences like 1234 or qwer.', id: 'Hindari urutan angka atau baris keyboard seperti 1234 atau qwer.' })
  if (length < 12) suggestions.push({ en: 'Use 12 characters or more. Length matters most.', id: 'Pakai 12 karakter atau lebih. Panjang paling penting.' })
  if (!/[A-Z]/.test(pw) || !/[a-z]/.test(pw)) suggestions.push({ en: 'Mix upper and lower case.', id: 'Campur huruf besar dan kecil.' })
  if (!/[0-9]/.test(pw)) suggestions.push({ en: 'Add digits.', id: 'Tambahkan angka.' })
  if (!/[^A-Za-z0-9]/.test(pw)) suggestions.push({ en: 'Add symbols, or better, use 4 or more random words.', id: 'Tambahkan simbol, atau lebih baik pakai 4 kata acak atau lebih.' })
  if (suggestions.length === 0) suggestions.push({ en: 'Good. Keep it unique for each account and store it in a password manager.', id: 'Bagus. Buat unik untuk tiap akun dan simpan di pengelola sandi.' })

  return {
    score,
    label: LABELS[score],
    rawBits,
    effBits,
    poolSize: pool,
    length,
    flags,
    crack: crackText(effBits),
    suggestions,
  }
}
