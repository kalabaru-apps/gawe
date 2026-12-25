'use client'

/** Kubernetes YAML builder for 8 common kinds, plus a lint of common mistakes. Nothing leaves this tab. */
import { useMemo, useState } from 'react'
import { Scroll, Column, Section, Btn, CopyBtn, Notice, Seg, Select, TextArea, TextInput, Field, Switch, Chip } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import * as k from '@/lib/dev/k8s'

type Kind = 'Deployment' | 'Service' | 'Ingress' | 'ConfigMap' | 'Secret' | 'CronJob' | 'HorizontalPodAutoscaler' | 'PersistentVolumeClaim'

const BAD = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 2
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: website
    spec:
      containers:
        - name: web
          image: nginx:latest
          ports:
            - containerPort: 80
          resources:
            requests:
              cpu: 500m
              memory: 256MB
---
apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  ports:
    - port: 80
      targetPort: 80
  selector:
    app: web
`

const kv = (text: string): Record<string, string> => {
  const o: Record<string, string> = {}
  for (const line of text.split('\n')) {
    const i = line.indexOf('=')
    if (i > 0) o[line.slice(0, i).trim()] = line.slice(i + 1)
  }
  return o
}
const n = (s: string, d: number) => { const v = Number(s); return Number.isFinite(v) && s.trim() !== '' ? v : d }

type FormState = Record<string, string | boolean>
function F({ f, set, id, label, k: key, hint, mono }: { f: FormState; set: (key: string) => (e: { target: { value: string } }) => void; id: string; label: string; k: string; hint?: string; mono?: boolean }) {
  return <Field id={`k8s-${id}`} label={label} hint={hint}><TextInput id={`k8s-${id}`} mono={mono} value={f[key] as string} onChange={set(key)} /></Field>
}

export default function K8sBuilder() {
  const tx = useInlineText()
  const [tab, setTab] = useState<'build' | 'check'>('build')
  const [kind, setKind] = useState<Kind>('Deployment')
  const [f, setF] = useState({
    name: 'web', ns: '', image: 'nginx:1.27', replicas: '2', port: '80', cpuReq: '100m', memReq: '128Mi', cpuLim: '500m', memLim: '256Mi', env: 'APP_ENV=production', probes: true,
    svcType: 'ClusterIP', svcPort: '80', targetPort: '80', selectorApp: 'web', nodePort: '',
    host: 'app.example.com', path: '/', ingSvc: 'web', ingPort: '80', ingClass: 'nginx', tls: '',
    data: 'LOG_LEVEL=info\nFEATURE_X=true', secretType: 'Opaque',
    schedule: '0 2 * * *', cronImage: 'busybox:1.36', cronCmd: 'sh -c "echo hello"', restart: 'OnFailure',
    hpaTarget: 'web', min: '2', max: '10', cpuPct: '70',
    size: '10Gi', sc: '', access: 'ReadWriteOnce',
  })
  const [bundle, setBundle] = useState<Record<string, unknown>[]>([])
  const [text, setText] = useState(BAD)
  const set = (key: string) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [key]: e.target.value }))
  const ns = f.ns.trim() || undefined

  const current = useMemo(() => {
    switch (kind) {
      case 'Deployment': return k.buildDeployment({ name: f.name, namespace: ns, image: f.image, replicas: n(f.replicas, 1), port: n(f.port, 0) || undefined, cpuReq: f.cpuReq, memReq: f.memReq, cpuLim: f.cpuLim, memLim: f.memLim, env: kv(f.env), probes: f.probes })
      case 'Service': return k.buildService({ name: f.name, namespace: ns, type: f.svcType, port: n(f.svcPort, 80), targetPort: n(f.targetPort, 80), selectorApp: f.selectorApp, nodePort: n(f.nodePort, 0) || undefined })
      case 'Ingress': return k.buildIngress({ name: f.name, namespace: ns, host: f.host, path: f.path, serviceName: f.ingSvc, servicePort: n(f.ingPort, 80), className: f.ingClass, tlsSecret: f.tls })
      case 'ConfigMap': return k.buildConfigMap(f.name, kv(f.data), ns)
      case 'Secret': return k.buildSecret(f.name, kv(f.data), ns, f.secretType)
      case 'CronJob': return k.buildCronJob({ name: f.name, namespace: ns, schedule: f.schedule, image: f.cronImage, command: f.cronCmd.trim() ? f.cronCmd.match(/"[^"]*"|\S+/g)!.map((s) => s.replace(/^"|"$/g, '')) : undefined, restartPolicy: f.restart })
      case 'HorizontalPodAutoscaler': return k.buildHpa({ name: f.name, namespace: ns, targetName: f.hpaTarget, min: n(f.min, 1), max: n(f.max, 3), cpuPercent: n(f.cpuPct, 80) })
      default: return k.buildPvc({ name: f.name, namespace: ns, size: f.size, storageClass: f.sc, accessMode: f.access })
    }
  }, [kind, f, ns])
  const yamlOut = useMemo(() => k.toYaml([...bundle, current]), [bundle, current])
  const lint = useMemo(() => k.lintK8s(yamlOut), [yamlOut])
  const check = useMemo(() => k.lintK8s(text), [text])
  const counts = (r: ReturnType<typeof k.lintK8s>) => ({ e: r.issues.filter((i) => i.level === 'error').length, w: r.issues.filter((i) => i.level === 'warn').length })

  const levelLabel = (l: string) => (l === 'error' ? tx('Error', 'Galat') : l === 'warn' ? tx('Warning', 'Peringatan') : tx('Note', 'Catatan'))
  const issueList = (r: ReturnType<typeof k.lintK8s>) => (
    <div className="flex flex-col gap-2">
      {r.parseError && <Notice tone="error">{tx('YAML cannot be read: ', 'YAML tidak bisa dibaca: ')}{r.parseError}</Notice>}
      {!r.parseError && r.docs > 0 && r.issues.length === 0 && <Notice tone="ok">{tx(`${r.docs} document(s), no problems found by these checks.`, `${r.docs} dokumen, tidak ada masalah menurut pemeriksaan ini.`)}</Notice>}
      {r.issues.map((i, x) => (
        <Notice key={x} tone={i.level === 'error' ? 'error' : 'info'}>
          <strong>{levelLabel(i.level)}</strong> {tx('doc', 'dok')} {i.doc} {i.kind}{i.name ? `/${i.name}` : ''}: {i.message}
        </Notice>
      ))}
    </div>
  )

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">{tx('Builds Kubernetes YAML from a form and lints YAML you paste for common mistakes.', 'Menyusun YAML Kubernetes dari formulir dan memeriksa YAML tempelan untuk kesalahan umum.')}</p>
        <p className="text-xs text-d-muted">{tx('This is a lint of common mistakes, not a full API schema validation. It does not talk to a cluster. Check with kubectl apply --dry-run=server before you deploy.', 'Ini pemeriksaan kesalahan umum, bukan validasi skema API penuh. Tidak terhubung ke klaster. Cek dengan kubectl apply --dry-run=server sebelum deploy.')}</p>
        <Seg label={tx('Mode', 'Mode')} value={tab} onChange={setTab} options={[{ value: 'build', label: tx('Builder', 'Pembuat') }, { value: 'check', label: tx('Validator', 'Validator') }]} />

        {tab === 'build' ? (
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-4">
            <Section title={tx('Resource', 'Resource')}>
              <Field id="k8s-kind" label={tx('Kind', 'Jenis')}>
                <Select id="k8s-kind" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
                  {Object.keys(k.KINDS).map((x) => <option key={x} value={x}>{x}</option>)}
                </Select>
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <F f={f} set={set} id="name" label={tx('Name', 'Nama')} k="name" mono />
                <F f={f} set={set} id="ns" label={tx('Namespace (optional)', 'Namespace (opsional)')} k="ns" mono />
                {kind === 'Deployment' && <>
                  <F f={f} set={set} id="image" label={tx('Image', 'Image')} k="image" mono hint={tx('Pin a tag, avoid :latest', 'Pakai tag tetap, hindari :latest')} />
                  <F f={f} set={set} id="replicas" label={tx('Replicas', 'Replika')} k="replicas" />
                  <F f={f} set={set} id="port" label={tx('Container port', 'Port container')} k="port" />
                  <F f={f} set={set} id="cpuReq" label={tx('CPU request', 'Request CPU')} k="cpuReq" mono />
                  <F f={f} set={set} id="cpuLim" label={tx('CPU limit', 'Limit CPU')} k="cpuLim" mono />
                  <F f={f} set={set} id="memReq" label={tx('Memory request', 'Request memori')} k="memReq" mono />
                  <F f={f} set={set} id="memLim" label={tx('Memory limit', 'Limit memori')} k="memLim" mono />
                  <Field id="k8s-env" label={tx('Environment (KEY=value per line)', 'Environment (KEY=value per baris)')} className="sm:col-span-2"><TextArea id="k8s-env" mono rows={3} value={f.env} onChange={set('env')} /></Field>
                  <div className="sm:col-span-2"><Switch checked={f.probes} onChange={(v) => setF((p) => ({ ...p, probes: v }))} label={tx('Add HTTP readiness and liveness probes on "/"', 'Tambah probe HTTP readiness dan liveness di "/"')} /></div>
                </>}
                {kind === 'Service' && <>
                  <Field id="k8s-svctype" label={tx('Type', 'Tipe')}><Select id="k8s-svctype" value={f.svcType} onChange={set('svcType')}>{['ClusterIP', 'NodePort', 'LoadBalancer'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
                  <F f={f} set={set} id="selectorApp" label={tx('Selector app label', 'Label app selector')} k="selectorApp" mono />
                  <F f={f} set={set} id="svcPort" label={tx('Service port', 'Port Service')} k="svcPort" />
                  <F f={f} set={set} id="targetPort" label={tx('Target port', 'Port tujuan')} k="targetPort" />
                  {f.svcType === 'NodePort' && <F f={f} set={set} id="nodePort" label="nodePort" k="nodePort" hint="30000-32767" />}
                </>}
                {kind === 'Ingress' && <>
                  <F f={f} set={set} id="host" label="Host" k="host" mono />
                  <F f={f} set={set} id="path" label={tx('Path (Prefix)', 'Path (Prefix)')} k="path" mono />
                  <F f={f} set={set} id="ingSvc" label={tx('Backend Service', 'Service tujuan')} k="ingSvc" mono />
                  <F f={f} set={set} id="ingPort" label={tx('Backend port', 'Port tujuan')} k="ingPort" />
                  <F f={f} set={set} id="ingClass" label="ingressClassName" k="ingClass" mono />
                  <F f={f} set={set} id="tls" label={tx('TLS secret name (optional)', 'Nama secret TLS (opsional)')} k="tls" mono />
                </>}
                {(kind === 'ConfigMap' || kind === 'Secret') && <>
                  <Field id="k8s-data" label={tx('Values (KEY=value per line)', 'Nilai (KEY=value per baris)')} className="sm:col-span-2"><TextArea id="k8s-data" mono rows={4} value={f.data} onChange={set('data')} /></Field>
                  {kind === 'Secret' && <>
                    <Field id="k8s-stype" label={tx('Secret type', 'Tipe Secret')}><Select id="k8s-stype" value={f.secretType} onChange={set('secretType')}>{['Opaque', 'kubernetes.io/basic-auth', 'kubernetes.io/tls'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
                    <div className="sm:col-span-2"><Notice tone="error">{tx('Base64 is encoding, not encryption. Anyone with this YAML can read the values. Do not commit it to Git; use sealed secrets or an external secret store.', 'Base64 hanya penyandian, bukan enkripsi. Siapa pun yang memegang YAML ini bisa membaca nilainya. Jangan commit ke Git; pakai sealed secrets atau penyimpanan rahasia eksternal.')}</Notice></div>
                  </>}
                </>}
                {kind === 'CronJob' && <>
                  <F f={f} set={set} id="schedule" label={tx('Schedule (cron)', 'Jadwal (cron)')} k="schedule" mono />
                  <F f={f} set={set} id="cronImage" label="Image" k="cronImage" mono />
                  <F f={f} set={set} id="cronCmd" label={tx('Command (optional)', 'Perintah (opsional)')} k="cronCmd" mono />
                  <Field id="k8s-restart" label="restartPolicy"><Select id="k8s-restart" value={f.restart} onChange={set('restart')}>{['OnFailure', 'Never'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
                </>}
                {kind === 'HorizontalPodAutoscaler' && <>
                  <F f={f} set={set} id="hpaTarget" label={tx('Target Deployment', 'Deployment target')} k="hpaTarget" mono />
                  <F f={f} set={set} id="cpuPct" label={tx('Target CPU %', 'Target CPU %')} k="cpuPct" />
                  <F f={f} set={set} id="min" label="minReplicas" k="min" />
                  <F f={f} set={set} id="max" label="maxReplicas" k="max" />
                </>}
                {kind === 'PersistentVolumeClaim' && <>
                  <F f={f} set={set} id="size" label={tx('Size', 'Ukuran')} k="size" mono />
                  <F f={f} set={set} id="sc" label={tx('Storage class (optional)', 'Storage class (opsional)')} k="sc" mono />
                  <Field id="k8s-access" label="accessMode"><Select id="k8s-access" value={f.access} onChange={set('access')}>{['ReadWriteOnce', 'ReadOnlyMany', 'ReadWriteMany', 'ReadWriteOncePod'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
                </>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Btn size="sm" onClick={() => setBundle((b) => [...b, current])}>{tx('Add to bundle and start next', 'Tambah ke bundel dan lanjut')}</Btn>
                {bundle.length > 0 && <Btn size="sm" variant="quiet" onClick={() => setBundle([])}>{tx(`Clear bundle (${bundle.length})`, `Kosongkan bundel (${bundle.length})`)}</Btn>}
              </div>
            </Section>
            <Section title={tx('YAML', 'YAML')} actions={<CopyBtn value={yamlOut} label={tx('Copy', 'Salin')} />}>
              <pre className="max-h-[28rem] overflow-auto rounded-d border border-d-border bg-d-raised p-3 font-mono text-[13px] text-d-ink">{yamlOut}</pre>
              <div className="flex flex-wrap gap-2">
                <Btn size="sm" onClick={() => downloadBlob(new Blob([yamlOut], { type: 'text/yaml' }), `${f.name || 'manifest'}.yaml`)}>{tx('Download .yaml', 'Unduh .yaml')}</Btn>
                <Btn size="sm" variant="quiet" onClick={() => { setText(yamlOut); setTab('check') }}>{tx('Open in validator', 'Buka di validator')}</Btn>
              </div>
              <p className="text-xs text-d-muted">{tx(`Self-check: ${counts(lint).e} error(s), ${counts(lint).w} warning(s).`, `Cek mandiri: ${counts(lint).e} galat, ${counts(lint).w} peringatan.`)}</p>
              {lint.issues.filter((i) => i.level !== 'info').slice(0, 5).map((i, x) => <p key={x} className="text-xs text-d-muted">{levelLabel(i.level)}: {i.message}</p>)}
            </Section>
          </div>
        ) : (
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-4">
            <Section title={tx('YAML to check (one or more documents)', 'YAML untuk diperiksa (satu atau lebih dokumen)')}>
              <div className="flex flex-wrap gap-2">
                <Chip on={text === BAD} onClick={() => setText(BAD)}>{tx('Example with mistakes', 'Contoh dengan kesalahan')}</Chip>
                <Chip on={text === yamlOut} onClick={() => setText(yamlOut)}>{tx('Builder output', 'Hasil pembuat')}</Chip>
              </div>
              <TextArea mono rows={18} aria-label={tx('Kubernetes YAML', 'YAML Kubernetes')} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
            </Section>
            <Section title={tx(`Findings (${check.issues.length})`, `Temuan (${check.issues.length})`)}>
              {text.trim() ? issueList(check) : <Notice tone="info">{tx('Paste YAML to check it.', 'Tempel YAML untuk diperiksa.')}</Notice>}
              <p className="text-xs text-d-muted">{tx('Kinds checked: ', 'Jenis yang diperiksa: ')}{Object.keys(k.KINDS).join(', ')}.</p>
            </Section>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
