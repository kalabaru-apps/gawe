import type { Preferences } from '@/types'

const PREFS_KEY = 'gawe-preferences'
const TOOL_STATE_PREFIX = 'gawe-tool-state:'

export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'system',
  sidebarCollapsed: false,
  favorites: [],
  recentTools: [],
  collapsedCategories: [],
  locale: 'en',
}

/** Tools that were renamed: saved favorites and recents keep working after a slug change. */
const RENAMED_TOOLS: Record<string, string> = { 'qrart': 'qr-code', 'markdown-converter': 'markdown-editor', 'mealmacro': 'nutrition-lab', 'bodycalc': 'nutrition-lab', 'packlist': 'trip-packing', 'travelkit': 'trip-packing', 'pdf-tools': 'pdf-formatting', 'citation-generator': 'citations', calculator: 'scientific-calculator', 'lamaran-kerja': 'letter-builder', 'pengunduran-diri': 'letter-builder', 'izin-tidak-masuk': 'letter-builder', 'permohonan-cuti': 'letter-builder', 'surat-keterangan': 'letter-builder', 'surat-pernyataan': 'letter-builder', 'permohonan-umum': 'letter-builder', 'undangan': 'letter-builder', 'keberatan': 'letter-builder', 'pengaduan-konsumen': 'letter-builder', 'permohonan-informasi-publik': 'letter-builder', 'keberatan-informasi-publik': 'letter-builder', 'rekomendasi': 'letter-builder', 'surat-kehilangan': 'letter-builder', 'permohonan-keringanan-pembayaran': 'letter-builder', 'permohonan-perpanjangan-waktu': 'letter-builder', 'permohonan-beasiswa': 'letter-builder', 'en-resignation-letter': 'letter-builder', 'en-complaint-letter': 'letter-builder', 'en-reference-request': 'letter-builder', 'surat-tugas': 'letter-builder', 'surat-edaran': 'letter-builder', 'pemberitahuan': 'letter-builder', 'penawaran': 'letter-builder', 'pemesanan': 'letter-builder', 'surat-pengantar': 'letter-builder', 'surat-keterangan-kerja': 'letter-builder', 'surat-peringatan-1': 'letter-builder', 'surat-peringatan-2': 'letter-builder', 'surat-peringatan-3': 'letter-builder', 'pemutusan-hubungan-kerja': 'letter-builder', 'berita-acara-rapat': 'letter-builder', 'berita-acara-serah-terima': 'letter-builder', 'surat-persetujuan': 'letter-builder', 'surat-penolakan': 'letter-builder', 'surat-kuasa-umum': 'letter-builder', 'surat-kuasa-khusus': 'letter-builder', 'surat-kuasa-ambil-dokumen': 'letter-builder', 'surat-kuasa-pajak': 'letter-builder', 'surat-kuasa-kendaraan': 'letter-builder', 'surat-kuasa-khusus-litigasi': 'letter-builder', 'surat-pencabutan-kuasa': 'letter-builder', 'somasi-1': 'letter-builder', 'somasi-2': 'letter-builder', 'somasi-3': 'letter-builder', 'hak-jawab': 'letter-builder', 'surat-pengakuan-utang': 'letter-builder', 'surat-jual-beli-sederhana': 'letter-builder', 'engagement-letter-id': 'letter-builder', 'engagement-letter-en': 'letter-builder' }
const renamed = (ids: unknown): string[] => (Array.isArray(ids) ? [...new Set(ids.map((id) => RENAMED_TOOLS[id] ?? id))] : [])

export function getPreferences(): Preferences {
  if (typeof window === 'undefined') return DEFAULT_PREFERENCES
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (!raw) return DEFAULT_PREFERENCES
    const saved = JSON.parse(raw)
    return { ...DEFAULT_PREFERENCES, ...saved, favorites: renamed(saved.favorites), recentTools: renamed(saved.recentTools) }
  } catch {
    return DEFAULT_PREFERENCES
  }
}

export function setPreferences(patch: Partial<Preferences>): Preferences {
  const current = getPreferences()
  const updated = { ...current, ...patch }
  localStorage.setItem(PREFS_KEY, JSON.stringify(updated))
  return updated
}

export function getToolState(toolId: string): Record<string, unknown> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = localStorage.getItem(`${TOOL_STATE_PREFIX}${toolId}`)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

export function setToolState(toolId: string, state: Record<string, unknown>): void {
  localStorage.setItem(`${TOOL_STATE_PREFIX}${toolId}`, JSON.stringify(state))
}
