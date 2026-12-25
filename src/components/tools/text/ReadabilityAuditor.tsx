'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextArea, Seg, Section, Stat, Notice, Chip, Btn, CopyBtn } from '@/components/domain/kit'
import { analyze, detectLang, LONG_SENTENCE, type Lang } from '@/lib/text/readability'

type Mode = 'auto' | Lang

const EXAMPLES = {
  plain: { en: 'Plain English', id: 'Bahasa Inggris sederhana', text: 'We built a small tool. It counts your words. It also tells you if a sentence is too long. Paste your draft and see the result. Nothing leaves your device.' },
  dense: { en: 'Dense English', id: 'Bahasa Inggris padat', text: 'It is really very important that the implementation of the aforementioned organisational restructuring is undertaken in order to facilitate the comprehensive optimisation of cross-departmental communication, and the report was written quickly and was reviewed carefully by the committee. We believe that we should proceed. We think that it works. We know that it helps.' },
  idFormal: { en: 'Indonesian, formal', id: 'Bahasa Indonesia formal', text: 'Dengan hormat, kami sampaikan bahwa rapat koordinasi akan dilaksanakan pada hari Senin. Seluruh peserta diharapkan hadir tepat waktu. Laporan kegiatan telah disusun oleh tim dan akan dibahas dalam rangka evaluasi program tahun ini.' },
  idCasual: { en: 'Indonesian, casual', id: 'Bahasa Indonesia santai', text: 'Gue nggak tau sih kamu udah baca belum. Tapi serius deh, produknya bagus banget! Kamu pasti suka, dong. Cobain aja dulu!' },
} as const

const fmtTime = (min: number) => {
  const s = Math.round(min * 60)
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`
}

export default function ReadabilityAuditor({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [text, setText] = useState<string>(EXAMPLES.plain.text)
  const [mode, setMode] = useState<Mode>(initialState?.mode === 'en' || initialState?.mode === 'id' ? initialState.mode : 'auto')

  const det = useMemo(() => detectLang(text), [text])
  const lang: Lang = mode === 'auto' ? det.lang : mode
  const r = useMemo(() => analyze(text, lang), [text, lang])
  const suggestion = det.lang !== lang && r.words >= 8 ? det.lang : null

  useEffect(() => {
    if (r.words > 0) onOutput({ mode }, { words: r.words, score: Math.round(r.score), lang })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, r.words, r.score, lang])

  const toneText = { formal: tx('Formal', 'Formal'), neutral: tx('Neutral', 'Netral'), casual: tx('Casual', 'Santai') }[r.tone.label]
  const report = [
    `Readability (${lang === 'en' ? 'English' : 'Indonesian'})`,
    `Words ${r.words}, sentences ${r.sentences}, avg sentence ${r.asl.toFixed(1)} words`,
    `Score ${r.score.toFixed(1)} (${r.band})${r.grade !== null ? `, grade ${r.grade.toFixed(1)}, fog ${r.fog?.toFixed(1)}` : ''}`,
    `Tone ${r.tone.label}`,
    `Long sentences ${r.longSentences.length}, passive hints ${r.passive.length}, fillers ${r.fillers.reduce((a, b) => a + b.count, 0)}`,
  ].join('\n')

  return (
    <Scroll>
      <Column width="xl">
        <header>
          <h1 className="font-serif text-3xl font-semibold">{tx('Readability & Tone Auditor', 'Audit Keterbacaan & Nada')}</h1>
          <p className="mt-1 text-sm text-d-muted">
            {tx('Scores how easy a text is to read and flags long sentences, passive voice hints, filler words and tone. It does not check grammar, spelling or facts.',
              'Menilai seberapa mudah teks dibaca dan menandai kalimat panjang, petunjuk kalimat pasif, kata pengisi, dan nada. Tidak memeriksa tata bahasa, ejaan, atau fakta.')}
          </p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-8 flex flex-col gap-6">
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label={tx('Try an example', 'Coba contoh')}>
              <span className="text-xs text-d-muted">{tx('Try an example', 'Coba contoh')}</span>
              {Object.values(EXAMPLES).map((e) => (
                <Chip key={e.en} on={text === e.text} onClick={() => setText(e.text)}>{tx(e.en, e.id)}</Chip>
              ))}
            </div>
            <Field id="ra-text" label={tx('Text', 'Teks')}>
              <TextArea id="ra-text" value={text} onChange={(e) => setText(e.target.value)} className="min-h-[16rem]" spellCheck={false} />
            </Field>
            <div className="flex flex-wrap items-center gap-3">
              <Seg
                label={tx('Language', 'Bahasa')}
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'auto', label: tx(`Auto (${det.lang === 'en' ? 'English' : 'Indonesian'})`, `Otomatis (${det.lang === 'en' ? 'Inggris' : 'Indonesia'})`) },
                  { value: 'en', label: 'English' },
                  { value: 'id', label: 'Indonesia' },
                ]}
              />
              <Btn size="sm" variant="quiet" onClick={() => setText('')} disabled={!text}>{tx('Clear', 'Kosongkan')}</Btn>
            </div>
            {suggestion && (
              <Notice tone="info">
                {tx(`The text looks ${suggestion === 'en' ? 'English' : 'Indonesian'} (stopword hit rate). `, `Teks tampak berbahasa ${suggestion === 'en' ? 'Inggris' : 'Indonesia'} (berdasarkan kata umum). `)}
                <button type="button" className="underline" onClick={() => setMode(suggestion)}>{tx('Switch', 'Ganti')}</button>
              </Notice>
            )}
            {lang === 'id' && (
              <Notice tone="info">
                {tx('Indonesian score is an approximation: the Flesch formula with syllables per word divided by 1.7. It is not a published Indonesian standard. Use it to compare drafts, not as an absolute grade.',
                  'Skor Bahasa Indonesia hanya perkiraan: rumus Flesch dengan suku kata per kata dibagi 1,7. Bukan standar baku Bahasa Indonesia. Pakai untuk membandingkan draf, bukan nilai mutlak.')}
              </Notice>
            )}
          </div>

          <div className="flex flex-col gap-6" aria-live="polite">
            {r.words === 0 ? (
              <Notice tone="info">{tx('Paste or type text to see the audit.', 'Tempel atau ketik teks untuk melihat hasil audit.')}</Notice>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
                  <Stat label={lang === 'en' ? tx('Flesch Reading Ease', 'Flesch Reading Ease') : tx('Flesch-style score (approx.)', 'Skor ala Flesch (perkiraan)')} value={Math.max(0, Math.min(100, r.score)).toFixed(0)} note={r.band} tone="serif" />
                  {r.grade !== null && <Stat label={tx('Flesch-Kincaid grade', 'Tingkat Flesch-Kincaid')} value={r.grade.toFixed(1)} tone="serif" />}
                  {r.fog !== null && <Stat label="Gunning Fog" value={r.fog.toFixed(1)} tone="serif" />}
                  <Stat label={tx('Words', 'Kata')} value={r.words} tone="serif" />
                  <Stat label={tx('Sentences', 'Kalimat')} value={r.sentences} tone="serif" />
                  <Stat label={tx('Avg words/sentence', 'Rata-rata kata/kalimat')} value={r.asl.toFixed(1)} tone="serif" />
                  <Stat label={tx('Syllables/word', 'Suku kata/kata')} value={r.asw.toFixed(2)} tone="serif" />
                  <Stat label={tx('Reading time', 'Waktu baca')} value={fmtTime(r.readMinutes)} tone="serif" note={tx('200 words/min', '200 kata/menit')} />
                  <Stat label={tx('Speaking time', 'Waktu bicara')} value={fmtTime(r.speakMinutes)} tone="serif" note={tx('130 words/min', '130 kata/menit')} />
                </div>
                <p className="text-xs text-d-muted">
                  {tx('Syllable counts are heuristic. Score is shown 0 to 100; the raw value is ', 'Hitungan suku kata bersifat perkiraan. Skor ditampilkan 0 sampai 100; nilai mentah ')}{r.score.toFixed(1)}.
                </p>

                <Section title={tx('Tone', 'Nada')} actions={<CopyBtn value={report} label={tx('Copy summary', 'Salin ringkasan')} />}>
                  <p className="text-sm">
                    <strong>{toneText}</strong>
                    {' - '}
                    {tx(`${r.tone.contractions} contractions, ${r.tone.informal} informal words, ${r.tone.exclamations} exclamation marks, ${r.tone.secondPerson} second-person words.`,
                      `${r.tone.contractions} singkatan, ${r.tone.informal} kata tidak baku, ${r.tone.exclamations} tanda seru, ${r.tone.secondPerson} kata ganti orang kedua.`)}
                  </p>
                  <div className="h-2 overflow-hidden rounded-full bg-d-border" role="img" aria-label={tx('Casualness meter', 'Pengukur keakraban')}>
                    <div className="h-full rounded-full bg-d-accent" style={{ width: `${Math.min(100, (r.tone.score / 12) * 100)}%` }} />
                  </div>
                  <p className="text-xs text-d-muted">{tx('Rough marker count per 100 words, not a classifier.', 'Hitungan penanda kasar per 100 kata, bukan pengklasifikasi.')}</p>
                </Section>

                <Section title={tx(`Long sentences (over ${LONG_SENTENCE[lang]} words)`, `Kalimat panjang (lebih dari ${LONG_SENTENCE[lang]} kata)`)}>
                  {r.longSentences.length === 0 ? <p className="text-sm text-d-muted">{tx('None found.', 'Tidak ada.')}</p> : (
                    <ul className="flex flex-col gap-2">
                      {r.longSentences.map((s, i) => (
                        <li key={i} className="rounded-d border border-d-border bg-d-raised p-2 text-sm">
                          <mark className="bg-amber-300/40 text-d-ink">{s.text}</mark>
                          <span className="ml-2 text-xs text-d-muted">{s.words} {tx('words', 'kata')}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Section>

                <Section title={lang === 'en' ? tx('Passive voice hints', 'Petunjuk kalimat pasif') : tx('Passive hints (di- verbs)', 'Petunjuk pasif (kata di-)')}>
                  {r.passive.length === 0 ? <p className="text-sm text-d-muted">{tx('None found.', 'Tidak ada.')}</p> : (
                    <p className="flex flex-wrap gap-1.5">{r.passive.map((p, i) => <code key={i} className="rounded-d border border-d-border bg-d-raised px-1.5 py-0.5 text-xs">{p}</code>)}</p>
                  )}
                  <p className="text-xs text-d-muted">{tx('Hints only: some matches are not passive.', 'Hanya petunjuk: sebagian hasil bukan kalimat pasif.')}</p>
                </Section>

                {lang === 'en' && (
                  <Section title={tx('Adverbs (-ly)', 'Kata keterangan (-ly)')}>
                    {r.adverbs.length === 0 ? <p className="text-sm text-d-muted">{tx('None found.', 'Tidak ada.')}</p> : (
                      <p className="flex flex-wrap gap-1.5">{r.adverbs.map((a) => <code key={a.word} className="rounded-d border border-d-border bg-d-raised px-1.5 py-0.5 text-xs">{a.word} x{a.count}</code>)}</p>
                    )}
                  </Section>
                )}

                <Section title={tx('Filler words', 'Kata pengisi')}>
                  {r.fillers.length === 0 ? <p className="text-sm text-d-muted">{tx('None found.', 'Tidak ada.')}</p> : (
                    <p className="flex flex-wrap gap-1.5">{r.fillers.map((a) => <code key={a.phrase} className="rounded-d border border-d-border bg-d-raised px-1.5 py-0.5 text-xs">{a.phrase} x{a.count}</code>)}</p>
                  )}
                </Section>

                <Section title={tx('Repeated sentence starts', 'Awal kalimat berulang')}>
                  {r.repeatedStarts.length === 0 ? <p className="text-sm text-d-muted">{tx('None found.', 'Tidak ada.')}</p> : (
                    <ul className="text-sm">
                      {r.repeatedStarts.map((s, i) => <li key={i}>{tx(`"${s.word}" starts ${s.run} sentences in a row`, `"${s.word}" memulai ${s.run} kalimat berturut-turut`)}</li>)}
                    </ul>
                  )}
                </Section>
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
