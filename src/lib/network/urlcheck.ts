/** URL parts, query editing and common-mistake lint for the URL tool. Pure; uses the global URL API. */

/** Bilingual message: the component picks one with useInlineText. */
export interface Bi { en: string; id: string }

export interface UrlIssue {
  level: 'error' | 'warn' | 'info'
  code: string
  message: Bi
}

export interface UrlParts {
  protocol: string
  username: string
  password: string
  hostname: string
  port: string
  pathname: string
  search: string
  hash: string
  origin: string
}

/** Parse with the URL API. Returns an error message instead of throwing. */
export function parseParts(raw: string): { ok: true; url: URL; parts: UrlParts } | { ok: false; error: Bi } {
  const text = raw.trim()
  if (!text) return { ok: false, error: { en: 'Enter a URL to parse.', id: 'Masukkan URL untuk diurai.' } }
  try {
    const url = new URL(text)
    const parts: UrlParts = {
      protocol: url.protocol,
      username: url.username,
      password: url.password,
      hostname: url.hostname,
      port: url.port,
      pathname: url.pathname,
      search: url.search,
      hash: url.hash,
      origin: url.origin,
    }
    return { ok: true, url, parts }
  } catch {
    return {
      ok: false,
      error: {
        en: 'This is not a complete URL. Include the scheme, for example https://example.com',
        id: 'Ini bukan URL lengkap. Sertakan skema, misalnya https://example.com',
      },
    }
  }
}

/** Safe percent-decoding: reports a bad escape instead of throwing. */
export function safeDecode(s: string): { ok: true; value: string } | { ok: false; error: Bi } {
  try {
    return { ok: true, value: decodeURIComponent(s) }
  } catch {
    return {
      ok: false,
      error: { en: 'Bad escape sequence: a % must be followed by two hex digits.', id: 'Escape tidak valid: % harus diikuti dua digit heksadesimal.' },
    }
  }
}

/** Common mistakes in a pasted URL. pageHttps: the page this link lives on uses HTTPS. */
export function lintUrl(raw: string, pageHttps = false): UrlIssue[] {
  const issues: UrlIssue[] = []
  const text = raw.trim()
  if (/\s/.test(text)) {
    issues.push({
      level: 'error',
      code: 'space',
      message: {
        en: 'Spaces are not allowed. Write them as %20 (or + in a query value).',
        id: 'Spasi tidak boleh ada. Tulis sebagai %20 (atau + pada nilai query).',
      },
    })
  }
  const bad = text.match(/["<>\\^`{}|]/g)
  if (bad) {
    const shown = [...new Set(bad)].join(' ')
    issues.push({
      level: 'warn',
      code: 'unsafe-char',
      message: {
        en: `Unescaped characters found (${shown}). Percent-encode them, for example " as %22.`,
        id: `Karakter belum di-escape (${shown}). Ubah menjadi kode persen, misalnya " menjadi %22.`,
      },
    })
  }
  if (/[^\x00-\x7f]/.test(text)) {
    issues.push({
      level: 'info',
      code: 'non-ascii',
      message: {
        en: 'Non-ASCII characters. Browsers encode them as UTF-8 percent escapes; some old systems do not accept them.',
        id: 'Karakter non-ASCII. Browser mengubahnya menjadi escape persen UTF-8; sistem lama mungkin menolaknya.',
      },
    })
  }
  const parsed = parseParts(text)
  if (!parsed.ok) {
    issues.push({ level: 'error', code: 'invalid', message: parsed.error })
    return issues
  }
  const { url } = parsed
  if (url.hash.length > 1 && url.hash.indexOf('#', 1) !== -1) {
    issues.push({
      level: 'warn',
      code: 'double-hash',
      message: {
        en: 'More than one # found. Everything after the first # is the fragment, so the second # is part of it.',
        id: 'Ada lebih dari satu #. Semua setelah # pertama adalah fragmen, jadi # kedua ikut menjadi bagian fragmen.',
      },
    })
  }
  if (url.protocol === 'http:' && pageHttps) {
    issues.push({
      level: 'warn',
      code: 'mixed-content',
      message: {
        en: 'http: link on an https page. Browsers block it as mixed content. Use https:.',
        id: 'Tautan http: di halaman https. Browser memblokirnya sebagai mixed content. Gunakan https:.',
      },
    })
  }
  if (url.protocol === 'http:') {
    issues.push({
      level: 'info',
      code: 'http',
      message: {
        en: 'Plain http: traffic can be read by anyone on the network path. Prefer https:.',
        id: 'Lalu lintas http: bisa dibaca siapa pun di jalurnya. Lebih baik gunakan https:.',
      },
    })
  }
  if (/[^\x00-\x7f]/.test(url.hostname) || url.hostname.startsWith('xn--') || url.hostname.includes('.xn--')) {
    issues.push({
      level: 'info',
      code: 'idn',
      message: {
        en: 'Internationalised host. DNS uses the ASCII (punycode) form shown below.',
        id: 'Host internasional. DNS memakai bentuk ASCII (punycode) yang ditampilkan di bawah.',
      },
    })
  }
  if (url.search.includes('&&') || url.search.endsWith('&') || url.search.startsWith('?&')) {
    issues.push({
      level: 'info',
      code: 'empty-param',
      message: {
        en: 'Empty query parameters (&&). Usually harmless, but a common copy-paste leftover.',
        id: 'Parameter query kosong (&&). Biasanya tidak berbahaya, tetapi sisa salin-tempel yang umum.',
      },
    })
  }
  return issues
}

/** Query string into editable rows. Repeated keys stay separate rows. */
export function queryRows(search: string): { key: string; value: string }[] {
  const params = new URLSearchParams(search)
  return [...params.entries()].map(([key, value]) => ({ key, value }))
}

/** Rows back to a query string. Uses URLSearchParams, so spaces become + (form encoding). Blank keys are dropped. */
export function rowsToSearch(rows: { key: string; value: string }[]): string {
  const params = new URLSearchParams()
  for (const r of rows) if (r.key.trim()) params.append(r.key.trim(), r.value)
  const s = params.toString()
  return s ? `?${s}` : ''
}

/** Rebuild a full URL from raw text with a new query. Keeps the fragment. Null when the text is not a URL. */
export function withSearch(raw: string, rows: { key: string; value: string }[]): string | null {
  const parsed = parseParts(raw)
  if (!parsed.ok) return null
  const url = parsed.url
  url.search = rowsToSearch(rows)
  return url.toString()
}
