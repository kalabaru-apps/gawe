'use client'

/** docker run to docker-compose YAML and back, plus a Dockerfile linter. Text only; nothing is run. */
import { useState } from 'react'
import { Scroll, Column, Section, Btn, CopyBtn, Notice, Seg, TextArea } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { runToCompose, composeToRun, lintDockerfile } from '@/lib/dev/docker'

type Mode = 'run' | 'compose' | 'lint'

const EXAMPLES: Record<Mode, string> = {
  run: 'docker run -d --name web -p 8080:80 -e "MODE=prod" -v ./data:/data --network appnet --restart unless-stopped nginx:1.27',
  compose: 'services:\n  web:\n    image: "nginx:1.27"\n    ports:\n      - "8080:80"\n    environment:\n      - "MODE=prod"',
  lint: 'FROM node:latest\nENV API_TOKEN=abc123\nRUN apt-get update && apt-get install -y curl\nADD ./app.js /app/app.js\nCMD ["node", "app.js"]',
}

type T = (en: string, id: string) => string
type Out = { body: string; notes: string[] } | { hits: ReturnType<typeof lintDockerfile> } | { error: string } | null

function convert(mode: Mode, text: string, tx: T): Out {
  if (!text.trim()) return null
  try {
    if (mode === 'lint') return { hits: lintDockerfile(text) }
    const r = mode === 'run' ? runToCompose(text) : composeToRun(text)
    const body = 'yaml' in r ? r.yaml : r.command
    return { body, notes: r.ignored.length ? [tx(`Not mapped: ${r.ignored.join(', ')}`, `Tidak dipetakan: ${r.ignored.join(', ')}`)] : [] }
  } catch (e) {
    return { error: (e as Error).message }
  }
}

export default function DockerConvert() {
  const tx = useInlineText()
  const [mode, setMode] = useState<Mode>('run')
  const [text, setText] = useState(EXAMPLES.run)
  const [err, setErr] = useState('')

  const switchMode = (m: Mode) => { setMode(m); setText(EXAMPLES[m]); setErr('') }

  const out = convert(mode, text, tx)

  const errorMsg = out && 'error' in out ? out.error : err

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx('Converts a docker run command to docker-compose YAML and back, and lints a Dockerfile for common problems.', 'Mengubah perintah docker run ke YAML docker-compose dan sebaliknya, serta memeriksa Dockerfile dari masalah umum.')}
        </p>
        <p className="text-xs text-d-muted">{tx('It does not run Docker or pull images. Flags that have no compose equivalent here are listed as not mapped.', 'Tidak menjalankan Docker atau mengunduh image. Flag yang tidak punya padanan di sini ditampilkan sebagai tidak dipetakan.')}</p>

        <Seg label={tx('Mode', 'Mode')} value={mode} onChange={switchMode} options={[
          { value: 'run', label: 'docker run → YAML' },
          { value: 'compose', label: 'YAML → docker run' },
          { value: 'lint', label: tx('Dockerfile lint', 'Periksa Dockerfile') },
        ]} />

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-4">
          <Section title={tx('Input', 'Masukan')}>
            <TextArea mono rows={12} aria-label={tx('Input', 'Masukan')} value={text} onChange={(e) => { setErr(''); setText(e.target.value) }} />
            <Btn size="sm" onClick={() => switchMode(mode)}>{tx('Try an example', 'Coba contoh')}</Btn>
            {errorMsg && <Notice tone="error">{errorMsg}</Notice>}
          </Section>

          <Section title={tx('Output', 'Keluaran')} actions={out && 'body' in out ? <CopyBtn value={out.body} label={tx('Copy', 'Salin')} /> : undefined}>
            {out && 'body' in out && (
              <>
                <pre className="max-h-96 overflow-auto whitespace-pre rounded-d border border-d-border p-2 font-mono text-xs">{out.body}</pre>
                {out.notes.map((n) => <Notice key={n} tone="info">{n}</Notice>)}
                <Btn size="sm" onClick={() => downloadBlob(new Blob([out.body], { type: 'text/plain' }), mode === 'run' ? 'docker-compose.yml' : 'run.sh')}>{tx('Download', 'Unduh')}</Btn>
              </>
            )}
            {out && 'hits' in out && (
              out.hits.length === 0
                ? <Notice tone="ok">{tx('No issues found by these rules.', 'Tidak ada masalah menurut aturan ini.')}</Notice>
                : <ul className="flex flex-col gap-2 text-sm">
                    {out.hits.map((h, i) => (
                      <li key={`${h.line}-${h.rule}-${i}`} className="border-b border-d-border pb-2">
                        <span className="font-mono text-xs text-d-muted">{tx('line', 'baris')} {h.line} · {h.level}</span>
                        <div>{h.message}</div>
                      </li>
                    ))}
                  </ul>
            )}
            {!out && <p className="text-sm text-d-muted">{tx('Nothing to convert yet.', 'Belum ada yang diubah.')}</p>}
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
