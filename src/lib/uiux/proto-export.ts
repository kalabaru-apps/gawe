// Hotspot prototype model and offline HTML export. Pure, no DOM.
// Hotspot boxes are stored in the screen's own pixel space and written as percentages,
// so the exported file scales with the viewport and needs no JavaScript for layout.

export interface Hotspot {
  x: number
  y: number
  w: number
  h: number
  /** index of the target screen in the project, or null for no link */
  target: number | null
  label?: string
}

export interface ProtoScreen {
  name: string
  /** data:image/png|jpeg|webp|gif|svg+xml;base64,... */
  dataUrl: string
  width: number
  height: number
  hotspots: Hotspot[]
}

export type Frame = 'none' | 'phone' | 'desktop'

export interface ProtoProject {
  screens: ProtoScreen[]
  frame: Frame
}

export const FRAME_SIZE: Record<Frame, { w: number; h: number } | null> = {
  none: null,
  phone: { w: 390, h: 844 },
  desktop: { w: 1440, h: 900 },
}

const SAFE_IMAGE = /^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/

/** Plain-words problems for the UI. Empty array means the project can be exported. */
export function validateProject(p: ProtoProject): string[] {
  const errs: string[] = []
  if (p.screens.length === 0) errs.push('Add at least one screen.')
  p.screens.forEach((s, i) => {
    const n = `Screen ${i + 1}`
    if (!SAFE_IMAGE.test(s.dataUrl)) errs.push(`${n}: image must be PNG, JPEG, WebP, GIF or SVG.`)
    if (!(s.width > 0 && s.height > 0)) errs.push(`${n}: image size is unknown.`)
    s.hotspots.forEach((h, j) => {
      if (!(h.w > 0 && h.h > 0)) errs.push(`${n}, hotspot ${j + 1}: draw a box with width and height above 0.`)
      if (h.target !== null && (h.target < 0 || h.target >= p.screens.length || !Number.isInteger(h.target)))
        errs.push(`${n}, hotspot ${j + 1}: link points to a screen that no longer exists.`)
    })
  })
  return errs
}

/** Percent with 4 decimals: 100 of 400 gives "25%". */
export function pct(v: number, total: number): string {
  return `${+((v / total) * 100).toFixed(4)}%`
}

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

const CSS = `*{box-sizing:border-box}[hidden]{display:none!important}
html,body{margin:0;background:#111;color:#eee;font:14px system-ui,sans-serif}
main{display:flex;flex-direction:column;align-items:center;gap:12px;padding:16px;min-height:100vh;justify-content:center}
.frame{position:relative;max-width:100%;background:#000;border-radius:12px;overflow:hidden}
.screen{position:relative;width:100%;height:auto;display:block}
.screen>img{display:block;width:100%;height:auto}
.hs{position:absolute;background:rgba(59,130,246,.15);border:2px solid rgba(59,130,246,.9);border-radius:4px;cursor:pointer;padding:0;min-width:44px;min-height:44px}
.hs:focus-visible{outline:3px solid #facc15;outline-offset:2px}
.hs:hover{background:rgba(59,130,246,.3)}
.hs[disabled]{cursor:default;border-style:dashed;background:transparent}
nav{display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:center}
nav button{min-height:44px;min-width:44px;padding:0 12px;border-radius:8px;border:1px solid #555;background:#222;color:#eee;cursor:pointer}
nav button:focus-visible{outline:3px solid #facc15}`

const JS = `(function(){var s=document.querySelectorAll('[data-screen]');var cur=0;var lbl=document.getElementById('pos');
function show(i){cur=i;for(var k=0;k<s.length;k++){s[k].hidden=k!==i}if(lbl){lbl.textContent=(i+1)+' / '+s.length+' '+s[i].getAttribute('data-name')}}
show(0);
document.addEventListener('click',function(e){var t=e.target.closest&&e.target.closest('[data-go]');if(t){var n=+t.getAttribute('data-go');if(n>=0&&n<s.length)show(n);return}
var b=e.target.closest&&e.target.closest('[data-nav]');if(b){var d=b.getAttribute('data-nav')==='next'?1:-1;var m=(cur+d+s.length)%s.length;show(m)}});
})();`

/**
 * Self-contained HTML: images as data URIs, inline CSS and JS, no network, no external fonts.
 * Hotspots are real buttons, so keyboard Enter or Space follows the link.
 */
export function buildPrototypeHtml(p: ProtoProject, title = 'Prototype'): string {
  const fr = FRAME_SIZE[p.frame]
  const frameStyle = fr ? ` style="width:${fr.w}px"` : ''
  const screens = p.screens
    .map((s, i) => {
      const spots = s.hotspots
        .map((h) => {
          const style = `left:${pct(h.x, s.width)};top:${pct(h.y, s.height)};width:${pct(h.w, s.width)};height:${pct(h.h, s.height)}`
          const label = esc(h.label || (h.target !== null ? `Go to ${p.screens[h.target]?.name ?? 'screen'}` : 'No link'))
          if (h.target === null) return `<button class="hs" disabled aria-label="${label}" style="${style}"></button>`
          return `<button class="hs" data-go="${h.target}" aria-label="${label}" style="${style}"></button>`
        })
        .join('')
      return `<div class="screen" data-screen="${i}" data-name="${esc(s.name)}"${i ? ' hidden' : ''}><img src="${s.dataUrl}" alt="${esc(s.name)}" width="${s.width}" height="${s.height}">${spots}</div>`
    })
    .join('\n')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>${CSS}</style>
</head>
<body>
<main>
<nav><button data-nav="prev" aria-label="Previous screen">&larr;</button><span id="pos"></span><button data-nav="next" aria-label="Next screen">&rarr;</button></nav>
<div class="frame"${frameStyle}>
${screens}
</div>
</main>
<script>${JS}</script>
</body>
</html>
`
}
