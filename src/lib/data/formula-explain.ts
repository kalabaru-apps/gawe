// Excel formula explainer: step-by-step text, EN <-> ID function names, separator switch. Pure.
// Built on the parser in formula.ts. Text inside "double quotes" is never changed.
import { parseFormula, precedentsOf, type Node } from './formula.ts'

export type Lang = 'en' | 'id'

interface FnInfo { en: string; id: string; desc: { en: string; id: string } }

// Indonesian names as used by Excel's Indonesian UI. Entries not sure of were left out.
// ponytail: list covers common functions only; add rows when a user hits one missing.
const FN: FnInfo[] = [
  { en: 'SUM', id: 'JUMLAH', desc: { en: 'adds all numbers in the arguments', id: 'menjumlahkan semua angka pada argumen' } },
  { en: 'AVERAGE', id: 'RATA-RATA', desc: { en: 'works out the average of the numbers', id: 'menghitung nilai rata-rata angka' } },
  { en: 'MIN', id: 'MIN', desc: { en: 'returns the smallest number', id: 'mengambil angka terkecil' } },
  { en: 'MAX', id: 'MAX', desc: { en: 'returns the largest number', id: 'mengambil angka terbesar' } },
  { en: 'COUNT', id: 'HITUNG', desc: { en: 'counts cells that hold numbers', id: 'menghitung sel yang berisi angka' } },
  { en: 'COUNTA', id: 'HITUNGA', desc: { en: 'counts cells that are not empty', id: 'menghitung sel yang tidak kosong' } },
  { en: 'COUNTBLANK', id: 'HITUNGKOSONG', desc: { en: 'counts empty cells', id: 'menghitung sel yang kosong' } },
  { en: 'COUNTIF', id: 'COUNTIF', desc: { en: 'counts cells that match a condition', id: 'menghitung sel yang memenuhi syarat' } },
  { en: 'SUMIF', id: 'SUMIF', desc: { en: 'adds numbers whose cells match a condition', id: 'menjumlahkan angka yang sel-nya memenuhi syarat' } },
  { en: 'IF', id: 'JIKA', desc: { en: 'returns one value if a test is TRUE, another if FALSE', id: 'memberi nilai pertama jika uji BENAR, nilai kedua jika SALAH' } },
  { en: 'AND', id: 'DAN', desc: { en: 'TRUE only if every condition is TRUE', id: 'BENAR hanya jika semua syarat BENAR' } },
  { en: 'OR', id: 'ATAU', desc: { en: 'TRUE if at least one condition is TRUE', id: 'BENAR jika minimal satu syarat BENAR' } },
  { en: 'VLOOKUP', id: 'VLOOKUP', desc: { en: 'finds a value in the first column of a table and returns a value from another column', id: 'mencari nilai di kolom pertama tabel lalu mengambil nilai dari kolom lain' } },
  { en: 'HLOOKUP', id: 'HLOOKUP', desc: { en: 'like VLOOKUP but searches the first row', id: 'seperti VLOOKUP tetapi mencari di baris pertama' } },
  { en: 'INDEX', id: 'INDEKS', desc: { en: 'returns the value at a row and column position', id: 'mengambil nilai pada posisi baris dan kolom' } },
  { en: 'MATCH', id: 'PENCOCOKAN', desc: { en: 'returns the position of a value in a range', id: 'mengambil posisi sebuah nilai dalam rentang' } },
  { en: 'SUMPRODUCT', id: 'SUMPRODUCT', desc: { en: 'multiplies matching arrays and adds the products', id: 'mengalikan larik yang sejajar lalu menjumlahkan hasilnya' } },
  { en: 'ROUND', id: 'PEMBULATAN', desc: { en: 'rounds a number to a set number of digits', id: 'membulatkan angka ke jumlah digit tertentu' } },
  { en: 'TODAY', id: 'HARI.INI', desc: { en: "gives today's date", id: 'memberi tanggal hari ini' } },
  { en: 'NOW', id: 'SEKARANG', desc: { en: 'gives the current date and time', id: 'memberi tanggal dan jam sekarang' } },
  { en: 'DATE', id: 'TANGGAL', desc: { en: 'builds a date from year, month and day', id: 'membuat tanggal dari tahun, bulan dan hari' } },
  { en: 'DAY', id: 'HARI', desc: { en: 'returns the day of the month of a date', id: 'mengambil tanggal (hari dalam bulan) dari sebuah tanggal' } },
  { en: 'MONTH', id: 'BULAN', desc: { en: 'returns the month of a date', id: 'mengambil bulan dari sebuah tanggal' } },
  { en: 'YEAR', id: 'TAHUN', desc: { en: 'returns the year of a date', id: 'mengambil tahun dari sebuah tanggal' } },
  { en: 'LEFT', id: 'KIRI', desc: { en: 'takes characters from the start of text', id: 'mengambil karakter dari awal teks' } },
  { en: 'RIGHT', id: 'KANAN', desc: { en: 'takes characters from the end of text', id: 'mengambil karakter dari akhir teks' } },
  { en: 'MID', id: 'STXT', desc: { en: 'takes characters from the middle of text', id: 'mengambil karakter dari tengah teks' } },
  { en: 'UPPER', id: 'HURUF.BESAR', desc: { en: 'changes text to capitals', id: 'mengubah teks menjadi huruf besar' } },
  { en: 'LOWER', id: 'HURUF.KECIL', desc: { en: 'changes text to small letters', id: 'mengubah teks menjadi huruf kecil' } },
]

/** Read-only table for the UI: English name, Indonesian name, plain meaning. */
export const FUNCTION_TABLE: { en: string; id: string; meaning: { en: string; id: string } }[] = FN.map((f) => ({ en: f.en, id: f.id, meaning: f.desc }))

const BY_EN = new Map(FN.map((f) => [f.en, f]))
const BY_ID = new Map(FN.map((f) => [f.id, f]))

/** Split text into [outside, quoted, outside, ...]. Odd indexes are "quoted" strings. */
function segments(text: string): string[] {
  return text.split(/("(?:[^"]|"")*")/)
}

/** Translate function names outside quotes. Unknown names stay as typed and are listed. */
export function translateFormula(text: string, to: Lang): { text: string; unknown: string[] } {
  const unknown: string[] = []
  const map = to === 'id' ? BY_EN : BY_ID
  const out = segments(text).map((seg, i) => {
    if (i % 2 === 1) return seg
    return seg.replace(/\b([A-Za-z][A-Za-z0-9_.]*)(?=\s*\()/g, (name) => {
      const hit = map.get(name.toUpperCase())
      if (hit) return to === 'id' ? hit.id : hit.en
      if (!BY_EN.has(name.toUpperCase()) && !BY_ID.has(name.toUpperCase())) unknown.push(name)
      return name
    })
  })
  return { text: out.join(''), unknown: [...new Set(unknown)] }
}

/** Argument separator: ',' (English Excel) or ';' (Indonesian Excel). Quoted text untouched. */
export function switchSeparators(text: string, to: ',' | ';'): string {
  const from = to === ',' ? ';' : ','
  return segments(text).map((seg, i) => (i % 2 === 1 ? seg : seg.split(from).join(to))).join('')
}

function nameOf(name: string, lang: Lang): string {
  if (lang === 'en') return name
  return BY_EN.get(name)?.id ?? name
}

function descOf(name: string, lang: Lang): string {
  const f = BY_EN.get(name)
  if (f) return f.desc[lang]
  return lang === 'en' ? 'is not in the built-in list (check the spelling or the function name in your Excel language)' : 'tidak ada di daftar bawaan (periksa ejaan atau nama fungsi sesuai bahasa Excel Anda)'
}

const OP_TEXT: Record<string, { en: string; id: string }> = {
  '+': { en: 'adds', id: 'menjumlahkan' },
  '-': { en: 'subtracts', id: 'mengurangkan' },
  '*': { en: 'multiplies', id: 'mengalikan' },
  '/': { en: 'divides', id: 'membagi' },
  '^': { en: 'raises to the power of', id: 'memangkatkan' },
  '&': { en: 'joins text', id: 'menggabung teks' },
  '=': { en: 'checks equal to', id: 'mengecek sama dengan' },
  '<>': { en: 'checks not equal to', id: 'mengecek tidak sama dengan' },
  '<': { en: 'checks less than', id: 'mengecek lebih kecil dari' },
  '>': { en: 'checks greater than', id: 'mengecek lebih besar dari' },
  '<=': { en: 'checks less than or equal to', id: 'mengecek lebih kecil atau sama dengan' },
  '>=': { en: 'checks greater than or equal to', id: 'mengecek lebih besar atau sama dengan' },
}

/**
 * Plain-language steps, innermost first. Each step names the step numbers it uses.
 * Returns an error string instead when the formula does not parse.
 */
export function explainFormula(text: string, lang: Lang): { steps: string[]; error?: string } {
  let root: Node
  try {
    // Indonesian names (JIKA, JUMLAH...) are mapped to English first; the parser only knows English names.
    root = parseFormula(translateFormula(text, 'en').text)
  } catch (e) {
    return { steps: [], error: e instanceof Error ? e.message : 'Formula error.' }
  }
  const steps: string[] = []
  const stepNo = new Map<Node, number>()
  const phrase = (n: Node): string => {
    if (n.k === 'lit') return n.v === null ? (lang === 'en' ? 'an empty value' : 'nilai kosong') : typeof n.v === 'string' ? `"${n.v}"` : String(n.v)
    if (n.k === 'ref') return lang === 'en' ? `cell ${precedentsOf(n)[0]}` : `sel ${precedentsOf(n)[0]}`
    if (n.k === 'range') {
      const p = precedentsOf(n)[0]
      const cells = (n.r2 - n.r1 + 1) * (n.c2 - n.c1 + 1)
      return lang === 'en' ? `range ${p} (${cells} cells)` : `rentang ${p} (${cells} sel)`
    }
    if (n.k === 'err') return n.code
    const k = stepNo.get(n)
    return k ? (lang === 'en' ? `result of step ${k}` : `hasil langkah ${k}`) : '?'
  }
  const visit = (n: Node) => {
    if (n.k === 'fn') n.args.forEach(visit)
    else if (n.k === 'bin') { visit(n.l); visit(n.r) }
    else if (n.k === 'neg') visit(n.x)
    if (n.k === 'fn') {
      const info = BY_EN.get(n.name)
      const label = nameOf(n.name, lang)
      const args = n.args.map(phrase).join(lang === 'en' ? ', ' : '; ')
      steps.push(`${steps.length + 1}. ${label}(${args}): ${descOf(n.name, lang)}.`)
      stepNo.set(n, steps.length)
      if (!info && lang === 'en') steps[steps.length - 1] += ' Unknown function: the cell shows #NAME?.'
    } else if (n.k === 'bin') {
      const o = OP_TEXT[n.op]
      steps.push(`${steps.length + 1}. Operator ${n.op}: ${o[lang]} ${phrase(n.l)} ${lang === 'en' ? 'and' : 'dan'} ${phrase(n.r)}.`)
      stepNo.set(n, steps.length)
    } else if (n.k === 'neg') {
      steps.push(`${steps.length + 1}. ${lang === 'en' ? 'Negate' : 'Negasikan'} ${phrase(n.x)}.`)
      stepNo.set(n, steps.length)
    }
  }
  visit(root)
  if (steps.length === 0) {
    steps.push(lang === 'en' ? `1. The formula only reads ${phrase(root)}.` : `1. Rumus hanya membaca ${phrase(root)}.`)
  }
  return { steps }
}

