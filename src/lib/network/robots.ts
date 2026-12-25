/** robots.txt and sitemap.xml generation with validation. Pure. */

export interface RobotsGroup {
  agent: string
  allow: string[]
  disallow: string[]
  crawlDelay?: string // blank = none; non-standard, Google ignores it
}

export interface SitemapEntry {
  url: string
  lastmod?: string // YYYY-MM-DD or W3C datetime
  priority?: string // 0.0 to 1.0
}

// ponytail: one sitemap file, no sitemap index and no gzip. Add when a site passes 50,000 URLs.
export interface Issue { level: 'error' | 'warn' | 'info'; message: { en: string; id: string } }

/** XML text and attribute escaping. Ampersand first, so &amp; is not double-escaped. */
export function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
}

const isHttpUrl = (u: string) => {
  try {
    const x = new URL(u)
    return x.protocol === 'https:' || x.protocol === 'http:'
  } catch {
    return false
  }
}

export function validateRobots(groups: RobotsGroup[], sitemaps: SitemapEntry[]): Issue[] {
  const out: Issue[] = []
  if (groups.length === 0) out.push({ level: 'warn', message: { en: 'No rules. A robots.txt with no rules allows everything; add a User-agent group if that is not what you want.', id: 'Tanpa aturan. robots.txt tanpa aturan mengizinkan semua; tambahkan grup User-agent jika tidak diinginkan.' } })
  groups.forEach((g, i) => {
    const n = i + 1
    if (!g.agent.trim()) out.push({ level: 'error', message: { en: `Group ${n}: user agent is empty. Use * for all crawlers.`, id: `Grup ${n}: user agent kosong. Gunakan * untuk semua crawler.` } })
    if (/\s/.test(g.agent.trim())) out.push({ level: 'error', message: { en: `Group ${n}: user agent cannot contain spaces.`, id: `Grup ${n}: user agent tidak boleh berisi spasi.` } })
    for (const [kind, list] of [['Allow', g.allow], ['Disallow', g.disallow]] as const) {
      for (const raw of list) {
        const path = raw.trim()
        if (!path) continue
        if (!path.startsWith('/') && !path.startsWith('*')) out.push({ level: 'error', message: { en: `Group ${n}: ${kind} path "${path}" must start with /.`, id: `Grup ${n}: path ${kind} "${path}" harus diawali /.` } })
        if (/\s/.test(path)) out.push({ level: 'error', message: { en: `Group ${n}: ${kind} path "${path}" has a space. Encode it as %20.`, id: `Grup ${n}: path ${kind} "${path}" mengandung spasi. Tulis sebagai %20.` } })
      }
    }
    if (g.crawlDelay && g.crawlDelay.trim()) {
      if (!/^\d+$/.test(g.crawlDelay.trim())) out.push({ level: 'error', message: { en: `Group ${n}: Crawl-delay must be a whole number of seconds.`, id: `Grup ${n}: Crawl-delay harus bilangan bulat dalam detik.` } })
      else out.push({ level: 'info', message: { en: `Group ${n}: Google ignores Crawl-delay. Bing and some other crawlers respect it.`, id: `Grup ${n}: Google mengabaikan Crawl-delay. Bing dan beberapa crawler lain memakainya.` } })
    }
  })
  if (sitemaps.some((s) => s.url.trim() && !isHttpUrl(s.url.trim()))) out.push({ level: 'error', message: { en: 'Sitemap URLs must be absolute http(s) URLs.', id: 'URL sitemap harus URL http(s) lengkap.' } })
  return out
}

export function buildRobots(groups: RobotsGroup[], sitemaps: string[]): string {
  const blocks = groups.map((g) => {
    const lines = [`User-agent: ${g.agent.trim() || '*'}`]
    for (const a of g.allow) if (a.trim()) lines.push(`Allow: ${a.trim()}`)
    for (const d of g.disallow) if (d.trim()) lines.push(`Disallow: ${d.trim()}`)
    if (g.crawlDelay && g.crawlDelay.trim()) lines.push(`Crawl-delay: ${g.crawlDelay.trim()}`)
    return lines.join('\n')
  })
  const sm = sitemaps.map((s) => s.trim()).filter(Boolean).map((s) => `Sitemap: ${s}`)
  if (sm.length) blocks.push(sm.join('\n'))
  return blocks.join('\n\n') + '\n'
}

/** sitemap.xml. Escapes every value, so & in a URL becomes &amp;. */
export function buildSitemap(entries: SitemapEntry[]): string {
  const urls = entries
    .filter((e) => e.url.trim())
    .map((e) => {
      const parts = [`    <loc>${escapeXml(e.url.trim())}</loc>`]
      if (e.lastmod?.trim()) parts.push(`    <lastmod>${escapeXml(e.lastmod.trim())}</lastmod>`)
      if (e.priority?.trim()) parts.push(`    <priority>${escapeXml(e.priority.trim())}</priority>`)
      return `  <url>\n${parts.join('\n')}\n  </url>`
    })
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}${urls.length ? '\n' : ''}</urlset>\n`
}

export function validateSitemap(entries: SitemapEntry[]): Issue[] {
  const out: Issue[] = []
  const used = entries.filter((e) => e.url.trim())
  if (used.length > 50000) out.push({ level: 'error', message: { en: `${used.length} URLs. A sitemap file holds at most 50,000; split it and use a sitemap index.`, id: `${used.length} URL. Satu file sitemap memuat maksimal 50.000; pecah dan gunakan sitemap index.` } })
  const seen = new Set<string>()
  used.forEach((e, i) => {
    const u = e.url.trim()
    const n = i + 1
    if (!isHttpUrl(u)) out.push({ level: 'error', message: { en: `URL ${n} is not an absolute http(s) URL: ${u}`, id: `URL ${n} bukan URL http(s) lengkap: ${u}` } })
    if (seen.has(u)) out.push({ level: 'warn', message: { en: `URL ${n} is listed twice: ${u}`, id: `URL ${n} tercantum dua kali: ${u}` } })
    seen.add(u)
    if (e.lastmod?.trim() && !/^\d{4}-\d{2}-\d{2}(T[\d:.+\-Z]+)?$/.test(e.lastmod.trim())) out.push({ level: 'error', message: { en: `URL ${n}: lastmod must be YYYY-MM-DD.`, id: `URL ${n}: lastmod harus YYYY-MM-DD.` } })
    if (e.priority?.trim()) {
      const p = Number(e.priority.trim())
      if (!/^\d(\.\d+)?$/.test(e.priority.trim()) || p < 0 || p > 1) out.push({ level: 'error', message: { en: `URL ${n}: priority must be between 0.0 and 1.0.`, id: `URL ${n}: priority harus antara 0.0 dan 1.0.` } })
    }
  })
  return out
}
