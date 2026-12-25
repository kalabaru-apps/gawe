// WCAG 2.2 Level A and AA success criteria, numbers, titles and levels checked against the W3C spec
// (https://www.w3.org/TR/WCAG22/ and https://www.w3.org/WAI/WCAG22/quickref/), checked 2026-12-25.
// 31 A + 24 AA = 55. 4.1.1 Parsing is excluded: obsolete and removed in WCAG 2.2. AAA criteria are not listed.
// Pure, no DOM.

export type Level = 'A' | 'AA'
export type Status = 'pass' | 'fail' | 'na' | 'untested'
export type Severity = 'critical' | 'serious' | 'moderate' | 'minor'
export interface Criterion { id: string; title: string; level: Level }
export interface Result { status: Status; severity: Severity; note: string }

export const STATUSES: Status[] = ['pass', 'fail', 'na', 'untested']
export const SEVERITIES: Severity[] = ['critical', 'serious', 'moderate', 'minor']
export const STATUS_LABEL: Record<Status, string> = { pass: 'Pass', fail: 'Fail', na: 'Not applicable', untested: 'Not tested' }
export const PRINCIPLE = ['', 'Perceivable', 'Operable', 'Understandable', 'Robust'] as const

const c = (id: string, title: string, level: Level): Criterion => ({ id, title, level })

export const WCAG_CRITERIA: Criterion[] = [
  c('1.1.1', 'Non-text Content', 'A'),
  c('1.2.1', 'Audio-only and Video-only (Prerecorded)', 'A'),
  c('1.2.2', 'Captions (Prerecorded)', 'A'),
  c('1.2.3', 'Audio Description or Media Alternative (Prerecorded)', 'A'),
  c('1.2.4', 'Captions (Live)', 'AA'),
  c('1.2.5', 'Audio Description (Prerecorded)', 'AA'),
  c('1.3.1', 'Info and Relationships', 'A'),
  c('1.3.2', 'Meaningful Sequence', 'A'),
  c('1.3.3', 'Sensory Characteristics', 'A'),
  c('1.3.4', 'Orientation', 'AA'),
  c('1.3.5', 'Identify Input Purpose', 'AA'),
  c('1.4.1', 'Use of Color', 'A'),
  c('1.4.2', 'Audio Control', 'A'),
  c('1.4.3', 'Contrast (Minimum)', 'AA'),
  c('1.4.4', 'Resize Text', 'AA'),
  c('1.4.5', 'Images of Text', 'AA'),
  c('1.4.10', 'Reflow', 'AA'),
  c('1.4.11', 'Non-text Contrast', 'AA'),
  c('1.4.12', 'Text Spacing', 'AA'),
  c('1.4.13', 'Content on Hover or Focus', 'AA'),
  c('2.1.1', 'Keyboard', 'A'),
  c('2.1.2', 'No Keyboard Trap', 'A'),
  c('2.1.4', 'Character Key Shortcuts', 'A'),
  c('2.2.1', 'Timing Adjustable', 'A'),
  c('2.2.2', 'Pause, Stop, Hide', 'A'),
  c('2.3.1', 'Three Flashes or Below Threshold', 'A'),
  c('2.4.1', 'Bypass Blocks', 'A'),
  c('2.4.2', 'Page Titled', 'A'),
  c('2.4.3', 'Focus Order', 'A'),
  c('2.4.4', 'Link Purpose (In Context)', 'A'),
  c('2.4.5', 'Multiple Ways', 'AA'),
  c('2.4.6', 'Headings and Labels', 'AA'),
  c('2.4.7', 'Focus Visible', 'AA'),
  c('2.4.11', 'Focus Not Obscured (Minimum)', 'AA'),
  c('2.5.1', 'Pointer Gestures', 'A'),
  c('2.5.2', 'Pointer Cancellation', 'A'),
  c('2.5.3', 'Label in Name', 'A'),
  c('2.5.4', 'Motion Actuation', 'A'),
  c('2.5.7', 'Dragging Movements', 'AA'),
  c('2.5.8', 'Target Size (Minimum)', 'AA'),
  c('3.1.1', 'Language of Page', 'A'),
  c('3.1.2', 'Language of Parts', 'AA'),
  c('3.2.1', 'On Focus', 'A'),
  c('3.2.2', 'On Input', 'A'),
  c('3.2.3', 'Consistent Navigation', 'AA'),
  c('3.2.4', 'Consistent Identification', 'AA'),
  c('3.2.6', 'Consistent Help', 'A'),
  c('3.3.1', 'Error Identification', 'A'),
  c('3.3.2', 'Labels or Instructions', 'A'),
  c('3.3.3', 'Error Suggestion', 'AA'),
  c('3.3.4', 'Error Prevention (Legal, Financial, Data)', 'AA'),
  c('3.3.7', 'Redundant Entry', 'A'),
  c('3.3.8', 'Accessible Authentication (Minimum)', 'AA'),
  c('4.1.2', 'Name, Role, Value', 'A'),
  c('4.1.3', 'Status Messages', 'AA'),
]

export function principleOf(id: string): string {
  return PRINCIPLE[Number(id.split('.')[0])] ?? ''
}

/** Keep only well-formed saved entries; anything else falls back to untested. */
export function cleanResults(raw: unknown): Record<string, Result> {
  const out: Record<string, Result> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const crit of WCAG_CRITERIA) {
    const r = (raw as Record<string, Partial<Result>>)[crit.id]
    if (!r || !STATUSES.includes(r.status as Status)) continue
    out[crit.id] = {
      status: r.status as Status,
      severity: SEVERITIES.includes(r.severity as Severity) ? (r.severity as Severity) : 'serious',
      note: typeof r.note === 'string' ? r.note : '',
    }
  }
  return out
}

export function summarize(results: Record<string, Partial<Result>>, criteria: Criterion[] = WCAG_CRITERIA) {
  let pass = 0, fail = 0, na = 0, failA = 0, failAA = 0
  for (const crit of criteria) {
    const s = results[crit.id]?.status ?? 'untested'
    if (s === 'pass') pass++
    else if (s === 'na') na++
    else if (s === 'fail') { fail++; if (crit.level === 'A') failA++; else failAA++ }
  }
  const total = criteria.length
  const tested = pass + fail + na
  return {
    total,
    tested,
    pass,
    fail,
    na,
    untested: total - tested,
    failA,
    failAA,
    percent: total ? Math.round((tested / total) * 100) : 0,
    passRate: pass + fail ? Math.round((pass / (pass + fail)) * 100) : null,
  }
}

/** Rows for CSV or PDF, in criteria order. */
export function auditRows(results: Record<string, Partial<Result>>, criteria: Criterion[] = WCAG_CRITERIA) {
  return criteria.map((crit) => {
    const r = results[crit.id]
    return {
      id: crit.id,
      title: crit.title,
      level: crit.level,
      principle: principleOf(crit.id),
      status: STATUS_LABEL[r?.status ?? 'untested'],
      severity: r?.status === 'fail' ? (r.severity ?? '') : '',
      note: r?.note ?? '',
    }
  })
}
