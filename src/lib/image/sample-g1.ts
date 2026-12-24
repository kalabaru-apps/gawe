/** Generates sample images on a canvas so tools can be tried without a file. Browser only. */
export async function sampleFile(kind: 'scene' | 'subject', seed = 0, w = 1200, h = 800): Promise<File> {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const x = c.getContext('2d')!
  const hue = (seed * 67 + 200) % 360
  if (kind === 'subject') {
    x.fillStyle = `hsl(${hue},40%,84%)`; x.fillRect(0, 0, w, h)
    x.fillStyle = '#e4572e'; x.beginPath(); x.arc(w * 0.5, h * 0.48, h * 0.28, 0, Math.PI * 2); x.fill()
    x.fillStyle = '#17bebb'; x.fillRect(w * 0.3, h * 0.62, w * 0.4, h * 0.2)
    x.fillStyle = '#ffc914'; x.beginPath(); x.arc(w * 0.5, h * 0.4, h * 0.1, 0, Math.PI * 2); x.fill()
  } else {
    const g = x.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, `hsl(${hue},70%,62%)`); g.addColorStop(1, `hsl(${(hue + 40) % 360},80%,86%)`)
    x.fillStyle = g; x.fillRect(0, 0, w, h)
    x.fillStyle = '#fff3b0'; x.beginPath(); x.arc(w * 0.72, h * 0.28, h * 0.12, 0, Math.PI * 2); x.fill()
    for (let i = 0; i < 3; i++) {
      x.fillStyle = `hsl(${(hue + 120 + i * 20) % 360},40%,${34 - i * 8}%)`
      x.beginPath(); x.moveTo(0, h)
      for (let px = 0; px <= w; px += w / 12) x.lineTo(px, h * (0.62 + i * 0.12) + Math.sin(px / (90 + i * 40) + seed + i) * h * 0.06)
      x.lineTo(w, h); x.closePath(); x.fill()
    }
  }
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'))
  return new File([blob ?? new Blob()], `sample-${kind}-${seed + 1}.png`, { type: 'image/png' })
}
