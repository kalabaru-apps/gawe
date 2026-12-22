'use client'

import { useEffect, useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { analytics } from '@/lib/analytics'
import { Scroll, Column, Section, Seg, Btn, Notice, TextArea, CopyBtn, Field } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { baseName, downloadBlob, formatBytes, loadImage } from '@/lib/image/util'
import { formatEncoded, parseBase64Image, type EncodeFormat } from '@/lib/image/base64'
import { useImageItems } from './shared/useImageItems'

type Mode = 'encode' | 'decode'
const FORMAT_LABELS: { value: EncodeFormat; label: string }[] = [
  { value: 'datauri', label: 'Data URI' }, { value: 'bare', label: 'Base64 only' }, { value: 'css', label: 'CSS background' }, { value: 'html', label: 'HTML img tag' },
]
const SHOW_CHARS = 4000
const WARN_BYTES = 100 * 1024
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/svg+xml': 'svg' }

export default function ImageBase64({ onOutput, initialState }: ToolProps) {
  const [mode, setMode] = useState<Mode>(initialState?.mode === 'decode' ? 'decode' : 'encode')
  const [fmt, setFmt] = useState<EncodeFormat>(FORMAT_LABELS.some((f) => f.value === initialState?.fmt) ? initialState!.fmt as EncodeFormat : 'datauri')
  const { items, add, clear } = useImageItems({ max: 1, paste: mode === 'encode' })
  const file = items[0]
  const [dataUri, setDataUri] = useState('')
  const [readError, setReadError] = useState('')
  const [input, setInput] = useState('')

  // Single file: a new pick replaces the old one.
  const pick = async (files: File[]) => { clear(); setDataUri(''); setReadError(''); await add(files.slice(0, 1)) }

  useEffect(() => {
    if (!file) return
    let live = true
    const r = new FileReader()
    r.onload = () => { if (live) { setDataUri(String(r.result)); analytics.buttonClick('image-base64', 'encode') } }
    r.onerror = () => { if (live) setReadError('Could not read this file. Try another one.') }
    r.readAsDataURL(file.file)
    return () => { live = false }
  }, [file])

  const encoded = useMemo(() => (file && dataUri ? formatEncoded(fmt, dataUri, file.file.name) : ''), [file, dataUri, fmt])
  useEffect(() => {
    if (file && dataUri) onOutput({ mode: 'encode', fmt }, { fileBytes: file.file.size, encodedLength: dataUri.length })
  }, [file, dataUri, fmt, onOutput])

  const decoded = useMemo(() => parseBase64Image(input), [input])
  const decodedUrl = decoded.b64 ? `data:${decoded.mime};base64,${decoded.b64}` : ''
  const decodedBytes = decoded.b64 ? Math.floor((decoded.b64.length * 3) / 4) - (decoded.b64.endsWith('==') ? 2 : decoded.b64.endsWith('=') ? 1 : 0) : 0
  const [probe, setProbe] = useState<{ url: string; dims: string; fail: boolean }>({ url: '', dims: '', fail: false })
  const probed = probe.url === decodedUrl && !!decodedUrl
  const dims = probed ? probe.dims : ''
  const decodeFail = probed && probe.fail
  useEffect(() => {
    if (!decodedUrl) return
    let live = true
    loadImage(decodedUrl).then((i) => { if (live) { setProbe({ url: decodedUrl, dims: `${i.naturalWidth}×${i.naturalHeight}`, fail: false }); onOutput({ mode: 'decode' }, { bytes: decodedBytes }) } })
      .catch(() => { if (live) setProbe({ url: decodedUrl, dims: '', fail: true }) })
    return () => { live = false }
  }, [decodedUrl, decodedBytes, onOutput])

  const downloadDecoded = () => {
    const bin = atob(decoded.b64)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    downloadBlob(new Blob([bytes], { type: decoded.mime }), `decoded.${EXT[decoded.mime] ?? decoded.mime.split('/')[1]}`)
  }

  const encodedBytes = encoded.length
  return (
    <Scroll>
      <Column width="lg">
        <Seg<Mode> label="Direction" value={mode} onChange={setMode} options={[{ value: 'encode', label: 'Encode image to Base64' }, { value: 'decode', label: 'Decode Base64 to image' }]} />

        {mode === 'encode' ? (
          <>
            <section className="flex flex-col gap-2">
              <FilePicker accept="image/*" onFiles={(f) => void pick(f)} label={file ? 'Change image' : 'Choose an image to encode'}
                hint="Drop, click, or paste an image. Stays on your device." />
              <p className="text-sm text-d-muted">Turns an image into text you can paste into code. The text is about a third bigger than the file.</p>
            </section>
            <section className="flex flex-col gap-3 rounded-d border border-d-border bg-d-surface p-4">
              <Section title="Output format">
                <Seg<EncodeFormat> label="Output format" value={fmt} onChange={setFmt} options={FORMAT_LABELS} />
              </Section>
              {!file && <p className="text-sm text-d-muted">Choose an image to see its encoded text here.</p>}
              {readError && <Notice tone="error">{readError}</Notice>}
              {file && !file.ok && <Notice tone="error">This browser cannot preview this file, but it can still be encoded.</Notice>}
              {file && dataUri && (
                <>
                  <div className="flex items-center gap-3">
                    {file.ok && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={file.url} alt="" className="h-16 w-16 rounded-sm border border-d-border bg-white object-contain" />
                    )}
                    <p className="min-w-0 text-sm"><span className="block truncate font-medium">{file.file.name}</span>
                      <span className="text-d-muted">{file.ok ? `${file.w}×${file.h} · ` : ''}{formatBytes(file.file.size)} to {encodedBytes.toLocaleString()} characters ({formatBytes(encodedBytes)})</span></p>
                  </div>
                  {encodedBytes > WARN_BYTES && <Notice tone="info">Over 100 KB of inline data makes a page heavier and slower, and browsers cannot cache it separately. Link the image file instead when you can.</Notice>}
                  <Field id="b64-out" label="Result" hint={encoded.length > SHOW_CHARS ? `Showing the first ${SHOW_CHARS.toLocaleString()} characters. Copy and Download use the full text.` : undefined}>
                    <TextArea id="b64-out" mono readOnly rows={6} value={encoded.length > SHOW_CHARS ? `${encoded.slice(0, SHOW_CHARS)}…` : encoded} onFocus={(e) => e.currentTarget.select()} />
                  </Field>
                  <div className="flex flex-wrap gap-2">
                    <CopyBtn value={encoded} size="md" label="Copy" className="min-h-11 sm:min-h-9" />
                    <Btn className="min-h-11 sm:min-h-9" onClick={() => downloadBlob(new Blob([encoded], { type: 'text/plain' }), `${baseName(file.file.name)}.txt`)}>
                      <Download className="h-4 w-4" aria-hidden />Download .txt
                    </Btn>
                  </div>
                </>
              )}
            </section>
          </>
        ) : (
          <section className="flex flex-col gap-3 rounded-d border border-d-border bg-d-surface p-4">
            <p className="text-sm text-d-muted">Paste a data URI or plain Base64 text to see the image and save it as a file.</p>
            <Field id="b64-in" label="Base64 or data URI" error={decoded.error || (decodeFail ? 'The text decodes, but it is not a readable image. It may be cut off.' : undefined)}>
              <TextArea id="b64-in" mono rows={6} value={input} onChange={(e) => setInput(e.target.value)} placeholder="data:image/png;base64,iVBORw0KGgo…" spellCheck={false} />
            </Field>
            {decodedUrl && !decodeFail && (
              <div className="flex flex-col gap-3">
                <div className="flex min-h-40 items-center justify-center rounded-d border border-d-border bg-white p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={decodedUrl} alt="Decoded image" className="max-h-72 max-w-full object-contain" />
                </div>
                <p className="text-sm text-d-muted">{decoded.mime}{dims ? ` · ${dims}` : ''} · {formatBytes(decodedBytes)}</p>
                <div className="flex gap-2">
                  <Btn variant="primary" size="lg" onClick={downloadDecoded}><Download className="h-5 w-5" aria-hidden />Download image</Btn>
                  <Btn size="lg" variant="quiet" onClick={() => setInput('')}>Clear</Btn>
                </div>
              </div>
            )}
          </section>
        )}
      </Column>
    </Scroll>
  )
}
