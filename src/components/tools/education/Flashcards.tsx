'use client'

import { useCallback, useEffect, useState } from 'react'
import { openDB } from 'idb'
import { Download, Plus, Trash2, Pencil } from 'lucide-react'
import type { ToolProps } from '@/types'
import { cn } from '@/lib/utils'
import { Scroll, Column, Field, TextInput, TextArea, Select, Seg, Btn, IconBtn, Chip, Notice, Stat, Switch, Empty } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBlob } from '@/lib/image/util'
import * as F from '@/lib/education/flashcards'

// ---------- storage (IndexedDB; decks can be large) ----------
const dbp = () => openDB('gawe-flashcards', 1, { upgrade(db) { db.createObjectStore('decks', { keyPath: 'id' }) } })
async function loadAll(): Promise<F.Deck[]> { return (await (await dbp()).getAll('decks')) as F.Deck[] }
async function saveDeck(d: F.Deck) { await (await dbp()).put('decks', d) }
async function removeDeck(id: string) { await (await dbp()).delete('decks', id) }

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
function mkDeck(name: string, pairs: { front: string; back: string; tag?: string }[] = []): F.Deck {
  return { id: uid(), name, cards: pairs.map((p) => F.newCard(p.front, p.back, p.tag ?? '')), newDay: 0, newCount: 0, studied: [] }
}
function sampleDeck(key: string): F.Deck {
  const s = F.SAMPLE_DECKS[key]
  return mkDeck(s.name, s.cards.map(([front, back]) => ({ front, back })))
}

type Mode = 'study' | 'quiz' | 'cards' | 'stats'
interface Session { ids: string[]; i: number; flipped: boolean; cram: boolean; relearn: string[]; counts: Record<F.Grade, number> }
interface Quiz { ids: string[]; i: number; answered: null | { ok: boolean; close: boolean; given: string }; score: number; kind: 'choice' | 'type'; typed: string }

function Rich({ text }: { text: string }) {
  return <>{F.parseInline(text).map((s, i) => <span key={i} className={cn(s.bold && 'font-bold', s.italic && 'italic')}>{s.text}</span>)}</>
}

const GRADES: { g: F.Grade; label: string; key: string }[] = [
  { g: 'again', label: 'Again', key: '1' }, { g: 'hard', label: 'Hard', key: '2' }, { g: 'good', label: 'Good', key: '3' }, { g: 'easy', label: 'Easy', key: '4' },
]
const dayLabel = (d: number) => (d === 1 ? '1 day' : `${d} days`)
const empty = (): Record<F.Grade, number> => ({ again: 0, hard: 0, good: 0, easy: 0 })

export default function Flashcards({ onOutput, initialState }: ToolProps) {
  const [decks, setDecks] = useState<F.Deck[] | null>(null)
  const [storageErr, setStorageErr] = useState(false)
  const [deckId, setDeckId] = useState<string>(typeof initialState?.deckId === 'string' ? initialState.deckId : '')
  const [mode, setMode] = useState<Mode>('study')
  const [today] = useState(() => F.dayNumber())
  const [newPerDay, setNewPerDay] = useState('10')
  const [reverse, setReverse] = useState(false)
  const [doShuffle, setDoShuffle] = useState(true)
  const [seed, setSeed] = useState('1')
  const [sess, setSess] = useState<Session | null>(null)
  const [quiz, setQuiz] = useState<Quiz | null>(null)
  const [note, setNote] = useState<{ tone: 'ok' | 'error' | 'info'; text: string } | null>(null)

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        let all = await loadAll()
        if (all.length === 0) { const d = sampleDeck('chemistry'); await saveDeck(d); all = [d] }
        if (alive) setDecks(all)
      } catch {
        if (alive) { setStorageErr(true); setDecks([sampleDeck('chemistry')]) }
      }
    })()
    return () => { alive = false }
  }, [])

  const deck = decks?.find((d) => d.id === deckId) ?? decks?.[0] ?? null

  useEffect(() => {
    if (!deck) return
    const t = setTimeout(() => onOutput({ deckId: deck.id }, { cards: deck.cards.length }), 800)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck?.id])

  const commit = useCallback((d: F.Deck) => {
    setDecks((prev) => (prev ? prev.map((x) => (x.id === d.id ? d : x)) : prev))
    saveDeck(d).catch(() => setStorageErr(true))
  }, [])
  const addDeck = (d: F.Deck) => {
    setDecks((prev) => [...(prev ?? []), d])
    setDeckId(d.id)
    setSess(null); setQuiz(null)
    saveDeck(d).catch(() => setStorageErr(true))
  }

  const seedN = Math.floor(Number(seed)) || 1
  const limit = Math.max(0, Math.floor(Number(newPerDay)) || 0)
  const due = deck ? F.dueCards(deck, today, limit) : { reviews: [], news: [], newLeft: 0 }

  const startStudy = (cram: boolean) => {
    if (!deck) return
    let ids = cram ? deck.cards.map((c) => c.id) : [...due.reviews, ...due.news].map((c) => c.id)
    if (doShuffle) ids = F.shuffle(ids, F.mulberry32(seedN))
    setSess(ids.length ? { ids, i: 0, flipped: false, cram, relearn: [], counts: empty() } : null)
    if (!ids.length) setNote({ tone: 'info', text: 'Nothing is due. Use Cram all to practise anyway, or raise the new cards per day.' })
    else setNote(null)
  }

  const grade = useCallback((g: F.Grade) => {
    if (!sess || !deck) return
    const id = sess.ids[sess.i]
    const card = deck.cards.find((c) => c.id === id)
    if (!card) return
    const re = sess.relearn.includes(id)
    const counts = { ...sess.counts }
    let ids = sess.ids
    let relearn = sess.relearn
    if (!re) {
      counts[g]++
      if (!sess.cram) {
        const upd = F.sm2(card, g, today)
        let nd: F.Deck = { ...deck, cards: deck.cards.map((c) => (c.id === id ? upd : c)), studied: deck.studied.includes(today) ? deck.studied : [...deck.studied, today].slice(-400) }
        if (!card.seen) nd = { ...nd, newDay: today, newCount: (deck.newDay === today ? deck.newCount : 0) + 1 }
        commit(nd)
      }
    }
    if (g === 'again') { ids = [...ids, id]; if (!re) relearn = [...relearn, id] }
    setSess({ ...sess, ids, i: sess.i + 1, flipped: false, relearn, counts })
  }, [sess, deck, today, commit])

  // keyboard: Space/Enter flip, 1-4 grade
  useEffect(() => {
    if (mode !== 'study' || !sess || sess.i >= sess.ids.length) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.tagName === 'BUTTON')) return
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setSess((s) => (s ? { ...s, flipped: !s.flipped } : s)) }
      else if (sess.flipped && '1234'.includes(e.key) && e.key.length === 1) grade(GRADES[Number(e.key) - 1].g)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mode, sess, grade])

  if (!decks || !deck) return <Scroll><Column width="lg"><Empty title="Loading your decks">Reading from browser storage.</Empty></Column></Scroll>

  return (
    <Scroll>
      <Column width="xl">
        <div className="max-w-3xl">
          <p className="text-sm">Make flashcard decks and study them with spaced repetition (SM-2), so cards you find hard come back sooner.</p>
          <p className="text-xs text-d-muted">Decks live only in this browser (IndexedDB). Clearing site data deletes them, so export a JSON backup. Not synced between devices. No images or audio.</p>
        </div>
        {storageErr && <Notice tone="error">Browser storage is unavailable, so changes are kept in memory only. Export a JSON backup before leaving.</Notice>}
        {note && <Notice tone={note.tone}>{note.text}</Notice>}

        <div className="grid gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <DeckPanel
            decks={decks} deck={deck} setDeckId={(id) => { setDeckId(id); setSess(null); setQuiz(null) }}
            addDeck={addDeck} commit={commit} setNote={setNote}
            onDelete={() => {
              const rest = decks.filter((d) => d.id !== deck.id)
              removeDeck(deck.id).catch(() => setStorageErr(true))
              if (rest.length === 0) { const n = sampleDeck('chemistry'); saveDeck(n).catch(() => {}); setDecks([n]); setDeckId(n.id) }
              else { setDecks(rest); setDeckId(rest[0].id) }
              setSess(null); setQuiz(null)
            }}
            allDecks={decks}
            replaceAll={(ds) => { ds.forEach((d) => saveDeck(d).catch(() => setStorageErr(true))); setDecks((prev) => { const m = new Map((prev ?? []).map((d) => [d.id, d])); ds.forEach((d) => m.set(d.id, d)); return [...m.values()] }); setDeckId(ds[0].id) }}
          />

          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <Seg label="Mode" value={mode} onChange={(m) => { setMode(m); setSess(null); setQuiz(null) }} options={[{ value: 'study', label: 'Study' }, { value: 'quiz', label: 'Quiz' }, { value: 'cards', label: 'Cards' }, { value: 'stats', label: 'Stats' }]} />
              <p className="text-sm text-d-muted">{deck.cards.length} cards, {due.reviews.length} due, {due.news.length} new today</p>
            </div>

            {(mode === 'study' || mode === 'quiz') && (
              <div className="flex flex-wrap items-end gap-4 rounded-d border border-d-border bg-d-surface p-3">
                <Field id="fc-new" label="New cards per day" className="w-36"><TextInput id="fc-new" inputMode="numeric" value={newPerDay} onChange={(e) => setNewPerDay(e.target.value)} /></Field>
                <Field id="fc-seed" label="Shuffle seed" className="w-28"><TextInput id="fc-seed" inputMode="numeric" value={seed} onChange={(e) => setSeed(e.target.value)} /></Field>
                <Switch checked={doShuffle} onChange={setDoShuffle} label="Shuffle" />
                <Switch checked={reverse} onChange={setReverse} label="Back first" />
              </div>
            )}

            {mode === 'study' && <StudyPane deck={deck} sess={sess} due={due} reverse={reverse} start={startStudy} grade={grade} flip={() => setSess((s) => (s ? { ...s, flipped: !s.flipped } : s))} stop={() => setSess(null)} />}
            {mode === 'quiz' && <QuizPane deck={deck} quiz={quiz} setQuiz={setQuiz} reverse={reverse} shuffle={doShuffle} seed={seedN} />}
            {mode === 'cards' && <CardsPane deck={deck} commit={commit} setNote={setNote} />}
            {mode === 'stats' && <StatsPane deck={deck} today={today} due={due.reviews.length} />}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}

// ---------- deck panel ----------
function DeckPanel({ decks, deck, setDeckId, addDeck, commit, onDelete, setNote, allDecks, replaceAll }: {
  decks: F.Deck[]; deck: F.Deck; setDeckId: (id: string) => void; addDeck: (d: F.Deck) => void; commit: (d: F.Deck) => void
  onDelete: () => void; setNote: (n: { tone: 'ok' | 'error' | 'info'; text: string } | null) => void; allDecks: F.Deck[]; replaceAll: (d: F.Deck[]) => void
}) {
  const [name, setName] = useState('')
  const [rename, setRename] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  return (
    <div className="flex flex-col gap-4 self-start rounded-d border border-d-border bg-d-surface p-4">
      <Field id="fc-deck" label="Deck">
        <Select id="fc-deck" value={deck.id} onChange={(e) => { setDeckId(e.target.value); setConfirm(false) }}>
          {decks.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.cards.length})</option>)}
        </Select>
      </Field>
      {rename === null ? (
        <div className="flex flex-wrap gap-2">
          <Btn size="sm" onClick={() => setRename(deck.name)}><Pencil className="h-3.5 w-3.5" aria-hidden />Rename</Btn>
          {confirm
            ? <><Btn size="sm" variant="danger" onClick={() => { onDelete(); setConfirm(false) }}>Yes, delete deck</Btn><Btn size="sm" variant="quiet" onClick={() => setConfirm(false)}>Keep</Btn></>
            : <Btn size="sm" variant="danger" onClick={() => setConfirm(true)}><Trash2 className="h-3.5 w-3.5" aria-hidden />Delete</Btn>}
        </div>
      ) : (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (rename.trim()) commit({ ...deck, name: rename.trim() }); setRename(null) }}>
          <TextInput aria-label="New deck name" value={rename} onChange={(e) => setRename(e.target.value)} autoFocus />
          <Btn type="submit" size="sm" variant="primary">Save</Btn>
        </form>
      )}
      <form className="flex flex-col gap-1.5" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { addDeck(mkDeck(name.trim())); setName('') } }}>
        <label htmlFor="fc-newdeck" className="text-sm font-medium">New deck</label>
        <div className="flex gap-2"><TextInput id="fc-newdeck" placeholder="Deck name" value={name} onChange={(e) => setName(e.target.value)} /><Btn type="submit" size="sm"><Plus className="h-3.5 w-3.5" aria-hidden />Add</Btn></div>
      </form>
      <div>
        <p className="mb-1.5 text-sm font-medium">Sample decks</p>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(F.SAMPLE_DECKS).map(([k, v]) => <Chip key={k} on={false} onClick={() => addDeck(sampleDeck(k))}>{v.name}</Chip>)}
        </div>
      </div>
      <div className="flex flex-col gap-2 border-t border-d-border pt-3">
        <p className="text-sm font-medium">Backup and export</p>
        <div className="flex flex-wrap gap-2">
          <Btn size="sm" onClick={() => downloadBlob(new Blob([F.exportCsv(deck.cards)], { type: 'text/csv' }), `flashcards-${deck.name.replace(/\W+/g, '-').toLowerCase()}.csv`)}><Download className="h-3.5 w-3.5" aria-hidden />Deck CSV</Btn>
          <Btn size="sm" onClick={() => downloadBlob(new Blob([F.exportJson(allDecks)], { type: 'application/json' }), 'flashcards-backup.json')}><Download className="h-3.5 w-3.5" aria-hidden />All decks JSON</Btn>
        </div>
        <FilePicker accept=".json,application/json" label="Restore JSON backup" hint="Adds or replaces decks with the same id" onFiles={async (fs) => {
          const d = F.importJson(await fs[0].text())
          if (!d || d.length === 0) setNote({ tone: 'error', text: 'That file is not a flashcards JSON backup.' })
          else { replaceAll(d); setNote({ tone: 'ok', text: `Restored ${d.length} deck(s).` }) }
        }} />
      </div>
    </div>
  )
}

// ---------- study ----------
function StudyPane({ deck, sess, due, reverse, start, grade, flip, stop }: {
  deck: F.Deck; sess: Session | null; due: F.DueInfo; reverse: boolean
  start: (cram: boolean) => void; grade: (g: F.Grade) => void; flip: () => void; stop: () => void
}) {
  if (!sess) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-d border border-d-border bg-d-surface p-5">
        <div className="grid grid-cols-3 gap-6">
          <Stat label="Due reviews" value={due.reviews.length} />
          <Stat label="New today" value={due.news.length} note={`${due.newLeft} left in the daily limit`} />
          <Stat label="Total cards" value={deck.cards.length} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn variant="primary" size="lg" disabled={deck.cards.length === 0} onClick={() => start(false)}>Start studying</Btn>
          <Btn size="lg" disabled={deck.cards.length === 0} onClick={() => start(true)}>Cram all (ignore schedule)</Btn>
        </div>
        <p className="text-xs text-d-muted">Shortcuts while studying: Space flips the card, 1 Again, 2 Hard, 3 Good, 4 Easy. Cram does not change your schedule.</p>
      </div>
    )
  }
  if (sess.i >= sess.ids.length) {
    const n = sess.counts.again + sess.counts.hard + sess.counts.good + sess.counts.easy
    const ok = sess.counts.hard + sess.counts.good + sess.counts.easy
    return (
      <div className="flex flex-col items-start gap-3 rounded-d border border-d-border bg-d-surface p-5" role="status">
        <h2 className="font-display text-lg font-semibold">Session complete{sess.cram ? ' (cram)' : ''}</h2>
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-5">
          <Stat label="Cards" value={n} />
          <Stat label="Accuracy" value={n ? `${Math.round((ok / n) * 100)}%` : 'n/a'} note="not marked Again" />
          <Stat label="Again" value={sess.counts.again} />
          <Stat label="Hard" value={sess.counts.hard} />
          <Stat label="Good / Easy" value={`${sess.counts.good} / ${sess.counts.easy}`} />
        </div>
        <Btn variant="primary" onClick={stop}>Done</Btn>
      </div>
    )
  }
  const card = deck.cards.find((c) => c.id === sess.ids[sess.i])
  if (!card) return null
  const q = reverse ? card.back : card.front
  const a = reverse ? card.front : card.back
  const prev = F.previewIntervals(card)
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between text-sm text-d-muted">
        <span>Card {Math.min(sess.i + 1, sess.ids.length)} of {sess.ids.length}{!card.seen && ' (new)'}{card.tag && ` - ${card.tag}`}</span>
        <Btn size="sm" variant="quiet" onClick={stop}>End session</Btn>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-d-border" aria-hidden><div className="h-full bg-d-accent" style={{ width: `${(sess.i / sess.ids.length) * 100}%` }} /></div>
      <button type="button" onClick={flip} aria-label={sess.flipped ? 'Card showing answer. Press to hide.' : 'Show answer'}
        className="flex min-h-56 w-full cursor-pointer flex-col items-center justify-center gap-4 rounded-d border border-d-border bg-d-surface p-6 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent">
        <span className="whitespace-pre-wrap break-words font-display text-2xl"><Rich text={q} /></span>
        {sess.flipped
          ? <span className="w-full whitespace-pre-wrap break-words border-t border-d-border pt-4 text-xl"><Rich text={a} /></span>
          : <span className="text-sm text-d-muted">Tap or press Space to show the answer</span>}
      </button>
      {sess.flipped ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="How well did you know it?">
          {GRADES.map((x) => (
            <Btn key={x.g} size="lg" variant={x.g === 'good' ? 'primary' : 'secondary'} className="h-16 flex-col gap-0" onClick={() => grade(x.g)}>
              <span>{x.label} <kbd className="text-xs opacity-70">{x.key}</kbd></span>
              <span className="text-xs font-normal opacity-80">{sess.cram || sess.relearn.includes(card.id) ? (x.g === 'again' ? 'see again soon' : 'next card') : x.g === 'again' ? 'again today' : dayLabel(prev[x.g])}</span>
            </Btn>
          ))}
        </div>
      ) : <Btn size="lg" variant="primary" onClick={flip}>Show answer</Btn>}
    </div>
  )
}

// ---------- quiz ----------
function QuizPane({ deck, quiz, setQuiz, reverse, shuffle, seed }: { deck: F.Deck; quiz: Quiz | null; setQuiz: (q: Quiz | null) => void; reverse: boolean; shuffle: boolean; seed: number }) {
  const [kind, setKind] = useState<'choice' | 'type'>('choice')
  const distinct = new Set(deck.cards.map((c) => (reverse ? c.front : c.back))).size
  if (!quiz) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-d border border-d-border bg-d-surface p-5">
        <p className="text-sm">Practise every card in the deck. Quizzes do not change your study schedule.</p>
        <Seg label="Quiz type" value={kind} onChange={setKind} options={[{ value: 'choice', label: 'Multiple choice' }, { value: 'type', label: 'Type the answer' }]} />
        {kind === 'choice' && distinct < 2 && <Notice tone="error">Multiple choice needs at least 2 cards with different answers.</Notice>}
        <Btn variant="primary" size="lg" disabled={deck.cards.length === 0 || (kind === 'choice' && distinct < 2)} onClick={() => {
          let ids = deck.cards.map((c) => c.id)
          if (shuffle) ids = F.shuffle(ids, F.mulberry32(seed))
          setQuiz({ ids, i: 0, answered: null, score: 0, kind, typed: '' })
        }}>Start quiz</Btn>
      </div>
    )
  }
  if (quiz.i >= quiz.ids.length) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-d border border-d-border bg-d-surface p-5" role="status">
        <h2 className="font-display text-lg font-semibold">Quiz finished</h2>
        <Stat label="Score" value={`${quiz.score} / ${quiz.ids.length}`} note={`${Math.round((quiz.score / quiz.ids.length) * 100)}% correct`} />
        <Btn variant="primary" onClick={() => setQuiz(null)}>Back</Btn>
      </div>
    )
  }
  const card = deck.cards.find((c) => c.id === quiz.ids[quiz.i])
  if (!card) return null
  const q = reverse ? card.back : card.front
  const expected = reverse ? card.front : card.back
  const answer = (given: string, ok: boolean, close = false) => setQuiz({ ...quiz, answered: { ok, close, given }, score: quiz.score + (ok ? 1 : 0) })
  const next = () => setQuiz({ ...quiz, i: quiz.i + 1, answered: null, typed: '' })
  const options = quiz.kind === 'choice' ? F.multipleChoice(deck.cards, card, F.mulberry32(seed * 1000 + quiz.i), reverse) : []
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between text-sm text-d-muted"><span>Question {quiz.i + 1} of {quiz.ids.length}</span><span>Score {quiz.score}</span></div>
      <div className="rounded-d border border-d-border bg-d-surface p-6 text-center font-display text-2xl"><Rich text={q} /></div>
      {quiz.kind === 'choice' ? (
        <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Answers">
          {options.map((o) => (
            <Btn key={o} size="lg" disabled={!!quiz.answered} variant="secondary" className={cn('h-auto min-h-12 whitespace-normal py-2', quiz.answered && o === expected && 'border-emerald-600 bg-emerald-600/15', quiz.answered && !quiz.answered.ok && quiz.answered.given === o && 'border-red-600 bg-red-600/10')}
              onClick={() => answer(o, o === expected)}><Rich text={o} /></Btn>
          ))}
        </div>
      ) : (
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (quiz.answered) return; const m = F.matchAnswer(quiz.typed, expected); answer(quiz.typed, m !== 'wrong', m === 'close') }}>
          <TextInput aria-label="Your answer" className="min-w-0 flex-1" autoFocus value={quiz.typed} disabled={!!quiz.answered} onChange={(e) => setQuiz({ ...quiz, typed: e.target.value })} placeholder="Type your answer" />
          <Btn type="submit" variant="primary" disabled={!!quiz.answered || !quiz.typed.trim()}>Check</Btn>
        </form>
      )}
      {quiz.answered && (
        <div className="flex flex-col gap-2">
          <Notice tone={quiz.answered.ok ? 'ok' : 'error'}>
            {quiz.answered.ok ? (quiz.answered.close ? 'Close enough, counted as correct. Exact answer: ' : 'Correct. ') : 'Not quite. Correct answer: '}
            {(!quiz.answered.ok || quiz.answered.close) && <strong><Rich text={expected} /></strong>}
          </Notice>
          <Btn variant="primary" autoFocus onClick={next}>{quiz.i + 1 >= quiz.ids.length ? 'See score' : 'Next question'}</Btn>
        </div>
      )}
    </div>
  )
}

// ---------- cards ----------
function CardsPane({ deck, commit, setNote }: { deck: F.Deck; commit: (d: F.Deck) => void; setNote: (n: { tone: 'ok' | 'error' | 'info'; text: string } | null) => void }) {
  const [f, setF] = useState({ front: '', back: '', tag: '' })
  const [editing, setEditing] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [paste, setPaste] = useState('')
  const parsed = paste.trim() ? F.importCards(paste) : []
  const s = search.trim().toLowerCase()
  const shown = deck.cards.filter((c) => !s || c.front.toLowerCase().includes(s) || c.back.toLowerCase().includes(s) || c.tag.toLowerCase().includes(s))
  const save = () => {
    if (!f.front.trim() || !f.back.trim()) { setNote({ tone: 'error', text: 'A card needs text on both the front and the back.' }); return }
    if (editing) commit({ ...deck, cards: deck.cards.map((c) => (c.id === editing ? { ...c, front: f.front.trim(), back: f.back.trim(), tag: f.tag.trim() } : c)) })
    else commit({ ...deck, cards: [...deck.cards, F.newCard(f.front.trim(), f.back.trim(), f.tag.trim())] })
    setF({ front: '', back: '', tag: '' }); setEditing(null); setNote(null)
  }
  return (
    <div className="flex flex-col gap-4">
      <form className="grid gap-3 rounded-d border border-d-border bg-d-surface p-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save() }}>
        <Field id="fc-front" label="Front"><TextArea id="fc-front" rows={2} value={f.front} onChange={(e) => setF({ ...f, front: e.target.value })} /></Field>
        <Field id="fc-back" label="Back"><TextArea id="fc-back" rows={2} value={f.back} onChange={(e) => setF({ ...f, back: e.target.value })} /></Field>
        <Field id="fc-tag" label="Tag (optional)" hint="Use **bold** and *italic* in the text."><TextInput id="fc-tag" value={f.tag} onChange={(e) => setF({ ...f, tag: e.target.value })} /></Field>
        <div className="flex items-end gap-2">
          <Btn type="submit" variant="primary">{editing ? 'Save changes' : 'Add card'}</Btn>
          {editing && <Btn variant="quiet" onClick={() => { setEditing(null); setF({ front: '', back: '', tag: '' }) }}>Cancel</Btn>}
        </div>
      </form>

      <details className="rounded-d border border-d-border bg-d-surface p-4">
        <summary className="cursor-pointer text-sm font-medium">Bulk import (CSV, TSV or Anki text export)</summary>
        <div className="mt-3 flex flex-col gap-3">
          <p className="text-xs text-d-muted">One card per line: front, back and optional tag, separated by a comma, semicolon or Tab. Quote text that contains the separator.</p>
          <FilePicker accept=".csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values" label="Choose a file" hint=".csv, .tsv or .txt" onFiles={async (fs) => setPaste(await fs[0].text())} />
          <TextArea aria-label="Paste cards" mono rows={5} placeholder={'front\tback\ttag'} value={paste} onChange={(e) => setPaste(e.target.value)} />
          <div className="flex items-center gap-3">
            <Btn variant="primary" disabled={parsed.length === 0} onClick={() => { commit({ ...deck, cards: [...deck.cards, ...parsed.map((p) => F.newCard(p.front, p.back, p.tag))] }); setNote({ tone: 'ok', text: `Added ${parsed.length} cards.` }); setPaste('') }}>Add {parsed.length} cards</Btn>
            {paste.trim() && parsed.length === 0 && <span className="text-sm text-red-700 dark:text-red-300">No valid lines found. Each line needs a front and a back.</span>}
          </div>
        </div>
      </details>

      <div className="flex flex-col gap-2">
        <Field id="fc-search" label="Search cards" className="max-w-xs"><TextInput id="fc-search" value={search} onChange={(e) => setSearch(e.target.value)} /></Field>
        {deck.cards.length === 0 ? <Empty title="This deck has no cards">Add one above, import a file, or load a sample deck.</Empty> : (
          <div className="max-h-[28rem] overflow-auto rounded-d border border-d-border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-d-raised text-left text-xs text-d-muted"><tr><th className="px-2 py-1.5">Front</th><th>Back</th><th className="hidden sm:table-cell">Tag</th><th className="w-20"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {shown.slice(0, 300).map((c) => (
                  <tr key={c.id} className="border-t border-d-border/70 align-top">
                    <td className="px-2 py-1.5"><Rich text={c.front} /></td><td className="py-1.5"><Rich text={c.back} /></td><td className="hidden py-1.5 text-d-muted sm:table-cell">{c.tag}</td>
                    <td className="py-1 pr-1">
                      <div className="flex gap-0.5">
                        <IconBtn label={`Edit card ${c.front}`} className="h-9 w-9" onClick={() => { setEditing(c.id); setF({ front: c.front, back: c.back, tag: c.tag }) }}><Pencil className="h-4 w-4" aria-hidden /></IconBtn>
                        <IconBtn label={`Delete card ${c.front}`} className="h-9 w-9" onClick={() => commit({ ...deck, cards: deck.cards.filter((x) => x.id !== c.id) })}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {shown.length > 300 && <p className="p-2 text-xs text-d-muted">Showing 300 of {shown.length}. Search to narrow down.</p>}
          </div>
        )}
      </div>
    </div>
  )
}

// ---------- stats ----------
function StatsPane({ deck, today, due }: { deck: F.Deck; today: number; due: number }) {
  const b = F.bucketCounts(deck.cards)
  const max = Math.max(1, ...b.map((x) => x.count))
  const lapses = deck.cards.reduce((a, c) => a + c.lapses, 0)
  return (
    <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-5">
      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Stat label="Cards" value={deck.cards.length} />
        <Stat label="Due now" value={due} />
        <Stat label="Study streak" value={`${F.streak(deck.studied, today)} d`} note={deck.studied.includes(today) ? 'Studied today' : 'Not yet today'} />
        <Stat label="Lapses" value={lapses} note="times marked Again" />
      </div>
      <div>
        <h2 className="mb-2 font-display text-sm font-semibold">Cards by interval</h2>
        <ul className="flex flex-col gap-2">
          {b.map((x) => (
            <li key={x.label} className="grid grid-cols-[11rem_minmax(0,1fr)_2.5rem] items-center gap-2 text-sm">
              <span>{x.label}</span>
              <span className="h-4 rounded-sm bg-d-border/50"><span className="block h-4 rounded-sm bg-d-accent" style={{ width: `${(x.count / max) * 100}%` }} /></span>
              <span className="text-right tabular-nums">{x.count}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
