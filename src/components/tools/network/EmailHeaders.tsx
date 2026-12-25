'use client'

/**
 * Email header analyzer (network category, DNS and email).
 * Paste raw headers or open an .eml file. Shows the Received hop trace with delays,
 * SPF/DKIM/DMARC results, and From vs Return-Path. Only headers are read.
 * Nothing is sent to any server and nothing is stored. Attachments are not opened.
 */

import { useState } from 'react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextArea, Btn, Section, Notice, Row, Stat } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { parseEml } from '@/lib/documents/eml'
import type { EmlHeader } from '@/lib/documents/eml'
import { parseRawHeaders, analyzeHeaders } from '@/lib/network/emailheaders'
import type { Msg } from '@/lib/network/emailheaders'

const MAX_BYTES = 50 * 1024 * 1024

// Sample: a two-hop message from a shop, SPF/DKIM/DMARC all pass, From and Return-Path differ.
const SAMPLE = `From: Toko Kopi <news@shop.example.com>
To: pelanggan@example.org
Subject: Promo akhir tahun
Return-Path: <bounce@mailer.example.net>
Received: from mx2.example.net ([198.51.100.20]) by mx.recipient.test with ESMTPS id x1; Tue, 1 Oct 2024 10:00:05 +0000
Received: from mail.shop.example.com (mail.shop.example.com [203.0.113.5]) by mx2.example.net with ESMTP id y1; Tue, 1 Oct 2024 10:00:02 +0000
Authentication-Results: mx.recipient.test; spf=pass smtp.mailfrom=bounce@mailer.example.net; dkim=pass header.d=shop.example.com; dmarc=pass header.from=shop.example.com
DKIM-Signature: v=1; a=rsa-sha256; d=shop.example.com; s=sel1; h=from:subject; bh=abc; b=def`

const TONE = { ok: 'ok', info: 'info', warn: 'info', fail: 'error' } as const

export default function EmailHeaders() {
  const tx = useInlineText()
  const t = (m: Msg) => tx(m.en, m.id)
  const [text, setText] = useState(SAMPLE)
  const [fromFile, setFromFile] = useState<{ name: string; headers: EmlHeader[] } | null>(null)
  const [error, setError] = useState('')

  const headers = fromFile ? fromFile.headers : parseRawHeaders(text)
  const a = analyzeHeaders(headers)

  const load = async (files: File[]) => {
    const f = files[0]
    setError('')
    if (f.size > MAX_BYTES) {
      setError(tx('This file is over 50 MB. Export the headers from your mail app instead.', 'File ini lebih dari 50 MB. Ekspor header dari aplikasi surel Anda.'))
      return
    }
    try {
      setFromFile({ name: f.name, headers: parseEml(new Uint8Array(await f.arrayBuffer())).headers })
    } catch {
      setError(tx('The file could not be read.', 'File tidak dapat dibaca.'))
    }
  }

  const utc = (ms: number | null) => (ms === null ? '-' : `${new Date(ms).toISOString().replace('T', ' ').slice(0, 19)} UTC`)

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-2">
          <p className="text-sm">
            {tx(
              'Reads raw email headers: the path each server handled the message through, SPF, DKIM and DMARC results, and whether From and Return-Path match.',
              'Membaca header surel mentah: jalur yang dilalui surel di tiap server, hasil SPF, DKIM, dan DMARC, serta apakah From dan Return-Path cocok.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx(
              'Never contacts any server. Only headers are read; attachments are not opened. The text stays in this page and is not saved.',
              'Tidak pernah menghubungi server mana pun. Hanya header yang dibaca; lampiran tidak dibuka. Teks tetap di halaman ini dan tidak disimpan.',
            )}
          </p>
        </header>

        <Section title={tx('Input', 'Masukan')}>
          <FilePicker
            accept=".eml,message/rfc822"
            label={tx('Open an .eml file', 'Buka file .eml')}
            hint={tx('Reads the headers only. Stays on your device.', 'Hanya membaca header. Tetap di perangkat Anda.')}
            onFiles={load}
          />
          {fromFile && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-d-muted">{tx('Showing headers from', 'Menampilkan header dari')} {fromFile.name}</span>
              <Btn size="sm" variant="quiet" onClick={() => setFromFile(null)}>{tx('Use pasted text', 'Pakai teks tempel')}</Btn>
            </div>
          )}
          {error && <Notice tone="error">{error}</Notice>}
          <Field id="eh-paste" label={tx('Or paste raw headers', 'Atau tempel header mentah')} hint={tx('From the mail app: show original, or view source.', 'Dari aplikasi surel: show original atau view source.')}>
            <TextArea
              id="eh-paste"
              mono
              rows={8}
              value={text}
              spellCheck={false}
              disabled={!!fromFile}
              onChange={(e) => { setFromFile(null); setText(e.target.value) }}
            />
          </Field>
        </Section>

        <Section title={tx('Summary', 'Ringkasan')}>
          <div className="flex flex-wrap gap-6">
            <Stat label={tx('Servers in the path', 'Server di jalur')} value={a.hops.length} tone="mono" />
            <Stat label={tx('First to last hop', 'Hop pertama ke terakhir')} value={a.transitSec === null ? '-' : `${a.transitSec} s`} tone="mono" />
          </div>
          <div className="flex flex-col gap-2">
            {a.findings.map((f, i) => (
              <Notice key={i} tone={TONE[f.level]}>{t(f.msg)}</Notice>
            ))}
          </div>
        </Section>

        <Section title={tx('Received hops (oldest first)', 'Hop Received (paling lama dulu)')}>
          {a.hops.length === 0 ? (
            <p className="text-sm text-d-muted">{tx('No Received headers.', 'Tidak ada header Received.')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[32rem] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-d-border text-xs text-d-muted">
                    <th scope="col" className="py-2 pr-3 font-medium">#</th>
                    <th scope="col" className="py-2 pr-3 font-medium">{tx('Time', 'Waktu')}</th>
                    <th scope="col" className="py-2 pr-3 font-medium">{tx('From host', 'Host asal')}</th>
                    <th scope="col" className="py-2 pr-3 font-medium">{tx('By host', 'Host tujuan')}</th>
                    <th scope="col" className="py-2 pr-3 font-medium">IP</th>
                    <th scope="col" className="py-2 font-medium">{tx('Delay', 'Jeda')}</th>
                  </tr>
                </thead>
                <tbody>
                  {a.hops.map((h, i) => (
                    <tr key={i} className="border-b border-d-border/70 align-top">
                      <td className="py-2 pr-3 tabular-nums">{i + 1}</td>
                      <td className="py-2 pr-3 font-mono text-xs">{utc(h.time)}</td>
                      <td className="break-all py-2 pr-3 font-mono text-xs">{h.from || '-'}</td>
                      <td className="break-all py-2 pr-3 font-mono text-xs">{h.by || '-'}</td>
                      <td className="break-all py-2 pr-3 font-mono text-xs">{h.ips.join(', ') || '-'}</td>
                      <td className="py-2 tabular-nums">{h.delaySec === null ? '-' : `${h.delaySec} s`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        <Section title={tx('Identity', 'Identitas')}>
          <dl className="flex flex-col">
            <Row label="From" value={a.fromDomain} mono />
            <Row label="Return-Path" value={a.returnPathDomain} mono />
            <Row label="DKIM d=" value={a.dkimDomains.join(', ')} mono />
          </dl>
        </Section>
      </Column>
    </Scroll>
  )
}
