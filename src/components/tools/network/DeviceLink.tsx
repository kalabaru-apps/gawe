'use client'

/**
 * Device Link (network category). Text and files go straight between two of your devices over
 * a WebRTC data channel. Pairing uses one code per side (copy, paste or QR), no signalling server.
 * Does NOT pass anything through our servers, does not store files or text, and does not reach
 * devices outside the same Wi-Fi or hotspot.
 * ponytail: no resume after a drop and no multi-file queue; the whole file lives in memory. Add a transfer journal and a queue when people need them.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import jsQR from 'jsqr'
import { Camera, Download, Send } from 'lucide-react'
import { useInlineText } from '@/lib/i18n/inline'
import { Column, Scroll, Field, TextArea, Btn, Chip, Section, Notice, CopyBtn } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { encodeSignal, decodeSignal } from '@/lib/devices/codec'
import type { Signal } from '@/lib/devices/codec'
import {
  MAX_FILE_BYTES,
  MAX_TEXT_CHARS,
  chunkCount,
  decodeChunk,
  encodeChunk,
  encodeControl,
  joinChunks,
  parseControl,
  safeName,
  sha256Hex,
  splitFile,
} from '@/lib/devices/framing'
import type { Chunk, Control } from '@/lib/devices/framing'
import { verificationCode } from '@/lib/devices/sas'

type FileOffer = Extract<Control, { k: 'file' }>
type Role = 'host' | 'guest'
type Phase = 'idle' | 'preparing' | 'waiting' | 'verify'
type Scan = null | 'pair' | 'send'

interface Msg { id: number; dir: 'in' | 'out'; body: string }
interface Outgoing { name: string; size: number; sent: number; state: 'waiting' | 'sending' | 'done' | 'declined' | 'failed'; speed: number }
interface Received { name: string; size: number; got: number; state: 'receiving' | 'done' | 'error'; speed: number; url?: string; message?: string }
interface Rx { header: FileOffer; parts: Chunk[]; seen: Set<number>; bytes: number; startedAt: number; lastUi: number }
interface Out { header: FileOffer; chunks: Chunk[] }

const CONNECT_MS = 20_000
const ICE_MS = 8_000
const HIGH_WATER = 256 * 1024
const LOW_WATER = 64 * 1024
const MAX_LOG = 50
const RISKY = /\.(exe|bat|cmd|msi|sh|ps1|app|apk|js|vbs|jar|scr|com)$/i
const EXAMPLES = ['https://example.com/notes', 'Meeting moved to 15:00, gate 2']

/** Wall clock for transfer speed; kept out of render. */
const clock = () => performance.now()

const msgOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.')

function fmtBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`
  return `${(n / 1024 ** 3).toFixed(2)} GB`
}

function waitIce(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve()
  return new Promise((resolve) => {
    const done = () => { pc.removeEventListener('icegatheringstatechange', check); window.clearTimeout(t); resolve() }
    const check = () => { if (pc.iceGatheringState === 'complete') done() }
    const t = window.setTimeout(done, ICE_MS)
    pc.addEventListener('icegatheringstatechange', check)
  })
}

function waitDrain(dc: RTCDataChannel): Promise<void> {
  return new Promise((resolve) => {
    const done = () => { dc.removeEventListener('bufferedamountlow', done); dc.removeEventListener('close', done); resolve() }
    dc.addEventListener('bufferedamountlow', done)
    dc.addEventListener('close', done)
  })
}

const makeQr = (text: string) => QRCode.toDataURL(text, { errorCorrectionLevel: 'M', margin: 2, width: 280 })

/** Camera QR reader. Frames go through jsQR; nothing leaves the page. */
function CameraScan({ continuous, onText, onClose }: { continuous: boolean; onText: (t: string) => void; onClose: () => void }) {
  const tx = useInlineText()
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const cb = useRef(onText)
  const [failed, setFailed] = useState(false)
  useEffect(() => { cb.current = onText })
  useEffect(() => {
    const v = video.current
    const c = canvas.current
    if (!v || !c || !navigator.mediaDevices?.getUserMedia) { setFailed(true); return }
    const ctx = c.getContext('2d', { willReadFrequently: true })
    let stream: MediaStream | null = null
    let raf = 0
    let stopped = false
    let last = 0
    let lastText = ''
    let lastAt = 0
    const loop = (now: number) => {
      if (stopped) return
      raf = requestAnimationFrame(loop)
      if (!ctx || v.readyState < 2 || now - last < 120) return
      last = now
      if (c.width !== v.videoWidth) { c.width = v.videoWidth; c.height = v.videoHeight }
      ctx.drawImage(v, 0, 0, c.width, c.height)
      const img = ctx.getImageData(0, 0, c.width, c.height)
      const hit = jsQR(img.data, img.width, img.height)
      if (!hit) return
      if (continuous && hit.data === lastText && now - lastAt < 3000) return
      lastText = hit.data
      lastAt = now
      cb.current(hit.data)
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then(async (s) => {
        if (stopped) { s.getTracks().forEach((t) => t.stop()); return }
        stream = s
        v.srcObject = s
        await v.play()
        raf = requestAnimationFrame(loop)
      })
      .catch(() => { if (!stopped) setFailed(true) })
    return () => {
      stopped = true
      cancelAnimationFrame(raf)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [continuous])

  return (
    <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-raised p-3">
      {failed ? (
        <Notice tone="error">
          {tx('Camera not available. Paste the code instead.', 'Kamera tidak tersedia. Tempel kodenya saja.')}
        </Notice>
      ) : (
        <video ref={video} playsInline muted aria-label={tx('Camera view for QR code', 'Tampilan kamera untuk kode QR')} className="aspect-video w-full rounded-d bg-black object-cover" />
      )}
      <canvas ref={canvas} className="hidden" aria-hidden />
      <Btn variant="secondary" size="md" onClick={onClose} className="min-h-11 self-start">
        {tx('Stop camera', 'Hentikan kamera')}
      </Btn>
    </div>
  )
}

export default function DeviceLink() {
  const tx = useInlineText()

  const [role, setRole] = useState<Role | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [ourCode, setOurCode] = useState('')
  const [ourQr, setOurQr] = useState<string | null>(null)
  const [sas, setSas] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [peerOk, setPeerOk] = useState(false)
  const [open, setOpen] = useState(false)
  const [pasted, setPasted] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [scan, setScan] = useState<Scan>(null)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [draft, setDraft] = useState('')
  const [incoming, setIncoming] = useState<FileOffer | null>(null)
  const [outgoing, setOutgoing] = useState<Outgoing | null>(null)
  const [received, setReceived] = useState<Received | null>(null)

  const pcRef = useRef<RTCPeerConnection | null>(null)
  const dcRef = useRef<RTCDataChannel | null>(null)
  const localSdpRef = useRef('')
  const confirmedRef = useRef(false)
  const peerOkRef = useRef(false)
  const timerRef = useRef<number | undefined>(undefined)
  const outRef = useRef<Out | null>(null)
  const pendingRef = useRef<FileOffer | null>(null)
  const rxRef = useRef<Rx | null>(null)
  const urlRef = useRef<string | null>(null)
  const idRef = useRef(0)
  const lastSentRef = useRef('')

  /** Closes everything and drops transfer state. Refs only, so it is stable for the unmount cleanup. */
  const teardown = useCallback(() => {
    window.clearTimeout(timerRef.current)
    dcRef.current?.close()
    pcRef.current?.close()
    dcRef.current = null
    pcRef.current = null
    outRef.current = null
    pendingRef.current = null
    rxRef.current = null
    confirmedRef.current = false
    peerOkRef.current = false
    if (urlRef.current) { URL.revokeObjectURL(urlRef.current); urlRef.current = null }
  }, [])

  useEffect(() => () => teardown(), [teardown])

  const resetAll = () => {
    teardown()
    setRole(null); setPhase('idle'); setOurCode(''); setOurQr(null); setSas(''); setConfirmed(false); setPeerOk(false)
    setOpen(false); setPasted(''); setError(null); setScan(null); setMsgs([]); setDraft('')
    setIncoming(null); setOutgoing(null); setReceived(null)
  }

  const pushMsg = (dir: 'in' | 'out', body: string) => {
    idRef.current += 1
    const id = idRef.current
    setMsgs((prev) => [...prev, { id, dir, body }].slice(-MAX_LOG))
  }

  const armTimer = () => {
    window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => {
      if (dcRef.current?.readyState !== 'open') setError(tx(
        'Devices did not connect within 20 seconds. Both devices must be on the same Wi-Fi or hotspot. Guest networks and some public Wi-Fi block this, so try a home network or a phone hotspot.',
        'Perangkat tidak terhubung dalam 20 detik. Kedua perangkat harus di Wi-Fi atau hotspot yang sama. Jaringan tamu dan sebagian Wi-Fi publik memblokirnya, jadi coba jaringan rumah atau hotspot HP.',
      ))
    }, CONNECT_MS)
  }

  const onMessage = (data: unknown) => {
    if (typeof data !== 'string') { receiveChunk(data); return }
    const ctl = parseControl(data)
    if (!ctl) return
    if (ctl.k === 'confirm') { peerOkRef.current = true; setPeerOk(true); return }
    if (!confirmedRef.current) return
    const dc = dcRef.current
    if (ctl.k === 'text') { pushMsg('in', ctl.body); return }
    if (ctl.k === 'file') {
      if (pendingRef.current || rxRef.current) { dc?.send(encodeControl({ k: 'reject' })); return }
      pendingRef.current = ctl
      setIncoming(ctl)
      return
    }
    if (ctl.k === 'accept') {
      const out = outRef.current
      if (out && dc) void streamOut(out, dc)
      return
    }
    if (ctl.k === 'reject') {
      outRef.current = null
      setOutgoing((o) => (o ? { ...o, state: 'declined' } : o))
    }
  }

  const wire = (dc: RTCDataChannel) => {
    dcRef.current = dc
    dc.binaryType = 'arraybuffer'
    dc.bufferedAmountLowThreshold = LOW_WATER
    dc.onopen = () => {
      window.clearTimeout(timerRef.current)
      setOpen(true)
      if (confirmedRef.current) dc.send(encodeControl({ k: 'confirm' }))
    }
    dc.onclose = () => setOpen(false)
    dc.onmessage = (e) => onMessage(e.data)
  }

  const showCode = async (sig: Signal) => {
    const text = await encodeSignal(sig)
    setOurCode(text)
    try { setOurQr(await makeQr(text)) } catch { setOurQr(null) }
  }

  const startHost = async () => {
    teardown()
    setRole('host'); setPhase('preparing'); setError(null); setOurCode(''); setOurQr(null); setSas('')
    setConfirmed(false); setPeerOk(false); setOpen(false); setPasted('')
    try {
      const pc = new RTCPeerConnection({ iceServers: [] })
      pcRef.current = pc
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') setError(tx('Connection failed. Check that both devices are on the same Wi-Fi or hotspot, then try again.', 'Koneksi gagal. Pastikan kedua perangkat di Wi-Fi atau hotspot yang sama, lalu coba lagi.')) }
      wire(pc.createDataChannel('transfer', { ordered: true }))
      await pc.setLocalDescription(await pc.createOffer())
      await waitIce(pc)
      localSdpRef.current = pc.localDescription?.sdp ?? ''
      await showCode({ kind: 'offer', sdp: localSdpRef.current })
      setPhase('waiting')
    } catch (e) {
      setError(msgOf(e))
      setPhase('idle')
    }
  }

  const beginGuest = () => {
    teardown()
    setRole('guest'); setPhase('idle'); setError(null); setPasted('')
  }

  const applyAnswer = async (text: string) => {
    const pc = pcRef.current
    if (!pc) return
    setError(null)
    try {
      const sig = await decodeSignal(text)
      if (sig.kind !== 'answer') throw new Error(tx('This is an offer code. Paste the answer code from the other device.', 'Ini kode tawaran. Tempel kode jawaban dari perangkat lain.'))
      await pc.setRemoteDescription({ type: 'answer', sdp: sig.sdp })
      setSas(await verificationCode(localSdpRef.current, sig.sdp))
      setPhase('verify')
      armTimer()
    } catch (e) {
      setError(msgOf(e))
    }
  }

  const acceptOffer = async (text: string) => {
    teardown()
    setPhase('preparing'); setError(null); setOurCode(''); setOurQr(null); setSas(''); setConfirmed(false); setPeerOk(false); setOpen(false)
    try {
      const sig = await decodeSignal(text)
      if (sig.kind !== 'offer') throw new Error(tx('This is an answer code. Paste the offer code from the other device.', 'Ini kode jawaban. Tempel kode tawaran dari perangkat lain.'))
      const pc = new RTCPeerConnection({ iceServers: [] })
      pcRef.current = pc
      pc.ondatachannel = (e) => wire(e.channel)
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') setError(tx('Connection failed. Check that both devices are on the same Wi-Fi or hotspot, then try again.', 'Koneksi gagal. Pastikan kedua perangkat di Wi-Fi atau hotspot yang sama, lalu coba lagi.')) }
      await pc.setRemoteDescription({ type: 'offer', sdp: sig.sdp })
      await pc.setLocalDescription(await pc.createAnswer())
      await waitIce(pc)
      localSdpRef.current = pc.localDescription?.sdp ?? ''
      setSas(await verificationCode(localSdpRef.current, sig.sdp))
      await showCode({ kind: 'answer', sdp: localSdpRef.current })
      setPhase('verify')
      armTimer()
    } catch (e) {
      setError(msgOf(e))
      setPhase('idle')
    }
  }

  const submitPasted = () => {
    if (!pasted.trim()) return
    if (role === 'host') void applyAnswer(pasted)
    else void acceptOffer(pasted)
  }

  const onScanned = (text: string) => {
    setScan(null)
    setPasted(text)
    if (role === 'host') void applyAnswer(text)
    else void acceptOffer(text)
  }

  const setCheck = (v: boolean) => {
    confirmedRef.current = v
    setConfirmed(v)
    if (v && dcRef.current?.readyState === 'open') dcRef.current.send(encodeControl({ k: 'confirm' }))
  }

  const ready = open && confirmed && peerOk

  // Sending

  const sendText = (body: string) => {
    const dc = dcRef.current
    const text = body.trim()
    if (!dc || dc.readyState !== 'open' || !confirmedRef.current || !peerOkRef.current || !text) return
    if (text.length > MAX_TEXT_CHARS) { setError(tx('Text is too long. Keep it under 200,000 characters.', 'Teks terlalu panjang. Maksimal 200.000 karakter.')); return }
    dc.send(encodeControl({ k: 'text', body: text }))
    pushMsg('out', text)
    setDraft('')
  }

  const sendFile = async (file: File) => {
    if (!confirmedRef.current || !peerOkRef.current || !dcRef.current) return
    if (outRef.current) { setError(tx('Wait for the current file to finish.', 'Tunggu file yang sedang dikirim selesai.')); return }
    if (file.size > MAX_FILE_BYTES) { setError(tx('File is over 1 GB. Choose a smaller file.', 'File lebih dari 1 GB. Pilih file yang lebih kecil.')); return }
    setError(null)
    const bytes = new Uint8Array(await file.arrayBuffer())
    const dc = dcRef.current
    if (!dc || dc.readyState !== 'open') return
    const header: FileOffer = {
      k: 'file',
      name: safeName(file.name),
      size: bytes.length,
      type: file.type.slice(0, 200),
      sha256: await sha256Hex(bytes),
      chunks: chunkCount(bytes.length),
    }
    outRef.current = { header, chunks: splitFile(bytes) }
    setOutgoing({ name: header.name, size: header.size, sent: 0, state: 'waiting', speed: 0 })
    dc.send(encodeControl(header))
  }

  const streamOut = async (out: Out, dc: RTCDataChannel) => {
    const started = clock()
    let sent = 0
    setOutgoing((o) => (o ? { ...o, state: 'sending' } : o))
    for (const c of out.chunks) {
      if (dc.readyState !== 'open') {
        outRef.current = null
        setOutgoing((o) => (o ? { ...o, state: 'failed' } : o))
        return
      }
      if (dc.bufferedAmount > HIGH_WATER) await waitDrain(dc)
      dc.send(encodeChunk(c))
      sent += c.data.length
      if (c.index % 8 === 7 || c.index === out.chunks.length - 1) {
        const secs = Math.max((clock() - started) / 1000, 0.001)
        setOutgoing((o) => (o ? { ...o, sent, speed: sent / secs } : o))
      }
    }
    outRef.current = null
    setOutgoing((o) => (o ? { ...o, sent, state: 'done' } : o))
  }

  // Receiving

  const acceptIncoming = () => {
    const h = pendingRef.current
    const dc = dcRef.current
    if (!h || !dc || dc.readyState !== 'open') return
    pendingRef.current = null
    setIncoming(null)
    const rx: Rx = { header: h, parts: [], seen: new Set(), bytes: 0, startedAt: clock(), lastUi: 0 }
    rxRef.current = rx
    setReceived({ name: h.name, size: h.size, got: 0, state: 'receiving', speed: 0 })
    dc.send(encodeControl({ k: 'accept' }))
    if (h.chunks === 0) void finishRx(rx)
  }

  const declineIncoming = () => {
    dcRef.current?.send(encodeControl({ k: 'reject' }))
    pendingRef.current = null
    setIncoming(null)
  }

  const receiveChunk = (buf: unknown) => {
    const rx = rxRef.current
    if (!rx || !confirmedRef.current || !(buf instanceof ArrayBuffer)) return
    let c: Chunk
    try { c = decodeChunk(buf) } catch { return }
    if (c.total !== rx.header.chunks || rx.seen.has(c.index)) return
    rx.seen.add(c.index)
    rx.parts.push(c)
    rx.bytes += c.data.length
    if (rx.bytes > rx.header.size) {
      rxRef.current = null
      setReceived({ name: rx.header.name, size: rx.header.size, got: rx.bytes, state: 'error', speed: 0, message: tx('More data than the file header said. File discarded.', 'Data lebih banyak dari header file. File dibuang.') })
      return
    }
    const complete = rx.parts.length === rx.header.chunks
    const now = clock()
    if (complete || now - rx.lastUi > 150) {
      rx.lastUi = now
      const secs = Math.max((now - rx.startedAt) / 1000, 0.001)
      setReceived((r) => (r ? { ...r, got: rx.bytes, speed: rx.bytes / secs } : r))
    }
    if (complete) void finishRx(rx)
  }

  const finishRx = async (rx: Rx) => {
    rxRef.current = null
    const { name, size, sha256 } = rx.header
    try {
      const bytes = joinChunks(rx.parts, size)
      if ((await sha256Hex(bytes)) !== sha256) {
        setReceived({ name, size, got: size, state: 'error', speed: 0, message: tx('Checksum does not match. File discarded.', 'Checksum tidak cocok. File dibuang.') })
        return
      }
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/octet-stream' }))
      urlRef.current = url
      setReceived({ name, size, got: size, state: 'done', speed: 0, url })
    } catch (e) {
      setReceived({ name, size, got: rx.bytes, state: 'error', speed: 0, message: msgOf(e) })
    }
  }

  const sending = outgoing && (outgoing.state === 'waiting' || outgoing.state === 'sending')
  const pct = (n: number, d: number) => (d === 0 ? 100 : Math.min(100, Math.floor((n / d) * 100)))
  const risky = (name: string) => RISKY.test(name)
  const showPaste = (role === 'host' && phase === 'waiting') || (role === 'guest' && phase === 'idle')
  const showCodeBlock = !ready && ourCode !== '' && phase !== 'idle'

  return (
    <Scroll>
      <Column width="lg" className="flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <p className="text-sm text-d-ink">
            {tx('Sends text and files straight between two of your devices, end-to-end encrypted.', 'Kirim teks dan file langsung antara dua perangkat milik Anda, terenkripsi ujung-ke-ujung.')}
          </p>
          <p className="text-sm text-d-muted">
            {tx('Does not send anything through our servers, and does not store text or files.', 'Tidak mengirim apa pun lewat server kami, dan tidak menyimpan teks atau file.')}
          </p>
        </header>

        {error && <Notice tone="error">
          <span className="flex flex-col gap-2">
            <span>{error}</span>
            <Btn variant="secondary" size="md" className="min-h-11 self-start" onClick={resetAll}>{tx('Try again', 'Coba lagi')}</Btn>
          </span>
        </Notice>}

        {!ready && role === null && (
          <Section title={tx('Link devices', 'Hubungkan perangkat')}>
            <Notice tone="info">
              <ol className="ml-4 list-decimal space-y-1">
                <li>{tx('On this device, create a link code.', 'Di perangkat ini, buat kode tautan.')}</li>
                <li>{tx('On the other device, paste or scan that code, then show its answer code.', 'Di perangkat lain, tempel atau pindai kode itu, lalu tampilkan kode jawabannya.')}</li>
                <li>{tx('Paste the answer here and check that both codes match.', 'Tempel jawabannya di sini, lalu pastikan kedua kode sama.')}</li>
              </ol>
              <p className="mt-2">{tx('Both devices must be on the same Wi-Fi or hotspot.', 'Kedua perangkat harus di Wi-Fi atau hotspot yang sama.')}</p>
            </Notice>
            <div className="mt-3 flex flex-wrap gap-2">
              <Btn variant="primary" size="lg" className="min-h-11" onClick={() => void startHost()}>{tx('Create link code', 'Buat kode tautan')}</Btn>
              <Btn variant="secondary" size="lg" className="min-h-11" onClick={beginGuest}>{tx('Enter code from other device', 'Masukkan kode dari perangkat lain')}</Btn>
            </div>
          </Section>
        )}

        {role !== null && !ready && (
          <Section title={tx('Pairing', 'Pemasangan')} actions={<Btn variant="quiet" size="sm" className="min-h-11" onClick={resetAll}>{tx('Start over', 'Mulai ulang')}</Btn>}>
            <div className="flex flex-col gap-5">
              {phase === 'preparing' && <p role="status" className="text-sm text-d-muted">{tx('Preparing code...', 'Menyiapkan kode...')}</p>}

              {showCodeBlock && (
                <div className="flex flex-col gap-3">
                  <Field id="dl-code" label={role === 'host' ? tx('Your link code', 'Kode tautan Anda') : tx('Your answer code', 'Kode jawaban Anda')} hint={tx('Copy it to the other device, or let it scan the QR.', 'Salin ke perangkat lain, atau biarkan perangkat lain memindai QR.')}>
                    <TextArea id="dl-code" readOnly rows={4} mono value={ourCode} className="break-all" />
                  </Field>
                  <div className="flex flex-wrap items-start gap-3">
                    <CopyBtn value={ourCode} label={tx('Copy code', 'Salin kode')} size="md" />
                    {ourQr
                      ? (
                        // eslint-disable-next-line @next/next/no-img-element -- data URL from qrcode, not a remote image
                        <img src={ourQr} alt={tx('Code as QR', 'Kode sebagai QR')} width={280} height={280} className="h-auto w-full max-w-[280px] rounded-d bg-white p-2" />
                      )
                      : <p className="text-sm text-d-muted">{tx('Too large for a QR code. Copy the code instead.', 'Terlalu besar untuk QR. Salin kodenya saja.')}</p>}
                  </div>
                </div>
              )}

              {showPaste && (
                <div className="flex flex-col gap-3">
                  <Field id="dl-paste" label={role === 'host' ? tx('Answer code from the other device', 'Kode jawaban dari perangkat lain') : tx('Link code from the other device', 'Kode tautan dari perangkat lain')}>
                    <TextArea id="dl-paste" rows={4} mono value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder={tx('Paste code here', 'Tempel kode di sini')} className="break-all" />
                  </Field>
                  <div className="flex flex-wrap gap-2">
                    <Btn variant="primary" size="lg" className="min-h-11" disabled={!pasted.trim()} onClick={submitPasted}>{tx('Connect', 'Hubungkan')}</Btn>
                    <Btn variant="secondary" size="lg" className="min-h-11" onClick={() => setScan('pair')}>
                      <Camera className="h-4 w-4" aria-hidden /> {tx('Scan QR', 'Pindai QR')}
                    </Btn>
                  </div>
                  {scan === 'pair' && <CameraScan continuous={false} onText={onScanned} onClose={() => setScan(null)} />}
                </div>
              )}

              {phase === 'verify' && (
                <div className="flex flex-col gap-3 rounded-d border border-d-border bg-d-raised p-4">
                  <p className="text-sm text-d-muted">{tx('Check that this code is the same on both devices.', 'Pastikan kode ini sama di kedua perangkat.')}</p>
                  <p className="font-mono text-3xl font-semibold tracking-widest text-d-ink" aria-label={tx(`Verification code ${sas}`, `Kode verifikasi ${sas}`)}>{sas}</p>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-d-ink">
                    <input type="checkbox" className="h-5 w-5 accent-d-accent" checked={confirmed} onChange={(e) => setCheck(e.target.checked)} />
                    {tx('Codes match on both devices', 'Kode sama di kedua perangkat')}
                  </label>
                  {!open && <p role="status" className="text-xs text-d-muted">{tx('Waiting for the direct connection...', 'Menunggu koneksi langsung...')}</p>}
                  {open && confirmed && !peerOk && <p role="status" className="text-xs text-d-muted">{tx('Waiting for the other device to confirm', 'Menunggu perangkat lain mengonfirmasi')}</p>}
                  <Btn variant="danger" size="md" className="min-h-11 self-start" onClick={resetAll}>{tx('Stop, codes differ', 'Berhenti, kode berbeda')}</Btn>
                </div>
              )}
            </div>
          </Section>
        )}

        {ready && (
          <>
            <Notice tone="ok">
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span>{tx('Direct connection, end-to-end encrypted.', 'Koneksi langsung, terenkripsi ujung-ke-ujung.')}</span>
                <Btn variant="quiet" size="sm" className="min-h-11" onClick={resetAll}>{tx('Disconnect', 'Putuskan')}</Btn>
              </span>
            </Notice>

            <Section title={tx('Send text', 'Kirim teks')}>
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Try an example', 'Coba contoh')}>
                  {EXAMPLES.map((ex) => (
                    <Chip key={ex} on={draft === ex} onClick={() => setDraft(ex)}>{ex.length > 24 ? `${ex.slice(0, 24)}...` : ex}</Chip>
                  ))}
                </div>
                <Field id="dl-text" label={tx('Text to send', 'Teks yang dikirim')}>
                  <TextArea id="dl-text" rows={3} value={draft} onChange={(e) => setDraft(e.target.value)} />
                </Field>
                <Btn variant="primary" size="md" className="min-h-11 self-start" disabled={!draft.trim()} onClick={() => sendText(draft)}>
                  <Send className="h-4 w-4" aria-hidden /> {tx('Send text', 'Kirim teks')}
                </Btn>
              </div>
              {msgs.length > 0 && (
                <ul className="mt-4 flex flex-col gap-2" aria-label={tx('Messages', 'Pesan')}>
                  {msgs.map((m) => (
                    <li key={m.id} className="flex flex-col gap-2 rounded-d border border-d-border bg-d-raised p-3">
                      <span className="text-xs text-d-muted">{m.dir === 'in' ? tx('Received', 'Diterima') : tx('Sent', 'Terkirim')}</span>
                      <p className="whitespace-pre-wrap break-words text-sm text-d-ink">{m.body}</p>
                      {m.dir === 'in' && <CopyBtn value={m.body} label={tx('Copy', 'Salin')} size="sm" />}
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title={tx('Send a file', 'Kirim file')}>
              <div className="flex flex-col gap-3">
                <FilePicker
                  accept="*/*"
                  label={tx('Choose a file to send', 'Pilih file untuk dikirim')}
                  hint={tx('Sent in 16 KB pieces, checked with SHA-256. Receiver confirms first.', 'Dikirim per 16 KB, dicek dengan SHA-256. Penerima harus menyetujui dulu.')}
                  disabled={!!sending}
                  onFiles={(files) => { if (files[0]) void sendFile(files[0]) }}
                />
                {outgoing && (
                  <div className="flex flex-col gap-1 text-sm" role="status">
                    <span className="break-all font-medium">{outgoing.name} ({fmtBytes(outgoing.size)})</span>
                    <span className="text-d-muted">
                      {outgoing.state === 'waiting' && tx('Waiting for the other device to accept...', 'Menunggu perangkat lain menyetujui...')}
                      {outgoing.state === 'sending' && `${pct(outgoing.sent, outgoing.size)}% · ${fmtBytes(outgoing.speed)}/s`}
                      {outgoing.state === 'done' && tx('Sent.', 'Terkirim.')}
                      {outgoing.state === 'declined' && tx('The other device declined the file.', 'Perangkat lain menolak file ini.')}
                      {outgoing.state === 'failed' && tx('Connection lost. File not sent.', 'Koneksi terputus. File tidak terkirim.')}
                    </span>
                    {outgoing.state === 'sending' && (
                      <progress className="h-2 w-full" value={outgoing.sent} max={Math.max(outgoing.size, 1)} aria-label={tx('Send progress', 'Progres kirim')} />
                    )}
                  </div>
                )}
              </div>
            </Section>

            {incoming && (
              <Notice tone={risky(incoming.name) ? 'error' : 'info'}>
                <span className="flex flex-col gap-2">
                  <span className="font-medium">{tx('Accept this file?', 'Terima file ini?')}</span>
                  <span className="break-all text-sm">{incoming.name} · {fmtBytes(incoming.size)} · {incoming.type || tx('unknown type', 'jenis tidak diketahui')}</span>
                  {risky(incoming.name) && (
                    <span className="text-sm">{tx('Program or script file. Only open it if you trust where it came from.', 'File program atau skrip. Buka hanya jika Anda percaya sumbernya.')}</span>
                  )}
                  <span className="flex flex-wrap gap-2">
                    <Btn variant="primary" size="md" className="min-h-11" onClick={acceptIncoming}>{tx('Accept', 'Terima')}</Btn>
                    <Btn variant="secondary" size="md" className="min-h-11" onClick={declineIncoming}>{tx('Decline', 'Tolak')}</Btn>
                  </span>
                </span>
              </Notice>
            )}

            {received && (
              <div className="flex flex-col gap-2 rounded-d border border-d-border bg-d-raised p-4 text-sm" role="status">
                <span className="break-all font-medium">{received.name} ({fmtBytes(received.size)})</span>
                {received.state === 'receiving' && (
                  <>
                    <span className="text-d-muted">{pct(received.got, received.size)}% · {fmtBytes(received.speed)}/s</span>
                    <progress className="h-2 w-full" value={received.got} max={Math.max(received.size, 1)} aria-label={tx('Receive progress', 'Progres terima')} />
                  </>
                )}
                {received.state === 'error' && <span className="text-red-700 dark:text-red-300">{received.message}</span>}
                {received.state === 'done' && received.url && (
                  <a href={received.url} download={received.name} className="inline-flex min-h-11 w-fit items-center gap-2 rounded-d bg-d-accent px-4 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent">
                    <Download className="h-4 w-4" aria-hidden /> {tx('Save file', 'Simpan file')}
                  </a>
                )}
              </div>
            )}

            <Section title={tx('Phone as scanner (experimental)', 'Ponsel sebagai pemindai (eksperimental)')}>
              <div className="flex flex-col gap-3">
                <p className="text-sm text-d-muted">{tx('Point the camera at a QR code with text. Each new code is sent to the other device.', 'Arahkan kamera ke kode QR berisi teks. Setiap kode baru dikirim ke perangkat lain.')}</p>
                {scan === 'send'
                  ? <CameraScan continuous onText={(t) => { if (t === lastSentRef.current) return; lastSentRef.current = t; sendText(t) }} onClose={() => setScan(null)} />
                  : <Btn variant="secondary" size="md" className="min-h-11 self-start" onClick={() => setScan('send')}><Camera className="h-4 w-4" aria-hidden /> {tx('Open camera', 'Buka kamera')}</Btn>}
              </div>
            </Section>
          </>
        )}
      </Column>
    </Scroll>
  )
}
