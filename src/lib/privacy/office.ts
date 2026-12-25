// Office (OOXML: .docx, .xlsx, .pptx) metadata cleaner logic. Pure string work: no DOM, no zip library, runs in Node for checks.
// The caller unzips (JSZip) and rezips. This file only decides what to blank, drop or unwrap.
// ponytail: regex edits on Office's regular XML, not a full XML parser. Add a real parser when a file with unusual XML layout breaks.
// ponytail: tracked changes and comments are handled in word/document.xml only (not headers, footers, footnotes). Add those parts when needed.
// ponytail: no moveFrom/moveTo or pPrChange/rPrChange handling. Add when a tracked-move or formatting-change file shows up.

export type PropKey = 'creator' | 'lastModifiedBy' | 'title' | 'subject' | 'keywords' | 'description'
  | 'revision' | 'created' | 'modified' | 'lastPrinted' | 'company' | 'manager'

export const PROP_TAGS: Record<PropKey, { part: 'core' | 'app'; tag: string; label: string }> = {
  creator: { part: 'core', tag: 'dc:creator', label: 'Author (creator)' },
  lastModifiedBy: { part: 'core', tag: 'cp:lastModifiedBy', label: 'Last modified by' },
  title: { part: 'core', tag: 'dc:title', label: 'Title' },
  subject: { part: 'core', tag: 'dc:subject', label: 'Subject' },
  keywords: { part: 'core', tag: 'cp:keywords', label: 'Keywords' },
  description: { part: 'core', tag: 'dc:description', label: 'Comments (description)' },
  revision: { part: 'core', tag: 'cp:revision', label: 'Revision number' },
  created: { part: 'core', tag: 'dcterms:created', label: 'Created date' },
  modified: { part: 'core', tag: 'dcterms:modified', label: 'Modified date' },
  lastPrinted: { part: 'core', tag: 'cp:lastPrinted', label: 'Last printed' },
  company: { part: 'app', tag: 'Company', label: 'Company' },
  manager: { part: 'app', tag: 'Manager', label: 'Manager' },
}

export interface PartResult { xml: string; cleared: string[] }
export interface DocumentResult { xml: string; ins: number; del: number; vanish: number; comments: number }
export interface ReportLine { part: string; action: string; count: number }
export interface CleanPackageResult { texts: Record<string, string>; removed: string[]; report: ReportLine[] }

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decode = (s: string) => s.replace(/&(amp|lt|gt|quot|apos);/g, (_m, e) => ENTITIES[e])

/** Text of the first element with this tag name, or '' when absent. */
export function readProp(xml: string, tag: string): string {
  const m = new RegExp(`<${esc(tag)}(?:\\s[^>]*)?>([\\s\\S]*?)</${esc(tag)}>`).exec(xml)
  return m ? decode(m[1]) : ''
}

/** Empty every listed element's text, keep the element. Returns the tags that had text. */
function blankTags(xml: string, tags: string[]): PartResult {
  const cleared: string[] = []
  let out = xml
  for (const tag of tags) {
    const re = new RegExp(`<(${esc(tag)})(\\s[^>]*)?>([\\s\\S]*?)</${esc(tag)}>`, 'g')
    out = out.replace(re, (_m, t: string, attrs: string = '', inner: string) => {
      if (inner.length) cleared.push(tag)
      return `<${t}${attrs}></${t}>`
    })
  }
  return { xml: out, cleared }
}

/** docProps/core.xml: author, last editor, title, subject, keywords, comments, revision and dates. Shell kept. */
export function cleanCoreXml(xml: string): PartResult {
  return blankTags(xml, propTags('core'))
}

/** docProps/app.xml: Company and Manager. */
export function cleanAppXml(xml: string): PartResult {
  return blankTags(xml, propTags('app'))
}

function propTags(part: 'core' | 'app'): string[] {
  return (Object.values(PROP_TAGS) as { part: string; tag: string }[]).filter((p) => p.part === part).map((p) => p.tag)
}

/**
 * word/document.xml: unwrap tracked insertions (keep the text), drop tracked deletions (with their text),
 * drop runs with hidden text (w:vanish), drop comment anchors and comment reference runs.
 */
export function cleanDocumentXml(xml: string): DocumentResult {
  let out = xml
  let vanish = 0
  let del = 0
  let ins = 0
  let comments = 0
  const RUN_END = '(?:(?!<\\/w:r>)[\\s\\S])*?'

  out = out.replace(new RegExp(`<w:r\\b[^>]*>${RUN_END}<w:vanish(?:\\s+w:val="(?:1|true|on)")?\\s*\\/>${RUN_END}<\\/w:r>`, 'g'), () => { vanish++; return '' })
  out = out.replace(new RegExp(`<w:r\\b[^>]*>${RUN_END}<w:commentReference\\b[^>]*\\/>${RUN_END}<\\/w:r>`, 'g'), () => { comments++; return '' })
  out = out.replace(/<w:comment(?:RangeStart|RangeEnd)\b[^>]*\/>/g, () => { comments++; return '' })

  out = out.replace(/<w:del\b[^>]*?(?<!\/)>[\s\S]*?<\/w:del>/g, () => { del++; return '' })
  out = out.replace(/<w:del\b[^>]*\/>/g, () => { del++; return '' })
  out = out.replace(/<w:ins\b[^>]*\/>/g, () => { ins++; return '' })
  out = out.replace(/<w:ins\b[^>]*?(?<!\/)>/g, () => { ins++; return '' })
  out = out.replace(/<\/w:ins>/g, '')

  return { xml: out, ins, del, vanish, comments }
}

/** Read all cleaning-relevant properties, for the before/after table. */
export function readProps(texts: Record<string, string>): Record<PropKey, string> {
  const core = texts['docProps/core.xml'] ?? ''
  const app = texts['docProps/app.xml'] ?? ''
  const out = {} as Record<PropKey, string>
  for (const key of Object.keys(PROP_TAGS) as PropKey[]) {
    const p = PROP_TAGS[key]
    out[key] = readProp(p.part === 'core' ? core : app, p.tag)
  }
  return out
}

// Parts that carry comments, comment authors, or people lists (names of reviewers).
const COMMENT_PART = /(^|\/)(comments(Extended|Ids|Extensible)?\d*\.xml|commentAuthors\.xml|authors\.xml|people\.xml)$|(^|\/)(threadedComments|comments|persons)\//i
const THUMBNAIL = /^docProps\/thumbnail\.[a-z]+$/i
const CUSTOM_PROPS = /^docProps\/custom\.xml$/i

/** Resolve a relationship Target against the folder that holds its .rels file. */
export function resolveTarget(baseDir: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1)
  const out: string[] = []
  for (const seg of (baseDir + target).split('/')) {
    if (seg === '' || seg === '.') continue
    if (seg === '..') out.pop()
    else out.push(seg)
  }
  return out.join('/')
}

/**
 * Whole-package pass. `texts` holds the XML/rels parts (name to content). `names` lists every zip entry,
 * binary ones included, so the thumbnail is dropped too. Returns the text parts to keep, the zip names to drop,
 * and a per-part report.
 */
export function cleanPackage(texts: Record<string, string>, names: string[]): CleanPackageResult {
  const report: ReportLine[] = []
  const removed = new Map<string, string>()
  for (const n of names) {
    if (COMMENT_PART.test(n)) removed.set(n, 'comment or reviewer part dropped')
    else if (THUMBNAIL.test(n)) removed.set(n, 'preview thumbnail dropped')
    else if (CUSTOM_PROPS.test(n)) removed.set(n, 'custom properties dropped')
  }
  for (const [n, what] of removed) report.push({ part: n, action: what, count: 1 })

  const out: Record<string, string> = {}
  for (const [n, xml] of Object.entries(texts)) {
    if (removed.has(n)) continue
    out[n] = xml
  }

  // Relationships pointing at dropped parts.
  for (const n of Object.keys(out)) {
    if (!n.endsWith('.rels')) continue
    const baseDir = n.replace(/_rels\/[^/]*\.rels$/, '')
    let dropped = 0
    out[n] = out[n].replace(/<Relationship\b[^>]*\/>/g, (el) => {
      const t = /Target="([^"]*)"/.exec(el)?.[1]
      if (t === undefined || /TargetMode="External"/.test(el)) return el
      if (removed.has(resolveTarget(baseDir, decode(t)))) { dropped++; return '' }
      return el
    })
    if (dropped) report.push({ part: n, action: 'relationships to dropped parts removed', count: dropped })
  }

  // Content types overrides for dropped parts.
  const ct = '[Content_Types].xml'
  if (out[ct] !== undefined) {
    let dropped = 0
    out[ct] = out[ct].replace(/<Override\b[^>]*\/>/g, (el) => {
      const p = /PartName="\/?([^"]*)"/.exec(el)?.[1]
      if (p !== undefined && removed.has(p)) { dropped++; return '' }
      return el
    })
    if (dropped) report.push({ part: ct, action: 'content type overrides removed', count: dropped })
  }

  // Document body: tracked changes, hidden text, comment anchors.
  if (out['word/document.xml'] !== undefined) {
    const d = cleanDocumentXml(out['word/document.xml'])
    out['word/document.xml'] = d.xml
    if (d.ins) report.push({ part: 'word/document.xml', action: 'tracked insertions unwrapped (text kept)', count: d.ins })
    if (d.del) report.push({ part: 'word/document.xml', action: 'tracked deletions removed', count: d.del })
    if (d.vanish) report.push({ part: 'word/document.xml', action: 'hidden text runs removed', count: d.vanish })
    if (d.comments) report.push({ part: 'word/document.xml', action: 'comment anchors removed', count: d.comments })
  }

  // Document properties.
  for (const [n, fn, label] of [
    ['docProps/core.xml', cleanCoreXml, 'author, editor, title and date fields cleared'],
    ['docProps/app.xml', cleanAppXml, 'company and manager cleared'],
  ] as const) {
    if (out[n] === undefined) continue
    const r = fn(out[n])
    out[n] = r.xml
    if (r.cleared.length) report.push({ part: n, action: label, count: r.cleared.length })
  }

  return { texts: out, removed: [...removed.keys()], report }
}
