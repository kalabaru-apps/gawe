// Markdown/HTML to printable HTML. Pure except that the caller may pass a DOM sanitiser (DOMPurify) in the browser.
import { marked } from 'marked'

export type PageSize = 'A4' | 'Letter' | 'A5'
export const PAGE_MM: Record<PageSize, [number, number]> = { A4: [210, 297], Letter: [215.9, 279.4], A5: [148, 210] }

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

export function markdownToHtml(src: string): string {
  return marked.parse(src, { gfm: true, async: false }) as string
}

const BAD_BLOCK = /<\s*(script|iframe|object|embed|frame|frameset|style|noscript|template|svg|math)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi
const BAD_VOID = /<\s*\/?\s*(script|iframe|object|embed|frame|link|meta|base|form)\b[^>]*>/gi
const EVENT_ATTR = /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi
const JS_URL = /(href|src|xlink:href|action|formaction)\s*=\s*(?:"\s*(?:javascript|vbscript):[^"]*"|'\s*(?:javascript|vbscript):[^']*'|\s*(?:javascript|vbscript):[^\s>]*)/gi

/**
 * Pure removal of active content: script-like blocks, void/dangerous tags, on* handlers, javascript: URLs.
 * ponytail: regex, not a parser. Browser path also runs DOMPurify (see safeHtml). Add a real parser when untrusted imports matter.
 */
export function stripActive(html: string): string {
  let out = html
  for (let i = 0; i < 4; i++) {
    const prev = out
    out = out.replace(BAD_BLOCK, '').replace(BAD_VOID, '').replace(EVENT_ATTR, '').replace(JS_URL, '$1="#"')
    if (out === prev) break
  }
  return out
}

/** Pure strip always; optional DOM sanitiser (e.g. DOMPurify.sanitize) runs on top when supplied. */
export function safeHtml(html: string, domSanitize?: (s: string) => string): string {
  const stripped = stripActive(html)
  return domSanitize ? domSanitize(stripped) : stripped
}

export interface PrintOpts {
  pageSize: PageSize
  orientation: 'portrait' | 'landscape'
  marginMm: number
  title: string
  /** preview: draw the page width on screen; print: @page rules only */
  preview?: boolean
}

/** Self-contained document: inline CSS only, no network resources. */
export function printDocument(body: string, o: PrintOpts): string {
  const [pw, ph] = PAGE_MM[o.pageSize]
  const [w, h] = o.orientation === 'landscape' ? [ph, pw] : [pw, ph]
  const screen = o.preview
    ? `body{width:${w}mm;min-height:${h}mm;max-width:100%;margin:0 auto;padding:${o.marginMm}mm;box-sizing:border-box;background:#fff}`
    : ''
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(o.title)}</title><style>
@page{size:${o.pageSize} ${o.orientation};margin:${o.marginMm}mm}
html,body{margin:0;background:#fff;color:#111;font:11pt/1.5 Georgia,"Times New Roman",serif}
${screen}
h1,h2,h3{line-height:1.25;page-break-after:avoid}
img{max-width:100%;height:auto}
table{border-collapse:collapse;width:100%;margin:.6em 0}
th,td{border:1px solid #777;padding:4px 6px;text-align:left;vertical-align:top}
th{background:#eee}
pre,code{font-family:Consolas,"Courier New",monospace;font-size:9.5pt}
pre{white-space:pre-wrap;word-break:break-word;background:#f4f4f4;padding:6px}
blockquote{margin:.6em 0;padding-left:.8em;border-left:3px solid #999;color:#333}
tr,pre,blockquote,figure{page-break-inside:avoid}
a{color:#111}
</style></head><body>${body}</body></html>`
}
