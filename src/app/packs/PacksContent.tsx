'use client'

import { useInlineText } from '@/lib/i18n/inline'
import { ocrPackStatus } from '@/lib/packs/ocr'

interface Pack {
  name: string
  nameId: string
  mode: 'bundled' | 'on-demand'
  size: string
  what: string
  whatId: string
  note: string
  noteId: string
}

// Keep in step with the tools that load each engine. Sizes are approximate.
const PACKS: Pack[] = [
  {
    name: 'Spreadsheet engine (SheetJS)', nameId: 'Mesin spreadsheet (SheetJS)', mode: 'bundled', size: '~1 MB',
    what: 'Reads and writes .xlsx, .xls, .csv', whatId: 'Membaca dan menulis .xlsx, .xls, .csv',
    note: 'Loaded only when a spreadsheet tool opens.', noteId: 'Dimuat hanya saat alat spreadsheet dibuka.',
  },
  {
    name: 'Word reader (Mammoth)', nameId: 'Pembaca Word (Mammoth)', mode: 'bundled', size: '~0.5 MB',
    what: 'Converts .docx to HTML, Markdown and text', whatId: 'Mengubah .docx menjadi HTML, Markdown, dan teks',
    note: 'Loaded only when the Word viewer opens.', noteId: 'Dimuat hanya saat penampil Word dibuka.',
  },
  {
    name: 'HEIC decoder (libheif)', nameId: 'Dekoder HEIC (libheif)', mode: 'bundled', size: '~2.5 MB',
    what: 'Decodes iPhone .heic photos', whatId: 'Membuka foto .heic dari iPhone',
    note: 'Loaded on the first HEIC file, then kept in memory.', noteId: 'Dimuat saat file HEIC pertama dibuka, lalu disimpan di memori.',
  },
  {
    name: 'OCR language data (tesseract.js)', nameId: 'Data bahasa OCR (tesseract.js)', mode: 'on-demand', size: '~10 MB (eng), ~20 MB (ind)',
    what: 'Reads text from images and scanned PDFs', whatId: 'Membaca teks dari gambar dan PDF hasil scan',
    note: 'Downloaded once, after you confirm in the OCR tool. Your files are never uploaded.', noteId: 'Diunduh sekali, setelah Anda setujui di alat OCR. File Anda tidak pernah diunggah.',
  },
  {
    name: 'PDF engine (pdf.js and pdf-lib)', nameId: 'Mesin PDF (pdf.js dan pdf-lib)', mode: 'bundled', size: '~2 MB',
    what: 'Reads, renders and writes PDF files', whatId: 'Membaca, menampilkan, dan menulis file PDF',
    note: 'Loaded only by PDF tools.', noteId: 'Dimuat hanya oleh alat PDF.',
  },
]

export default function PacksContent() {
  const tx = useInlineText()
  const ocrReady = ocrPackStatus('eng').cached

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-8 sm:px-8 sm:py-12">
      <h1 className="font-display text-3xl font-semibold tracking-tight">{tx('Packs', 'Paket')}</h1>
      <p className="mt-3 text-muted-foreground">
        {tx(
          'Gawe runs every tool in your browser. Some tools use larger engines. This page lists them, their approximate size, and when they download. Nothing you open here is uploaded.',
          'Gawe menjalankan semua alat di browser Anda. Beberapa alat memakai mesin yang lebih besar. Halaman ini mencantumkannya, perkiraan ukurannya, dan kapan diunduh. Tidak ada yang Anda buka di sini yang diunggah.',
        )}
      </p>

      <ul className="mt-8 space-y-4">
        {PACKS.map((p) => (
          <li key={p.name} className="rounded-lg border border-border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">{tx(p.name, p.nameId)}</h2>
              <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">
                {p.mode === 'bundled' ? tx('Included', 'Termasuk') : tx('Downloads on demand', 'Diunduh saat dibutuhkan')}
                {' · '}{p.size}
              </span>
            </div>
            <p className="mt-2 text-sm">{tx(p.what, p.whatId)}</p>
            <p className="mt-1 text-xs text-muted-foreground">{tx(p.note, p.noteId)}</p>
            {p.name.startsWith('OCR') && (
              <p className="mt-2 text-xs">
                {tx('Status:', 'Status:')}{' '}
                <strong>
                  {ocrReady ? tx('ready in this browser session', 'siap di sesi browser ini') : tx('not downloaded in this session yet', 'belum diunduh di sesi ini')}
                </strong>
              </p>
            )}
          </li>
        ))}
      </ul>

      <p className="mt-8 text-sm text-muted-foreground">
        {tx(
          'To remove downloaded data, clear this site’s data in your browser settings. Gawe cannot delete the cache for you from here.',
          'Untuk menghapus data yang sudah diunduh, hapus data situs ini di pengaturan browser Anda. Gawe tidak bisa menghapus cache dari halaman ini.',
        )}
      </p>
    </div>
  )
}
