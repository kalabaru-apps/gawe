/**
 * User-Agent string parser: browser, engine, OS and device class by heuristics. Pure, no DOM.
 * ponytail: regex rules, not a full UA database. Add ua-parser-js when the rule list grows past this.
 * 'Unknown' in browser, engine and os means no pattern matched; the component translates it.
 */
import type { Bi } from '../security/strength.ts'

export type DeviceClass = 'desktop' | 'phone' | 'tablet' | 'bot' | 'unknown'

export interface UaInfo {
  browser: string
  browserVersion: string
  engine: string
  os: string
  osVersion: string
  device: DeviceClass
}

const BROWSERS: Array<[string, RegExp]> = [
  ['Edge', /Edg(?:e|A|iOS)?\/([\d.]+)/],
  ['Opera', /OPR\/([\d.]+)/],
  ['Samsung Internet', /SamsungBrowser\/([\d.]+)/],
  ['Chrome', /CriOS\/([\d.]+)/],
  ['Firefox', /FxiOS\/([\d.]+)/],
  ['Firefox', /Firefox\/([\d.]+)/],
  ['Chrome', /Chrome\/([\d.]+)/],
  ['Safari', /Version\/([\d.]+).*Safari\//],
  ['Internet Explorer', /(?:MSIE |rv:)([\d.]+).*Trident|Trident\/.*rv:([\d.]+)/],
]

const BOT = /bot|crawler|spider|curl|wget|httpclient/i
const WIN_NT: Record<string, string> = { '5.1': 'XP', '6.1': '7', '6.2': '8', '6.3': '8.1', '10.0': '10 or 11' }

export function parseUa(ua: string): UaInfo {
  const s = ua.trim()
  const out: UaInfo = { browser: 'Unknown', browserVersion: '', engine: 'Unknown', os: 'Unknown', osVersion: '', device: 'unknown' }
  if (!s) return out

  if (BOT.test(s)) {
    const bot = s.match(/(Googlebot|bingbot|Baiduspider|YandexBot|DuckDuckBot|facebookexternalhit|Twitterbot)\/?([\d.]*)/i)
    out.browser = bot ? bot[1] : 'Bot'
    out.browserVersion = bot?.[2] ?? ''
    out.device = 'bot'
  }

  for (const [name, re] of BROWSERS) {
    const m = s.match(re)
    if (m && out.browser === 'Unknown') {
      out.browser = name
      out.browserVersion = m[1] ?? m[2] ?? ''
      break
    }
  }
  if (out.browser === 'Unknown' && /Gecko\/\d/.test(s) && /Firefox/.test(s)) out.browser = 'Firefox'

  if (/Trident|MSIE/.test(s)) out.engine = 'Trident'
  else if (/Gecko\/\d/.test(s) && !/AppleWebKit/.test(s)) out.engine = 'Gecko'
  else if (/AppleWebKit/.test(s)) out.engine = /Chrome|Edg|OPR|SamsungBrowser|CriOS/.test(s) ? 'Blink' : 'WebKit'

  const ios = s.match(/(iPhone|iPad|iPod)[^)]*?OS (\d+(?:_\d+)*)/)
  const android = s.match(/Android (\d+(?:\.\d+)*)/)
  const win = s.match(/Windows NT (\d+\.\d+)/)
  if (ios) {
    out.os = 'iOS'
    out.osVersion = ios[2].replace(/_/g, '.')
  } else if (android) {
    out.os = 'Android'
    out.osVersion = android[1]
  } else if (win) {
    out.os = 'Windows'
    out.osVersion = WIN_NT[win[1]] ?? win[1]
  } else if (/Mac OS X/.test(s)) {
    out.os = 'macOS'
    const mac = s.match(/Mac OS X (\d+(?:[_.]\d+)*)/)
    out.osVersion = mac ? mac[1].replace(/_/g, '.') : ''
  } else if (/CrOS/.test(s)) {
    out.os = 'ChromeOS'
  } else if (/Ubuntu/.test(s)) {
    out.os = 'Ubuntu'
  } else if (/Linux/.test(s)) {
    out.os = 'Linux'
  }

  if (out.device !== 'bot') {
    if (/iPad|Tablet/.test(s) || (android && !/Mobile/.test(s))) out.device = 'tablet'
    else if (/iPhone|iPod|Mobile/.test(s)) out.device = 'phone'
    else out.device = 'desktop'
  }
  return out
}

export const SAMPLE_UAS: Array<{ label: Bi; ua: string }> = [
  { label: { en: 'Chrome on Windows', id: 'Chrome di Windows' }, ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' },
  { label: { en: 'Safari on iPhone', id: 'Safari di iPhone' }, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' },
  { label: { en: 'Firefox on Ubuntu', id: 'Firefox di Ubuntu' }, ua: 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0' },
  { label: { en: 'Edge on Windows', id: 'Edge di Windows' }, ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0' },
  { label: { en: 'Chrome on Android', id: 'Chrome di Android' }, ua: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36' },
]
