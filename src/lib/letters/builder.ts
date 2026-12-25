/**
 * Letter Builder logic (pure): template grouping and search, editable block model, draft files.
 * A letter body is a list of blocks; each block is a template line filled from the fields, unless the user overrides it.
 */
import { displayValues, fillLine, render, type LetterTemplate, type RenderedLetter } from './engine.ts'

export type Align = 'left' | 'center' | 'right' | 'justify'
export interface BlockStyle { bold?: boolean; italic?: boolean; align?: Align }
export interface BlockState {
  overrides: Record<string, string>
  styles: Record<string, BlockStyle>
  deleted: string[]
  custom: { key: string; text: string }[]
  order: string[]
}
export interface ResolvedBlock {
  key: string
  text: string
  edited: boolean
  isList: boolean
  custom: boolean
  number?: number
  style: BlockStyle
}
export interface LetterSettings {
  font: 'serif' | 'sans'
  size: 10 | 11 | 12 | 14
  spacing: 1 | 1.15 | 1.5
  align: 'left' | 'justify'
}
export const DEFAULT_SETTINGS: LetterSettings = { font: 'serif', size: 11, spacing: 1.15, align: 'left' }

/** What the exporters need: header and signature (from render) plus the resolved body blocks. */
export interface StyledLetter {
  lang: 'id' | 'en'
  letter: RenderedLetter
  blocks: ResolvedBlock[]
}

export const BLANK_ID = 'blank'

/** Built in, not part of the template index: common fields plus one empty paragraph. */
export const BlankTemplate: LetterTemplate = {
  id: BLANK_ID, title: 'Blank letter', titleId: 'Surat kosong', audience: 'public', lang: 'id',
  summary: 'Start from the standard header and write the body yourself.',
  summaryId: 'Mulai dari kop standar dan tulis isi sendiri.',
  fields: [], body: [''], sources: [], status: 'draft',
}

export const emptyState = (): BlockState => ({ overrides: {}, styles: {}, deleted: [], custom: [], order: [] })

// ---- picker ----

export interface TemplateGroup { key: 'public' | 'office' | 'legal' | 'english'; label: string; labelId: string; items: LetterTemplate[] }

export function groupTemplates(templates: LetterTemplate[]): TemplateGroup[] {
  const groups: TemplateGroup[] = [
    { key: 'public', label: 'Personal and public', labelId: 'Pribadi dan publik', items: [] },
    { key: 'office', label: 'Work and HR', labelId: 'Kerja dan SDM', items: [] },
    { key: 'legal', label: 'Legal', labelId: 'Hukum', items: [] },
    { key: 'english', label: 'English', labelId: 'Bahasa Inggris', items: [] },
  ]
  for (const t of templates) {
    const key = t.audience === 'english' || t.lang === 'en' ? 'english'
      : t.audience === 'office' ? 'office'
      : t.audience === 'legal' ? 'legal' : 'public'
    groups.find((g) => g.key === key)!.items.push(t)
  }
  return groups
}

/** Every word of the query must appear in the title (either language), summary (either language) or id. */
export function searchTemplates(templates: LetterTemplate[], query: string): LetterTemplate[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return templates
  return templates.filter((t) => {
    const hay = `${t.title} ${t.titleId} ${t.summary} ${t.summaryId} ${t.id}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}

// ---- blocks ----

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k)

interface BaseBlock { key: string; line: string; isList: boolean }
function templateBlocks(t: LetterTemplate): BaseBlock[] {
  return [
    ...t.body.map((line, i) => ({ key: `p${i}`, line, isList: false })),
    ...(t.list ?? []).map((line, i) => ({ key: `l${i}`, line, isList: true })),
  ]
}

/** Full order of keys: stored order first (known keys only), then any keys not placed yet. */
export function effectiveOrder(t: LetterTemplate, s: BlockState): string[] {
  const all = [...templateBlocks(t).map((b) => b.key), ...s.custom.map((c) => c.key)]
  const known = new Set(all)
  const out = s.order.filter((k, i) => known.has(k) && s.order.indexOf(k) === i)
  for (const k of all) if (!out.includes(k)) out.push(k)
  return out
}

/** Initial state: nothing edited, template order. */
export function initialBlocks(t: LetterTemplate): BlockState {
  return { ...emptyState(), order: effectiveOrder(t, emptyState()) }
}

export function resolveBlocks(t: LetterTemplate, values: Record<string, string>, s: BlockState): ResolvedBlock[] {
  const disp = displayValues(t, values)
  const base = new Map(templateBlocks(t).map((b) => [b.key, b]))
  const custom = new Map(s.custom.map((c) => [c.key, c]))
  const out: ResolvedBlock[] = []
  let n = 0
  for (const key of effectiveOrder(t, s)) {
    if (s.deleted.includes(key)) continue
    const style = s.styles[key] ?? {}
    const c = custom.get(key)
    if (c) { out.push({ key, text: c.text, edited: false, isList: false, custom: true, style }); continue }
    const b = base.get(key)
    if (!b) continue
    let text: string
    const edited = has(s.overrides, key)
    if (edited) text = s.overrides[key]
    else {
      const filled = fillLine(b.line, disp)
      if (filled === null || (b.line.trim() !== '' && filled.trim() === '')) continue
      text = filled
    }
    out.push({ key, text, edited, isList: b.isList, custom: false, number: b.isList ? ++n : undefined, style })
  }
  return out
}

export function setOverride(s: BlockState, key: string, text: string): BlockState {
  if (s.custom.some((c) => c.key === key)) return { ...s, custom: s.custom.map((c) => (c.key === key ? { ...c, text } : c)) }
  return { ...s, overrides: { ...s.overrides, [key]: text } }
}

export function resetOverride(s: BlockState, key: string): BlockState {
  const overrides = { ...s.overrides }
  delete overrides[key]
  return { ...s, overrides }
}

export function setStyle(s: BlockState, key: string, patch: BlockStyle): BlockState {
  return { ...s, styles: { ...s.styles, [key]: { ...s.styles[key], ...patch } } }
}

/** Swap with the neighbouring block that is actually shown (hidden optional lines are skipped). */
export function moveBlock(t: LetterTemplate, values: Record<string, string>, s: BlockState, key: string, dir: -1 | 1): BlockState {
  const order = effectiveOrder(t, s)
  const shown = resolveBlocks(t, values, s).map((b) => b.key)
  const at = shown.indexOf(key)
  const other = shown[at + dir]
  if (at < 0 || other === undefined) return { ...s, order }
  const i = order.indexOf(key), j = order.indexOf(other)
  const next = order.slice()
  ;[next[i], next[j]] = [next[j], next[i]]
  return { ...s, order: next }
}

/** Template blocks are hidden (restorable); custom blocks are removed. */
export function deleteBlock(s: BlockState, key: string): BlockState {
  if (s.custom.some((c) => c.key === key)) {
    return { ...s, custom: s.custom.filter((c) => c.key !== key), order: s.order.filter((k) => k !== key) }
  }
  return s.deleted.includes(key) ? s : { ...s, deleted: [...s.deleted, key] }
}

export function restoreDeleted(s: BlockState): BlockState {
  return { ...s, deleted: [] }
}

/** Add an empty paragraph after `afterKey` (or at the end). Returns the new state and the new key. */
export function addCustom(t: LetterTemplate, s: BlockState, afterKey?: string): { state: BlockState; key: string } {
  const max = s.custom.reduce((m, c) => Math.max(m, Number(c.key.slice(1)) || 0), 0)
  const key = `c${max + 1}`
  const order = effectiveOrder(t, s)
  const at = afterKey ? order.indexOf(afterKey) : -1
  order.splice(at < 0 ? order.length : at + 1, 0, key)
  return { state: { ...s, custom: [...s.custom, { key, text: '' }], order }, key }
}

export function toStyled(t: LetterTemplate, values: Record<string, string>, blocks: ResolvedBlock[]): StyledLetter {
  return { lang: t.lang === 'en' ? 'en' : 'id', letter: { ...render(t, values), paragraphs: [], list: [] }, blocks }
}

// ---- drafts ----

export interface Draft { version: 1; templateId: string; values: Record<string, string>; blocks: BlockState; settings: LetterSettings }

export const toDraft = (templateId: string, values: Record<string, string>, blocks: BlockState, settings: LetterSettings): Draft =>
  ({ version: 1, templateId, values, blocks, settings })

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const ALIGNS = ['left', 'center', 'right', 'justify']

function strMap(x: unknown): Record<string, string> | null {
  if (!isObj(x)) return null
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(x)) { if (typeof v !== 'string') return null; out[k] = v }
  return out
}

/** Returns a clean Draft, or null when the shape is wrong. */
export function fromDraft(x: unknown): Draft | null {
  if (!isObj(x) || x.version !== 1 || typeof x.templateId !== 'string' || !x.templateId) return null
  const values = strMap(x.values)
  const b = x.blocks, st = x.settings
  if (!values || !isObj(b) || !isObj(st)) return null
  const overrides = strMap(b.overrides)
  if (!overrides || !isObj(b.styles) || !Array.isArray(b.deleted) || !Array.isArray(b.custom) || !Array.isArray(b.order)) return null
  if (!b.deleted.every((k) => typeof k === 'string') || !b.order.every((k) => typeof k === 'string')) return null
  const styles: Record<string, BlockStyle> = {}
  for (const [k, v] of Object.entries(b.styles)) {
    if (!isObj(v)) return null
    if ((v.bold !== undefined && typeof v.bold !== 'boolean') || (v.italic !== undefined && typeof v.italic !== 'boolean')) return null
    if (v.align !== undefined && !ALIGNS.includes(v.align as string)) return null
    styles[k] = { bold: v.bold as boolean | undefined, italic: v.italic as boolean | undefined, align: v.align as Align | undefined }
  }
  const custom: { key: string; text: string }[] = []
  for (const c of b.custom) {
    if (!isObj(c) || typeof c.key !== 'string' || !/^c\d+$/.test(c.key) || typeof c.text !== 'string') return null
    custom.push({ key: c.key, text: c.text })
  }
  if (!['serif', 'sans'].includes(st.font as string) || ![10, 11, 12, 14].includes(st.size as number)
    || ![1, 1.15, 1.5].includes(st.spacing as number) || !['left', 'justify'].includes(st.align as string)) return null
  return {
    version: 1, templateId: x.templateId, values,
    blocks: { overrides, styles, deleted: b.deleted as string[], custom, order: b.order as string[] },
    settings: st as unknown as LetterSettings,
  }
}
