/** Single-file link-in-bio page. No scripts, no external resources; every user value is escaped. */

export interface LinkItem { label: string; url: string }
export interface BioInput { name: string; bio: string; links: LinkItem[] }

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

/** Only http, https and mailto links. Adds https:// when the user typed a bare domain. */
export function safeUrl(raw: string): string | null {
  const t = raw.trim()
  if (!t) return null
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`
  try {
    const u = new URL(withScheme)
    return ['http:', 'https:', 'mailto:'].includes(u.protocol) ? u.href : null
  } catch {
    return null
  }
}

export function buildLinkBioHtml(input: BioInput, lang: 'id' | 'en' = 'id'): string {
  const name = escapeHtml(input.name.trim() || (lang === 'id' ? 'Nama Anda' : 'Your name'))
  const bio = escapeHtml(input.bio.trim())
  const buttons = input.links
    .map((l) => ({ label: l.label.trim(), href: safeUrl(l.url) }))
    .filter((l): l is { label: string; href: string } => Boolean(l.label && l.href))
    .map((l) => `    <a class="btn" href="${escapeHtml(l.href)}" rel="noopener noreferrer">${escapeHtml(l.label)}</a>`)
    .join('\n')
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name}</title>
<style>
:root { color-scheme: light dark; }
body { margin: 0; min-height: 100vh; display: flex; justify-content: center; padding: 32px 16px; box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: #f4f4f5; color: #18181b; }
main { width: 100%; max-width: 440px; text-align: center; }
h1 { font-size: 1.5rem; margin: 0 0 8px; }
p { margin: 0 0 24px; line-height: 1.5; white-space: pre-line; }
.btn { display: block; margin: 0 0 12px; padding: 14px 16px; min-height: 44px; box-sizing: border-box; border-radius: 12px; background: #18181b; color: #fff; text-decoration: none; font-weight: 600; }
@media (prefers-color-scheme: dark) { body { background: #09090b; color: #fafafa; } .btn { background: #fafafa; color: #09090b; } }
</style>
</head>
<body>
<main>
  <h1>${name}</h1>
  <p>${bio}</p>
${buttons}
</main>
</body>
</html>
`
}
