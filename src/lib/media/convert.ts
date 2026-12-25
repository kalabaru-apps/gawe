/** Pure helpers for the video converter: output names and ffmpeg arguments. */
export type VideoFormat = 'mp4' | 'webm'
export type Height = 'original' | '1080' | '720' | '480' | '360'

export function outputName(inputName: string, format: VideoFormat): string {
  const base = inputName.replace(/\.[^./\\]+$/, '') || 'video'
  return `${base}-converted.${format}`
}

/** Even-numbered scale filter: -2 keeps the width even, which H.264 needs. */
export function scaleFilter(height: Height): string | null {
  return height === 'original' ? null : `scale=-2:${height}`
}

export function convertArgs(input: string, output: string, format: VideoFormat, height: Height, quality: number): string[] {
  const vf = scaleFilter(height)
  const args = ['-i', input]
  if (vf) args.push('-vf', vf)
  if (format === 'mp4') {
    // CRF 18 (high quality) to 32 (small). veryfast keeps the single-thread engine usable.
    args.push('-c:v', 'libx264', '-crf', String(quality), '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart')
  } else {
    args.push('-c:v', 'libvpx-vp9', '-crf', String(quality), '-b:v', '0', '-deadline', 'realtime', '-cpu-used', '5', '-c:a', 'libopus', '-b:a', '96k')
  }
  args.push(output)
  return args
}
