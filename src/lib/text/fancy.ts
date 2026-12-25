export interface FancyStyle { id: string; name: string; nameId: string; fn: (s: string) => string }

const cp = (n: number) => String.fromCodePoint(n)
const isUp = (c: string) => c >= 'A' && c <= 'Z'
const isLo = (c: string) => c >= 'a' && c <= 'z'
const isDg = (c: string) => c >= '0' && c <= '9'

/** Mathematical Alphanumeric block styles: base code points for A, a, 0 plus the holes filled by older code points. */
function math(upper: number, lower: number, digit: number | null, holes: Record<string, number> = {}) {
  return (s: string) => Array.from(s.normalize('NFD')).map((c) => {
    if (holes[c]) return cp(holes[c])
    if (isUp(c)) return cp(upper + c.charCodeAt(0) - 65)
    if (isLo(c)) return cp(lower + c.charCodeAt(0) - 97)
    if (isDg(c) && digit !== null) return cp(digit + c.charCodeAt(0) - 48)
    return c
  }).join('')
}

const mapTable = (from: string, to: string[]) => {
  const m = new Map<string, string>()
  Array.from(from).forEach((c, i) => m.set(c, to[i]))
  return (s: string) => Array.from(s).map((c) => m.get(c) ?? c).join('')
}
const mapStr = (from: string, to: string) => mapTable(from, Array.from(to))

const circled = (s: string) => Array.from(s).map((c) => isUp(c) ? cp(0x24b6 + c.charCodeAt(0) - 65) : isLo(c) ? cp(0x24d0 + c.charCodeAt(0) - 97) : c === '0' ? '\u24ea' : isDg(c) ? cp(0x2460 + c.charCodeAt(0) - 49) : c).join('')
const negCircled = (s: string) => Array.from(s.toUpperCase()).map((c) => isUp(c) ? cp(0x1f150 + c.charCodeAt(0) - 65) : c === '0' ? '\u24ff' : isDg(c) ? cp(0x2776 + c.charCodeAt(0) - 49) : c).join('')
const squared = (s: string) => Array.from(s.toUpperCase()).map((c) => isUp(c) ? cp(0x1f130 + c.charCodeAt(0) - 65) : c).join('')
const negSquared = (s: string) => Array.from(s.toUpperCase()).map((c) => isUp(c) ? cp(0x1f170 + c.charCodeAt(0) - 65) : c).join('')

const smallCaps = mapStr('abcdefghijklmnopqrstuvwxyz', 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀsᴛᴜᴠᴡxʏᴢ')
const SUP_LO = 'ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖqʳˢᵗᵘᵛʷˣʸᶻ'
const SUP_UP = 'ᴬᴮCᴰᴱFᴳᴴᴵᴶᴷᴸᴹᴺᴼᴾQᴿSᵀᵁⱽᵂXYZ'
const superscript = mapStr('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+-=()', SUP_LO + SUP_UP + '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾')
const subscript = mapStr('aehijklmnoprstuvx0123456789+-=()', 'ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎')
const fullwidth = (s: string) => Array.from(s).map((c) => {
  const n = c.codePointAt(0) as number
  return n === 32 ? '\u3000' : n > 32 && n < 127 ? cp(n + 0xfee0) : c
}).join('')

const FLIP = mapStr(
  'abcdefghijklmnopqrstuvwxyzACEFGJLMPTUVWY1234567890.,?!\'"()[]{}<>&_',
  'ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz∀ƆƎℲ⅁ſ⅂WԀ⊥∩ΛMʎƖᄅƐㄣϛ9ㄥ860˙\'¿¡,„)(][}{><⅋‾',
)
const upsideDown = (s: string) => Array.from(s).reverse().map((c) => FLIP(c)).join('')

const combine = (mark: string) => (s: string) => Array.from(s).map((c) => (c === '\n' || c === ' ' ? c : c + mark)).join('')

export const STYLES: FancyStyle[] = [
  { id: 'bold', name: 'Bold', nameId: 'Tebal', fn: math(0x1d400, 0x1d41a, 0x1d7ce) },
  { id: 'italic', name: 'Italic', nameId: 'Miring', fn: math(0x1d434, 0x1d44e, null, { h: 0x210e }) },
  { id: 'bold-italic', name: 'Bold italic', nameId: 'Tebal miring', fn: math(0x1d468, 0x1d482, null) },
  { id: 'script', name: 'Script', nameId: 'Skrip', fn: math(0x1d49c, 0x1d4b6, null, { B: 0x212c, E: 0x2130, F: 0x2131, H: 0x210b, I: 0x2110, L: 0x2112, M: 0x2133, R: 0x211b, e: 0x212f, g: 0x210a, o: 0x2134 }) },
  { id: 'bold-script', name: 'Bold script', nameId: 'Skrip tebal', fn: math(0x1d4d0, 0x1d4ea, null) },
  { id: 'fraktur', name: 'Fraktur', nameId: 'Fraktur', fn: math(0x1d504, 0x1d51e, null, { C: 0x212d, H: 0x210c, I: 0x2111, R: 0x211c, Z: 0x2128 }) },
  { id: 'bold-fraktur', name: 'Bold fraktur', nameId: 'Fraktur tebal', fn: math(0x1d56c, 0x1d586, null) },
  { id: 'double-struck', name: 'Double-struck', nameId: 'Garis ganda', fn: math(0x1d538, 0x1d552, 0x1d7d8, { C: 0x2102, H: 0x210d, N: 0x2115, P: 0x2119, Q: 0x211a, R: 0x211d, Z: 0x2124 }) },
  { id: 'monospace', name: 'Monospace', nameId: 'Monospasi', fn: math(0x1d670, 0x1d68a, 0x1d7f6) },
  { id: 'sans', name: 'Sans-serif', nameId: 'Sans-serif', fn: math(0x1d5a0, 0x1d5ba, 0x1d7e2) },
  { id: 'sans-bold', name: 'Sans bold', nameId: 'Sans tebal', fn: math(0x1d5d4, 0x1d5ee, 0x1d7ec) },
  { id: 'sans-italic', name: 'Sans italic', nameId: 'Sans miring', fn: math(0x1d608, 0x1d622, null) },
  { id: 'sans-bold-italic', name: 'Sans bold italic', nameId: 'Sans tebal miring', fn: math(0x1d63c, 0x1d656, null) },
  { id: 'circled', name: 'Circled (bubbles)', nameId: 'Lingkaran (gelembung)', fn: circled },
  { id: 'neg-circled', name: 'Negative circled', nameId: 'Lingkaran hitam', fn: negCircled },
  { id: 'squared', name: 'Squared', nameId: 'Kotak', fn: squared },
  { id: 'neg-squared', name: 'Negative squared', nameId: 'Kotak hitam', fn: negSquared },
  { id: 'small-caps', name: 'Small caps', nameId: 'Huruf kapital kecil', fn: smallCaps },
  { id: 'superscript', name: 'Superscript', nameId: 'Superskrip', fn: superscript },
  { id: 'subscript', name: 'Subscript', nameId: 'Subskrip', fn: subscript },
  { id: 'fullwidth', name: 'Fullwidth', nameId: 'Lebar penuh', fn: fullwidth },
  { id: 'upside-down', name: 'Upside down', nameId: 'Terbalik', fn: upsideDown },
  { id: 'strike', name: 'Strikethrough', nameId: 'Coret', fn: combine('\u0336') },
  { id: 'underline', name: 'Underline', nameId: 'Garis bawah', fn: combine('\u0332') },
  { id: 'double-underline', name: 'Double underline', nameId: 'Garis bawah ganda', fn: combine('\u0333') },
]

/** Best-effort inverse for the Mathematical Alphanumeric, circled, squared, fullwidth and combining styles. */
export function unfancy(s: string): string {
  const rev = new Map<string, string>()
  const sample = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 '
  for (const st of STYLES) {
    if (['upside-down', 'superscript', 'subscript', 'small-caps', 'neg-circled', 'neg-squared', 'squared'].includes(st.id)) continue
    if (st.id === 'strike' || st.id === 'underline' || st.id === 'double-underline') continue
    for (const c of sample) { const f = st.fn(c); if (f !== c && !rev.has(f)) rev.set(f, c) }
  }
  return Array.from(s.replace(/[\u0332\u0333\u0336]/g, '')).map((c) => rev.get(c) ?? c).join('')
}

export interface SymbolCat { id: string; name: string; nameId: string; items: [string, string][] }
const list = (s: string): [string, string][] => s.trim().split('\n').map((l) => { const i = l.indexOf(' '); return [l.slice(0, i), l.slice(i + 1)] })

export const SYMBOLS: SymbolCat[] = [
  { id: 'arrows', name: 'Arrows', nameId: 'Panah', items: list(`
← left arrow
→ right arrow
↑ up arrow
↓ down arrow
↔ left right arrow
↕ up down arrow
⇐ double left arrow
⇒ double right arrow
⇔ double left right arrow
↩ return arrow
↪ forward arrow
↻ clockwise arrow
↺ anticlockwise arrow
➜ heavy arrow
➤ arrowhead
↗ up right arrow
↘ down right arrow
↖ up left arrow
↙ down left arrow`) },
  { id: 'math', name: 'Math', nameId: 'Matematika', items: list(`
± plus minus
× multiply times
÷ divide
≠ not equal
≈ approximately
≤ less or equal
≥ greater or equal
∞ infinity
√ square root
∑ sum
∏ product
∫ integral
∂ partial derivative
∆ delta increment
π pi
° degree
µ micro
² squared
³ cubed
½ one half
¼ one quarter
¾ three quarters
∈ element of
∉ not element of
∪ union
∩ intersection
⊂ subset
∅ empty set
∴ therefore
∵ because`) },
  { id: 'currency', name: 'Currency', nameId: 'Mata uang', items: list(`
$ dollar
€ euro
£ pound
¥ yen
¢ cent
₹ rupee
₩ won
₽ ruble
₿ bitcoin
₫ dong
฿ baht
₱ peso
₺ lira
₴ hryvnia
₦ naira`) },
  { id: 'box', name: 'Box drawing', nameId: 'Garis kotak', items: list(`
─ light horizontal
│ light vertical
┌ light down right
┐ light down left
└ light up right
┘ light up left
├ light vertical right
┤ light vertical left
┬ light down horizontal
┴ light up horizontal
┼ light cross
═ double horizontal
║ double vertical
╔ double down right
╗ double down left
╚ double up right
╝ double up left
█ full block
▓ dark shade
▒ medium shade
░ light shade
▀ upper half block
▄ lower half block`) },
  { id: 'stars', name: 'Stars and shapes', nameId: 'Bintang dan bentuk', items: list(`
★ black star
☆ white star
✦ four pointed star
✧ white four pointed star
✪ circled star
✯ pinwheel star
✶ six pointed star
❂ circled star ornament
■ black square
□ white square
▲ black triangle up
▼ black triangle down
◆ black diamond
◇ white diamond
● black circle
○ white circle
◉ fisheye
♠ spade
♥ heart
♦ diamond suit
♣ club
♪ note
♫ notes
☀ sun
☁ cloud
☂ umbrella
☎ telephone
✂ scissors
✈ airplane
✉ envelope
✔ check mark
✘ ballot x`) },
  { id: 'bullets', name: 'Bullets and marks', nameId: 'Poin dan tanda', items: list(`
• bullet
◦ white bullet
‣ triangular bullet
⁃ hyphen bullet
▪ small black square
▫ small white square
‣ arrow bullet
§ section
¶ paragraph
† dagger
‡ double dagger
‰ per mille
№ numero
© copyright
® registered
™ trademark
… ellipsis
– en dash
— em dash
« left guillemet
» right guillemet
“ left double quote
” right double quote
‘ left single quote
’ right single quote
¿ inverted question
¡ inverted exclamation
· middle dot
※ reference mark`) },
  { id: 'emoji', name: 'Common emoji', nameId: 'Emoji umum', items: list(`
😀 grinning face
😂 tears of joy
😊 smiling face
😍 heart eyes
😎 cool sunglasses
🤔 thinking face
😢 crying face
😭 sobbing
😡 angry
🙏 folded hands pray thanks
👍 thumbs up
👎 thumbs down
👏 clapping
🙌 raised hands
💪 flexed biceps strong
👋 waving hand
❤ red heart
💔 broken heart
🔥 fire
✨ sparkles
🎉 party popper celebrate
🎂 birthday cake
🚀 rocket
💡 light bulb idea
📌 pushpin
📎 paperclip
📅 calendar
📧 email
📞 phone
💰 money bag
🏠 house
🚗 car
✅ check mark button done
❌ cross mark
⚠ warning
❓ question
❗ exclamation
⭐ star
🌟 glowing star
🌙 crescent moon
☕ coffee
🍕 pizza
🍜 noodles
🍚 rice
🌴 palm tree
🇮🇩 flag Indonesia`) },
]

export function searchSymbols(q: string): [string, string][] {
  const n = q.trim().toLowerCase()
  if (!n) return []
  return SYMBOLS.flatMap((c) => c.items).filter(([ch, name]) => ch === n || name.toLowerCase().includes(n))
}
