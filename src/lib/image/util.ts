/** Small browser helpers shared by the image tools. */

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(2)} MB`
}

export function baseName(name: string): string {
  return name.replace(/\.[^.]+$/, '') || 'image'
}

/** "-72%" when smaller, "+12%" when larger. */
export function deltaPct(before: number, after: number): string {
  if (before <= 0) return ''
  const p = Math.round((1 - after / before) * 100)
  return p >= 0 ? `-${p}%` : `+${-p}%`
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not decode image'))
    img.src = url
  })
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const tick = () => new Promise<void>((r) => setTimeout(r))
export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

const supportCache: Record<string, Promise<boolean>> = {}
/** True when canvas.toBlob can really encode this MIME type here (browsers silently fall back to PNG). */
export function canEncode(mime: string): Promise<boolean> {
  supportCache[mime] ??= (async () => {
    try {
      const c = document.createElement('canvas')
      c.width = c.height = 1
      const b = await canvasToBlob(c, mime, 0.8)
      return !!b && b.type === mime
    } catch { return false }
  })()
  return supportCache[mime]
}
