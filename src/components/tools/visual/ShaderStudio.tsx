'use client'

/** GLSL Fragment Shader Studio: Shadertoy-style mainImage() on a full-screen quad. */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Camera, Maximize, Pause, Play, RotateCcw } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Btn, Chip, Notice, Section, Seg, TextArea } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { downloadBlob } from '@/lib/image/util'
import { PRESETS, buildFragment, parseSliders, remapLog, type Slider } from '@/lib/visual/shader'

interface Gfx {
  gl: WebGLRenderingContext | WebGL2RenderingContext
  gl2: boolean
  vs: WebGLShader
  prog: WebGLProgram | null
  sliders: Slider[]
  loc: Record<string, WebGLUniformLocation | null>
}

const MAX_CODE = 20000

export default function ShaderStudio({ onOutput, initialState }: ToolProps) {
  const s = (initialState ?? {}) as Record<string, unknown>
  const [code, setCode] = useState(typeof s.code === 'string' && s.code.includes('mainImage') && s.code.length <= MAX_CODE ? s.code : PRESETS[0].code)
  const [debounced, setDebounced] = useState(code)
  const [scale, setScale] = useState<'0.5' | '1'>(s.scale === '0.5' ? '0.5' : '1')
  const [userPlay, setUserPlay] = useState<boolean | null>(null)
  const [vals, setVals] = useState<Record<string, number>>({})
  const [errors, setErrors] = useState<string[]>([])
  const [unsupported, setUnsupported] = useState(false)
  const [clock, setClock] = useState('0.0')

  const reduce = useSyncExternalStore(
    (cb) => { const m = window.matchMedia('(prefers-reduced-motion: reduce)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) },
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => false,
  )
  const playing = userPlay ?? !reduce

  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const gfx = useRef<Gfx | null>(null)
  const drawRef = useRef<(() => void) | null>(null)
  const st = useRef({ playing, dirty: true, time: 0, frame: 0, scale: 1, mouse: [0, 0, 0, 0], w: 0, h: 0, vals: {} as Record<string, number> })
  const escaped = useRef(false)

  const sliders = useMemo(() => parseSliders(code), [code])
  const activeId = PRESETS.find((p) => p.code === code)?.id

  useEffect(() => { st.current.playing = playing; st.current.dirty = true }, [playing])
  useEffect(() => { st.current.scale = Number(scale); st.current.dirty = true }, [scale])
  useEffect(() => { st.current.vals = vals; st.current.dirty = true }, [vals])
  useEffect(() => {
    const t = setTimeout(() => setDebounced(code), 400)
    return () => clearTimeout(t)
  }, [code])
  useEffect(() => { onOutput({ code: debounced.length <= MAX_CODE ? debounced : '', scale }, { lines: debounced.split('\n').length }) }, [debounced, scale]) // eslint-disable-line react-hooks/exhaustive-deps

  // WebGL setup, resize and render loop
  useEffect(() => {
    const c = canvas.current
    const box = wrap.current
    if (!c || !box) return
    const opts = { preserveDrawingBuffer: true, antialias: false }
    let gl2 = true
    let gl = c.getContext('webgl2', opts) as WebGLRenderingContext | WebGL2RenderingContext | null
    if (!gl) { gl2 = false; gl = (c.getContext('webgl', opts) ?? c.getContext('experimental-webgl', opts)) as WebGLRenderingContext | null }
    if (!gl) { Promise.resolve().then(() => setUnsupported(true)); return }
    const vs = gl.createShader(gl.VERTEX_SHADER)!
    gl.shaderSource(vs, gl2 ? '#version 300 es\nin vec2 a;\nvoid main(){gl_Position=vec4(a,0.0,1.0);}' : 'attribute vec2 a;\nvoid main(){gl_Position=vec4(a,0.0,1.0);}')
    gl.compileShader(vs)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    const g: Gfx = { gl, gl2, vs, prog: null, sliders: [], loc: {} }
    gfx.current = g

    const draw = () => {
      if (!g.prog) return
      const S = st.current
      const w = Math.max(1, Math.round(S.w * S.scale)), h = Math.max(1, Math.round(S.h * S.scale))
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h }
      gl.viewport(0, 0, w, h)
      gl.useProgram(g.prog)
      gl.uniform3f(g.loc.iResolution, w, h, 1)
      gl.uniform1f(g.loc.iTime, S.time)
      gl.uniform4f(g.loc.iMouse, S.mouse[0] * S.scale, S.mouse[1] * S.scale, S.mouse[2], S.mouse[3])
      gl.uniform1i(g.loc.iFrame, S.frame)
      for (const sl of g.sliders) gl.uniform1f(g.loc[sl.name], S.vals[sl.name] ?? sl.def)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    drawRef.current = draw

    const ro = new ResizeObserver(() => { const r = box.getBoundingClientRect(); st.current.w = r.width; st.current.h = r.height; st.current.dirty = true })
    ro.observe(box)
    let raf = 0, last = performance.now(), lastClock = 0
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const S = st.current
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      if (S.playing) {
        S.time += dt; S.frame++
        if (now - lastClock > 250) { lastClock = now; setClock(S.time.toFixed(1)) }
      }
      if (S.playing || S.dirty) { S.dirty = false; draw() }
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf); ro.disconnect()
      if (g.prog) gl.deleteProgram(g.prog)
      gl.deleteShader(vs); gl.deleteBuffer(buf)
      gfx.current = null; drawRef.current = null
    }
  }, [])

  // compile the debounced source; a failed compile keeps the last good program running
  useEffect(() => {
    const g = gfx.current
    if (!g) return
    const { gl } = g
    const list = parseSliders(debounced)
    const { source, lineOffset } = buildFragment(debounced, list, g.gl2)
    const fs = gl.createShader(gl.FRAGMENT_SHADER)
    if (!fs) return
    gl.shaderSource(fs, source)
    gl.compileShader(fs)
    if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
      const lines = remapLog(gl.getShaderInfoLog(fs) ?? '', lineOffset)
      gl.deleteShader(fs)
      Promise.resolve().then(() => setErrors(lines.length ? lines : ['The shader did not compile.']))
      return
    }
    const prog = gl.createProgram()!
    gl.attachShader(prog, g.vs); gl.attachShader(prog, fs)
    gl.bindAttribLocation(prog, 0, 'a')
    gl.linkProgram(prog)
    gl.deleteShader(fs)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog) ?? ''
      gl.deleteProgram(prog)
      Promise.resolve().then(() => setErrors([log.trim() || 'The shader did not link.']))
      return
    }
    if (g.prog) gl.deleteProgram(g.prog)
    g.prog = prog
    g.sliders = list
    g.loc = {}
    for (const n of ['iResolution', 'iTime', 'iMouse', 'iFrame', ...list.map((x) => x.name)]) g.loc[n] = gl.getUniformLocation(prog, n)
    st.current.dirty = true
    Promise.resolve().then(() => setErrors([]))
  }, [debounced, unsupported])

  const pointer = (e: React.PointerEvent<HTMLCanvasElement>, down: boolean | null) => {
    const r = e.currentTarget.getBoundingClientRect()
    if (!r.width) return
    const S = st.current
    S.mouse[0] = ((e.clientX - r.left) / r.width) * S.w
    S.mouse[1] = ((r.bottom - e.clientY) / r.height) * S.h
    if (down !== null) S.mouse[2] = down ? 1 : 0
    S.dirty = true
  }

  const reset = () => { st.current.time = 0; st.current.frame = 0; st.current.dirty = true; setClock('0.0') }
  const snapshot = () => {
    drawRef.current?.()
    canvas.current?.toBlob((b) => { if (b) downloadBlob(b, `shader-${activeId ?? 'custom'}.png`) }, 'image/png')
  }
  const fullscreen = () => { wrap.current?.requestFullscreen?.().catch(() => {}) }
  const stepOf = (sl: Slider) => { const v = Number(((sl.max - sl.min) / 100).toPrecision(1)); return v > 0 ? v : 0.01 }

  return (
    <div className="h-full overflow-auto p-4 sm:p-6">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
        <header>
          <h1 className="font-serif text-2xl font-semibold">GLSL Fragment Shader Studio</h1>
          <p className="mt-1 text-sm text-d-muted">Write a Shadertoy-style <code className="font-mono">mainImage</code> shader and watch it run on the GPU. It does not support texture inputs, buffers or audio, and the wrapper uses iResolution, iTime, iMouse and iFrame only.</p>
        </header>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col gap-3">
            {unsupported ? (
              <Notice tone="error">WebGL is not available in this browser or has been turned off, so shaders cannot run here. Try another browser or enable hardware acceleration.</Notice>
            ) : (
              <div ref={wrap} className="relative aspect-video w-full overflow-hidden rounded-d border border-d-border bg-black [&:fullscreen]:aspect-auto [&:fullscreen]:h-full">
                <canvas
                  ref={canvas}
                  aria-label="Shader output. Move the pointer over it to drive iMouse."
                  className="block h-full w-full touch-none"
                  onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pointer(e, true) }}
                  onPointerMove={(e) => pointer(e, null)}
                  onPointerUp={(e) => pointer(e, false)}
                  onPointerCancel={(e) => pointer(e, false)}
                />
              </div>
            )}
            {errors.length > 0 && (
              <Notice tone="error">
                <p className="font-medium">The shader has errors. The last working version keeps running.</p>
                <ul className="mt-1 font-mono text-xs">{errors.slice(0, 6).map((e, i) => <li key={i}>{e}</li>)}</ul>
              </Notice>
            )}
            <label htmlFor="sh-code" className="text-sm font-medium">Shader code</label>
            <TextArea
              id="sh-code" mono rows={16} spellCheck={false} autoCapitalize="off" autoCorrect="off"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') { escaped.current = true; return }
                if (e.key === 'Tab' && !e.shiftKey && !escaped.current) {
                  e.preventDefault()
                  const t = e.currentTarget, a = t.selectionStart, b = t.selectionEnd
                  setCode(t.value.slice(0, a) + '  ' + t.value.slice(b))
                  requestAnimationFrame(() => t.setSelectionRange(a + 2, a + 2))
                } else escaped.current = false
              }}
              className="whitespace-pre"
            />
            <p className="text-xs text-d-muted">Tab inserts two spaces. Press Esc, then Tab, to move focus out. Add <code className="font-mono">{'// @slider name min max default'}</code> comments for up to 4 sliders.</p>
          </div>

          <aside className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4 lg:self-start">
            <Section title="Playback">
              <div className="flex flex-wrap gap-2">
                <Btn variant="primary" size="sm" onClick={() => setUserPlay(!playing)}>{playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}{playing ? 'Pause' : 'Play'}</Btn>
                <Btn size="sm" onClick={reset}><RotateCcw className="h-4 w-4" aria-hidden />Reset time</Btn>
                <Btn size="sm" onClick={fullscreen} disabled={unsupported}><Maximize className="h-4 w-4" aria-hidden />Fullscreen</Btn>
              </div>
              <p className="font-mono text-xs text-d-muted">iTime = {clock} s</p>
              <Seg label="Resolution scale" value={scale} onChange={setScale} options={[{ value: '0.5', label: '0.5x' }, { value: '1', label: '1x' }]} />
              <Btn size="sm" onClick={snapshot} disabled={unsupported}><Camera className="h-4 w-4" aria-hidden />Download PNG</Btn>
            </Section>

            <Section title="Presets">
              <div className="flex flex-wrap gap-1.5">
                {PRESETS.map((p) => <Chip key={p.id} on={activeId === p.id} onClick={() => { setCode(p.code); setVals({}); reset() }}>{p.name}</Chip>)}
              </div>
            </Section>

            <Section title="Sliders">
              {sliders.length === 0 ? <p className="text-xs text-d-muted">No sliders. Add a comment such as <code className="font-mono">{'// @slider speed 0 3 1'}</code> and use <code className="font-mono">speed</code> in your code.</p> : sliders.map((sl) => (
                <NumberSlider key={sl.name} showLabel label={sl.name} min={sl.min} max={sl.max} step={stepOf(sl)} value={vals[sl.name] ?? sl.def} onChange={(v) => setVals((p) => ({ ...p, [sl.name]: v }))} />
              ))}
            </Section>
          </aside>
        </div>
      </div>
    </div>
  )
}
