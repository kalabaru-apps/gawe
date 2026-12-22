// Depth of field, hyperfocal and ND long-exposure math. Thin-lens approximation, rough guide.

export const COC_PRESETS = {
  full: { label: 'Full frame', mm: 0.03 },
  apsc: { label: 'APS-C', mm: 0.02 },
  mft: { label: 'MFT', mm: 0.015 },
} as const

export interface DofParams {
  focalMm: number
  fNumber: number
  distM: number
  cocMm: number
}

export interface DofResult {
  hyperfocalM: number
  nearM: number
  farM: number | null // null = infinity
  totalM: number | null // null = infinity
}

export function dof(p: DofParams): DofResult | { error: string } {
  if (!(p.focalMm > 0)) return { error: 'Focal length must be above 0 mm.' }
  if (!(p.fNumber > 0)) return { error: 'Aperture f-number must be above 0.' }
  if (!(p.cocMm > 0)) return { error: 'Circle of confusion must be above 0 mm.' }
  const f = p.focalMm / 1000
  if (!(p.distM > f)) return { error: 'Subject distance must be more than the focal length.' }

  // All lengths in metres. H = f^2 / (N c) + f, with f and c in mm, so divide by 1000.
  const H = (p.focalMm * p.focalMm) / (p.fNumber * p.cocMm) / 1000 + f
  const s = p.distM
  const near = (s * (H - f)) / (H + s - 2 * f)
  if (s >= H) return { hyperfocalM: H, nearM: near, farM: null, totalM: null }
  const far = (s * (H - f)) / (H - s)
  return { hyperfocalM: H, nearM: near, farM: far, totalM: far - near }
}

export function ndFactor(stops: number): number {
  return 2 ** stops
}

export function longExposureSec(baseSec: number, stops: number): number {
  return baseSec * 2 ** stops
}

/** "2.5 s", "1 min 20 s", "2 h 5 min". */
export function formatDuration(sec: number): string {
  if (sec < 60) return `${+sec.toPrecision(3)} s`
  const total = Math.round(sec)
  const d = Math.floor(total / 86400)
  const h = Math.floor((total % 86400) / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return [d && `${d} d`, h && `${h} h`, m && `${m} min`, s && `${s} s`].filter(Boolean).join(' ')
}
