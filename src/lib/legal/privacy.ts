// Draft generator. Output is Indonesian text only and must be reviewed by a lawyer before publishing.
export interface PolicyInput {
  company: string
  contact: string
  address: string
  dataTypes: string[]
  /** true for data that UU PDP calls data pribadi spesifik */
  specific: boolean
  purposes: string[]
  retention: string
  processors: string
  jurisdiction: string
}

export const PDP_LAW = 'Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi'

export function buildPrivacyPolicy(i: PolicyInput): string {
  const list = (xs: string[]) => xs.filter((x) => x.trim()).map((x) => `- ${x.trim()}`).join('\n') || '- (belum diisi)'
  const specificNote = i.specific
    ? 'Sebagian data di atas termasuk data pribadi spesifik. Kami memprosesnya hanya dengan dasar yang sah sesuai peraturan.'
    : ''
  return [
    `KEBIJAKAN PRIVASI ${i.company.toUpperCase() || '(NAMA PERUSAHAAN)'}`,
    `Draf. Belum ditinjau advokat. Jangan dipublikasikan sebelum ditinjau.`,
    '',
    `${i.company || '(NAMA PERUSAHAAN)'} menghormati privasi Anda. Kebijakan ini menjelaskan data pribadi yang kami kumpulkan, tujuan, lama penyimpanan, dan hak Anda, sesuai ${PDP_LAW} ("UU PDP").`,
    '',
    '1. Data yang kami kumpulkan',
    list(i.dataTypes),
    specificNote,
    '',
    '2. Tujuan pemrosesan',
    list(i.purposes),
    '',
    '3. Lama penyimpanan',
    i.retention.trim() || '(belum diisi)',
    '',
    '4. Pihak ketiga (prosesor)',
    i.processors.trim() || 'Kami dapat menggunakan penyedia layanan. Daftar prosesor belum diisi.',
    '',
    '5. Hak Anda',
    'Anda dapat meminta informasi, akses, perbaikan, penghapusan, penarikan persetujuan, dan menyampaikan keberatan atas pemrosesan data pribadi Anda, sesuai UU PDP.',
    '',
    '6. Kontak',
    `${i.company || '(NAMA PERUSAHAAN)'}, ${i.address.trim() || '(alamat)'}, ${i.contact.trim() || '(kontak)'}.`,
    '',
    `7. Hukum yang berlaku: hukum Republik Indonesia${i.jurisdiction.trim() ? `, ${i.jurisdiction.trim()}` : ''}.`,
  ].join('\n')
}

export function buildTerms(i: PolicyInput): string {
  const name = i.company || '(NAMA PERUSAHAAN)'
  return [
    `SYARAT DAN KETENTUAN LAYANAN ${name.toUpperCase()}`,
    'Draf kerangka. Belum ditinjau advokat.',
    '',
    `1. Penerimaan: dengan menggunakan layanan ${name}, Anda menyetujui syarat ini.`,
    '2. Akun: Anda bertanggung jawab menjaga kerahasiaan akun dan kebenaran data Anda.',
    '3. Penggunaan: Anda tidak boleh memakai layanan untuk tujuan melawan hukum atau mengganggu pengguna lain.',
    '4. Kekayaan intelektual: konten dan merek layanan dilindungi hukum yang berlaku.',
    '5. Batasan tanggung jawab: sejauh diizinkan hukum, layanan disediakan apa adanya.',
    '6. Perubahan: kami dapat mengubah syarat ini dan akan memberi tahu melalui layanan.',
    `7. Hukum yang berlaku: hukum Republik Indonesia${i.jurisdiction.trim() ? `, ${i.jurisdiction.trim()}` : ''}.`,
    `8. Kontak: ${i.contact.trim() || '(kontak)'}.`,
  ].join('\n')
}
