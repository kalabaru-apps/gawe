import { CATEGORIES, TOOLS, localizedCategory } from '@/config/tools'
import { categoryName, toolName, toolDescription } from '@/lib/i18n/catalog'
import type { Locale } from '@/lib/i18n/catalog'
import type { SearchDoc } from '@/lib/search'
import { LETTER_TITLES } from '@/data/letter-titles'

/**
 * Indonesian search terms for tools that Indonesian users look for by a different name.
 * Extend this as tools are added; new tools should carry `aliases` in the catalog instead.
 */
export const ID_ALIASES: Record<string, string[]> = {
  'signature-pad': ['tanda tangan', 'ttd', 'tanda tangan digital'],
  'bank-statement': ['mutasi rekening', 'rekening koran', 'laporan bank'],
  'bulk-validator': ['validasi nik', 'cek npwp', 'cek nomor'],
  'pii-scrubber': ['sensor data pribadi', 'hapus data pribadi', 'redaksi data'],
  'id-copy-sheet': ['fotokopi ktp', 'ktp a4', 'salinan ktp'],
  'exhibit-stamper': ['lampiran bukti', 'bukti persidangan', 'stempel lampiran'],
  'label-printer': ['label alamat', 'cetak amplop', 'cetak label'],
  'timesheet': ['laporan jam kerja', 'absensi', 'catatan lembur'],
  'email-viewer': ['buka eml', 'file email', 'lihat email'],
  'office-metadata-cleaner': ['hapus metadata', 'bersihkan dokumen', 'hapus jejak dokumen'],
  'xlsx-convert': ['excel ke csv', 'buka xlsx', 'ubah excel'],
  'docx-viewer': ['buka word', 'docx ke pdf', 'baca word'],
  'image-ocr': ['baca teks gambar', 'ocr gambar', 'ambil teks dari foto'],
  'pdf-ocr': ['ocr pdf', 'pdf hasil scan', 'pdf pindai'],
  'heic-convert': ['heic ke jpg', 'foto iphone', 'ubah heic'],
  'encrypted-vault': ['brankas', 'simpan sandi', 'catatan rahasia'],
  'social-resize': ['ukuran instagram', 'ukuran sosial media', 'resize sosial'],
  'duplicate-finder': ['file ganda', 'cari duplikat', 'file kembar'],
  'csv-cleaner': ['bersihkan csv', 'hapus duplikat', 'rapikan csv'],
  'fuzzy-matcher': ['nama mirip', 'data ganda', 'cek duplikat nama'],
  'income-tax-calculator': ['pajak penghasilan', 'pph 21', 'pajak gaji', 'gaji bersih'],
  'ppn-calculator': ['pajak', 'ppn', 'pajak pertambahan nilai', 'pajak'],
  'invoice': ['faktur', 'kwitansi', 'tagihan'],
  'loan-calculator': ['kredit', 'cicilan', 'kpr', 'pinjaman', 'bunga'],
  'bill-splitter': ['patungan', 'bagi tagihan', 'bagi bill'],
  'pomodoro': ['timer fokus', 'stopwatch', 'belajar'],
  'csv-editor': ['excel', 'spreadsheet', 'tabel'],
  'json-formatter': ['format json', 'rapikan json'],
  'timestamp-converter': ['unix time', 'epoch', 'waktu unix'],
  'date-calculator': ['selisih tanggal', 'hari kerja'],
  'hours-calculator': ['jam kerja', 'lembur', 'overtime'],
  'text-cleaner': ['bersihkan teks', 'rapikan teks'],
  'word-counter': ['hitung kata', 'jumlah kata'],
  'task-tracker': ['todo', 'daftar tugas', 'kanban'],
  'citations': ['sitasi', 'daftar pustaka', 'referensi'],
  'resume': ['cv', 'daftar riwayat hidup', 'lamaran'],
  'coverletter': ['surat lamaran', 'lamaran kerja'],
  'mailmerge': ['surat massal', 'mail merge'],
  'hash-generator': ['sha256', 'checksum', 'kode hash'],
  'password-generator': ['kata sandi', 'password acak'],
  'qr-code': ['kode qr', 'qrcode', 'qr artistik'],
  'image-resize': ['ubah ukuran foto', 'kecilkan gambar'],
  'imgtargetkb': ['kompres foto', 'kecilkan ukuran', 'compress kb'],
  'idphoto': ['pas foto', 'foto ktp', 'foto formal'],
  'pdf-compress': ['kompres pdf', 'kecilkan pdf'],
  'pdf-sign': ['tanda tangan pdf', 'ttd pdf'],
  'ktp-mock-generator': ['ktp palsu', 'data ktp dummy', 'nik dummy'],
  'lorem-ipsum': ['teks dummy', 'placeholder'],
  'scratchpad': ['catatan', 'memo'],
  'random-picker': ['undian', 'acak nama'],
  'meeting-cost': ['biaya rapat'],
  'session-timer': ['timer klien', 'jam billable'],
  'nutrition-lab': ['bmi', 'tdee', 'kalori', 'berat badan', 'makro', 'belanja', 'diet'],
  'trip-packing': ['packing', 'barang bawaan', 'colokan'],
  'markdown-editor': ['markdown ke html'],
  'solar': ['panel surya', 'tenaga surya'],
  'kwhcalc': ['listrik', 'tagihan listrik', 'token pln'],
  'prepcard': ['kartu darurat', 'siaga bencana'],
}

const CATEGORY_TERMS: Record<string, string[]> = {
  finance: ['keuangan', 'pajak', 'bisnis'],
  time: ['waktu', 'jadwal'],
  lifestyle: ['gaya hidup', 'rumah', 'kesehatan'],
  legal: ['hukum', 'surat', 'kontrak', 'surat kuasa', 'somasi'],
  marketing: ['pemasaran', 'iklan', 'sosial media', 'promosi'],
}

/** Build search documents for every tool in the current locale, with favourites and recents as boosts. */
export function buildSearchDocs(locale: Locale, favorites: string[], recents: string[]): SearchDoc[] {
  const recentRank = new Map(recents.map((id, i) => [id, i]))
  return TOOLS.map((tool) => {
    const category = localizedCategory(CATEGORIES.find((c) => c.id === tool.category)!, locale)
    const en = toolName(tool, 'en'), id = toolName(tool, 'id')
    const names = [toolName(tool, locale), en, id, tool.name].filter((v, i, a) => v && a.indexOf(v) === i)
    const shelf = tool.shelf ? [tool.shelf] : []
    const boost =
      (favorites.includes(tool.id) ? 20 : 0) +
      (recentRank.has(tool.id) ? Math.max(4, 14 - (recentRank.get(tool.id) ?? 0)) : 0)
    return {
      id: tool.id,
      names,
      aliases: [...(tool.aliases?.en ?? []), ...(tool.aliases?.id ?? []), ...(ID_ALIASES[tool.id] ?? []), ...(tool.id === 'letter-builder' ? LETTER_TITLES.flatMap((t) => [t.en, t.idn]) : [])],
      keywords: tool.keywords,
      description: toolDescription(tool, locale) + ' ' + tool.description,
      groups: [category.label, categoryName(tool.category, 'en'), categoryName(tool.category, 'id'), ...shelf, ...(CATEGORY_TERMS[tool.category] ?? [])],
      boost,
      category: tool.category,
    }
  })
}
