/**
 * Recognise what a pasted value is, and which existing tool handles it.
 * Pure. Only proposes tools that exist in this build (ids from src/config/tools.ts).
 */

export interface Detection {
  toolId: string
  /** Short reason shown to the user, in plain English */
  reason: string
  confidence: 'high' | 'medium'
}

const b64url = /^[A-Za-z0-9_-]+$/

function isJson(s: string): boolean {
  if (!/^[\[{]/.test(s)) return false
  try { JSON.parse(s); return true } catch { return false }
}

export function detect(raw: string): Detection[] {
  const s = raw.trim()
  if (!s) return []
  const out: Detection[] = []
  const add = (toolId: string, reason: string, confidence: Detection['confidence'] = 'high') =>
    out.push({ toolId, reason, confidence })

  // JWT: three base64url segments, header decodes to JSON with "alg"
  const parts = s.split('.')
  if (parts.length === 3 && parts.every((p) => p.length > 0 && b64url.test(p)) && s.startsWith('eyJ')) {
    add('jwt-decoder', 'Looks like a JWT (three dot-separated parts)')
  }
  // JSON object or array
  if (isJson(s)) add('json-formatter', 'Valid JSON')
  // UUID
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) add('uuid-ulid', 'Looks like a UUID')
  // Unix timestamp (seconds or milliseconds)
  if (/^\d{10}$|^\d{13}$/.test(s)) add('timestamp-converter', 'Looks like a Unix timestamp')
  // URL
  if (/^https?:\/\/\S+$/i.test(s)) add('url-html-encode', 'Looks like a URL')
  // Hex colour
  if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) add('color-converter', 'Looks like a hex colour')
  // IPv4 address or CIDR
  if (/^(\d{1,3}\.){3}\d{1,3}(\/\d{1,2})?$/.test(s)) add('subnet-calculator', 'Looks like an IPv4 address or CIDR block')
  // Cron: five fields
  if (/^(\S+\s+){4}\S+$/.test(s) && /^[\d*\/,\-?LW#A-Za-z]+$/.test(s.replace(/\s+/g, '')) && s.split(/\s+/).every((f) => /^[\d*\/,\-?LW#]+$|^[A-Za-z]{3}$/.test(f)) && /[*\/]|\d/.test(s)) {
    add('cron-builder', 'Looks like a five-field cron expression', 'medium')
  }
  // SQL statement
  if (/^\s*(select|insert|update|delete|create|alter|drop|with)\b/i.test(s) && /\b(from|into|table|set|values|where)\b/i.test(s)) {
    add('sql-formatter', 'Looks like an SQL statement')
  }
  // CSV: at least two lines with the same number (>= 1) of commas
  const lines = s.split(/\r?\n/).filter((l) => l.trim() !== '')
  if (lines.length >= 2) {
    const counts = lines.slice(0, 20).map((l) => (l.match(/,/g) ?? []).length)
    if (counts[0] > 0 && counts.every((c) => c === counts[0])) add('csv-editor', 'Looks like CSV (same number of commas on each line)', 'medium')
  }
  // Base64 (only when clearly not plain text: no spaces, decodes, length multiple of 4)
  if (s.length >= 16 && !/\s/.test(s) && s.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(s) && !/^\d+$/.test(s)) {
    try {
      atobSafe(s)
      add('base64', 'Looks like Base64', 'medium')
    } catch { /* not base64 */ }
  }
  return out
}

function atobSafe(s: string): string {
  if (typeof atob === 'function') return atob(s)
  return Buffer.from(s, 'base64').toString('binary')
}
