import { formatElapsed } from './recorder.ts'

export const WEBCAM_MIME_TYPES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4',
]
export const MIC_MIME_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']

export const RESOLUTIONS = [
  { id: '480', w: 640, h: 480, label: '640 x 480' },
  { id: '720', w: 1280, h: 720, label: '1280 x 720 (HD)' },
  { id: '1080', w: 1920, h: 1080, label: '1920 x 1080 (Full HD)' },
] as const

/** Supported types from a candidate list (isSupported may throw). */
export function supportedMimes(isSupported: (t: string) => boolean, list: string[] = WEBCAM_MIME_TYPES): string[] {
  return list.filter((t) => { try { return isSupported(t) } catch { return false } })
}

export function mimeLabel(mime: string): string {
  const base = mime.split(';')[0].replace(/^(video|audio)\//, '').toUpperCase()
  const codec = /codecs=([^;]+)/.exec(mime)?.[1]
  return codec ? `${base} (${codec.split(',')[0]})` : base
}

export function extForMime(mime: string): string {
  const m = mime.toLowerCase()
  if (m.includes('mp4')) return 'mp4'
  if (m.includes('ogg')) return 'ogg'
  return 'webm'
}

/** webcam-20261225-101530.webm (local time). */
export function webcamFilename(kind: 'video' | 'audio' | 'snapshot', date: Date, ext: string): string {
  const p = (n: number) => String(n).padStart(2, '0')
  const stamp = `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`
  const prefix = kind === 'video' ? 'webcam' : kind === 'audio' ? 'mic' : 'snapshot'
  return `${prefix}-${stamp}.${ext.replace(/^\./, '')}`
}

export const formatTimer = formatElapsed

/** getUserMedia constraints. Device ids are passed as ideal so a missing device falls back instead of failing. */
export function buildConstraints(o: { videoId?: string; audioId?: string; width?: number; height?: number; audio: boolean; video: boolean }): MediaStreamConstraints {
  return {
    video: o.video ? { ...(o.videoId ? { deviceId: { ideal: o.videoId } } : {}), ...(o.width ? { width: { ideal: o.width } } : {}), ...(o.height ? { height: { ideal: o.height } } : {}) } : false,
    audio: o.audio ? (o.audioId ? { deviceId: { ideal: o.audioId } } : true) : false,
  }
}

/** Map a getUserMedia error name to a plain message. */
export function explainMediaError(name: string): { en: string; id: string } {
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return { en: 'Permission was denied. Allow camera and microphone access in the browser address bar, then try again.', id: 'Izin ditolak. Izinkan akses kamera dan mikrofon di bilah alamat browser, lalu coba lagi.' }
    case 'NotFoundError':
    case 'OverconstrainedError':
      return { en: 'No camera or microphone was found. Plug one in or pick another device.', id: 'Kamera atau mikrofon tidak ditemukan. Colokkan perangkat atau pilih yang lain.' }
    case 'NotReadableError':
    case 'AbortError':
      return { en: 'The device is busy or blocked. Close other apps using the camera and try again.', id: 'Perangkat sedang dipakai atau diblokir. Tutup aplikasi lain yang memakai kamera lalu coba lagi.' }
    default:
      return { en: 'Could not start the device.', id: 'Perangkat tidak bisa dijalankan.' }
  }
}
