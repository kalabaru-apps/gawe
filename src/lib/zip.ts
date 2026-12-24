// Minimal ZIP writer (stored, no compression). Fine for PNG/JPEG/WebP which are already compressed.
// ponytail: stored only, no zip64 (4 GB / 65535 files cap), add deflate via CompressionStream when text-heavy zips matter.

const TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < data.length; i++) c = TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export interface ZipEntry {
  name: string
  data: Uint8Array
}

export function makeZip(entries: ZipEntry[]): Uint8Array {
  const enc = new TextEncoder()
  const locals: Uint8Array[] = []
  const centrals: Uint8Array[] = []
  let offset = 0
  const d = new Date()
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)
  const date = (Math.max(d.getFullYear() - 1980, 0) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  for (const e of entries) {
    const name = enc.encode(e.name.replace(/\\/g, '/').replace(/^\/+/, ''))
    const crc = crc32(e.data)
    const l = new DataView(new ArrayBuffer(30))
    l.setUint32(0, 0x04034b50, true)
    l.setUint16(4, 20, true)
    l.setUint16(6, 0x0800, true) // UTF-8 names
    l.setUint16(10, time, true)
    l.setUint16(12, date, true)
    l.setUint32(14, crc, true)
    l.setUint32(18, e.data.length, true)
    l.setUint32(22, e.data.length, true)
    l.setUint16(26, name.length, true)
    const local = concat([new Uint8Array(l.buffer), name, e.data])
    const c = new DataView(new ArrayBuffer(46))
    c.setUint32(0, 0x02014b50, true)
    c.setUint16(4, 20, true)
    c.setUint16(6, 20, true)
    c.setUint16(8, 0x0800, true)
    c.setUint16(12, time, true)
    c.setUint16(14, date, true)
    c.setUint32(16, crc, true)
    c.setUint32(20, e.data.length, true)
    c.setUint32(24, e.data.length, true)
    c.setUint16(28, name.length, true)
    c.setUint32(42, offset, true)
    centrals.push(concat([new Uint8Array(c.buffer), name]))
    locals.push(local)
    offset += local.length
  }
  const cd = concat(centrals)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, entries.length, true)
  end.setUint16(10, entries.length, true)
  end.setUint32(12, cd.length, true)
  end.setUint32(16, offset, true)
  return concat([...locals, cd, new Uint8Array(end.buffer)])
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}

/** Make unique file names inside one zip: a.png, a-2.png, ... */
export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>()
  return names.map(n => {
    const k = n.toLowerCase()
    const c = (seen.get(k) ?? 0) + 1
    seen.set(k, c)
    if (c === 1) return n
    const i = n.lastIndexOf('.')
    return i > 0 ? `${n.slice(0, i)}-${c}${n.slice(i)}` : `${n}-${c}`
  })
}

export async function zipBlobs(files: { name: string; blob: Blob }[]): Promise<Blob> {
  const names = uniqueNames(files.map(f => f.name))
  const entries = await Promise.all(
    files.map(async (f, i) => ({ name: names[i], data: new Uint8Array(await f.blob.arrayBuffer()) })),
  )
  return new Blob([makeZip(entries) as BlobPart], { type: 'application/zip' })
}
