// Influencer engagement and rate maths. Pure.

export interface Post { likes: number; comments: number; shares: number; saves: number; views: number; reach: number }

export const engagements = (p: Post) => p.likes + p.comments + p.shares + p.saves

/** One post per line: likes,comments,shares,saves,views[,reach]. Separators comma, tab or semicolon. */
export function parsePosts(text: string): Post[] {
  const out: Post[] = []
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim()
    if (!t) continue
    const n = t.split(/[,;\t]\s*/).map((x) => Number(x.replace(/\s/g, '')))
    if (n.length < 4 || n.slice(0, 4).some((x) => !Number.isFinite(x) || x < 0)) continue
    const nz = (x: number | undefined) => (x !== undefined && Number.isFinite(x) && x >= 0 ? x : 0)
    out.push({ likes: n[0], comments: n[1], shares: n[2], saves: n[3], views: nz(n[4]), reach: nz(n[5]) })
  }
  return out
}

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)

/** Mean of per-post engagement rates in percent. 0 when followers is not positive. */
export function erByFollowers(posts: Post[], followers: number): number {
  if (!(followers > 0) || !posts.length) return 0
  return mean(posts.map((p) => (engagements(p) / followers) * 100))
}
/** Posts without reach are skipped. */
export function erByReach(posts: Post[]): number {
  return mean(posts.filter((p) => p.reach > 0).map((p) => (engagements(p) / p.reach) * 100))
}

export interface Bands { low: number; good: number; high: number }
export const DEFAULT_BANDS: Bands = { low: 1, good: 3, high: 6 }
export type BandName = 'low' | 'average' | 'good' | 'excellent'
export function band(er: number, b: Bands = DEFAULT_BANDS): BandName {
  if (er < b.low) return 'low'
  if (er < b.good) return 'average'
  if (er < b.high) return 'good'
  return 'excellent'
}

export interface RateAssumptions { cpm: number; cpe: number; flat: number }
export interface RateCard { byCpm: number; byCpe: number; flat: number }
export function rateCard(avgViews: number, avgEngagements: number, a: RateAssumptions): RateCard {
  return { byCpm: (avgViews / 1000) * a.cpm, byCpe: avgEngagements * a.cpe, flat: a.flat }
}

export function costPerEngagement(fee: number, totalEngagements: number): number {
  return totalEngagements > 0 ? fee / totalEngagements : 0
}

export interface RoiInput { reach: number; ctrPct: number; convPct: number; orderValue: number; fee: number }
export function roi(i: RoiInput): { clicks: number; orders: number; revenue: number; roiPct: number } {
  const clicks = (i.reach * i.ctrPct) / 100
  const orders = (clicks * i.convPct) / 100
  const revenue = orders * i.orderValue
  return { clicks, orders, revenue, roiPct: i.fee > 0 ? ((revenue - i.fee) / i.fee) * 100 : 0 }
}

export interface Creator { name: string; followers: number; fee: number; posts: Post[] }
export interface CreatorRow { index: number; name: string; er: number; erReach: number; avgEng: number; cpe: number; rank: number }
export function compare(cs: Creator[]): CreatorRow[] {
  const rows = cs.map((c, index) => {
    const tot = c.posts.reduce((s, p) => s + engagements(p), 0)
    return { index, name: c.name, er: erByFollowers(c.posts, c.followers), erReach: erByReach(c.posts), avgEng: mean(c.posts.map(engagements)), cpe: costPerEngagement(c.fee, tot), rank: 0 }
  })
  const order = [...rows].sort((a, b) => b.er - a.er || (a.cpe || Infinity) - (b.cpe || Infinity))
  order.forEach((r, i) => (r.rank = i + 1))
  return order
}

const cell = (v: string | number) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))
export function toCsv(rows: CreatorRow[]): string {
  // Empty cell where the UI shows '-' (no reach, no fee).
  const f = (n: number) => String(Math.round(n * 1e4) / 1e4)
  return ['rank,creator,er_followers_pct,er_reach_pct,avg_engagements,cost_per_engagement', ...rows.map((r) => [r.rank, r.name, f(r.er), r.erReach ? f(r.erReach) : '', f(r.avgEng), r.cpe ? f(r.cpe) : ''].map(cell).join(','))].join('\r\n') + '\r\n'
}
