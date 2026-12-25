export interface Heading { level: number; text: string; line: number; slug: string; setext: boolean }
export interface Issue { code: string; line: number; message: string; messageId: string }

const FENCE = /^ {0,3}(`{3,}|~{3,})/

/** Marks which lines sit inside fenced code. */
export function codeLines(lines: string[]): boolean[] {
  const out: boolean[] = []
  let fence: string | null = null
  for (const l of lines) {
    const m = FENCE.exec(l)
    if (fence) {
      out.push(true)
      if (m && m[1][0] === fence[0] && m[1].length >= fence.length && l.trim() === m[1]) fence = null
    } else if (m) {
      fence = m[1]
      out.push(true)
    } else out.push(false)
  }
  return out
}

/** Heading text with inline markdown removed (what GitHub slugs from). */
export function plainText(s: string): string {
  return s
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\[[^\]]*\]/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/(\*\*|__|\*|~~)/g, '')
    .replace(/(^|\s)_([^_]+)_(?=\s|$)/g, '$1$2')
    .replace(/<[^>]+>/g, '')
    .trim()
}

/** GitHub-style slug: lowercase, drop punctuation (keeps letters/digits of any script, _ and -), spaces to hyphens. */
export function slugify(text: string): string {
  return plainText(text).toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '').replace(/ /g, '-')
}

export function parseHeadings(md: string): Heading[] {
  const lines = md.replace(/\r\n?/g, '\n').split('\n')
  const code = codeLines(lines)
  const out: Omit<Heading, 'slug'>[] = []
  for (let i = 0; i < lines.length; i++) {
    if (code[i]) continue
    const atx = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/.exec(lines[i])
    if (atx) {
      out.push({ level: atx[1].length, text: (atx[2] ?? '').replace(/^#+$/, '').trim(), line: i + 1, setext: false })
      continue
    }
    const next = lines[i + 1]
    if (next !== undefined && !code[i + 1] && lines[i].trim() !== '' && /^ {0,3}(=+|-+)[ \t]*$/.test(next) &&
      !/^ {0,3}([-*+]|\d+[.)])\s/.test(lines[i]) && !/^ {0,3}>/.test(lines[i]) && (i === 0 || lines[i - 1].trim() === '' || /^ {0,3}#/.test(lines[i - 1]) === false)) {
      // setext only when the previous line is blank/start (paragraph continuation otherwise)
      if (i === 0 || lines[i - 1].trim() === '') {
        out.push({ level: next.trim()[0] === '=' ? 1 : 2, text: lines[i].trim(), line: i + 1, setext: true })
        i++
      }
    }
  }
  const seen = new Map<string, number>()
  return out.map((h) => {
    const base = slugify(h.text)
    const n = seen.get(base) ?? 0
    seen.set(base, n + 1)
    return { ...h, slug: n === 0 ? base : `${base}-${n}` }
  })
}

export interface TocOptions { minLevel?: number; maxLevel?: number; bullet?: '-' | '*' | '1.' }

export function buildToc(hs: Heading[], o: TocOptions = {}): string {
  const min = o.minLevel ?? 1
  const max = o.maxLevel ?? 6
  const bullet = o.bullet ?? '-'
  const list = hs.filter((h) => h.level >= min && h.level <= max && h.text)
  if (!list.length) return ''
  const stack: number[] = []
  return list.map((h) => {
    while (stack.length && stack[stack.length - 1] >= h.level) stack.pop()
    stack.push(h.level)
    return `${(bullet === '1.' ? '   ' : '  ').repeat(stack.length - 1)}${bullet} [${plainText(h.text)}](#${h.slug})`
  }).join('\n')
}

export const TOC_START = '<!-- toc -->'
export const TOC_END = '<!-- tocstop -->'

/** Replaces a `<!-- toc -->`..`<!-- tocstop -->` block, or a lone `<!-- toc -->` marker. Without marker, inserts after first H1 (or top). */
export function insertToc(md: string, toc: string): { text: string; where: 'block' | 'marker' | 'auto' } {
  const block = `${TOC_START}\n${toc}\n${TOC_END}`
  const re = /<!--\s*toc\s*-->[\s\S]*?<!--\s*tocstop\s*-->/i
  if (re.test(md)) return { text: md.replace(re, () => block), where: 'block' }
  const lone = /<!--\s*toc\s*-->/i
  if (lone.test(md)) return { text: md.replace(lone, () => block), where: 'marker' }
  const lines = md.split('\n')
  const h1 = parseHeadings(md).find((h) => h.level === 1)
  if (h1) {
    const at = h1.line + (h1.setext ? 1 : 0)
    lines.splice(at, 0, '', block)
    return { text: lines.join('\n'), where: 'auto' }
  }
  return { text: `${block}\n\n${md}`, where: 'auto' }
}

/** Flattens skipped ATX heading levels (h1 then h3 becomes h1 then h2). */
export function fixLevels(md: string): string {
  const lines = md.split('\n')
  let prev = 0
  const all = parseHeadings(md)
  for (const h of all) {
    const target = prev === 0 ? h.level : Math.min(h.level, prev + 1)
    if (!h.setext && target !== h.level) {
      lines[h.line - 1] = lines[h.line - 1].replace(/^( {0,3})#{1,6}/, `$1${'#'.repeat(target)}`)
    }
    prev = h.setext ? h.level : target
  }
  return lines.join('\n')
}

function stripInlineCode(s: string): string {
  return s.replace(/(`+)[^`]*?\1/g, (m) => ' '.repeat(m.length))
}

export function audit(md: string, o: { maxLength?: number } = {}): Issue[] {
  const maxLen = o.maxLength ?? 70
  const lines = md.replace(/\r\n?/g, '\n').split('\n')
  const code = codeLines(lines)
  const hs = parseHeadings(md)
  const out: Issue[] = []
  const add = (code_: string, line: number, message: string, messageId: string) => out.push({ code: code_, line, message, messageId })
  let prev = 0
  let h1 = 0
  const firstByText = new Map<string, Heading>()
  for (const h of hs) {
    if (prev && h.level > prev + 1) add('skipped-level', h.line, `Heading jumps from H${prev} to H${h.level}: "${h.text}"`, `Judul loncat dari H${prev} ke H${h.level}: "${h.text}"`)
    prev = h.level
    if (h.level === 1) {
      h1++
      if (h1 > 1) add('multiple-h1', h.line, `More than one H1: "${h.text}"`, `Lebih dari satu H1: "${h.text}"`)
    }
    if (!h.text) add('empty-heading', h.line, 'Empty heading', 'Judul kosong')
    else {
      if (h.text.length > maxLen) add('long-heading', h.line, `Heading is ${h.text.length} characters (over ${maxLen})`, `Judul ${h.text.length} karakter (lebih dari ${maxLen})`)
      if (/[.,;:!]$/.test(h.text)) add('trailing-punctuation', h.line, `Heading ends with punctuation: "${h.text}"`, `Judul diakhiri tanda baca: "${h.text}"`)
      const key = h.text.toLowerCase()
      const first = firstByText.get(key)
      if (first) add('duplicate-heading', h.line, `Duplicate heading "${h.text}" (first on line ${first.line})`, `Judul ganda "${h.text}" (pertama di baris ${first.line})`)
      else firstByText.set(key, h)
    }
  }
  if (hs.length && hs[0].level > 1) add('no-h1-first', hs[0].line, 'Document does not start with an H1', 'Dokumen tidak diawali H1')
  const slugs = new Set(hs.map((h) => h.slug))
  const defs = new Set<string>()
  lines.forEach((l, i) => {
    if (code[i]) return
    const d = /^ {0,3}\[([^\]]+)\]:\s*\S+/.exec(l)
    if (d) defs.add(d[1].toLowerCase().replace(/\s+/g, ' '))
  })
  lines.forEach((raw, i) => {
    if (code[i]) return
    if (/^ {0,3}\[[^\]]+\]:\s*\S+/.test(raw)) return
    const l = stripInlineCode(raw)
    const n = i + 1
    for (const m of l.matchAll(/(?<!!)\[[^\]]*\]\(#([^)\s]*)\)/g)) {
      let t = m[1]
      try { t = decodeURIComponent(t) } catch { /* keep raw */ }
      if (t && !slugs.has(t.toLowerCase())) add('broken-anchor', n, `In-page link #${m[1]} matches no heading`, `Tautan #${m[1]} tidak cocok dengan judul mana pun`)
    }
    for (const m of l.matchAll(/!?\[([^\]]*)\]\[([^\]]*)\]/g)) {
      const ref = (m[2] || m[1]).toLowerCase().replace(/\s+/g, ' ')
      if (ref && !defs.has(ref)) add('missing-reference', n, `Reference [${m[2] || m[1]}] has no definition`, `Referensi [${m[2] || m[1]}] belum didefinisikan`)
    }
    for (const m of l.matchAll(/!\[([^\]]*)\]\(/g)) {
      if (!m[1].trim()) add('image-no-alt', n, 'Image without alt text', 'Gambar tanpa teks alternatif')
    }
  })
  return out.sort((a, b) => a.line - b.line)
}
