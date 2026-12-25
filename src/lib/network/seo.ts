/** Head tags for title, description, canonical, Open Graph and Twitter Card, plus length checks. Pure. */

export interface SeoInput {
  title: string
  description: string
  canonical: string
  image: string
  siteName: string
  locale: string // e.g. id_ID, en_US
}

export const TITLE_TARGET = 60 // approximate: search engines cut by pixel width, not characters
export const DESC_TARGET = 155

/** Escape for an HTML attribute value or text node. */
export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function isAbsoluteHttp(u: string): boolean {
  try {
    const x = new URL(u)
    return x.protocol === 'https:' || x.protocol === 'http:'
  } catch {
    return false
  }
}

export interface SeoIssue { level: 'error' | 'warn' | 'info'; message: { en: string; id: string } }

export function seoIssues(input: SeoInput): SeoIssue[] {
  const out: SeoIssue[] = []
  const title = input.title.trim()
  const desc = input.description.trim()
  const len = (s: string) => [...s].length
  if (!title) out.push({ level: 'error', message: { en: 'Title is empty. Pages without a title are hard to find and share.', id: 'Judul kosong. Halaman tanpa judul sulit ditemukan dan dibagikan.' } })
  else if (len(title) > TITLE_TARGET) out.push({ level: 'warn', message: { en: `Title is ${len(title)} characters. Aim for about ${TITLE_TARGET}; longer titles are cut in search results.`, id: `Judul ${len(title)} karakter. Targetkan sekitar ${TITLE_TARGET}; judul lebih panjang terpotong di hasil pencarian.` } })
  if (!desc) out.push({ level: 'warn', message: { en: 'Description is empty. Search engines will pick a snippet from the page.', id: 'Deskripsi kosong. Mesin pencari akan mengambil cuplikan dari halaman.' } })
  else if (len(desc) > DESC_TARGET) out.push({ level: 'warn', message: { en: `Description is ${len(desc)} characters. Aim for about ${DESC_TARGET}.`, id: `Deskripsi ${len(desc)} karakter. Targetkan sekitar ${DESC_TARGET}.` } })
  if (input.canonical.trim() && !isAbsoluteHttp(input.canonical.trim())) out.push({ level: 'error', message: { en: 'Canonical must be an absolute http(s) URL, for example https://example.com/page.', id: 'Canonical harus URL http(s) lengkap, misalnya https://example.com/halaman.' } })
  if (input.image.trim() && !isAbsoluteHttp(input.image.trim())) out.push({ level: 'error', message: { en: 'Image must be an absolute http(s) URL. Relative paths do not work for social cards.', id: 'Gambar harus URL http(s) lengkap. Path relatif tidak berfungsi untuk kartu sosial.' } })
  if (!input.image.trim()) out.push({ level: 'info', message: { en: 'No image: social cards will show without a picture. Use about 1200 x 630 px.', id: 'Tanpa gambar: kartu sosial tampil tanpa foto. Gunakan sekitar 1200 x 630 px.' } })
  return out
}

/** Head tags as HTML lines. Values are escaped. Empty optional values are skipped. */
export function buildHead(input: SeoInput): string {
  const title = input.title.trim()
  const desc = input.description.trim()
  const canonical = input.canonical.trim()
  const image = input.image.trim()
  const site = input.siteName.trim()
  const locale = input.locale.trim()
  const lines: string[] = []
  if (title) lines.push(`<title>${escapeHtml(title)}</title>`)
  if (desc) lines.push(`<meta name="description" content="${escapeHtml(desc)}" />`)
  if (canonical) lines.push(`<link rel="canonical" href="${escapeHtml(canonical)}" />`)
  if (title) lines.push(`<meta property="og:title" content="${escapeHtml(title)}" />`)
  if (desc) lines.push(`<meta property="og:description" content="${escapeHtml(desc)}" />`)
  lines.push('<meta property="og:type" content="website" />')
  if (canonical) lines.push(`<meta property="og:url" content="${escapeHtml(canonical)}" />`)
  if (image) lines.push(`<meta property="og:image" content="${escapeHtml(image)}" />`)
  if (site) lines.push(`<meta property="og:site_name" content="${escapeHtml(site)}" />`)
  if (locale) lines.push(`<meta property="og:locale" content="${escapeHtml(locale)}" />`)
  lines.push(`<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" />`)
  if (title) lines.push(`<meta name="twitter:title" content="${escapeHtml(title)}" />`)
  if (desc) lines.push(`<meta name="twitter:description" content="${escapeHtml(desc)}" />`)
  if (image) lines.push(`<meta name="twitter:image" content="${escapeHtml(image)}" />`)
  return lines.join('\n')
}
