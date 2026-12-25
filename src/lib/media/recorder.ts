export const SCREEN_MIME_TYPES = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
export const VOICE_MIME_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']

/** First supported type from the list, or '' to let the browser choose. */
export function pickMimeType(isSupported: (t: string) => boolean, list: string[] = SCREEN_MIME_TYPES): string {
  return list.find((t) => { try { return isSupported(t) } catch { return false } }) ?? ''
}

/** 65 -> '01:05', 3725 -> '1:02:05'. */
export function formatElapsed(seconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60
  const p = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${p(m)}:${p(r)}` : `${p(m)}:${p(r)}`
}
