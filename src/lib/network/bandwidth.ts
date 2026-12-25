// Bandwidth and download-time maths. Pure. Sizes are held in bits, speeds in bits per second.

export type SizeUnit = 'B' | 'KB' | 'MB' | 'GB' | 'TB' | 'KiB' | 'MiB' | 'GiB' | 'TiB' | 'Kb' | 'Mb' | 'Gb'
export type SpeedUnit = 'bps' | 'Kbps' | 'Mbps' | 'Gbps' | 'KB/s' | 'MB/s' | 'GB/s' | 'MiB/s'

const BITS: Record<SizeUnit, number> = {
  B: 8, KB: 8e3, MB: 8e6, GB: 8e9, TB: 8e12,
  KiB: 8 * 1024, MiB: 8 * 1024 ** 2, GiB: 8 * 1024 ** 3, TiB: 8 * 1024 ** 4,
  Kb: 1e3, Mb: 1e6, Gb: 1e9,
}
const BPS: Record<SpeedUnit, number> = {
  bps: 1, Kbps: 1e3, Mbps: 1e6, Gbps: 1e9,
  'KB/s': 8e3, 'MB/s': 8e6, 'GB/s': 8e9, 'MiB/s': 8 * 1024 ** 2,
}
export const SIZE_UNITS = Object.keys(BITS) as SizeUnit[]
export const SPEED_UNITS = Object.keys(BPS) as SpeedUnit[]

export const sizeToBits = (v: number, u: SizeUnit): number => v * BITS[u]
export const bitsToSize = (bits: number, u: SizeUnit): number => bits / BITS[u]
export const speedToBps = (v: number, u: SpeedUnit): number => v * BPS[u]
export const bpsToSpeed = (bps: number, u: SpeedUnit): number => bps / BPS[u]

/** Seconds to move `bits` at `bps` when only `overhead` (0 to 1] of the line rate is usable payload. */
export function transferSeconds(bits: number, bps: number, overhead = 1): number {
  const eff = bps * overhead
  if (!(bits >= 0) || !(eff > 0)) return NaN
  return bits / eff
}
/** Line rate (bps) needed to move `bits` in `seconds`. */
export function speedNeeded(bits: number, seconds: number, overhead = 1): number {
  if (!(bits >= 0) || !(seconds > 0) || !(overhead > 0)) return NaN
  return bits / seconds / overhead
}
/** Bits that fit through `bps` in `seconds`. */
export function sizeIn(bps: number, seconds: number, overhead = 1): number {
  if (!(bps >= 0) || !(seconds >= 0) || !(overhead > 0)) return NaN
  return bps * overhead * seconds
}

/** "1 d 2 h 3 min 4 s" style text. Sub-second values keep one decimal. */
export function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '-'
  if (sec < 1) return `${(sec * 1000).toFixed(sec < 0.01 ? 1 : 0)} ms`
  if (sec < 60) return `${sec.toFixed(1)} s`
  let s = Math.round(sec)
  const d = Math.floor(s / 86400); s -= d * 86400
  const h = Math.floor(s / 3600); s -= h * 3600
  const m = Math.floor(s / 60); s -= m * 60
  return [d && `${d} d`, h && `${h} h`, m && `${m} min`, s && `${s} s`].filter(Boolean).join(' ')
}

/** Both forms of one size: decimal bytes, binary bytes, bits. */
export function sizeForms(bits: number): { bits: number; bytes: number; decimal: string; binary: string } {
  const bytes = bits / 8
  const pick = (units: [string, number][]): string => {
    let best = units[0]
    for (const u of units) if (bytes >= u[1]) best = u
    return `${+(bytes / best[1]).toPrecision(4)} ${best[0]}`
  }
  return {
    bits, bytes,
    decimal: pick([['B', 1], ['KB', 1e3], ['MB', 1e6], ['GB', 1e9], ['TB', 1e12]]),
    binary: pick([['B', 1], ['KiB', 1024], ['MiB', 1024 ** 2], ['GiB', 1024 ** 3], ['TiB', 1024 ** 4]]),
  }
}

export const COMMON_SIZES: { name: string; nameId: string; bytes: number }[] = [
  { name: 'Floppy disk', nameId: 'Disket', bytes: 1.44e6 },
  { name: 'Photo (5 MB)', nameId: 'Foto (5 MB)', bytes: 5e6 },
  { name: 'Song (MP3, 8 MB)', nameId: 'Lagu (MP3, 8 MB)', bytes: 8e6 },
  { name: 'CD (700 MB)', nameId: 'CD (700 MB)', bytes: 700e6 },
  { name: 'HD film (4 GB)', nameId: 'Film HD (4 GB)', bytes: 4e9 },
  { name: 'Game (50 GB)', nameId: 'Game (50 GB)', bytes: 50e9 },
  { name: '4K film (100 GB)', nameId: 'Film 4K (100 GB)', bytes: 100e9 },
]
export const COMMON_SPEEDS: { name: string; bps: number }[] = [
  { name: '3G (2 Mbps)', bps: 2e6 },
  { name: '4G (20 Mbps)', bps: 20e6 },
  { name: 'Wi-Fi (100 Mbps)', bps: 100e6 },
  { name: 'Fibre (300 Mbps)', bps: 300e6 },
  { name: '1 Gbps', bps: 1e9 },
  { name: '10 Gbps', bps: 10e9 },
]
