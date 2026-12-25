'use client'

/** HTML or SVG to React JSX or a Vue template. Markup is tokenized by our own parser, so no DOM is built and no script or handler runs. Nothing is uploaded. */
import { useMemo, useState } from 'react'
import { Scroll, Column, Field, TextArea, Seg, CopyBtn, Btn, Notice, Section } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { convert } from '@/lib/dev/jsx'

const SAMPLE = `<label for="email" class="field-label">Email</label>
<input id="email" type="email" style="border: 1px solid #ccc" required>
<!-- icon -->
<svg viewBox="0 0 24 24" width="16" height="16"><path stroke-width="2" d="M4 4h16v16H4z"/></svg>`

export default function JsxConvert() {
  const tx = useInlineText()
  const [src, setSrc] = useState(SAMPLE)
  const [mode, setMode] = useState<'jsx' | 'vue'>('jsx')

  const result = useMemo(() => {
    if (!src.trim()) return { out: '', warnings: [] as string[], error: tx('Paste some HTML or SVG first.', 'Tempel HTML atau SVG dulu.') }
    try {
      return { ...convert(src, mode), error: '' }
    } catch (e) {
      return { out: '', warnings: [] as string[], error: (e as Error).message }
    }
  }, [src, mode, tx])

  const ext = mode === 'jsx' ? 'jsx' : 'vue'

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-d-muted">
            {tx('Converts HTML or SVG markup to a React JSX element or a Vue template: class to className, style strings to objects, stroke-width to strokeWidth.', 'Mengubah markup HTML atau SVG menjadi elemen React JSX atau template Vue: class jadi className, style jadi objek, stroke-width jadi strokeWidth.')}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Inline event handlers (onclick and similar) are removed, and you are told which ones. Check the output before using it. Nothing is run or uploaded.', 'Event handler sebaris (onclick dan sejenisnya) dihapus, dan Anda diberi tahu mana saja. Periksa hasilnya sebelum dipakai. Tidak ada yang dijalankan atau diunggah.')}
          </p>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
          <Section title={tx('Markup', 'Markup')} actions={<Btn size="sm" variant="quiet" onClick={() => setSrc(SAMPLE)}>{tx('Example', 'Contoh')}</Btn>}>
            <Field id="jsx-src" label={tx('HTML or SVG', 'HTML atau SVG')}>
              <TextArea id="jsx-src" mono rows={14} spellCheck={false} value={src} onChange={(e) => setSrc(e.target.value)} />
            </Field>
          </Section>

          <div className="mt-6 flex flex-col gap-4 lg:mt-0">
            <Seg
              label={tx('Output format', 'Format keluaran')}
              value={mode}
              onChange={setMode}
              options={[{ value: 'jsx', label: 'React JSX' }, { value: 'vue', label: 'Vue template' }]}
              className="self-start"
            />
            {result.error && <Notice tone="error">{result.error}</Notice>}
            {!result.error && (
              <>
                <Field id="jsx-out" label={mode === 'jsx' ? tx('JSX', 'JSX') : tx('Vue template', 'Template Vue')}>
                  <TextArea id="jsx-out" mono readOnly rows={14} value={result.out} />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <CopyBtn value={result.out} label={tx('Copy', 'Salin')} size="md" />
                  <Btn size="md" onClick={() => downloadBlob(new Blob([result.out], { type: 'text/plain' }), `converted.${ext}`)}>{tx('Download', 'Unduh')} .{ext}</Btn>
                </div>
                {result.warnings.map((w) => (
                  <Notice key={w} tone="info">{tx('Removed inline event handler, wire it in code', 'Event handler sebaris dihapus, pasang di kode')}: {w}</Notice>
                ))}
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
