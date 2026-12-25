/** Kubernetes YAML builders and a lint of common mistakes. Not a full API schema validation. Pure. */
import * as yaml from 'js-yaml'

type Obj = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

export const KINDS: Record<string, string[]> = {
  Deployment: ['apps/v1'],
  Service: ['v1'],
  Ingress: ['networking.k8s.io/v1'],
  ConfigMap: ['v1'],
  Secret: ['v1'],
  CronJob: ['batch/v1'],
  HorizontalPodAutoscaler: ['autoscaling/v2', 'autoscaling/v1'],
  PersistentVolumeClaim: ['v1'],
}

export const toYaml = (docs: Obj[]): string =>
  docs.map((d) => yaml.dump(d, { noRefs: true, lineWidth: -1, sortKeys: false })).join('---\n')

export function b64(s: string): string {
  const bytes = new TextEncoder().encode(s)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin)
}

const meta = (name: string, namespace?: string, labels?: Obj): Obj => {
  const m: Obj = { name }
  if (namespace) m.namespace = namespace
  if (labels) m.labels = labels
  return m
}

export interface DeploymentIn { name: string; namespace?: string; image: string; replicas: number; port?: number; cpuReq?: string; memReq?: string; cpuLim?: string; memLim?: string; env?: Record<string, string>; probes?: boolean }
export function buildDeployment(i: DeploymentIn): Obj {
  const labels = { app: i.name }
  const c: Obj = { name: i.name, image: i.image }
  if (i.port) c.ports = [{ containerPort: i.port }]
  const env = Object.entries(i.env ?? {}).filter(([k]) => k)
  if (env.length) c.env = env.map(([name, value]) => ({ name, value }))
  const req: Obj = {}, lim: Obj = {}
  if (i.cpuReq) req.cpu = i.cpuReq
  if (i.memReq) req.memory = i.memReq
  if (i.cpuLim) lim.cpu = i.cpuLim
  if (i.memLim) lim.memory = i.memLim
  const res: Obj = {}
  if (Object.keys(req).length) res.requests = req
  if (Object.keys(lim).length) res.limits = lim
  if (Object.keys(res).length) c.resources = res
  if (i.probes && i.port) {
    c.readinessProbe = { httpGet: { path: '/', port: i.port }, initialDelaySeconds: 5, periodSeconds: 10 }
    c.livenessProbe = { httpGet: { path: '/', port: i.port }, initialDelaySeconds: 15, periodSeconds: 20 }
  }
  return {
    apiVersion: 'apps/v1', kind: 'Deployment', metadata: meta(i.name, i.namespace, labels),
    spec: { replicas: i.replicas, selector: { matchLabels: labels }, template: { metadata: { labels }, spec: { containers: [c] } } },
  }
}

export interface ServiceIn { name: string; namespace?: string; type: string; port: number; targetPort: number; selectorApp: string; nodePort?: number }
export function buildService(i: ServiceIn): Obj {
  const p: Obj = { port: i.port, targetPort: i.targetPort, protocol: 'TCP' }
  if (i.type === 'NodePort' && i.nodePort) p.nodePort = i.nodePort
  return { apiVersion: 'v1', kind: 'Service', metadata: meta(i.name, i.namespace), spec: { type: i.type, selector: { app: i.selectorApp }, ports: [p] } }
}

export interface IngressIn { name: string; namespace?: string; host: string; path: string; serviceName: string; servicePort: number; className?: string; tlsSecret?: string }
export function buildIngress(i: IngressIn): Obj {
  const spec: Obj = {}
  if (i.className) spec.ingressClassName = i.className
  if (i.tlsSecret && i.host) spec.tls = [{ hosts: [i.host], secretName: i.tlsSecret }]
  const rule: Obj = { http: { paths: [{ path: i.path || '/', pathType: 'Prefix', backend: { service: { name: i.serviceName, port: { number: i.servicePort } } } }] } }
  if (i.host) rule.host = i.host
  spec.rules = [rule]
  return { apiVersion: 'networking.k8s.io/v1', kind: 'Ingress', metadata: meta(i.name, i.namespace), spec }
}

export function buildConfigMap(name: string, data: Record<string, string>, namespace?: string): Obj {
  return { apiVersion: 'v1', kind: 'ConfigMap', metadata: meta(name, namespace), data }
}

/** Values are base64-encoded, which is encoding, not encryption. */
export function buildSecret(name: string, data: Record<string, string>, namespace?: string, type = 'Opaque'): Obj {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(data)) if (k) out[k] = b64(v)
  return { apiVersion: 'v1', kind: 'Secret', metadata: meta(name, namespace), type, data: out }
}

export interface CronIn { name: string; namespace?: string; schedule: string; image: string; command?: string[]; restartPolicy: string }
export function buildCronJob(i: CronIn): Obj {
  const c: Obj = { name: i.name, image: i.image }
  if (i.command?.length) c.command = i.command
  return {
    apiVersion: 'batch/v1', kind: 'CronJob', metadata: meta(i.name, i.namespace),
    spec: { schedule: i.schedule, jobTemplate: { spec: { template: { spec: { containers: [c], restartPolicy: i.restartPolicy } } } } },
  }
}

export interface HpaIn { name: string; namespace?: string; targetName: string; min: number; max: number; cpuPercent: number }
export function buildHpa(i: HpaIn): Obj {
  return {
    apiVersion: 'autoscaling/v2', kind: 'HorizontalPodAutoscaler', metadata: meta(i.name, i.namespace),
    spec: {
      scaleTargetRef: { apiVersion: 'apps/v1', kind: 'Deployment', name: i.targetName },
      minReplicas: i.min, maxReplicas: i.max,
      metrics: [{ type: 'Resource', resource: { name: 'cpu', target: { type: 'Utilization', averageUtilization: i.cpuPercent } } }],
    },
  }
}

export interface PvcIn { name: string; namespace?: string; size: string; storageClass?: string; accessMode: string }
export function buildPvc(i: PvcIn): Obj {
  const spec: Obj = { accessModes: [i.accessMode], resources: { requests: { storage: i.size } } }
  if (i.storageClass) spec.storageClassName = i.storageClass
  return { apiVersion: 'v1', kind: 'PersistentVolumeClaim', metadata: meta(i.name, i.namespace), spec }
}

// ---------------------------------------------------------------- lint

export interface Issue { level: 'error' | 'warn' | 'info'; doc: number; kind: string; name: string; message: string }

const SUFFIX: Record<string, number> = { '': 1, m: 1e-3, k: 1e3, M: 1e6, G: 1e9, T: 1e12, P: 1e15, E: 1e18, Ki: 1024, Mi: 1024 ** 2, Gi: 1024 ** 3, Ti: 1024 ** 4, Pi: 1024 ** 5, Ei: 1024 ** 6 }
/** Quantity such as 500m, 256Mi, 1.5, 2G. Returns NaN when the syntax is wrong. */
export function parseQuantity(q: unknown): number {
  const m = /^([+-]?\d+(?:\.\d+)?)(m|k|M|G|T|P|E|Ki|Mi|Gi|Ti|Pi|Ei)?$/.exec(String(q))
  if (!m) return NaN
  return parseFloat(m[1]) * SUFFIX[m[2] ?? '']
}

const DNS1123 = /^[a-z0-9]([-a-z0-9.]*[a-z0-9])?$/
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const portOk = (v: unknown) => isInt(v) && v >= 1 && v <= 65535

function lintContainers(cs: unknown, add: (l: Issue['level'], m: string) => void, where: string) {
  if (!Array.isArray(cs) || cs.length === 0) { add('error', `${where}: containers must be a non-empty list`); return }
  cs.forEach((c: Obj, i: number) => {
    const w = `${where} container ${c?.name ?? i + 1}`
    if (!c || typeof c !== 'object') { add('error', `${w}: not an object`); return }
    if (!c.name) add('error', `${w}: name is required`)
    if (!c.image) add('error', `${w}: image is required`)
    else {
      const img = String(c.image)
      const last = img.split('/').pop() ?? ''
      if (img.includes('@sha256:')) { /* pinned by digest */ }
      else if (!last.includes(':')) add('warn', `${w}: image "${img}" has no tag, which means :latest. Pin a version.`)
      else if (last.endsWith(':latest')) add('warn', `${w}: image tag :latest is not reproducible. Pin a version.`)
    }
    for (const p of c.ports ?? []) if (!portOk(p?.containerPort)) add('error', `${w}: containerPort must be an integer from 1 to 65535`)
    const res = c.resources ?? {}
    for (const kind of ['requests', 'limits'] as const) {
      for (const [k, v] of Object.entries(res[kind] ?? {})) {
        if (k === 'cpu' || k === 'memory' || k === 'ephemeral-storage') {
          if (Number.isNaN(parseQuantity(v))) add('error', `${w}: resources.${kind}.${k} "${String(v)}" is not a valid quantity (examples: 500m, 256Mi, 1)`)
        }
      }
      void kind
    }
    for (const k of ['cpu', 'memory']) {
      const r = parseQuantity(res.requests?.[k]), l = parseQuantity(res.limits?.[k])
      if (!Number.isNaN(r) && !Number.isNaN(l) && r > l) add('error', `${w}: ${k} request is larger than its limit`)
    }
    if (!res.limits) add('warn', `${w}: no resource limits set`)
    if (!res.requests) add('info', `${w}: no resource requests set (the scheduler cannot place it well)`)
    if (!c.readinessProbe) add('warn', `${w}: no readinessProbe`)
    if (!c.livenessProbe) add('info', `${w}: no livenessProbe`)
  })
}

function validBase64(s: string) { return /^[A-Za-z0-9+/]*={0,2}$/.test(s) && s.length % 4 === 0 }

export function lintK8s(text: string): { issues: Issue[]; docs: number; parseError?: string } {
  const issues: Issue[] = []
  let docs: unknown[]
  try { docs = yaml.loadAll(text) } catch (e) { return { issues, docs: 0, parseError: e instanceof Error ? e.message.split('\n')[0] : 'YAML parse error' } }
  docs = docs.filter((d) => d !== null && d !== undefined)
  const deployLabels: Obj[] = []
  const svcNames = new Set<string>()
  const services: { doc: number; name: string; selector: Obj }[] = []
  const ingressBackends: { doc: number; name: string; svc: string }[] = []
  docs.forEach((d, idx) => {
    const doc = idx + 1
    const o = d as Obj
    const kind = typeof o?.kind === 'string' ? o.kind : '(no kind)'
    const name = typeof o?.metadata?.name === 'string' ? o.metadata.name : ''
    const add = (level: Issue['level'], message: string) => issues.push({ level, doc, kind, name, message })
    if (!o || typeof o !== 'object' || Array.isArray(o)) { add('error', 'Document is not a mapping'); return }
    if (!o.kind) { add('error', 'kind is missing'); return }
    if (!o.apiVersion) add('error', 'apiVersion is missing')
    const allowed = KINDS[kind]
    if (!allowed) { add('info', `Kind ${kind} is not checked by this tool`); return }
    if (o.apiVersion && !allowed.includes(o.apiVersion)) add('error', `apiVersion "${o.apiVersion}" does not fit kind ${kind} (expected ${allowed.join(' or ')})`)
    if (!name) add('error', 'metadata.name is required')
    else if (name.length > 253 || !DNS1123.test(name)) add('error', `metadata.name "${name}" must be lowercase letters, digits, "-" or "." (DNS-1123)`)
    const spec: Obj = o.spec ?? {}
    switch (kind) {
      case 'Deployment': {
        if (!isInt(spec.replicas) && spec.replicas !== undefined) add('error', 'spec.replicas must be an integer')
        else if (isInt(spec.replicas) && spec.replicas < 0) add('error', 'spec.replicas cannot be negative')
        const sel = spec.selector?.matchLabels
        const tl = spec.template?.metadata?.labels
        if (!sel || typeof sel !== 'object' || !Object.keys(sel).length) add('error', 'spec.selector.matchLabels is required')
        else if (!tl) add('error', 'spec.template.metadata.labels is missing, so the selector cannot match')
        else for (const [k, v] of Object.entries(sel)) if (tl[k] !== v) add('error', `Selector ${k}=${String(v)} does not match template label ${k}=${String(tl[k])}`)
        if (tl) deployLabels.push(tl)
        lintContainers(spec.template?.spec?.containers, add, 'template')
        break
      }
      case 'Service': {
        const type = spec.type ?? 'ClusterIP'
        if (!['ClusterIP', 'NodePort', 'LoadBalancer', 'ExternalName'].includes(type)) add('error', `spec.type "${type}" is not a known Service type`)
        if (type !== 'ExternalName') {
          if (!Array.isArray(spec.ports) || !spec.ports.length) add('error', 'spec.ports must have at least one port')
          if (!spec.selector) add('warn', 'No spec.selector: the Service will not route to any Pod unless Endpoints are managed by hand')
        }
        for (const p of spec.ports ?? []) {
          if (!portOk(p?.port)) add('error', 'port must be an integer from 1 to 65535')
          const tp = p?.targetPort
          if (tp !== undefined && !portOk(tp) && !(typeof tp === 'string' && /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(tp) && tp.length <= 15)) add('error', `targetPort "${String(tp)}" must be a port number or a port name of up to 15 characters`)
          if (p?.nodePort !== undefined && !(isInt(p.nodePort) && p.nodePort >= 30000 && p.nodePort <= 32767)) add('warn', 'nodePort is outside 30000-32767 (the default range; your cluster may differ)')
        }
        if (name) svcNames.add(name)
        if (spec.selector && name) services.push({ doc, name, selector: spec.selector })
        break
      }
      case 'Ingress': {
        if (!spec.rules && !spec.defaultBackend) add('error', 'spec needs rules or defaultBackend')
        for (const r of spec.rules ?? []) for (const p of r?.http?.paths ?? []) {
          if (!p.pathType) add('error', 'each path needs pathType (Prefix, Exact or ImplementationSpecific)')
          else if (!['Prefix', 'Exact', 'ImplementationSpecific'].includes(p.pathType)) add('error', `pathType "${p.pathType}" is not valid`)
          const s = p.backend?.service
          if (!s?.name) add('error', 'path backend.service.name is required')
          else ingressBackends.push({ doc, name, svc: s.name })
          if (s && !(s.port?.number !== undefined ? portOk(s.port.number) : typeof s.port?.name === 'string')) add('error', 'backend.service.port needs a number or a name')
        }
        if (!spec.ingressClassName && !o.metadata?.annotations?.['kubernetes.io/ingress.class']) add('info', 'No ingressClassName set; the cluster default class is used if one exists')
        break
      }
      case 'ConfigMap':
        if (o.data !== undefined && (typeof o.data !== 'object' || Object.values(o.data).some((v) => typeof v !== 'string'))) add('error', 'ConfigMap data values must all be strings')
        break
      case 'Secret':
        add('info', 'Secret values are only base64-encoded, not encrypted. Do not commit them to Git.')
        for (const [k, v] of Object.entries(o.data ?? {})) if (typeof v !== 'string' || !validBase64(v)) add('error', `data.${k} is not valid base64 (use stringData for plain text)`)
        break
      case 'CronJob': {
        const parts = String(spec.schedule ?? '').trim().split(/\s+/)
        if (!spec.schedule) add('error', 'spec.schedule is required')
        else if (!(parts.length === 5 || (parts.length === 1 && /^@(yearly|annually|monthly|weekly|daily|midnight|hourly)$/.test(parts[0])))) add('error', `schedule "${spec.schedule}" must have 5 fields (minute hour day month weekday)`)
        const ps = spec.jobTemplate?.spec?.template?.spec
        if (!ps) add('error', 'spec.jobTemplate.spec.template.spec is required')
        else {
          if (!['OnFailure', 'Never'].includes(ps.restartPolicy)) add('error', 'restartPolicy must be OnFailure or Never for a Job')
          lintContainers(ps.containers, add, 'job')
        }
        break
      }
      case 'HorizontalPodAutoscaler':
        if (!spec.scaleTargetRef?.name || !spec.scaleTargetRef?.kind) add('error', 'spec.scaleTargetRef needs kind and name')
        if (!isInt(spec.maxReplicas)) add('error', 'spec.maxReplicas is required (integer)')
        else if (isInt(spec.minReplicas) && spec.minReplicas > spec.maxReplicas) add('error', 'minReplicas is larger than maxReplicas')
        if (o.apiVersion === 'autoscaling/v2' && !spec.metrics) add('warn', 'No spec.metrics: nothing to scale on')
        break
      case 'PersistentVolumeClaim':
        if (!Array.isArray(spec.accessModes) || !spec.accessModes.length) add('error', 'spec.accessModes is required')
        else for (const m of spec.accessModes) if (!['ReadWriteOnce', 'ReadOnlyMany', 'ReadWriteMany', 'ReadWriteOncePod'].includes(m)) add('error', `accessMode "${m}" is not valid`)
        if (Number.isNaN(parseQuantity(spec.resources?.requests?.storage))) add('error', 'spec.resources.requests.storage must be a quantity such as 10Gi')
        break
    }
  })
  if (deployLabels.length) {
    for (const s of services) {
      const ok = deployLabels.some((l) => Object.entries(s.selector).every(([k, v]) => l[k] === v))
      if (!ok) issues.push({ level: 'warn', doc: s.doc, kind: 'Service', name: s.name, message: 'Selector matches no Deployment template labels in this file' })
    }
  }
  if (svcNames.size) {
    for (const b of ingressBackends) if (!svcNames.has(b.svc)) issues.push({ level: 'info', doc: b.doc, kind: 'Ingress', name: b.name, message: `Backend Service "${b.svc}" is not in this file` })
  }
  return { issues, docs: docs.length }
}
