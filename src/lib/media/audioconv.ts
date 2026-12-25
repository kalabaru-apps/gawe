/** Pure helpers for the audio converter. */
export type AudioFormat = 'mp3' | 'wav' | 'ogg' | 'm4a' | 'flac'
export type Channels = 'original' | 1 | 2
export type SampleRate = 'original' | 22050 | 44100 | 48000

export const AUDIO_EXT: Record<AudioFormat, string> = { mp3: 'mp3', wav: 'wav', ogg: 'ogg', m4a: 'm4a', flac: 'flac' }
export const AUDIO_MIME: Record<AudioFormat, string> = { mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', flac: 'audio/flac' }
/** Lossless formats ignore the bitrate option. */
export const hasBitrate = (f: AudioFormat) => f !== 'wav' && f !== 'flac'

export function audioOutputName(inputName: string, format: AudioFormat): string {
  const base = inputName.replace(/\.[^./\\]+$/, '') || 'audio'
  return `${base}-converted.${AUDIO_EXT[format]}`
}

export function audioConvArgs(input: string, output: string, format: AudioFormat, kbps: number, rate: SampleRate, channels: Channels): string[] {
  const args = ['-i', input, '-vn']
  if (rate !== 'original') args.push('-ar', String(rate))
  if (channels !== 'original') args.push('-ac', String(channels))
  const codec: Record<AudioFormat, string> = { mp3: 'libmp3lame', wav: 'pcm_s16le', ogg: 'libvorbis', m4a: 'aac', flac: 'flac' }
  args.push('-c:a', codec[format])
  if (hasBitrate(format)) args.push('-b:a', `${kbps}k`)
  args.push(output)
  return args
}
