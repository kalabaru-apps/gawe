/** Stopword lists for English and Indonesian. Short on purpose: common function words only. */

export const STOP_EN: ReadonlySet<string> = new Set(
  ('a about above after again against all am an and any are aren\'t as at be because been before being below between both but by ' +
    'can could did do does doing down during each few for from further had has have having he her here hers herself him himself his how ' +
    'i if in into is it its itself just me more most my myself no nor not of off on once only or other our ours ourselves out over own ' +
    'same she should so some such than that the their theirs them themselves then there these they this those through to too under until up ' +
    'very was we were what when where which while who whom why will with would you your yours yourself yourselves ' +
    'also been being may might must shall us etc').split(/\s+/),
)

export const STOP_ID: ReadonlySet<string> = new Set(
  ('yang dan di ke dari dalam untuk pada dengan atau ini itu juga adalah akan sudah telah belum tidak bukan ada oleh karena sebagai ' +
    'saya aku kamu anda dia ia kami kita mereka kalian nya lebih sangat sekali agar supaya jika bila kalau maka namun tetapi tapi ' +
    'sebuah suatu para setiap semua seperti antara hingga sampai setelah sebelum ketika saat selama sambil lagi masih pernah dapat bisa ' +
    'harus hanya saja pun lah kah dong sih deh yaitu yakni yg dg utk dlm pd tdk sdh blm dpt').split(/\s+/),
)

export type StopLang = 'none' | 'en' | 'id' | 'both'

export function isStop(word: string, lang: StopLang): boolean {
  if (lang === 'none') return false
  if (lang === 'en') return STOP_EN.has(word)
  if (lang === 'id') return STOP_ID.has(word)
  return STOP_EN.has(word) || STOP_ID.has(word)
}
