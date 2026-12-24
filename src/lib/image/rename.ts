/** Batch rename planner: tokens, rules, collisions, sanitising, EXIF bits. Pure, DOM-free. */

export interface FileInfo {
  name: string
  size: number
  modified: number
  w?: number
  h?: number
  make?: string
  model?: string
  iso?: number
  exifDate?: string // "YYYY:MM:DD HH:MM:SS"
}

export type CaseMode = 'lower' | 'upper' | 'title' | 'kebab' | 'snake'
export type SortMode = 'name' | 'modified' | 'exif'

export interface RenameOpts {
  tplOn: boolean
  template: string
  findOn: boolean
  find: string
  repl: string
  regex: boolean
  caseSens: boolean
  caseOn: boolean
  caseMode: CaseMode
  affixOn: boolean
  prefix: string
  suffix: string
  counterOn: boolean
  start: number
  step: number
  pad: number
  position: 'prefix' | 'suffix'
  sep: string
  extLower: boolean
  autoSuffix: boolean
  sort: SortMode
}

export const DEFAULT_OPTS: RenameOpts = {
  tplOn: false, template: '{exifDate}_{name}',
  findOn: false, find: '', repl: '', regex: false, caseSens: false,
  caseOn: false, caseMode: 'kebab',
  affixOn: false, prefix: '', suffix: '',
  counterOn: true, start: 1, step: 1, pad: 3, position: 'suffix', sep: '-',
  extLower: true, autoSuffix: true, sort: 'name',
}

export const TOKENS = ['{name}', '{ext}', '{n}', '{date}', '{time}', '{camera}', '{make}', '{model}', '{iso}', '{w}x{h}', '{exifDate}', '{modified}']

export function splitName(name: string): { base: string; ext: string } {
  const i = name.lastIndexOf('.')
  if (i <= 0 || i === name.length - 1) return { base: name, ext: '' }
  return { base: name.slice(0, i), ext: name.slice(i + 1) }
}

const p2 = (n: number) => String(n).padStart(2, '0')
export const ymd = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
export const hms = (d: Date) => `${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`

/** "2023:05:01 12:30:45" -> "2023-05-01_123045" ('' when malformed). */
export function formatExifDate(s?: string): string {
  const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(s ?? '')
  return m ? `${m[1]}-${m[2]}-${m[3]}_${m[4]}${m[5]}${m[6]}` : ''
}

export function padNum(n: number, pad: number): string {
  const s = String(Math.abs(Math.trunc(n))).padStart(Math.max(0, pad), '0')
  return n < 0 ? '-' + s : s
}

export function expandTokens(tpl: string, info: FileInfo, n: string, now: Date): string {
  const { base, ext } = splitName(info.name)
  const map: Record<string, string> = {
    name: base, ext, n,
    date: ymd(now), time: hms(now),
    camera: [info.make, info.model].filter(Boolean).join(' '),
    make: info.make ?? '', model: info.model ?? '',
    iso: info.iso ? String(info.iso) : '',
    w: info.w ? String(info.w) : '', h: info.h ? String(info.h) : '',
    exifDate: formatExifDate(info.exifDate),
    modified: ymd(new Date(info.modified)),
  }
  return tpl.replace(/\{(\w+)\}/g, (all, k) => (k in map ? map[k] : all))
}

const WORDS = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^\p{L}\p{N}]+/u).filter(Boolean)
export function applyCase(s: string, mode: CaseMode): string {
  switch (mode) {
    case 'lower': return s.toLowerCase()
    case 'upper': return s.toUpperCase()
    case 'title': return s.toLowerCase().replace(/(^|[\s_\-.])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())
    case 'kebab': return WORDS(s).join('-').toLowerCase()
    case 'snake': return WORDS(s).join('_').toLowerCase()
  }
}

const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i
/** Make a name safe on Windows/macOS/Linux. */
export function sanitizeName(name: string): string {
  let s = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^[\s.]+|[\s.]+$/g, '')
  const { base, ext } = splitName(s)
  if (RESERVED.test(base)) s = `${base}_${ext ? '.' + ext : ''}`
  if (s.length > 200) { const e = splitName(s).ext; s = s.slice(0, 200 - (e ? e.length + 1 : 0)) + (e ? '.' + e : '') }
  return s
}

export function buildRegex(find: string, regex: boolean, caseSens: boolean): RegExp | string {
  try {
    const src = regex ? find : find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(src, caseSens ? 'g' : 'gi')
  } catch (e) {
    return (e as Error).message
  }
}

/** New file name for one file given its rank in the sorted order. Does not sanitise or de-duplicate. */
export function renameParts(info: FileInfo, rank: number, o: RenameOpts, now: Date, re: RegExp | null): { base: string; ext: string } {
  const { base: ob, ext: oe } = splitName(info.name)
  const n = padNum(o.start + o.step * rank, o.pad)
  let base = o.tplOn ? expandTokens(o.template, info, n, now) : ob
  let ext = o.tplOn && /\{ext\}/.test(o.template) ? '' : oe // {ext} in the template already wrote it
  if (o.tplOn && ext === '' && /\{ext\}/.test(o.template)) {
    const sp = splitName(base)
    if (sp.ext) { base = sp.base; ext = sp.ext } // template like "{name}.{ext}": peel it back off
  }
  if (o.findOn && re && o.find) base = base.replace(re, o.repl)
  if (o.caseOn) base = applyCase(base, o.caseMode)
  if (o.affixOn) base = o.prefix + base + o.suffix
  if (o.counterOn) base = o.position === 'prefix' ? n + o.sep + base : base + o.sep + n
  if (o.extLower) ext = ext.toLowerCase()
  return { base, ext }
}

export function renameOne(info: FileInfo, rank: number, o: RenameOpts, now: Date, re: RegExp | null): string {
  const { base, ext } = renameParts(info, rank, o, now, re)
  return ext ? `${base}.${ext}` : base
}

/** Resolve case-insensitive duplicates. Returns final names and which rows collided. */
export function resolveCollisions(names: string[], auto: boolean): { names: string[]; collided: boolean[] } {
  const count = new Map<string, number>()
  for (const n of names) count.set(n.toLowerCase(), (count.get(n.toLowerCase()) ?? 0) + 1)
  const collided = names.map((n) => (count.get(n.toLowerCase()) ?? 0) > 1)
  if (!auto) return { names, collided }
  const used = new Set<string>()
  const out = names.map((n) => {
    let cand = n, i = 2
    const { base, ext } = splitName(n)
    while (used.has(cand.toLowerCase())) cand = `${base}-${i++}${ext ? '.' + ext : ''}`
    used.add(cand.toLowerCase())
    return cand
  })
  return { names: out, collided }
}

export type RowStatus = 'ok' | 'same' | 'empty' | 'collision' | 'fixed'
export interface PlanRow { index: number; old: string; next: string; status: RowStatus; sanitised: boolean }
export interface Plan { rows: PlanRow[]; regexError: string; blocked: number }

export function sortOrder(infos: FileInfo[], mode: SortMode): number[] {
  const idx = infos.map((_, i) => i)
  const key = (i: number): string | number => {
    if (mode === 'modified') return infos[i].modified
    if (mode === 'exif') return infos[i].exifDate ? formatExifDate(infos[i].exifDate) : `~${infos[i].modified}`
    return infos[i].name.toLowerCase()
  }
  return idx.sort((a, b) => {
    const x = key(a), y = key(b)
    if (typeof x === 'number' && typeof y === 'number') return x - y || a - b
    return String(x).localeCompare(String(y), undefined, { numeric: true }) || a - b
  })
}

/** Rows come back in sorted order. blocked = rows that stop the export (empty names, or collisions with auto-suffix off). */
export function planRenames(infos: FileInfo[], o: RenameOpts, now: Date): Plan {
  let re: RegExp | null = null
  let regexError = ''
  if (o.findOn && o.find) {
    const r = buildRegex(o.find, o.regex, o.caseSens)
    if (typeof r === 'string') regexError = r
    else re = r
  }
  const order = sortOrder(infos, o.sort)
  const raw = order.map((i, rank) => {
    const { base, ext } = renameParts(infos[i], rank, o, now, re)
    const made = ext ? `${base}.${ext}` : base
    const empty = base.replace(/[\s.]/g, '') === ''
    const clean = sanitizeName(made)
    return { i, made, clean: empty ? infos[i].name : clean, empty }
  })
  const { names, collided } = resolveCollisions(raw.map((r) => r.clean), o.autoSuffix)
  let blocked = 0
  const rows = raw.map((r, k): PlanRow => {
    const old = infos[r.i].name
    let status: RowStatus = names[k] === old ? 'same' : 'ok'
    if (r.empty) status = 'empty'
    else if (collided[k]) status = o.autoSuffix ? 'fixed' : 'collision'
    if (status === 'empty' || status === 'collision') blocked++
    return { index: r.i, old, next: names[k], status, sanitised: r.clean !== r.made && !r.empty }
  })
  return { rows, regexError, blocked }
}

const csvCell = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
/** Mapping with old and new name; swap the columns to undo. */
export function csvMap(rows: { old: string; next: string }[]): string {
  return ['old_name,new_name', ...rows.map((r) => `${csvCell(r.old)},${csvCell(r.next)}`)].join('\r\n') + '\r\n'
}

/** ISO (tag 0x8827) is read here because exif.ts does not expose it. */
export function readIso(b: Uint8Array): number {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return 0
  let p = 2
  while (p + 4 <= b.length && b[p] === 0xff) {
    const mk = b[p + 1]
    if (mk === 0xda || mk === 0xd9) break
    const len = (b[p + 2] << 8) | b[p + 3]
    if (mk === 0xe1 && b[p + 4] === 0x45 && b[p + 5] === 0x78 && b[p + 6] === 0x69 && b[p + 7] === 0x66) return isoFromTiff(b, p + 10)
    p += 2 + len
  }
  return 0
}

function isoFromTiff(b: Uint8Array, base: number): number {
  if (base + 8 > b.length) return 0
  const le = b[base] === 0x49
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const u16 = (o: number) => dv.getUint16(o, le)
  const u32 = (o: number) => dv.getUint32(o, le)
  const ifd = (off: number, tag: number): number => {
    const q = base + off
    if (q + 2 > b.length) return 0
    const n = Math.min(u16(q), 512)
    for (let i = 0; i < n; i++) {
      const e = q + 2 + i * 12
      if (e + 12 > b.length) break
      if (u16(e) === tag) return u16(e + 2) === 3 ? u16(e + 8) : u32(e + 8)
    }
    return 0
  }
  const exif = ifd(u32(base + 4), 0x8769)
  return exif ? ifd(exif, 0x8827) : 0
}
