/** nginx server block and Caddyfile from a short form. Pure. Validates before any text is produced. */

// ponytail: cert files only (no Caddy automatic HTTPS), no brotli, no HTTP/3, one domain per block. Add when needed.
export interface WebServerForm {
  domain: string // example.com, no scheme, no path
  upstream: string // http://127.0.0.1:3000, blank for static only
  root: string // /srv/site, blank for proxy only
  certFile: string // /etc/ssl/certs/example.com.crt
  keyFile: string // /etc/ssl/private/example.com.key
  redirect: boolean // HTTP to HTTPS redirect
  securityHeaders: boolean
}

export const CSP_TEXT = "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"

const DOMAIN = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i
const PATH = /^\/[A-Za-z0-9._~\/-]*$/ // safe for both nginx and Caddyfile syntax
const UPSTREAM = /^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?(\/[A-Za-z0-9._~\/-]*)?$/

export interface Bi { en: string; id: string }

const PATH_RULE = { en: 'must be an absolute path with letters, digits, . _ ~ / - only.', id: 'harus path absolut, hanya huruf, angka, dan . _ ~ / -.' }

export function validateWebServer(f: WebServerForm): Bi[] {
  const errs: Bi[] = []
  const d = f.domain.trim().toLowerCase()
  if (!d) errs.push({ en: 'Domain is empty. Enter the host name, for example example.com.', id: 'Domain kosong. Masukkan nama host, misalnya example.com.' })
  else if (!DOMAIN.test(d)) errs.push({ en: 'Domain is not a valid host name. Enter only the host, without https:// or a path.', id: 'Domain tidak valid. Masukkan nama host saja, tanpa https:// atau path.' })
  const up = f.upstream.trim()
  const root = f.root.trim()
  if (!up && !root) errs.push({ en: 'Set an upstream (app URL to proxy to) or a static root folder, or both.', id: 'Isi upstream (URL aplikasi tujuan proxy) atau folder root statis, atau keduanya.' })
  if (up && !UPSTREAM.test(up)) errs.push({ en: 'Upstream must look like http://127.0.0.1:3000 (scheme, host, optional port).', id: 'Upstream harus seperti http://127.0.0.1:3000 (skema, host, port opsional).' })
  if (root && !PATH.test(root)) errs.push({ en: `Static root ${PATH_RULE.en}`, id: `Root statis ${PATH_RULE.id}` })
  if (!f.certFile.trim()) errs.push({ en: 'Certificate file path is empty.', id: 'Path file sertifikat kosong.' })
  else if (!PATH.test(f.certFile.trim())) errs.push({ en: `Certificate path ${PATH_RULE.en}`, id: `Path sertifikat ${PATH_RULE.id}` })
  if (!f.keyFile.trim()) errs.push({ en: 'Private key file path is empty.', id: 'Path file kunci privat kosong.' })
  else if (!PATH.test(f.keyFile.trim())) errs.push({ en: `Private key path ${PATH_RULE.en}`, id: `Path kunci privat ${PATH_RULE.id}` })
  return errs
}

function headerLines(f: WebServerForm, indent: string): string[] {
  if (!f.securityHeaders) return []
  return [
    `${indent}add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;`,
    `${indent}add_header X-Content-Type-Options "nosniff" always;`,
    `${indent}add_header Referrer-Policy "strict-origin-when-cross-origin" always;`,
    `${indent}add_header Content-Security-Policy "${CSP_TEXT}" always;`,
  ]
}

/** nginx: optional port 80 redirect, TLS server with files, optional static root with fallback to upstream. */
export function nginxConfig(f: WebServerForm): string {
  const d = f.domain.trim().toLowerCase()
  const up = f.upstream.trim()
  const root = f.root.trim()
  const out: string[] = []
  if (f.redirect) {
    out.push('server {', '    listen 80;', '    listen [::]:80;', `    server_name ${d};`, '    return 301 https://$host$request_uri;', '}', '')
  }
  out.push(
    'server {',
    '    listen 443 ssl;',
    '    listen [::]:443 ssl;',
    `    server_name ${d};`,
    `    ssl_certificate ${f.certFile.trim()};`,
    `    ssl_certificate_key ${f.keyFile.trim()};`,
    '    ssl_protocols TLSv1.2 TLSv1.3;',
    '',
    '    # gzip ships with nginx. Brotli needs the ngx_brotli module, which is not included here.',
    '    gzip on;',
    '    gzip_comp_level 5;',
    '    gzip_types text/plain text/css application/json application/javascript text/xml application/xml image/svg+xml;',
    '',
    ...headerLines(f, '    '),
  )
  if (root) {
    out.push(`    root ${root};`, `    index index.html;`, '')
    out.push(`    location / {`, `        try_files $uri $uri/ ${up ? '@app' : '=404'};`, '    }')
  }
  if (up) {
    const loc = root ? '@app' : '/'
    out.push(
      `    location ${loc} {`,
      `        proxy_pass ${up};`,
      '        proxy_set_header Host $host;',
      '        proxy_set_header X-Real-IP $remote_addr;',
      '        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;',
      '        proxy_set_header X-Forwarded-Proto $scheme;',
      '    }',
    )
  }
  out.push('}')
  return out.join('\n') + '\n'
}

/** Caddyfile: automatic redirect block when enabled, TLS with files, static root and/or reverse proxy. */
export function caddyConfig(f: WebServerForm): string {
  const d = f.domain.trim().toLowerCase()
  const up = f.upstream.trim()
  const root = f.root.trim()
  const out: string[] = []
  if (f.redirect) out.push(`http://${d} {`, `    redir https://${d}{uri} permanent`, '}', '')
  out.push(`${d} {`, `    tls ${f.certFile.trim()} ${f.keyFile.trim()}`, '    encode zstd gzip')
  if (f.securityHeaders) {
    out.push(
      '    header {',
      '        Strict-Transport-Security "max-age=31536000; includeSubDomains"',
      '        X-Content-Type-Options "nosniff"',
      '        Referrer-Policy "strict-origin-when-cross-origin"',
      `        Content-Security-Policy "${CSP_TEXT}"`,
      '    }',
    )
  }
  if (root && up) {
    out.push(`    root * ${root}`, '    @static file', '    handle @static {', '        file_server', '    }', '    handle {', `        reverse_proxy ${up}`, '    }')
  } else if (root) out.push(`    root * ${root}`, '    file_server')
  else out.push(`    reverse_proxy ${up}`)
  out.push('}')
  return out.join('\n') + '\n'
}

/** Both configs, or the list of problems. */
export function buildWebServer(f: WebServerForm): { ok: true; nginx: string; caddy: string } | { ok: false; errors: Bi[] } {
  const errors = validateWebServer(f)
  if (errors.length) return { ok: false, errors }
  return { ok: true, nginx: nginxConfig(f), caddy: caddyConfig(f) }
}
