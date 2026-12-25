'use client'

/** Form to nginx server block and Caddyfile. Validates first; the text is built locally and never sent anywhere. */
import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Btn, CopyBtn, Notice, Section, Switch } from '@/components/domain/kit'
import { buildWebServer, type WebServerForm } from '@/lib/dev/webserver'
import { downloadBlob } from '@/lib/image/util'
import { useInlineText } from '@/lib/i18n/inline'

const EXAMPLES: { en: string; id: string; form: WebServerForm }[] = [
  {
    en: 'Proxy to an app', id: 'Proxy ke aplikasi',
    form: { domain: 'example.com', upstream: 'http://127.0.0.1:3000', root: '', certFile: '/etc/ssl/certs/example.com.crt', keyFile: '/etc/ssl/private/example.com.key', redirect: true, securityHeaders: true },
  },
  {
    en: 'Static site', id: 'Situs statis',
    form: { domain: 'blog.example.com', upstream: '', root: '/srv/blog/public', certFile: '/etc/ssl/certs/blog.example.com.crt', keyFile: '/etc/ssl/private/blog.example.com.key', redirect: true, securityHeaders: true },
  },
  {
    en: 'Static with app fallback', id: 'Statis dengan cadangan aplikasi',
    form: { domain: 'shop.example.com', upstream: 'http://127.0.0.1:8080', root: '/srv/shop/static', certFile: '/etc/ssl/certs/shop.example.com.crt', keyFile: '/etc/ssl/private/shop.example.com.key', redirect: true, securityHeaders: false },
  },
]

const DEFAULT = EXAMPLES[0].form

function readForm(init: Record<string, unknown> | undefined): WebServerForm {
  const str = (k: 'domain' | 'upstream' | 'root' | 'certFile' | 'keyFile') => (typeof init?.[k] === 'string' ? (init[k] as string) : DEFAULT[k])
  const bool = (k: 'redirect' | 'securityHeaders') => (typeof init?.[k] === 'boolean' ? (init[k] as boolean) : DEFAULT[k])
  return {
    domain: str('domain'),
    upstream: str('upstream'),
    root: str('root'),
    certFile: str('certFile'),
    keyFile: str('keyFile'),
    redirect: bool('redirect'),
    securityHeaders: bool('securityHeaders'),
  }
}

export default function WebServerConfig({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [form, setForm] = useState<WebServerForm>(() => readForm(initialState))
  const set = <K extends keyof WebServerForm>(k: K, v: WebServerForm[K]) => setForm((f) => ({ ...f, [k]: v }))

  const result = buildWebServer(form)

  useEffect(() => {
    onOutput({ ...form }, {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form])

  const save = (text: string, name: string) => downloadBlob(new Blob([text], { type: 'text/plain' }), name)

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx(
            'Writes an nginx server block and a Caddyfile for one domain: HTTPS with your certificate files, an optional HTTP to HTTPS redirect, a static folder, a reverse proxy, and security headers.',
            'Membuat blok server nginx dan Caddyfile untuk satu domain: HTTPS dengan file sertifikat Anda, pengalihan HTTP ke HTTPS, folder statis, reverse proxy, dan header keamanan.',
          )}
        </p>
        <p className="text-xs text-d-muted">
          {tx(
            'It does not install anything, check DNS, or test the server. Read each line before you deploy it. Form values stay in this browser.',
            'Tidak memasang apa pun, tidak memeriksa DNS, dan tidak menguji server. Baca setiap baris sebelum Anda menerapkannya. Isian tetap di browser ini.',
          )}
        </p>

        <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Examples', 'Contoh')}>
          {EXAMPLES.map((ex) => (
            <Btn key={ex.en} size="sm" onClick={() => setForm(ex.form)}>{tx(ex.en, ex.id)}</Btn>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Section title={tx('Site', 'Situs')}>
            <Field id="ws-domain" label={tx('Domain', 'Domain')} hint={tx('Host name only, for example example.com', 'Nama host saja, misalnya example.com')}>
              <TextInput id="ws-domain" mono value={form.domain} onChange={(e) => set('domain', e.target.value)} autoComplete="off" spellCheck={false} />
            </Field>
            <Field id="ws-upstream" label={tx('Upstream (app to proxy to)', 'Upstream (aplikasi tujuan proxy)')} hint={tx('Optional. For example http://127.0.0.1:3000', 'Opsional. Misalnya http://127.0.0.1:3000')}>
              <TextInput id="ws-upstream" mono value={form.upstream} onChange={(e) => set('upstream', e.target.value)} autoComplete="off" spellCheck={false} />
            </Field>
            <Field id="ws-root" label={tx('Static root folder', 'Folder root statis')} hint={tx('Optional. Absolute path on the server, for example /srv/site/public', 'Opsional. Path absolut di server, misalnya /srv/site/public')}>
              <TextInput id="ws-root" mono value={form.root} onChange={(e) => set('root', e.target.value)} autoComplete="off" spellCheck={false} />
            </Field>
          </Section>

          <Section title={tx('TLS and options', 'TLS dan opsi')}>
            <Field id="ws-cert" label={tx('Certificate file', 'File sertifikat')} hint={tx("Let's Encrypt via certbot writes fullchain.pem under /etc/letsencrypt/live/<domain>/", "Let's Encrypt lewat certbot menulis fullchain.pem di /etc/letsencrypt/live/<domain>/")}>
              <TextInput id="ws-cert" mono value={form.certFile} onChange={(e) => set('certFile', e.target.value)} autoComplete="off" spellCheck={false} />
            </Field>
            <Field id="ws-key" label={tx('Private key file', 'File kunci privat')}>
              <TextInput id="ws-key" mono value={form.keyFile} onChange={(e) => set('keyFile', e.target.value)} autoComplete="off" spellCheck={false} />
            </Field>
            <Switch checked={form.redirect} onChange={(v) => set('redirect', v)} label={tx('Redirect HTTP to HTTPS', 'Alihkan HTTP ke HTTPS')} />
            <Switch checked={form.securityHeaders} onChange={(v) => set('securityHeaders', v)} label={tx('Add security headers (HSTS, nosniff, Referrer-Policy, CSP)', 'Tambah header keamanan (HSTS, nosniff, Referrer-Policy, CSP)')} />
            <p className="text-xs text-d-muted">
              {tx(
                'gzip is on for nginx; Caddy uses zstd and gzip. Brotli needs an nginx module, so it is not generated.',
                'gzip aktif di nginx; Caddy memakai zstd dan gzip. Brotli butuh modul nginx, jadi tidak dibuat.',
              )}
            </p>
          </Section>
        </div>

        {!result.ok && (
          <Notice tone="error">
            <ul className="list-disc pl-4">
              {result.errors.map((e) => <li key={e.en}>{tx(e.en, e.id)}</li>)}
            </ul>
          </Notice>
        )}

        {result.ok && (
          <div className="grid gap-6 lg:grid-cols-2">
            <OutputBlock title="nginx" text={result.nginx} onSave={() => save(result.nginx, `${form.domain.trim()}.conf`)} saveLabel={tx('Download .conf', 'Unduh .conf')} />
            <OutputBlock title="Caddyfile" text={result.caddy} onSave={() => save(result.caddy, 'Caddyfile')} saveLabel={tx('Download Caddyfile', 'Unduh Caddyfile')} />
          </div>
        )}
        {result.ok && (
          <Notice tone="info">
            {tx(
              'Check that the paths exist on the server and that the certificate covers this domain before you reload nginx or Caddy.',
              'Pastikan path ada di server dan sertifikat mencakup domain ini sebelum memuat ulang nginx atau Caddy.',
            )}
          </Notice>
        )}
      </Column>
    </Scroll>
  )
}

function OutputBlock({ title, text, onSave, saveLabel }: { title: string; text: string; onSave: () => void; saveLabel: string }) {
  const tx = useInlineText()
  return (
    <Section title={title} actions={<CopyBtn value={text} label={tx('Copy', 'Salin')} />}>
      <pre className="max-h-96 overflow-auto rounded-d border border-d-border bg-d-raised p-3 font-mono text-[12px] leading-relaxed whitespace-pre">{text}</pre>
      <Btn size="sm" onClick={onSave} className="self-start">
        <Download className="h-3.5 w-3.5" aria-hidden />
        {saveLabel}
      </Btn>
    </Section>
  )
}
