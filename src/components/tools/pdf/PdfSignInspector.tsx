'use client'

/** PDF Digital Signature Inspector: read-only audit of /ByteRange coverage, digests and signer certificates. */
import { useEffect, useRef, useState } from 'react'
import { CircleCheck, CircleX, TriangleAlert, CircleQuestionMark, Info, Lock } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, CopyBtn, Notice, Row, Section } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { formatBytes } from '@/lib/pdf/pdfjs'
import { inspectPdf, buildReport, summaryLines, formatDate, parsePdfDate, type InspectResult, type SigReport, type CertInfo, type Status } from '@/lib/pdf/signatures'
import { nameGet, nameToString } from '@/lib/pdf/der'

const STATUS: Record<Status, { word: string; Icon: typeof CircleCheck; cls: string }> = {
  intact: { word: 'Intact', Icon: CircleCheck, cls: 'text-emerald-700 dark:text-emerald-300' },
  changed: { word: 'Changed', Icon: CircleX, cls: 'text-red-700 dark:text-red-300' },
  warning: { word: 'Warning', Icon: TriangleAlert, cls: 'text-amber-700 dark:text-amber-300' },
  unknown: { word: 'Not fully checked', Icon: CircleQuestionMark, cls: 'text-d-muted' },
}

function CertBlock({ c }: { c: CertInfo }) {
  return (
    <dl>
      <Row label="Subject" value={nameToString(c.subject)} />
      <Row label="Name (CN)" value={nameGet(c.subject, 'CN')} />
      <Row label="Organisation" value={nameGet(c.subject, 'O')} />
      <Row label="Country" value={nameGet(c.subject, 'C')} />
      <Row label="Email" value={nameGet(c.subject, 'E')} />
      <Row label="Issuer" value={nameToString(c.issuer)} />
      <Row label="Serial (hex)" value={c.serial} mono />
      <Row label="Valid from" value={formatDate(c.notBefore)} />
      <Row label="Valid until" value={formatDate(c.notAfter)} />
    </dl>
  )
}

function SigCard({ s, open }: { s: SigReport; open: boolean }) {
  const st = STATUS[s.status]
  const g = s.raw
  const m = parsePdfDate(g.m)
  return (
    <details open={open} className="group rounded-d border border-d-border bg-d-raised">
      <summary className="flex min-h-11 cursor-pointer items-center gap-3 px-4 py-2 focus-visible:outline-2 focus-visible:outline-d-accent">
        <st.Icon className={`h-5 w-5 shrink-0 ${st.cls}`} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className={`text-sm font-semibold ${st.cls}`}>{st.word}</span>
          <span className="block truncate text-sm">Revision {s.revision}{s.signerName ? `, ${s.signerName}` : ''}</span>
        </span>
        <span className="text-xs text-d-muted group-open:hidden">Details</span>
      </summary>
      <div className="flex flex-col gap-4 border-t border-d-border px-4 py-4">
        <ul className="flex flex-col gap-2 text-sm">
          {[...s.coverage.findings.map((f) => ({ level: f.level, text: f.text })),
            { level: s.digest === 'match' ? 'ok' : s.digest === 'mismatch' ? 'bad' : 'warn', text: s.digestText },
            { level: s.math === 'valid' ? 'ok' : s.math === 'invalid' ? 'bad' : 'info', text: s.mathText },
          ].map((f, i) => (
            <li key={i} className="flex items-start gap-2">
              {f.level === 'ok' ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" aria-label="OK" />
                : f.level === 'bad' ? <CircleX className="mt-0.5 h-4 w-4 shrink-0 text-red-700 dark:text-red-300" aria-label="Problem" />
                : f.level === 'warn' ? <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-label="Warning" />
                : <Info className="mt-0.5 h-4 w-4 shrink-0 text-d-muted" aria-label="Note" />}
              <span>{f.text}</span>
            </li>
          ))}
          {s.cmsError && <li className="flex items-start gap-2"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-label="Warning" /><span>Signature data could not be read: {s.cmsError}.</span></li>}
        </ul>

        <dl>
          <Row label="Signed at" value={s.signedAt ? `${formatDate(s.signedAt)} (${s.signedAtSource})` : ''} />
          {m && <Row label="Claimed time (/M)" value={m.text} />}
          <Row label="Name" value={g.name} />
          <Row label="Reason" value={g.reason} />
          <Row label="Location" value={g.location} />
          <Row label="Contact" value={g.contactInfo} />
          <Row label="Filter" value={g.filter} mono />
          <Row label="SubFilter" value={g.subFilter} mono />
          <Row label="ByteRange" value={`[${g.byteRange.join(' ')}]`} mono />
          {s.cms && <Row label="Digest algorithm" value={s.cms.digestName} />}
          {s.cms && <Row label="Signature data" value={`${s.cms.usedBytes} bytes used of ${g.contents.length} reserved`} />}
        </dl>

        {s.cms?.signer && (
          <Section title="Signer certificate">
            <CertBlock c={s.cms.signer} />
            {s.certValidAtSigning !== null && (
              <Notice tone={s.certValidAtSigning ? 'ok' : 'error'}>
                {s.certValidAtSigning ? 'Certificate was within its validity dates at signing time.' : 'Certificate was NOT within its validity dates at signing time.'}
              </Notice>
            )}
          </Section>
        )}
        {s.cms && s.cms.certs.length > 0 && (
          <details>
            <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">All embedded certificates ({s.cms.certs.length})</summary>
            <div className="flex flex-col gap-4 pt-2">
              {s.cms.certs.map((c, i) => <CertBlock key={i} c={c} />)}
            </div>
          </details>
        )}
      </div>
    </details>
  )
}

export default function PdfSignInspector({ onOutput }: ToolProps) {
  const [file, setFile] = useState<{ name: string; size: number } | null>(null)
  const [result, setResult] = useState<InspectResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = useRef(0)

  async function load(files: File[]) {
    const f = files[0]
    if (!f) return
    const id = ++run.current
    setBusy(true); setError(''); setResult(null); setFile({ name: f.name, size: f.size })
    try {
      const r = await inspectPdf(new Uint8Array(await f.arrayBuffer()))
      if (id === run.current) setResult(r)
    } catch {
      if (id === run.current) setError('This file could not be read. It may be damaged. Try opening it in a PDF viewer first.')
    } finally {
      if (id === run.current) setBusy(false)
    }
  }

  useEffect(() => {
    if (result) onOutput({}, { signatures: result.signatures.length, statuses: result.signatures.map((s) => s.status), size: result.fileLength })
  }, [result, onOutput])

  const report = result && file ? buildReport(result, file.name) : ''
  const lines = result ? summaryLines(result) : []

  return (
    <Scroll>
      <Column width="lg">
        {file ? (
          <div className="flex min-h-11 flex-wrap items-center gap-3 rounded-d border border-d-border bg-d-raised px-4 py-2">
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{file.name}</span>
            <span className="text-xs text-d-muted">{formatBytes(file.size)}</span>
            <FilePicker accept="application/pdf" onFiles={load} label="Change file" hint="Pick another PDF" className="!min-h-11 !py-1" />
          </div>
        ) : (
          <FilePicker accept="application/pdf" onFiles={load} label="Choose a signed PDF" hint="Drop here or click to choose. Stays on your device." />
        )}
        <p className="text-sm text-d-muted">
          Shows who signed a PDF, when, and whether the file changed after signing. It does not check that the certificate is trusted or revoked, so it cannot say the signer is who they claim to be.
        </p>

        {!file && (
          <Page>
            <Section title="What you will see">
              <ul className="list-disc space-y-1 pl-5 text-sm text-d-muted">
                <li>Each signature, oldest first, marked Intact, Changed or Warning.</li>
                <li>Whether anything was added to the file after a signature.</li>
                <li>Whether the signed content still matches the signature digest.</li>
                <li>Signer name, organisation, issuer, serial and certificate dates.</li>
              </ul>
            </Section>
          </Page>
        )}

        <div aria-live="polite">
          {busy && <Notice>Checking signatures...</Notice>}
          {error && <Notice tone="error">{error}</Notice>}
        </div>

        {result && !result.isPdf && <Notice tone="error">This is not a PDF file. Choose a file ending in .pdf.</Notice>}
        {result?.isPdf && result.encrypted && (
          <Notice><Lock className="mr-1 inline h-3.5 w-3.5" aria-hidden />This file declares encryption. Signature data is read as stored, but some details may be missing.</Notice>
        )}
        {result?.isPdf && result.signatures.length === 0 && <Notice>No digital signature found in this file.</Notice>}

        {result && result.signatures.length > 0 && (
          <>
            <Page>
              <Section title="Summary" actions={<CopyBtn value={report} label="Copy report" />}>
                <p className="text-sm font-medium">{lines[0]}</p>
                <ul className="flex flex-col gap-2">
                  {result.signatures.map((s) => {
                    const st = STATUS[s.status]
                    return (
                      <li key={s.revision} className="flex items-start gap-2 text-sm">
                        <st.Icon className={`mt-0.5 h-4 w-4 shrink-0 ${st.cls}`} aria-hidden />
                        <span><span className={`font-semibold ${st.cls}`}>{st.word}.</span> {s.headline}</span>
                      </li>
                    )
                  })}
                </ul>
                <p className="text-xs text-d-muted">Certificate trust and revocation are not checked.</p>
              </Section>
            </Page>
            <div className="flex flex-col gap-3">
              {result.signatures.map((s, i) => <SigCard key={`${file?.name}-${s.revision}`} s={s} open={i === 0 && result.signatures.length === 1} />)}
            </div>
          </>
        )}
      </Column>
    </Scroll>
  )
}
