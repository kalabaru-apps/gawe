'use client'

/** Pixel ruler on a screenshot: calibrate with a known length, measure, add redline notes, export annotated PNG and a spec table. */
import { useMemo, useState } from 'react'
import { Scroll, Column, Section, Seg, Select, TextInput, Btn, CopyBtn, Notice, Chip, Field, Row } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBlob, baseName } from '@/lib/image/util'
import { useInlineText } from '@/lib/i18n/inline'
import {
  type Annotation, type Calibration, type Kind, type Pt, type Unit, calibrate, prims, specCsv, specMarkdown, specRows, annotationLabel, format, type Prim,
} from '@/lib/uiux/measure'

type Mode = 'calibrate' | 'measure' | 'arrow' | 'box' | 'text'
type Item = Annotation & { id: number }
type Img = { url: string; name: string; w: number; h: number }
type Pending = [Pt | null, Pt | null]

const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500">
<rect width="800" height="500" fill="#f8fafc"/>
<rect x="40" y="40" width="720" height="64" rx="8" fill="#1e293b"/>
<text x="64" y="80" font-family="sans-serif" font-size="24" fill="#ffffff">Brand</text>
<rect x="200" y="160" width="400" height="56" rx="6" fill="#2563eb"/>
<text x="400" y="195" text-anchor="middle" font-family="sans-serif" font-size="20" fill="#ffffff">Sign up</text>
<rect x="40" y="260" width="320" height="180" rx="8" fill="#ffffff" stroke="#cbd5e1"/>
</svg>`

const valid = (p: Pt | null | undefined): p is Pt => !!p && Number.isFinite(p.x) && Number.isFinite(p.y)

/** Paint primitives on a canvas at natural image size. */
function paint(ctx: CanvasRenderingContext2D, list: Prim[], size: number) {
  const lw = Math.max(2, size / 8)
  ctx.lineCap = 'round'
  for (const p of list) {
    ctx.fillStyle = p.colour
    ctx.strokeStyle = p.colour
    if (p.t === 'line') {
      ctx.lineWidth = lw
      ctx.setLineDash(p.dash ? [lw * 3, lw * 2] : [])
      ctx.beginPath(); ctx.moveTo(p.a.x, p.a.y); ctx.lineTo(p.b.x, p.b.y); ctx.stroke()
    } else if (p.t === 'poly' && p.pts.length === 3) {
      ctx.beginPath(); ctx.moveTo(p.pts[0].x, p.pts[0].y); ctx.lineTo(p.pts[1].x, p.pts[1].y); ctx.lineTo(p.pts[2].x, p.pts[2].y); ctx.closePath(); ctx.fill()
    } else if (p.t === 'rect') {
      ctx.lineWidth = lw; ctx.setLineDash([])
      ctx.strokeRect(p.a.x, p.a.y, p.b.x - p.a.x, p.b.y - p.a.y)
    } else if (p.t === 'text') {
      ctx.font = `bold ${p.size}px sans-serif`
      ctx.lineWidth = p.size / 5; ctx.strokeStyle = '#ffffff'; ctx.lineJoin = 'round'
      ctx.strokeText(p.s, p.at.x, p.at.y); ctx.fillText(p.s, p.at.x, p.at.y)
    }
  }
}

function Overlay({ img, list, pending, size }: { img: Img; list: Prim[]; pending: Pending; size: number }) {
  const sw = 2
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${img.w} ${img.h}`} preserveAspectRatio="none" aria-hidden>
      {list.map((p, i) => {
        if (p.t === 'line') return <line key={i} x1={p.a.x} y1={p.a.y} x2={p.b.x} y2={p.b.y} stroke={p.colour} strokeWidth={sw} strokeDasharray={p.dash ? '6 4' : undefined} vectorEffect="non-scaling-stroke" />
        if (p.t === 'poly') return p.pts.length === 3 ? <polygon key={i} points={p.pts.map((q) => `${q.x},${q.y}`).join(' ')} fill={p.colour} /> : null
        if (p.t === 'rect') return <rect key={i} x={p.a.x} y={p.a.y} width={p.b.x - p.a.x} height={p.b.y - p.a.y} fill="none" stroke={p.colour} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
        return <text key={i} x={p.at.x} y={p.at.y} fill={p.colour} stroke="#ffffff" strokeWidth={size / 5} paintOrder="stroke" fontSize={size} fontWeight="bold" fontFamily="sans-serif">{p.s}</text>
      })}
      {pending.map((p, i) => valid(p) && <circle key={i} cx={p.x} cy={p.y} r={size / 4} fill="none" stroke="#f59e0b" strokeWidth={sw} vectorEffect="non-scaling-stroke" />)}
    </svg>
  )
}

export default function PixelRuler() {
  const tx = useInlineText()
  const [img, setImg] = useState<Img | null>(null)
  const [loadError, setLoadError] = useState('')
  const [mode, setMode] = useState<Mode>('calibrate')
  const [unit, setUnit] = useState<Unit>('mm')
  const [realLen, setRealLen] = useState('')
  const [calPts, setCalPts] = useState<[Pt, Pt] | null>(null)
  const [pending, setPending] = useState<Pending>([null, null])
  const [items, setItems] = useState<Item[]>([])
  const [nextId, setNextId] = useState(1)
  const [colour, setColour] = useState('#e11d48')
  const [noteText, setNoteText] = useState('')
  const [error, setError] = useState('')

  const size = img ? Math.max(12, img.w / 40) : 12
  const calResult = useMemo(() => {
    if (!calPts || realLen.trim() === '') return null
    return calibrate(calPts[0], calPts[1], Number(realLen), unit)
  }, [calPts, realLen, unit])
  const cal: Calibration | null = calResult && 'mmPerPx' in calResult ? calResult : null
  const calNote = calPts && realLen.trim() !== '' && calResult && 'error' in calResult ? calResult.error : ''
  const overlay = useMemo(() => [
    ...(calPts ? prims([{ kind: 'measure', a: calPts[0], b: calPts[1], colour: '#2563eb' }], cal, unit, size) : []),
    ...prims(items, cal, unit, size),
  ], [calPts, items, cal, unit, size])
  const rows = useMemo(() => specRows(items, cal, unit), [items, cal, unit])

  const loadFile = (file: File) => {
    const url = URL.createObjectURL(file)
    const el = new Image()
    el.onload = () => {
      if (img) URL.revokeObjectURL(img.url)
      setImg({ url, name: file.name, w: el.naturalWidth, h: el.naturalHeight })
      setItems([]); setCalPts(null); setPending([null, null]); setRealLen(''); setLoadError('')
    }
    el.onerror = () => { URL.revokeObjectURL(url); setLoadError(tx('Could not read this image. Try PNG, JPG or WebP.', 'Gambar tidak bisa dibaca. Coba PNG, JPG, atau WebP.')) }
    el.src = url
  }
  const trySample = () => loadFile(new File([SAMPLE_SVG], 'sample-screen.svg', { type: 'image/svg+xml' }))

  const commit = (a: Pt, b?: Pt) => {
    setError('')
    setPending([null, null])
    if (mode === 'calibrate') {
      if (!b) return
      setCalPts([a, b])
      return
    }
    if (mode === 'text') {
      setItems((prev) => [...prev, { id: nextId, kind: 'text', a, text: noteText.trim() || tx('Note', 'Catatan'), colour }])
    } else {
      if (!b) return
      setItems((prev) => [...prev, { id: nextId, kind: mode as Kind, a, b, colour }])
    }
    setNextId((n) => n + 1)
  }

  const onPick = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!img) return
    const r = e.currentTarget.getBoundingClientRect()
    const p = { x: Math.round(((e.clientX - r.left) / r.width) * img.w), y: Math.round(((e.clientY - r.top) / r.height) * img.h) }
    const [a, b] = pending
    if (mode === 'text') return commit(p)
    if (!valid(a) || valid(b)) return setPending([p, null])
    commit(a, p)
  }

  const addPending = () => {
    const [a, b] = pending
    if (!valid(a) || (mode !== 'text' && !valid(b))) {
      setError(tx('Enter both points, or click them on the image.', 'Isi kedua titik, atau klik titiknya di gambar.'))
      return
    }
    commit(a, mode === 'text' || !valid(b) ? undefined : b)
  }

  const setCoord = (i: 0 | 1, axis: 'x' | 'y', v: string) => {
    const n = v === '' ? NaN : Number(v)
    setPending((prev) => {
      const next: Pending = [prev[0], prev[1]]
      next[i] = { x: NaN, y: NaN, ...next[i], [axis]: n }
      return next
    })
  }

  const exportPng = async () => {
    if (!img) return
    const el = new Image()
    el.src = img.url
    await el.decode()
    const c = document.createElement('canvas')
    c.width = img.w
    c.height = img.h
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.drawImage(el, 0, 0, img.w, img.h)
    paint(ctx, prims(items, cal, unit, size), size)
    c.toBlob((b) => b && downloadBlob(b, `${baseName(img.name)}-redline.png`), 'image/png')
  }
  const exportCsv = () => downloadBlob(new Blob(['\uFEFF' + specCsv(rows)], { type: 'text/csv;charset=utf-8' }), 'redline-spec.csv')

  const modeOptions: { value: Mode; label: string }[] = [
    { value: 'calibrate', label: tx('Calibrate', 'Kalibrasi') },
    { value: 'measure', label: tx('Measure', 'Ukur') },
    { value: 'arrow', label: tx('Spacing', 'Jarak') },
    { value: 'box', label: tx('Size box', 'Kotak ukuran') },
    { value: 'text', label: tx('Note', 'Catatan') },
  ]
  const coordInput = (i: 0 | 1, axis: 'x' | 'y') => {
    const p = pending[i]
    const id = `c${i}${axis}`
    return (
      <Field id={id} label={`${tx('Point', 'Titik')} ${i + 1} ${axis.toUpperCase()}`}>
        <TextInput id={id} type="number" step="any" inputMode="decimal" value={valid(p) ? String(p[axis]) : ''} onChange={(e) => setCoord(i, axis, e.target.value)} />
      </Field>
    )
  }

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-xl font-semibold">{tx('Pixel Ruler & Redline Spec', 'Penggaris Piksel & Spesifikasi Redline')}</h1>
          <p className="text-sm text-d-muted">{tx('Calibrate a screenshot with one known length, then measure distances and mark spacing, sizes and notes for developers.', 'Kalibrasi tangkapan layar dengan satu ukuran yang diketahui, lalu ukur jarak dan beri tanda jarak, ukuran, serta catatan untuk developer.')}</p>
          <p className="text-sm text-d-muted">{tx('It does not measure live pages or read design files: it works only on the image you load.', 'Alat ini tidak mengukur halaman langsung atau membaca file desain: hanya bekerja pada gambar yang Anda muat.')}</p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:items-start lg:gap-6 flex flex-col gap-6">
          <div className="flex flex-col gap-5">
            <Section title={tx('1. Image', '1. Gambar')}>
              <FilePicker accept="image/*" label={tx('Load screenshot', 'Muat tangkapan layar')} onFiles={(f) => f[0] && loadFile(f[0])} />
              <Chip on={false} onClick={trySample}>{tx('Try the sample screen', 'Coba layar contoh')}</Chip>
              {loadError && <Notice tone="error">{loadError}</Notice>}
              {!img && <Notice tone="info">{tx('Tip: in the sample, the blue button is 400 px wide. Calibrate it as 40 mm.', 'Tips: di contoh, tombol biru lebarnya 400 px. Kalibrasi sebagai 40 mm.')}</Notice>}
            </Section>

            <Section title={tx('2. Tool', '2. Alat')}>
              <Seg label={tx('Tool', 'Alat')} value={mode} onChange={(m) => { setMode(m); setError(''); setPending([null, null]) }} options={modeOptions} className="max-w-full flex-wrap [&_button]:h-11 sm:[&_button]:h-8" />
              <div className="grid grid-cols-2 gap-3">
                <Field id="unit" label={tx('Unit', 'Satuan')}>
                  <Select id="unit" value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
                    <option value="mm">mm</option><option value="cm">cm</option><option value="in">in</option>
                  </Select>
                </Field>
                <Field id="colour" label={tx('Colour', 'Warna')}>
                  <input id="colour" type="color" value={colour} onChange={(e) => setColour(e.target.value)} className="h-11 w-full cursor-pointer rounded-d border border-d-border bg-d-raised p-1 sm:h-9" />
                </Field>
              </div>
              {mode === 'calibrate' && (
                <Field id="real" label={tx(`Real length of the two points (${unit})`, `Panjang sebenarnya dua titik (${unit})`)} hint={tx('Click two points on a known segment, then enter its real length.', 'Klik dua titik pada ruas yang sudah diketahui, lalu isi panjang sebenarnya.')}>
                  <TextInput id="real" type="number" step="any" inputMode="decimal" value={realLen} onChange={(e) => setRealLen(e.target.value)} />
                </Field>
              )}
              {mode === 'text' && (
                <Field id="note" label={tx('Note text', 'Teks catatan')}>
                  <TextInput id="note" value={noteText} onChange={(e) => setNoteText(e.target.value)} />
                </Field>
              )}
              <div className="grid grid-cols-2 gap-3">
                {coordInput(0, 'x')}{coordInput(0, 'y')}
                {mode !== 'text' && <>{coordInput(1, 'x')}{coordInput(1, 'y')}</>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Btn onClick={addPending} disabled={!img}>{mode === 'calibrate' ? tx('Set points', 'Set titik') : tx('Add from points', 'Tambah dari titik')}</Btn>
                {calPts && <Btn variant="quiet" onClick={() => { setCalPts(null); setRealLen('') }}>{tx('Clear scale', 'Hapus skala')}</Btn>}
                {items.length > 0 && <Btn variant="danger" onClick={() => setItems([])}>{tx('Clear marks', 'Hapus tanda')}</Btn>}
              </div>
              {error && <Notice tone="error">{error}</Notice>}
              {calNote && <Notice tone="error">{calNote}</Notice>}
              {calPts && !cal && !calNote && <Notice tone="info">{tx('Enter the real length to set the scale.', 'Isi panjang sebenarnya untuk memasang skala.')}</Notice>}
              {cal && <Notice tone="ok">{tx(`Scale set: 1 px = ${format(cal.mmPerPx)} mm`, `Skala terpasang: 1 px = ${format(cal.mmPerPx)} mm`)}</Notice>}
              {!cal && <Notice tone="info">{tx('Not calibrated: values are in px.', 'Belum dikalibrasi: nilai dalam px.')}</Notice>}
            </Section>
          </div>

          <div className="flex min-w-0 flex-col gap-5">
            <Section title={tx('3. Result', '3. Hasil')}>
              {img ? (
                <>
                  <div
                    role="img"
                    aria-label={tx('Screenshot. Click or tap to place points.', 'Tangkapan layar. Klik atau ketuk untuk menaruh titik.')}
                    onPointerDown={onPick}
                    className="relative w-full cursor-crosshair touch-none select-none overflow-hidden rounded-d border border-d-border bg-d-raised"
                  >
                    <img src={img.url} alt="" draggable={false} className="pointer-events-none block h-auto w-full" />
                    <Overlay img={img} list={overlay} pending={pending} size={size} />
                  </div>
                  <p className="text-xs text-d-muted">{tx(`Image ${img.w} x ${img.h} px. Pending points show as rings.`, `Gambar ${img.w} x ${img.h} px. Titik yang menunggu tampil sebagai cincin.`)}</p>
                </>
              ) : (
                <Notice tone="info">{tx('Load a screenshot to start. Nothing leaves your device.', 'Muat tangkapan layar untuk mulai. Tidak ada yang keluar dari perangkat Anda.')}</Notice>
              )}

              <dl>
                {items.map((an, i) => <Row key={an.id} label={`${i + 1} ${an.kind}`} value={annotationLabel(an, cal, unit)} mono />)}
                {items.length === 0 && <Row label={tx('Marks', 'Tanda')} value="" />}
              </dl>

              <div className="flex flex-wrap gap-2">
                <Btn variant="primary" onClick={exportPng} disabled={!img || items.length === 0}>{tx('Export annotated PNG', 'Ekspor PNG beranotasi')}</Btn>
                <Btn onClick={exportCsv} disabled={items.length === 0}>{tx('Spec CSV', 'CSV spesifikasi')}</Btn>
                <CopyBtn value={specMarkdown(rows)} label={tx('Copy Markdown', 'Salin Markdown')} size="md" />
              </div>
              {items.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead><tr>{rows[0].map((h) => <th key={h} className="border-b border-d-border px-2 py-1 font-medium text-d-muted">{h}</th>)}</tr></thead>
                    <tbody>{rows.slice(1).map((r) => <tr key={r[0]}>{r.map((c, j) => <td key={j} className="border-b border-d-border/60 px-2 py-1 font-mono">{c}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              )}
              {items.length > 0 && (
                <ul className="flex flex-col gap-1">
                  {items.map((an) => (
                    <li key={an.id} className="flex items-center justify-between gap-2 text-sm">
                      <span>{an.kind} {annotationLabel(an, cal, unit)}</span>
                      <Btn size="sm" variant="quiet" onClick={() => setItems((prev) => prev.filter((x) => x.id !== an.id))}>{tx('Remove', 'Hapus')}</Btn>
                    </li>
                  ))}
                </ul>
              )}
              {cal && <p className="text-xs text-d-muted">{tx(`Values in ${unit}. Scale from one calibration; accuracy depends on how exactly you clicked.`, `Nilai dalam ${unit}. Skala dari satu kalibrasi; akurasi bergantung ketepatan klik.`)}</p>}
              {!cal && items.length > 0 && <p className="text-xs text-d-muted">{tx('Values in px.', 'Nilai dalam px.')}</p>}
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
