'use client'

/** Encrypted Local Vault: passwords and notes sealed with AES-256-GCM under a passphrase. Stored in this browser (IndexedDB) or exported as a .gawevault file. */
import { useEffect, useRef, useState } from 'react'
import { openDB } from 'idb'
import { Copy, Download, KeyRound, Lock, LockOpen, Pencil, Plus, Search, Trash2, Upload, Eye, EyeOff } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, TextArea, Btn, IconBtn, Notice, Section } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBlob } from '@/lib/image/util'
import {
  VaultError, newEntryId, newSession, openVault, parseVaultText, sealVault,
  type Session, type VaultEntry, type VaultFile,
} from '@/lib/security/vault'

type Phase = 'loading' | 'empty' | 'locked' | 'open'

const IDLE_MS = 5 * 60 * 1000
const CLIP_MS = 30 * 1000
const MIN_PASS = 8

// ponytail: single vault slot in IndexedDB; add multiple vaults with a picker when needed.
async function readStored(): Promise<VaultFile | null> {
  try {
    const db = await openDB('gawe-vault', 1, { upgrade: (d) => { d.createObjectStore('vault') } })
    const v = await db.get('vault', 'current')
    db.close()
    return v ? parseVaultText(JSON.stringify(v)) : null
  } catch {
    return null
  }
}

async function writeStored(file: VaultFile | null): Promise<void> {
  const db = await openDB('gawe-vault', 1, { upgrade: (d) => { d.createObjectStore('vault') } })
  if (file) await db.put('vault', file, 'current')
  else await db.delete('vault', 'current')
  db.close()
}

const blank = (): VaultEntry => ({ id: newEntryId(), title: '', username: '', secret: '', note: '' })

export default function Vault({ onOutput }: ToolProps) {
  const [phase, setPhase] = useState<Phase>('loading')
  const [current, setCurrent] = useState<VaultFile | null>(null)
  const [entries, setEntries] = useState<VaultEntry[]>([])
  const [draft, setDraft] = useState<VaultEntry | null>(null)
  const [pass, setPass] = useState('')
  const [pass2, setPass2] = useState('')
  const [query, setQuery] = useState('')
  const [showSecret, setShowSecret] = useState(false)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const session = useRef<Session | null>(null)
  const lastActive = useRef(0)

  useEffect(() => {
    let alive = true
    readStored().then((f) => {
      if (!alive) return
      setCurrent(f)
      setPhase(f ? 'locked' : 'empty')
    })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    onOutput({ phase, entries: entries.length }, {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  // auto-lock after idle; the key and plaintext are dropped from memory
  useEffect(() => {
    if (phase !== 'open') return
    lastActive.current = Date.now()
    const touch = () => { lastActive.current = Date.now() }
    const lockIdle = () => {
      if (Date.now() - lastActive.current < IDLE_MS) return
      session.current = null
      setEntries([])
      setDraft(null)
      setPhase('locked')
      setMsg('Vault locked after 5 minutes idle.')
    }
    const events = ['pointerdown', 'keydown', 'input'] as const
    events.forEach((e) => window.addEventListener(e, touch))
    const t = window.setInterval(lockIdle, 5000)
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch))
      window.clearInterval(t)
    }
  }, [phase])

  const lockNow = () => {
    session.current = null
    setEntries([])
    setDraft(null)
    setPass('')
    setPass2('')
    setPhase('locked')
    setMsg('Vault locked.')
  }

  const persist = async (next: VaultEntry[]) => {
    const s = session.current
    if (!s) return
    const file = await sealVault(s, next)
    await writeStored(file)
    setCurrent(file)
    setEntries(next)
  }

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError('')
    setMsg('')
    try { await fn() } catch (e) { setError(e instanceof VaultError ? e.message : 'Something went wrong. Nothing was changed.') } finally { setBusy(false) }
  }

  const create = () => run(async () => {
    if (pass.length < MIN_PASS) throw new VaultError(`Use a passphrase of at least ${MIN_PASS} characters.`)
    if (pass !== pass2) throw new VaultError('The two passphrases do not match.')
    session.current = await newSession(pass)
    await persist([])
    setPass(''); setPass2('')
    setPhase('open')
    setMsg('Vault created. Keep the passphrase safe: there is no recovery.')
  })

  const unlock = () => run(async () => {
    if (!current) throw new VaultError('No vault found.')
    const r = await openVault(current, pass)
    session.current = r.session
    setPass(''); setPass2('')
    setEntries(r.entries)
    lastActive.current = Date.now()
    setPhase('open')
  })

  const importFile = (files: File[]) => run(async () => {
    const text = await files[0].text()
    const f = parseVaultText(text)
    if (current && !window.confirm('This replaces the vault stored in this browser. Export it first if you need it. Continue?')) return
    await writeStored(f)
    setCurrent(f)
    setPhase('locked')
    setMsg('Vault file imported. Enter its passphrase to unlock.')
  })

  const forget = () => run(async () => {
    if (!window.confirm('Delete the vault from this browser? Only an exported copy can bring it back.')) return
    await writeStored(null)
    session.current = null
    setCurrent(null)
    setEntries([])
    setDraft(null)
    setPhase('empty')
    setMsg('Vault deleted from this browser.')
  })

  const saveDraft = () => run(async () => {
    if (!draft) return
    if (!draft.title.trim()) throw new VaultError('Give the entry a title.')
    const next = entries.some((e) => e.id === draft.id)
      ? entries.map((e) => (e.id === draft.id ? draft : e))
      : [...entries, draft]
    await persist(next)
    setDraft(null)
    setShowSecret(false)
    setMsg('Saved and encrypted.')
  })

  const removeEntry = (id: string) => run(async () => {
    const e = entries.find((x) => x.id === id)
    if (!window.confirm(`Delete "${e?.title ?? 'entry'}"?`)) return
    await persist(entries.filter((x) => x.id !== id))
    if (draft?.id === id) setDraft(null)
  })

  const copy = async (value: string, what: string) => {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      setError('The browser blocked clipboard access.')
      return
    }
    setMsg(`${what} copied. The clipboard is cleared in 30 seconds if it still holds this value.`)
    window.setTimeout(async () => {
      try {
        if ((await navigator.clipboard.readText()) === value) await navigator.clipboard.writeText('')
      } catch { /* permission denied: nothing we can do */ }
    }, CLIP_MS)
  }

  const exportFile = () => {
    if (!current) return
    downloadBlob(new Blob([JSON.stringify(current, null, 2)], { type: 'application/json' }), 'my-vault.gawevault')
  }

  const shown = entries.filter((e) => {
    const q = query.trim().toLowerCase()
    return !q || e.title.toLowerCase().includes(q) || e.username.toLowerCase().includes(q)
  })

  if (phase === 'loading') return <Scroll><Column width="lg"><p className="text-sm text-d-muted">Loading…</p></Column></Scroll>

  if (phase === 'empty' || phase === 'locked') {
    const creating = phase === 'empty'
    return (
      <Scroll>
        <Column width="sm">
          <p className="text-sm text-d-muted">
            Keeps passwords and private notes encrypted with AES-256-GCM under a passphrase you choose. Nothing is sent anywhere. It does not sync between devices and cannot recover a forgotten passphrase.
          </p>
          <Section title={creating ? 'Create your vault' : 'Unlock your vault'}>
            <Field id="vault-pass" label="Passphrase" hint={creating ? `At least ${MIN_PASS} characters. Write it down somewhere safe.` : 'The passphrase used when this vault was created.'}>
              <TextInput id="vault-pass" type="password" autoComplete={creating ? 'new-password' : 'current-password'} value={pass} onChange={(e) => setPass(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') (creating ? create : unlock)() }} />
            </Field>
            {creating && (
              <Field id="vault-pass2" label="Repeat passphrase">
                <TextInput id="vault-pass2" type="password" autoComplete="new-password" value={pass2} onChange={(e) => setPass2(e.target.value)} />
              </Field>
            )}
            <Btn variant="primary" size="lg" className="min-h-11" disabled={busy || !pass} onClick={creating ? create : unlock}>
              {creating ? <Plus className="h-4 w-4" aria-hidden /> : <LockOpen className="h-4 w-4" aria-hidden />}
              {creating ? 'Create vault' : 'Unlock'}
            </Btn>
          </Section>
          <Section title="Import a vault file">
            <FilePicker accept=".gawevault,application/json" label="Import .gawevault file" hint="Replaces the vault in this browser." onFiles={importFile} />
          </Section>
          {!creating && (
            <Btn variant="danger" size="sm" className="self-start" onClick={forget}>Delete vault from this browser</Btn>
          )}
          {error && <Notice tone="error">{error}</Notice>}
          {msg && <Notice tone="info">{msg}</Notice>}
        </Column>
      </Scroll>
    )
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          Entries you add are encrypted before they are saved. It does not show passwords by default, and it locks itself after 5 minutes idle. It does not sync or back up on its own: export the file to keep a copy.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Btn variant="primary" size="md" className="min-h-11" onClick={() => { setDraft(blank()); setShowSecret(false) }}><Plus className="h-4 w-4" aria-hidden /> New entry</Btn>
          <Btn size="md" className="min-h-11" onClick={exportFile}><Download className="h-4 w-4" aria-hidden /> Export file</Btn>
          <Btn size="md" className="min-h-11" onClick={lockNow}><Lock className="h-4 w-4" aria-hidden /> Lock</Btn>
        </div>
        {msg && <Notice tone="ok">{msg}</Notice>}
        {error && <Notice tone="error">{error}</Notice>}

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Section title={`Entries (${entries.length})`}>
            <Field id="vault-q" label="Search title or username">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-d-muted" aria-hidden />
                <TextInput id="vault-q" className="pl-9" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
              </div>
            </Field>
            {shown.length === 0 && <Notice tone="info">{entries.length ? 'No entries match.' : 'No entries yet. Add one with New entry.'}</Notice>}
            <ul className="flex flex-col gap-2">
              {shown.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-2 rounded-d border border-d-border bg-d-raised p-3">
                  <KeyRound className="h-4 w-4 shrink-0 text-d-muted" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{e.title}</p>
                    <p className="truncate font-mono text-xs text-d-muted">{e.username || '—'}</p>
                  </div>
                  <IconBtn label={`Copy username for ${e.title}`} onClick={() => copy(e.username, 'Username')} disabled={!e.username} className="h-11 w-11 sm:h-8 sm:w-8"><Copy className="h-4 w-4" aria-hidden /></IconBtn>
                  <IconBtn label={`Copy secret for ${e.title}`} onClick={() => copy(e.secret, 'Secret')} disabled={!e.secret} className="h-11 w-11 sm:h-8 sm:w-8"><KeyRound className="h-4 w-4" aria-hidden /></IconBtn>
                  <IconBtn label={`Edit ${e.title}`} onClick={() => { setDraft({ ...e }); setShowSecret(false) }} className="h-11 w-11 sm:h-8 sm:w-8"><Pencil className="h-4 w-4" aria-hidden /></IconBtn>
                  <IconBtn label={`Delete ${e.title}`} onClick={() => removeEntry(e.id)} className="h-11 w-11 sm:h-8 sm:w-8"><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                </li>
              ))}
            </ul>
          </Section>

          {draft && (
            <Section title={entries.some((e) => e.id === draft.id) ? 'Edit entry' : 'New entry'}>
              <Field id="vault-title" label="Title"><TextInput id="vault-title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} autoComplete="off" /></Field>
              <Field id="vault-user" label="Username or email"><TextInput id="vault-user" value={draft.username} onChange={(e) => setDraft({ ...draft, username: e.target.value })} autoComplete="off" /></Field>
              <Field id="vault-secret" label="Secret">
                <div className="flex gap-2">
                  <TextInput id="vault-secret" className="min-w-0 flex-1" mono type={showSecret ? 'text' : 'password'} autoComplete="off" value={draft.secret} onChange={(e) => setDraft({ ...draft, secret: e.target.value })} />
                  <IconBtn label={showSecret ? 'Hide secret' : 'Show secret'} onClick={() => setShowSecret((v) => !v)} className="h-11 w-11">
                    {showSecret ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                  </IconBtn>
                </div>
              </Field>
              <Field id="vault-note" label="Note"><TextArea id="vault-note" rows={3} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} /></Field>
              <div className="flex flex-wrap gap-2">
                <Btn variant="primary" size="md" className="min-h-11" disabled={busy} onClick={saveDraft}>Save</Btn>
                <Btn size="md" className="min-h-11" onClick={() => setDraft(null)}>Cancel</Btn>
              </div>
            </Section>
          )}
        </div>

        <Section title="Vault file">
          <p className="text-xs text-d-muted">Stored in this browser as encrypted data. Export a copy and keep it somewhere safe.</p>
          <Btn size="md" className="self-start min-h-11" onClick={() => { lockNow(); }}><Upload className="h-4 w-4" aria-hidden /> Lock and import another file</Btn>
          <Btn variant="danger" size="sm" className="self-start" onClick={forget}>Delete vault from this browser</Btn>
        </Section>
      </Column>
    </Scroll>
  )
}
