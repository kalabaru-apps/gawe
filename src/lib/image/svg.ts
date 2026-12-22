/** Client-side passes around the server SVGO call. */

export function stripComments(svg: string): string {
  return svg
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<metadata[\s\S]*?<\/metadata>/gi, '')
    .replace(/<(sodipodi|inkscape):[^>]*?(\/>|>[\s\S]*?<\/\1:[^>]*>)/g, '')
    .replace(/\s(inkscape|sodipodi):[\w-]+="[^"]*"/g, '')
}

/** Round decimals inside numbers, outside of text content between tags. */
export function roundNumbers(svg: string, decimals: number): string {
  const f = 10 ** decimals
  return svg.replace(/<[^>]+>/g, (tag) =>
    tag.replace(/-?\d*\.\d+/g, (n) => {
      const v = Math.round(parseFloat(n) * f) / f
      return String(v)
    }))
}

export function minify(svg: string): string {
  return svg.replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').trim()
}

/** Newline between tags, no re-indent. */
export function spread(svg: string): string {
  return minify(svg).replace(/></g, '>\n<')
}

export const byteLength = (s: string) => new TextEncoder().encode(s).length
