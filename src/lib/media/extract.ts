/** Pure helpers for audio extraction and conversion size guards. */
export type ExtractFormat = 'mp3' | 'wav' | 'm4a' | 'opus'
export type Bitrate = 128 | 192 | 256 | 320

export const EXTRACT_EXT: Record<ExtractFormat, string> = { mp3: 'mp3', wav: 'wav', m4a: 'm4a', opus: 'ogg' }
export const EXTRACT_MIME: Record<ExtractFormat, string> = { mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', opus: 'audio/ogg' }

export function extractName(inputName: string, format: ExtractFormat): string {
  const base = inputName.replace(/\.[^./\\]+$/, '') || 'media'
  return `${base}-audio.${EXTRACT_EXT[format]}`
}

export function extractArgs(input: string, output: string, format: ExtractFormat, kbps: Bitrate = 192): string[] {
  const b = `${kbps}k`
  const codec =
    format === 'mp3' ? ['-c:a', 'libmp3lame', '-b:a', b]
    : format === 'wav' ? ['-c:a', 'pcm_s16le']
    : format === 'm4a' ? ['-c:a', 'aac', '-b:a', b]
    : ['-c:a', 'libopus', '-compression_level', '3', '-b:a', b] // ponytail: core's libopus traps (wasm OOB) on stereo at level >= 5; 3 verified OK
  return ['-i', input, '-vn', ...codec, output]
}

/** True when an ffmpeg log says the input has no audio stream to extract. */
export function noAudioInLog(log: string): boolean {
  return /does not contain any stream|matches no streams|Stream map .* matches no/i.test(log)
}

/** Memory guard: warn over 500 MB, refuse over 2 GB. */
export function sizeCheck(bytes: number): 'ok' | 'warn' | 'refuse' {
  if (bytes > 2 * 1024 ** 3) return 'refuse'
  if (bytes > 500 * 1024 ** 2) return 'warn'
  return 'ok'
}
