'use client'

import { useState } from 'react'
import { Scroll, Column, Field, TextInput, Select, Btn, Section, Stat, Notice } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import {
  susScore, npsScore, csatPercent, cesAverage, wilsonInterval, timeStats, fittsID, hickRT, parseNumbers,
} from '@/lib/uiux/metrics'

const DEFAULTS = {
  sus: [4, 2, 4, 2, 4, 2, 4, 2, 4, 2],
  promoters: '5', passives: '3', detractors: '2',
  satisfied: '8', csatTotal: '10',
  ces: '5, 6, 2, 3',
  success: '8', attempts: '10',
  times: '42, 35, 58, 61, 39',
  distance: '300', width: '100',
  hickA: '0.2', hickB: '0.15', hickN: '7',
}

const num = (s: string) => (s.trim() === '' ? NaN : Number(s))
const fmt = (n: number | null | undefined, d = 1) => (n === null || n === undefined || !Number.isFinite(n) ? '-' : n.toFixed(d))

// ponytail: inputs live in page memory only, nothing is saved between visits. Add onOutput settings save when repeat use matters.
export default function UxMetrics() {
  const tx = useInlineText()
  const [sus, setSus] = useState<number[]>(DEFAULTS.sus)
  const [f, setF] = useState({
    promoters: DEFAULTS.promoters, passives: DEFAULTS.passives, detractors: DEFAULTS.detractors,
    satisfied: DEFAULTS.satisfied, csatTotal: DEFAULTS.csatTotal, ces: DEFAULTS.ces,
    success: DEFAULTS.success, attempts: DEFAULTS.attempts, times: DEFAULTS.times,
    distance: DEFAULTS.distance, width: DEFAULTS.width, hickA: DEFAULTS.hickA, hickB: DEFAULTS.hickB, hickN: DEFAULTS.hickN,
  })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value }))

  const susR = susScore(sus)
  const nps = npsScore(num(f.promoters), num(f.passives), num(f.detractors))
  const csat = csatPercent(num(f.satisfied), num(f.csatTotal))
  const ces = cesAverage(parseNumbers(f.ces))
  const wil = wilsonInterval(num(f.success), num(f.attempts))
  const times = timeStats(parseNumbers(f.times))
  const fitts = fittsID(num(f.distance), num(f.width))
  const hick = hickRT(num(f.hickA), num(f.hickB), num(f.hickN))

  const reset = () => {
    setSus(DEFAULTS.sus)
    setF({
      promoters: DEFAULTS.promoters, passives: DEFAULTS.passives, detractors: DEFAULTS.detractors,
      satisfied: DEFAULTS.satisfied, csatTotal: DEFAULTS.csatTotal, ces: DEFAULTS.ces,
      success: DEFAULTS.success, attempts: DEFAULTS.attempts, times: DEFAULTS.times,
      distance: DEFAULTS.distance, width: DEFAULTS.width, hickA: DEFAULTS.hickA, hickB: DEFAULTS.hickB, hickN: DEFAULTS.hickN,
    })
  }

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-xl font-semibold">{tx('UX Metrics Calculator', 'Kalkulator Metrik UX')}</h1>
          <p className="text-sm text-d-muted">
            {tx('Computes SUS, NPS, CSAT, CES, task success with a 95 percent interval, time on task, Fitts and Hick estimates.', 'Menghitung SUS, NPS, CSAT, CES, tingkat keberhasilan tugas dengan interval 95 persen, waktu tugas, serta estimasi Fitts dan Hick.')}
          </p>
          <p className="text-sm text-d-muted">
            {tx('It does not run the study or check sample size; enter the counts you collected.', 'Tidak menjalankan studi atau memeriksa ukuran sampel; masukkan jumlah yang sudah Anda kumpulkan.')}
          </p>
          <div><Btn size="sm" variant="quiet" onClick={reset}>{tx('Load example values', 'Muat nilai contoh')}</Btn></div>
        </header>

        <Section title={tx('System Usability Scale (SUS)', 'System Usability Scale (SUS)')}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {sus.map((a, i) => (
              <Field key={i} id={`sus-${i}`} label={`Q${i + 1}`} hint={i % 2 === 0 ? tx('odd: answer - 1', 'ganjil: jawaban - 1') : tx('even: 5 - answer', 'genap: 5 - jawaban')}>
                <Select id={`sus-${i}`} value={a} onChange={(e) => setSus((s) => s.map((v, n) => (n === i ? Number(e.target.value) : v)))}>
                  {[1, 2, 3, 4, 5].map((v) => <option key={v} value={v}>{v}</option>)}
                </Select>
              </Field>
            ))}
          </div>
          {susR ? (
            <div className="flex flex-col gap-2">
              <Stat label={tx('SUS score (0 to 100)', 'Skor SUS (0 sampai 100)')} value={fmt(susR.score)} />
              <ol className="list-decimal space-y-0.5 pl-5 font-mono text-xs text-d-muted">{susR.steps.map((s) => <li key={s}>{s}</li>)}</ol>
            </div>
          ) : <Notice tone="error">{tx('SUS needs ten answers from 1 to 5.', 'SUS butuh sepuluh jawaban dari 1 sampai 5.')}</Notice>}
        </Section>

        <Section title={tx('Satisfaction and effort', 'Kepuasan dan usaha')}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="nps-p" label={tx('NPS promoters (9-10)', 'Promoter NPS (9-10)')}><TextInput id="nps-p" type="number" min={0} value={f.promoters} onChange={set('promoters')} /></Field>
            <Field id="nps-s" label={tx('NPS passives (7-8)', 'Pasif NPS (7-8)')}><TextInput id="nps-s" type="number" min={0} value={f.passives} onChange={set('passives')} /></Field>
            <Field id="nps-d" label={tx('NPS detractors (0-6)', 'Detractor NPS (0-6)')}><TextInput id="nps-d" type="number" min={0} value={f.detractors} onChange={set('detractors')} /></Field>
            <Field id="csat-s" label={tx('CSAT satisfied (4-5)', 'CSAT puas (4-5)')}><TextInput id="csat-s" type="number" min={0} value={f.satisfied} onChange={set('satisfied')} /></Field>
            <Field id="csat-t" label={tx('CSAT total responses', 'Total respons CSAT')}><TextInput id="csat-t" type="number" min={0} value={f.csatTotal} onChange={set('csatTotal')} /></Field>
            <Field id="ces" label={tx('CES scores (comma separated)', 'Skor CES (dipisah koma)')} hint={tx('Your scale, e.g. 1 to 7.', 'Sesuai skala Anda, mis. 1 sampai 7.')}><TextInput id="ces" value={f.ces} onChange={set('ces')} /></Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="NPS" value={fmt(nps, 0)} note={nps === null ? tx('Enter at least one response.', 'Masukkan minimal satu respons.') : '(%promoters - %detractors)'} />
            <Stat label="CSAT" value={csat === null ? '-' : `${fmt(csat, 0)}%`} note="satisfied / total x 100" />
            <Stat label="CES" value={fmt(ces, 2)} note={tx('mean of scores', 'rata-rata skor')} />
          </div>
        </Section>

        <Section title={tx('Task success and time', 'Keberhasilan dan waktu tugas')}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="ts-ok" label={tx('Tasks completed', 'Tugas selesai')}><TextInput id="ts-ok" type="number" min={0} value={f.success} onChange={set('success')} /></Field>
            <Field id="ts-n" label={tx('Attempts', 'Percobaan')}><TextInput id="ts-n" type="number" min={1} value={f.attempts} onChange={set('attempts')} /></Field>
            <Field id="times" label={tx('Time on task, seconds (comma separated)', 'Waktu tugas, detik (dipisah koma)')} className="sm:col-span-2"><TextInput id="times" value={f.times} onChange={set('times')} /></Field>
          </div>
          {wil ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label={tx('Success rate', 'Tingkat keberhasilan')} value={`${fmt(wil.p * 100, 0)}%`} />
              <Stat label={tx('95% interval (Wilson)', 'Interval 95% (Wilson)')} value={`${fmt(wil.low * 100, 1)}% - ${fmt(wil.high * 100, 1)}%`} />
              <Stat label={tx('Mean / median time', 'Rata-rata / median waktu')} value={times ? `${fmt(times.mean)} / ${fmt(times.median)} s` : '-'} />
            </div>
          ) : <Notice tone="error">{tx('Attempts must be at least 1 and tasks completed cannot exceed attempts.', 'Percobaan minimal 1 dan tugas selesai tidak boleh melebihi percobaan.')}</Notice>}
        </Section>

        <Section title={tx('Fitts and Hick estimates', 'Estimasi Fitts dan Hick')}>
          <p className="text-xs text-d-muted">{tx('Illustrative defaults for a and b, not calibrated values. Measure your own.', 'Nilai a dan b contoh saja, bukan hasil kalibrasi. Ukur sendiri.')}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field id="fi-d" label={tx('Distance D (px)', 'Jarak D (px)')}><TextInput id="fi-d" type="number" min={0} value={f.distance} onChange={set('distance')} /></Field>
            <Field id="fi-w" label={tx('Target width W (px)', 'Lebar target W (px)')}><TextInput id="fi-w" type="number" min={1} value={f.width} onChange={set('width')} /></Field>
            <Stat label={tx('Index of difficulty', 'Indeks kesulitan')} value={`${fmt(fitts, 2)} bits`} note="ID = log2(D / W + 1)" />
            <Field id="hk-a" label={tx('Hick a (s, illustrative)', 'Hick a (s, contoh)')}><TextInput id="hk-a" type="number" step="any" value={f.hickA} onChange={set('hickA')} /></Field>
            <Field id="hk-b" label={tx('Hick b (s, illustrative)', 'Hick b (s, contoh)')}><TextInput id="hk-b" type="number" step="any" value={f.hickB} onChange={set('hickB')} /></Field>
            <Field id="hk-n" label={tx('Choices n', 'Jumlah pilihan n')}><TextInput id="hk-n" type="number" min={0} value={f.hickN} onChange={set('hickN')} /></Field>
          </div>
          <Stat label={tx('Reaction time estimate', 'Estimasi waktu reaksi')} value={hick === null ? '-' : `${fmt(hick, 3)} s`} note="RT = a + b x log2(n + 1)" />
        </Section>
      </Column>
    </Scroll>
  )
}
