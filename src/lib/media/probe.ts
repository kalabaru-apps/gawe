
export interface ProbeStream {
  index: number
  type: 'video' | 'audio' | 'subtitle' | 'data' | 'other'
  codec: string
  width?: number
  height?: number
  fps?: number
  sampleRate?: number
  channels?: string
  kbps?: number
}
export interface ProbeResult { container: string; duration?: number; kbps?: number; streams: ProbeStream[] }

/** Parse the text `ffmpeg -i file` prints to its log. Pure. */
export function parseProbe(log: string): ProbeResult {
  const res: ProbeResult = { container: '', streams: [] }
  for (const line of log.split(/\r?\n/)) {
    const inp = line.match(/^\s*Input #\d+,\s*(.*?),\s*from\s/)
    if (inp && !res.container) { res.container = inp[1]; continue }
    const dur = line.match(/^\s*Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)(.*)$/)
    if (dur) {
      res.duration = Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3])
      const br = dur[4].match(/bitrate:\s*(\d+)\s*kb\/s/)
      if (br) res.kbps = Number(br[1])
      continue
    }
    const st = line.match(/^\s*Stream #\d+:(\d+)[^:]*:\s*(Video|Audio|Subtitle|Data|Attachment):\s*(.*)$/)
    if (!st) continue
    const rest = st[3].replace(/\(0x[0-9a-f]+\)|(?<!\d)0x[0-9a-f]+/gi, '')
    const s: ProbeStream = {
      index: Number(st[1]),
      type: st[2] === 'Video' ? 'video' : st[2] === 'Audio' ? 'audio' : st[2] === 'Subtitle' ? 'subtitle' : st[2] === 'Data' ? 'data' : 'other',
      codec: rest.match(/^[^\s,(]+/)?.[0] ?? '',
    }
    const kb = rest.match(/(\d+)\s*kb\/s/)
    if (kb) s.kbps = Number(kb[1])
    if (s.type === 'video') {
      const wh = rest.match(/\b(\d{2,5})x(\d{2,5})\b/)
      if (wh) { s.width = Number(wh[1]); s.height = Number(wh[2]) }
      const fps = rest.match(/([\d.]+)\s*fps/)
      if (fps) s.fps = Number(fps[1])
    } else if (s.type === 'audio') {
      const hz = rest.match(/(\d+)\s*Hz/)
      if (hz) s.sampleRate = Number(hz[1])
      const ch = rest.match(/\b(mono|stereo|\d\.\d(?:\([a-z]+\))?|\d+ channels)\b/)
      if (ch) s.channels = ch[1]
    }
    res.streams.push(s)
  }
  return res
}

/** Run `ffmpeg -i` on a file and parse the log. The exit code is non-zero (no output file) and is ignored. */
export async function probeFile(data: Uint8Array, ext: string): Promise<{ log: string; info: ProbeResult }> {
  const { loadEngine } = await import('./ffmpeg.ts')
  const ff = await loadEngine()
  const name = `probe.${ext || 'bin'}`
  const lines: string[] = []
  const onLog = ({ message }: { message: string }) => { lines.push(message) }
  ff.on('log', onLog)
  try {
    await ff.writeFile(name, data)
    await ff.exec(['-hide_banner', '-i', name])
  } finally {
    ff.off('log', onLog)
    try { await ff.deleteFile(name) } catch { /* not created */ }
  }
  const log = lines.join('\n')
  return { log, info: parseProbe(log) }
}
