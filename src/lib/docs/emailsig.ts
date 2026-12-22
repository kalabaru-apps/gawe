/** Email signature HTML builder. Nested tables and inline styles only, so Outlook and Gmail keep the layout. Pure logic. */

export type SigLayout = 'classic' | 'split' | 'compact' | 'banner'

export interface Social {
  label: string
  url: string
}

export interface SigData {
  name: string
  title: string
  company: string
  phone: string
  mobile: string
  email: string
  website: string
  address: string
  socials: Social[]
  /** https URL of a logo or photo. Data URLs do not show in most email clients. */
  image: string
  imageW: number
  imageH: number
  disclaimer: string
  accent: string
  font: string
  size: number
  layout: SigLayout
}

export const FONTS: Record<string, string> = {
  Arial: 'Arial, Helvetica, sans-serif',
  Georgia: 'Georgia, serif',
  Verdana: 'Verdana, Geneva, sans-serif',
  'Trebuchet MS': "'Trebuchet MS', Helvetica, sans-serif",
  Tahoma: 'Tahoma, Geneva, sans-serif',
}

export const SAMPLE: SigData = {
  name: 'Alex Rivera',
  title: 'Product Designer',
  company: 'Northwind Studio',
  phone: '+1 555 010 2030',
  mobile: '',
  email: 'alex@northwind.example',
  website: 'northwind.example',
  address: '12 Harbor Street, Portland',
  socials: [{ label: 'LinkedIn', url: 'linkedin.com/in/alexrivera' }],
  image: '',
  imageW: 96,
  imageH: 96,
  disclaimer: '',
  accent: '#2563eb',
  font: 'Arial',
  size: 14,
  layout: 'classic',
}

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

/** Returns a safe https URL, or '' when the input is empty, has spaces, or uses another scheme (javascript:, data:, ...). */
export function normUrl(u: string): string {
  const s = u.trim()
  if (!s || /\s/.test(s)) return ''
  if (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^https?:\/\//i.test(s)) return ''
  const full = /^https?:\/\//i.test(s) ? s.replace(/^http:\/\//i, 'https://') : /^\/\//.test(s) ? `https:${s}` : `https://${s}`
  return /^https:\/\/[^/?#]+\.[^/?#]+|^https:\/\/localhost/i.test(full) ? full : ''
}

const validEmail = (e: string) => /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(e.trim())
const telDigits = (p: string) => p.replace(/[^\d+]/g, '')
const hex = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#2563eb')
const clamp = (n: number, lo: number, hi: number, d: number) => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d)

const TABLE = 'role="presentation" cellpadding="0" cellspacing="0" border="0"'

function build(d: SigData) {
  const a = hex(d.accent)
  const s = clamp(d.size, 11, 18, 14)
  const text = '#333333'
  const link = (href: string, label: string, color = text) => `<a href="${esc(href)}" style="color:${color};text-decoration:none;">${esc(label)}</a>`
  const lab = (l: string) => `<span style="color:${a};font-weight:bold;">${l}</span>&nbsp;`

  const nameH = d.name.trim() ? `<span style="font-size:${s + 5}px;font-weight:bold;color:${a};">${esc(d.name.trim())}</span>` : ''
  const tcText = [d.title, d.company].map((x) => x.trim()).filter(Boolean).map(esc).join(' | ')
  const tcH = tcText ? `<span style="color:#555555;">${tcText}</span>` : ''

  const contacts: string[] = []
  if (d.phone.trim()) contacts.push(`${lab('T')}${link('tel:' + telDigits(d.phone), d.phone.trim())}`)
  if (d.mobile.trim()) contacts.push(`${lab('M')}${link('tel:' + telDigits(d.mobile), d.mobile.trim())}`)
  if (d.email.trim()) contacts.push(`${lab('E')}${validEmail(d.email) ? link('mailto:' + d.email.trim(), d.email.trim()) : esc(d.email.trim())}`)
  const site = normUrl(d.website)
  if (d.website.trim()) contacts.push(`${lab('W')}${site ? link(site, d.website.trim().replace(/^https?:\/\//i, '')) : esc(d.website.trim())}`)
  if (d.address.trim()) contacts.push(`<span style="color:#555555;">${esc(d.address.trim())}</span>`)

  const socials = d.socials
    .slice(0, 5)
    .map((x) => ({ label: x.label.trim(), href: normUrl(x.url) }))
    .filter((x) => x.label && x.href)
    .map((x) => link(x.href, x.label, a))
  const socialsH = socials.join(' &nbsp;|&nbsp; ')

  const imgUrl = normUrl(d.image)
  const w = clamp(d.imageW, 16, 300, 96)
  const h = clamp(d.imageH, 16, 300, 96)
  const img = imgUrl
    ? `<img src="${esc(imgUrl)}" alt="${esc(d.company.trim() || d.name.trim() || 'Logo')}" width="${w}" height="${h}" style="display:block;border:0;width:${w}px;height:${h}px;">`
    : ''

  const tr = (inner: string, pad = 3) => (inner ? `<tr><td style="padding:${pad}px 0 0 0;">${inner}</td></tr>` : '')
  const block = (rows: string[]) => `<table ${TABLE}>${rows.join('')}</table>`
  const textRows = [tr(nameH, 0), tr(tcH), ...contacts.map((c) => tr(c, 2)), tr(socialsH, 6)]

  let body = ''
  switch (d.layout) {
    case 'split': {
      const left = img ? `<td valign="top" style="padding:0 16px 0 0;border-right:2px solid ${a};">${img}</td>` : ''
      body = `<table ${TABLE}><tr>${left}<td valign="top" style="padding:0 0 0 ${img ? 16 : 0}px;${img ? '' : `border-left:2px solid ${a};padding-left:12px;`}">${block(textRows)}</td></tr></table>`
      break
    }
    case 'compact': {
      const line = [nameH, tcText ? `<span style="color:#555555;">${tcText}</span>` : '', ...contacts, socialsH].filter(Boolean).join(' &nbsp;|&nbsp; ')
      const left = img ? `<td valign="middle" style="padding:0 12px 0 0;">${img}</td>` : ''
      body = `<table ${TABLE}><tr>${left}<td valign="middle">${line}</td></tr></table>`
      break
    }
    case 'banner': {
      const barText = [nameH && nameH.replace(`color:${a};`, 'color:#ffffff;'), tcText && `<span style="color:#ffffff;">${tcText}</span>`].filter(Boolean).join('<br>')
      const left = img ? `<td valign="middle" style="padding:0 12px 0 0;">${img}</td>` : ''
      const bar = barText ? `<tr><td bgcolor="${a}" style="background-color:${a};padding:10px 14px;"><table ${TABLE}><tr>${left}<td valign="middle">${barText}</td></tr></table></td></tr>` : ''
      const below = [...contacts.map((c) => tr(c, 2)), tr(socialsH, 6)].join('')
      body = `<table ${TABLE}>${bar}<tr><td style="padding:8px 14px 0 14px;">${block([below])}</td></tr></table>`
      break
    }
    default:
      body = block([img ? tr(img, 0) : '', `<tr><td style="padding:${img ? 8 : 0}px 0 0 0;">${block(textRows)}</td></tr>`])
  }

  const dis = d.disclaimer.trim()
    ? `<tr><td style="padding:12px 0 0 0;font-size:${Math.max(10, s - 3)}px;line-height:1.3;color:#888888;">${esc(d.disclaimer.trim()).replace(/\r?\n/g, '<br>')}</td></tr>`
    : ''
  return `<table ${TABLE} style="font-family:${FONTS[d.font] ?? FONTS.Arial};font-size:${s}px;line-height:1.4;color:${text};"><tr><td>${body}</td></tr>${dis}</table>`
}

export const buildSignature = (d: SigData): string => build(d)

/** Plain-text fallback for the clipboard. */
export function signatureText(d: SigData): string {
  return [
    d.name,
    [d.title, d.company].map((x) => x.trim()).filter(Boolean).join(' | '),
    d.phone && `T ${d.phone}`,
    d.mobile && `M ${d.mobile}`,
    d.email && `E ${d.email}`,
    d.website,
    d.address,
    ...d.socials.filter((x) => x.label.trim() && x.url.trim()).map((x) => `${x.label}: ${x.url}`),
  ]
    .map((x) => (x || '').trim())
    .filter(Boolean)
    .join('\n')
}
