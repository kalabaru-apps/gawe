// Pure helpers for PDF forms: coordinates, unique names, field summary. Uses pdf-lib only; no DOM.
import { PDFDocument, PDFCheckBox, PDFDropdown, PDFOptionList, PDFRadioGroup, PDFTextField, PDFName, PDFDict, PDFArray, PDFRef, StandardFonts } from 'pdf-lib'

export type FieldKind = 'text' | 'checkbox' | 'radio' | 'dropdown' | 'list' | 'other'
export interface PdfRect { x: number; y: number; width: number; height: number }

export interface FieldInfo {
  name: string
  kind: FieldKind
  /** zero-based page of the first widget, or -1 when unknown */
  page: number
  /** widget rectangles in PDF space (origin bottom-left) with their page */
  widgets: { page: number; rect: PdfRect }[]
  value: string | boolean | string[]
  options: string[]
  multiline: boolean
  readOnly: boolean
}

/** PDF rect (bottom-left origin) to screen rect (top-left origin) at a render scale. */
export function pdfRectToScreen(r: PdfRect, pageHeight: number, scale: number): { left: number; top: number; width: number; height: number } {
  return { left: r.x * scale, top: (pageHeight - r.y - r.height) * scale, width: r.width * scale, height: r.height * scale }
}

/** Screen click (px from top-left of the rendered page) to a PDF rect whose top-left sits at the click. */
export function screenPointToPdfRect(px: number, py: number, scale: number, pageHeight: number, width: number, height: number): PdfRect {
  return { x: px / scale, y: pageHeight - py / scale - height, width, height }
}

/** Clamp a rect so it stays on the page. */
export function clampRect(r: PdfRect, pageWidth: number, pageHeight: number): PdfRect {
  const width = Math.min(Math.max(r.width, 1), pageWidth)
  const height = Math.min(Math.max(r.height, 1), pageHeight)
  return { width, height, x: Math.min(Math.max(r.x, 0), pageWidth - width), y: Math.min(Math.max(r.y, 0), pageHeight - height) }
}

/** True when name is non-empty and not used by another entry (case-sensitive, like PDF field names). */
export function isUniqueName(name: string, existing: string[], selfIndex = -1): boolean {
  if (!name.trim() || name.includes('.')) return false
  return !existing.some((n, i) => i !== selfIndex && n === name)
}

/** "Text1" -> next free "Text2" style name. */
export function nextName(base: string, existing: string[]): string {
  const used = new Set(existing)
  for (let i = 1; ; i++) if (!used.has(`${base}${i}`)) return `${base}${i}`
}

export function hasXfa(doc: PDFDocument): boolean {
  const af = doc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict)
  return !!af && af.has(PDFName.of('XFA'))
}

function pageOfWidget(doc: PDFDocument, widgetDict: PDFDict, widgetRef: PDFRef | undefined, pageRefs: PDFRef[]): number {
  const p = widgetDict.get(PDFName.of('P'))
  if (p instanceof PDFRef) {
    const i = pageRefs.findIndex((r) => r === p || (r.objectNumber === p.objectNumber && r.generationNumber === p.generationNumber))
    if (i >= 0) return i
  }
  if (widgetRef) {
    const pages = doc.getPages()
    for (let i = 0; i < pages.length; i++) {
      const annots = pages[i].node.lookupMaybe(PDFName.of('Annots'), PDFArray)
      if (annots?.asArray().some((a) => a instanceof PDFRef && a.objectNumber === widgetRef.objectNumber)) return i
    }
  }
  return -1
}

/** Summarise every AcroForm field: kind, name, page, rects, current value. */
export function listFields(doc: PDFDocument): FieldInfo[] {
  const form = doc.getForm()
  const pageRefs = doc.getPages().map((p) => p.ref)
  return form.getFields().map((f) => {
    let kind: FieldKind = 'other'
    let value: FieldInfo['value'] = ''
    let options: string[] = []
    let multiline = false
    if (f instanceof PDFTextField) { kind = 'text'; value = f.getText() ?? ''; multiline = f.isMultiline() }
    else if (f instanceof PDFCheckBox) { kind = 'checkbox'; value = f.isChecked() }
    else if (f instanceof PDFRadioGroup) { kind = 'radio'; value = f.getSelected() ?? ''; options = f.getOptions() }
    else if (f instanceof PDFDropdown) { kind = 'dropdown'; value = f.getSelected(); options = f.getOptions() }
    else if (f instanceof PDFOptionList) { kind = 'list'; value = f.getSelected(); options = f.getOptions() }
    const widgets = f.acroField.getWidgets().map((w) => {
      const ref = doc.context.getObjectRef(w.dict)
      return { page: pageOfWidget(doc, w.dict, ref, pageRefs), rect: w.getRectangle() }
    })
    return { name: f.getName(), kind, page: widgets[0]?.page ?? -1, widgets, value, options, multiline, readOnly: f.isReadOnly() }
  })
}

/** Apply user values. Returns per-field error messages (e.g. characters the font cannot encode). */
export function applyValues(doc: PDFDocument, values: Record<string, string | boolean | string[]>): string[] {
  const form = doc.getForm()
  const errors: string[] = []
  const helv = doc.embedStandardFont(StandardFonts.Helvetica)
  for (const f of form.getFields()) {
    const name = f.getName()
    if (!(name in values)) continue
    const v = values[name]
    try {
      if (f instanceof PDFTextField) { f.setText(String(v) || undefined); f.updateAppearances(helv) } // encoding errors surface here, per field
      else if (f instanceof PDFCheckBox) { if (v) f.check(); else f.uncheck() }
      else if (f instanceof PDFRadioGroup) { if (v) f.select(String(v)); else f.clear() }
      else if (f instanceof PDFDropdown) { const a = ([] as string[]).concat(v as string[]).filter(Boolean); if (a.length) f.select(a[0]); else f.clear() }
      else if (f instanceof PDFOptionList) { const a = ([] as string[]).concat(v as string[]).filter(Boolean); if (a.length) f.select(a); else f.clear() }
    } catch (e) {
      errors.push(`"${name}": ${e instanceof Error ? e.message : 'cannot set this value'}`)
    }
  }
  return errors
}
