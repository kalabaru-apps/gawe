export type Kind = 'mandelbrot' | 'ship' | 'tricorn' | 'julia' | 'newton'
export const KINDS: { id: Kind; label: string }[] = [
  { id: 'mandelbrot', label: 'Mandelbrot' }, { id: 'ship', label: 'Burning Ship' }, { id: 'tricorn', label: 'Tricorn' },
  { id: 'julia', label: 'Julia' }, { id: 'newton', label: 'Newton z^3-1' },
]
export const KIND_ID: Record<Kind, number> = { mandelbrot: 0, ship: 1, tricorn: 2, julia: 3, newton: 4 }

/** View: centre and vertical span in complex-plane units. zoom = 3 / span. */
export interface FView { cx: number; cy: number; span: number }
export const HOME: Record<Kind, FView> = {
  mandelbrot: { cx: -0.5, cy: 0, span: 3 }, ship: { cx: -0.4, cy: -0.5, span: 3.4 }, tricorn: { cx: -0.2, cy: 0, span: 3.2 },
  julia: { cx: 0, cy: 0, span: 3 }, newton: { cx: 0, cy: 0, span: 3 },
}
/** Single-precision GPU floats break down below about this span. */
export const MIN_SPAN = 2e-5
export const MAX_SPAN = 12

export const zoomOf = (v: FView) => 3 / v.span
export function toComplex(v: FView, px: number, py: number, w: number, h: number): [number, number] {
  return [v.cx + ((px - w / 2) / h) * v.span, v.cy - ((py - h / 2) / h) * v.span]
}
export function toPixel(v: FView, x: number, y: number, w: number, h: number): [number, number] {
  return [((x - v.cx) / v.span) * h + w / 2, h / 2 - ((y - v.cy) / v.span) * h]
}
export function clampSpan(s: number) { return Math.min(MAX_SPAN, Math.max(MIN_SPAN, s)) }

export function formatView(v: FView): string { return `${v.cx},${v.cy},${v.span}` }
export function parseView(s: string): FView | null {
  const a = s.split(',').map(Number)
  if (a.length !== 3 || a.some((n) => !Number.isFinite(n)) || !(a[2] > 0)) return null
  return { cx: a[0], cy: a[1], span: a[2] }
}

export interface Bookmark { id: string; label: string; kind: Kind; view: FView; c?: [number, number] }
export const BOOKMARKS: Bookmark[] = [
  { id: 'seahorse', label: 'Seahorse valley', kind: 'mandelbrot', view: { cx: -0.7436438870371587, cy: 0.1318259042053119, span: 0.004 } },
  { id: 'elephant', label: 'Elephant valley', kind: 'mandelbrot', view: { cx: 0.2749, cy: 0.0068, span: 0.03 } },
  { id: 'misiurewicz', label: 'Misiurewicz point', kind: 'mandelbrot', view: { cx: 0, cy: 1, span: 0.2 } },
  { id: 'dendrite', label: 'Julia dendrite', kind: 'julia', view: { cx: 0, cy: 0, span: 3 }, c: [0, 1] },
]

export interface Esc { iter: number; smooth: number; inside: boolean }

/**
 * CPU reference for the escape-time loop in the shader. iter counts how many steps were taken
 * before |z|^2 exceeded the bailout; smooth = iter - log2(ln|z| / ln R) is continuous in c.
 * For kind 'julia' (zr,zi) is the pixel and (cr,ci) the constant; otherwise z starts at 0 and (cr,ci) is the pixel.
 */
export function escapeTime(kind: Exclude<Kind, 'newton'>, x: number, y: number, jr: number, ji: number, maxIter: number, bailout2 = 4): Esc {
  let zr = 0, zi = 0, cr = x, ci = y
  if (kind === 'julia') { zr = x; zi = y; cr = jr; ci = ji }
  for (let i = 0; i < maxIter; i++) {
    const m2 = zr * zr + zi * zi
    if (m2 > bailout2) {
      const smooth = i - Math.log2(Math.log(Math.sqrt(m2)) / Math.log(Math.sqrt(bailout2)))
      return { iter: i, smooth, inside: false }
    }
    if (kind === 'ship') { zr = Math.abs(zr); zi = Math.abs(zi) }
    else if (kind === 'tricorn') zi = -zi
    const nr = zr * zr - zi * zi + cr
    zi = 2 * zr * zi + ci
    zr = nr
  }
  return { iter: maxIter, smooth: maxIter, inside: true }
}

const ROOTS: [number, number][] = [[1, 0], [-0.5, Math.sqrt(3) / 2], [-0.5, -Math.sqrt(3) / 2]]
/** Newton iteration for z^3 - 1. Returns root index (0..2) or -1, and steps used. */
export function newton(x: number, y: number, maxIter = 60): { root: number; iter: number } {
  let zr = x, zi = y
  for (let i = 0; i < maxIter; i++) {
    for (let r = 0; r < 3; r++) if (Math.hypot(zr - ROOTS[r][0], zi - ROOTS[r][1]) < 1e-6) return { root: r, iter: i }
    // z - (z^3-1)/(3z^2) = (2z^3 + 1) / (3z^2)
    const z2r = zr * zr - zi * zi, z2i = 2 * zr * zi
    const z3r = z2r * zr - z2i * zi, z3i = z2r * zi + z2i * zr
    const nr = 2 * z3r + 1, ni = 2 * z3i
    const dr = 3 * z2r, di = 3 * z2i, den = dr * dr + di * di
    if (den < 1e-300) return { root: -1, iter: i }
    zr = (nr * dr + ni * di) / den
    zi = (ni * dr - nr * di) / den
  }
  return { root: -1, iter: maxIter }
}

// ---- palettes: colour stops, sampled into a 256x1 texture for the shader
export type PaletteId = 'classic' | 'fire' | 'ocean' | 'viridis' | 'gray'
export const PALETTES: { id: PaletteId; label: string; stops: [number, number, number][] }[] = [
  { id: 'classic', label: 'Classic', stops: [[0, 7, 100], [32, 107, 203], [237, 255, 255], [255, 170, 0], [0, 2, 0], [0, 7, 100]] },
  { id: 'fire', label: 'Fire', stops: [[0, 0, 0], [128, 0, 0], [255, 80, 0], [255, 220, 60], [255, 255, 255], [0, 0, 0]] },
  { id: 'ocean', label: 'Ocean', stops: [[2, 10, 40], [10, 80, 140], [60, 190, 200], [220, 250, 240], [10, 80, 140], [2, 10, 40]] },
  { id: 'viridis', label: 'Colour-blind safe', stops: [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37], [68, 1, 84]] },
  { id: 'gray', label: 'Grayscale', stops: [[0, 0, 0], [255, 255, 255], [0, 0, 0]] },
]
export function paletteColor(id: PaletteId, t: number): [number, number, number] {
  const st = (PALETTES.find((p) => p.id === id) ?? PALETTES[0]).stops
  const u = (((t % 1) + 1) % 1) * (st.length - 1)
  const i = Math.min(st.length - 2, Math.floor(u)), f = u - i
  return [0, 1, 2].map((k) => Math.round(st[i][k] + (st[i + 1][k] - st[i][k]) * f)) as [number, number, number]
}
export function paletteBytes(id: PaletteId, n = 256): Uint8Array {
  const out = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) { const c = paletteColor(id, i / n); out.set([c[0], c[1], c[2], 255], i * 4) }
  return out
}

export const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'
export const FRAG = `precision highp float;
uniform vec2 uRes;uniform vec2 uCenter;uniform float uSpan;uniform vec2 uC;uniform int uKind;uniform int uMax;uniform float uCycle;uniform sampler2D uPal;
vec3 pal(float t){return texture2D(uPal,vec2(fract(t)*0.998+0.001,0.5)).rgb;}
void main(){
  vec2 q=(gl_FragCoord.xy-0.5*uRes)/uRes.y*uSpan;
  vec2 pt=uCenter+q;
  if(uKind==4){
    vec2 z=pt;int root=-1;float it=0.;
    for(int i=0;i<200;i++){
      if(i>=uMax)break;
      vec2 r0=z-vec2(1.,0.);vec2 r1=z-vec2(-0.5,0.8660254);vec2 r2=z-vec2(-0.5,-0.8660254);
      if(dot(r0,r0)<1e-12){root=0;break;}
      if(dot(r1,r1)<1e-12){root=1;break;}
      if(dot(r2,r2)<1e-12){root=2;break;}
      vec2 z2=vec2(z.x*z.x-z.y*z.y,2.*z.x*z.y);
      vec2 z3=vec2(z2.x*z.x-z2.y*z.y,z2.x*z.y+z2.y*z.x);
      vec2 nu=2.*z3+vec2(1.,0.);vec2 de=3.*z2;float dd=dot(de,de);
      if(dd<1e-30)break;
      z=vec2(nu.x*de.x+nu.y*de.y,nu.y*de.x-nu.x*de.y)/dd;it+=1.;
    }
    if(root<0){gl_FragColor=vec4(0.,0.,0.,1.);return;}
    float shade=1.-min(it/30.,0.75);
    gl_FragColor=vec4(pal(float(root)/3.+0.05)*shade,1.);return;
  }
  vec2 z=vec2(0.);vec2 c=pt;
  if(uKind==3){z=pt;c=uC;}
  float n=0.;bool esc=false;float m2=0.;
  for(int i=0;i<4000;i++){
    if(i>=uMax)break;
    m2=dot(z,z);
    if(m2>65536.){esc=true;break;}
    if(uKind==1)z=abs(z);
    if(uKind==2)z.y=-z.y;
    z=vec2(z.x*z.x-z.y*z.y,2.*z.x*z.y)+c;n+=1.;
  }
  if(!esc){gl_FragColor=vec4(0.,0.,0.,1.);return;}
  float nu=n-log2(log(sqrt(m2))/log(256.));
  gl_FragColor=vec4(pal(nu/uCycle),1.);
}`
