// Exam & Study Planner: deterministic day-by-day schedule. Dates are ISO yyyy-mm-dd, handled in UTC.

export interface Subject {
  id: string
  name: string
  exam: string
  difficulty: number // 1-5
  confidence: number // 1-5
  topics: number
}

export interface PlanOptions {
  today: string
  /** hours available per weekday, index 0 = Sunday */
  hours: number[]
  restWeekday: number | null
  /** review gaps in days after a topic is learned */
  reviewGaps?: number[]
}

export interface PlanItem { subjectId: string; topic: number; kind: 'learn' | 'review'; hours: number }
export interface PlanDay { date: string; weekday: number; capacity: number; items: PlanItem[]; used: number }
export interface Plan { days: PlanDay[]; unplacedLearnHours: Record<string, number>; unplacedReviews: number }

const UNIT = 0.5

export function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
export function weekdayOf(iso: string): number {
  return new Date(iso + 'T00:00:00Z').getUTCDay()
}
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000)
}
const isIso = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))

/** Weakness 1-5: harder subject and lower confidence both raise it. */
export function weight(s: Subject): number {
  return (s.difficulty + (6 - s.confidence)) / 2
}
export function unitsPerTopic(s: Subject): number {
  return Math.max(1, Math.round(weight(s)))
}

export function buildPlan(subjects: Subject[], o: PlanOptions): Plan {
  const gaps = o.reviewGaps ?? [1, 3, 7]
  const valid = subjects.filter((s) => isIso(s.exam) && s.topics > 0 && s.exam > o.today)
  if (!isIso(o.today) || valid.length === 0) return { days: [], unplacedLearnHours: {}, unplacedReviews: 0 }
  const last = valid.reduce((m, s) => (s.exam > m ? s.exam : m), o.today)
  const days: PlanDay[] = []
  for (let d = o.today; d < last; d = addDays(d, 1)) {
    const wd = weekdayOf(d)
    const cap = o.restWeekday === wd ? 0 : Math.max(0, Math.floor((o.hours[wd] ?? 0) / UNIT) * UNIT)
    days.push({ date: d, weekday: wd, capacity: cap, items: [], used: 0 })
  }
  // remaining learn units per subject, consumed in topic order
  const remaining = new Map<string, { units: number[]; topic: number }>()
  for (const s of valid) remaining.set(s.id, { units: Array.from({ length: Math.floor(s.topics) }, () => unitsPerTopic(s)), topic: 0 })
  const reviews: { subject: Subject; topic: number; due: string }[] = []
  const add = (day: PlanDay, it: PlanItem) => {
    const f = day.items.find((x) => x.subjectId === it.subjectId && x.topic === it.topic && x.kind === it.kind)
    if (f) f.hours += it.hours
    else day.items.push({ ...it })
    day.used += it.hours
  }
  for (let di = 0; di < days.length; di++) {
    const day = days[di]
    let free = day.capacity
    // capacity left per exam (days from di up to exam-1)
    const capLeft = (s: Subject) => {
      let c = 0
      for (let k = di; k < days.length && days[k].date < s.exam; k++) c += days[k].capacity - days[k].used
      return c
    }
    while (free >= UNIT) {
      const due = reviews.findIndex((r) => r.due <= day.date && r.subject.exam > day.date)
      if (due >= 0) {
        const r = reviews.splice(due, 1)[0]
        add(day, { subjectId: r.subject.id, topic: r.topic, kind: 'review', hours: UNIT })
        free -= UNIT
        continue
      }
      let best: Subject | null = null
      let bestScore = -1
      for (const s of valid) {
        const rem = remaining.get(s.id)!
        const need = rem.units.slice(rem.topic).reduce((a, b) => a + b, 0)
        if (need === 0 || s.exam <= day.date) continue
        const cl = Math.max(UNIT, capLeft(s))
        const score = (need * UNIT / cl) * (0.5 + weight(s) / 5)
        if (score > bestScore + 1e-12) {
          best = s
          bestScore = score
        }
      }
      if (!best) break
      const rem = remaining.get(best.id)!
      add(day, { subjectId: best.id, topic: rem.topic + 1, kind: 'learn', hours: UNIT })
      rem.units[rem.topic] -= 1
      free -= UNIT
      if (rem.units[rem.topic] === 0) {
        for (const g of gaps) reviews.push({ subject: best, topic: rem.topic + 1, due: addDays(day.date, g) })
        rem.topic++
      }
    }
  }
  const unplacedLearnHours: Record<string, number> = {}
  for (const s of valid) {
    const rem = remaining.get(s.id)!
    const h = rem.units.slice(rem.topic).reduce((a, b) => a + b, 0) * UNIT
    if (h > 0) unplacedLearnHours[s.id] = h
  }
  return { days, unplacedLearnHours, unplacedReviews: reviews.filter((r) => r.subject.exam > o.today).length }
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

/** All-day events, one per study day. dtstamp injected for deterministic output. */
export function toIcs(plan: Plan, names: Record<string, string>, dtstamp = '20260101T000000Z'): string {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gawe//Study Planner//EN', 'CALSCALE:GREGORIAN']
  for (const d of plan.days) {
    if (!d.items.length) continue
    const sum = d.items.map((i) => `${names[i.subjectId] ?? i.subjectId} ${i.kind === 'review' ? 'review' : 'T' + i.topic} ${i.hours}h`).join('; ')
    const ymd = d.date.replace(/-/g, '')
    L.push('BEGIN:VEVENT', `UID:${ymd}-study@gawe-exam-planner`, `DTSTAMP:${dtstamp}`, `DTSTART;VALUE=DATE:${ymd}`, `DTEND;VALUE=DATE:${addDays(d.date, 1).replace(/-/g, '')}`, `SUMMARY:${esc(`Study ${d.used}h`)}`, `DESCRIPTION:${esc(sum)}`, 'END:VEVENT')
  }
  L.push('END:VCALENDAR')
  return L.join('\r\n') + '\r\n'
}

const cell = (v: string | number) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))
export function toCsv(plan: Plan, names: Record<string, string>): string {
  const rows = ['date,subject,item,hours']
  for (const d of plan.days) for (const i of d.items) rows.push([d.date, names[i.subjectId] ?? i.subjectId, i.kind === 'review' ? `review topic ${i.topic}` : `topic ${i.topic}`, i.hours].map(cell).join(','))
  return rows.join('\r\n') + '\r\n'
}
