'use client'

/** Encrypted note link: the note is sealed in this page and lives only in the URL fragment. No server storage. */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Scroll, Column, Field, TextArea, TextInput, Seg, Btn, CopyBtn, Section, Row, Notice } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { sealNote, openNote, needsPassphrase, MAX_CHARS, OPEN_FAIL, NoteError } from '@/lib/security/notelink'
import type { Bi } from '@/lib/security/strength'

const HASH_EVENT = 'gawe-note-hash'
type Protect = 'key' | 'passphrase'

// The fragment never reaches the server, so the hash is the only input and output channel.
const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb)
  window.addEventListener(HASH_EVENT, cb)
  return () => {
    window.removeEventListener('hashchange', cb)
    window.removeEventListener(HASH_EVENT, cb)
  }
}
const readHash = () => window.location.hash
const noHash = () => ''

// Remove the note from the address bar and history so a reload does not show it again.
function consume() {
  window.history.replaceState(null, '', window.location.pathname + window.location.search)
  window.dispatchEvent(new Event(HASH_EVENT))
}

export default function NoteLink() {
  const tx = useInlineText()
  const fragment = useSyncExternalStore(subscribe, readHash, noHash)
  const incoming = fragment.startsWith('#k.') || fragment.startsWith('#p.')

  const [opened, setOpened] = useState<string | null>(null)
  const [openErr, setOpenErr] = useState<Bi | null>(null)
  const [openPass, setOpenPass] = useState('')

  const [text, setText] = useState('')
  const [protect, setProtect] = useState<Protect>('key')
  const [pass, setPass] = useState('')
  const [link, setLink] = useState('')
  const [createErr, setCreateErr] = useState<Bi | null>(null)
  const [show, setShow] = useState(false)

  useEffect(() => {
    if (!fragment.startsWith('#k.')) return
    let alive = true
    openNote(fragment).then(
      (t) => { if (alive) { setOpened(t); setOpenErr(null); consume() } },
      () => { if (alive) setOpenErr(OPEN_FAIL) },
    )
    return () => { alive = false }
  }, [fragment])

  const openWithPassphrase = async () => {
    setOpenErr(null)
    try {
      const t = await openNote(fragment, openPass)
      setOpened(t)
      consume()
    } catch (e) {
      setOpenErr(e instanceof NoteError ? e.bi : OPEN_FAIL)
    }
  }

  const create = async () => {
    setCreateErr(null)
    setLink('')
    try {
      const frag = await sealNote(text, protect === 'passphrase' ? pass : '')
      setLink(`${window.location.origin}${window.location.pathname}#${frag}`)
    } catch (e) {
      setCreateErr(e instanceof NoteError ? e.bi : { en: 'Could not create the link.', id: 'Tidak dapat membuat tautan.' })
    }
  }

  if (opened !== null) {
    return (
      <Scroll>
        <Column width="md">
          <Section title={tx('Note', 'Catatan')}>
            <Notice tone="error">
              {tx('Shown once. This page keeps no copy and the link was removed from the address bar. Copy what you need now.', 'Ditampilkan sekali. Halaman ini tidak menyimpan salinan dan tautan sudah dihapus dari address bar. Salin yang Anda perlukan sekarang.')}
            </Notice>
            <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-words rounded-d border border-d-border bg-d-raised p-4 font-sans text-sm leading-relaxed">{opened}</pre>
            <div className="flex flex-wrap gap-2">
              <CopyBtn value={opened} label={tx('Copy note', 'Salin catatan')} />
              <Btn onClick={() => setOpened(null)}>{tx('Write a new note', 'Tulis catatan baru')}</Btn>
            </div>
          </Section>
        </Column>
      </Scroll>
    )
  }

  if (incoming) {
    const pass = needsPassphrase(fragment)
    return (
      <Scroll>
        <Column width="md">
          <Section title={tx('Encrypted note', 'Catatan terenkripsi')}>
            {!pass && !openErr && <p className="text-sm text-d-muted">{tx('Opening the note…', 'Membuka catatan…')}</p>}
            {pass && (
              <>
                <p className="text-sm text-d-muted">{tx('This note is protected with a passphrase. Enter it to open the note.', 'Catatan ini dilindungi kata sandi. Masukkan kata sandi untuk membukanya.')}</p>
                <Field id="nl-open-pass" label={tx('Passphrase', 'Kata sandi')}>
                  <div className="flex gap-2">
                    <TextInput id="nl-open-pass" type={show ? 'text' : 'password'} autoComplete="off" spellCheck={false} value={openPass} onChange={(e) => setOpenPass(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && openPass && openWithPassphrase()} className="flex-1" />
                    <Btn aria-label={show ? tx('Hide passphrase', 'Sembunyikan kata sandi') : tx('Show passphrase', 'Tampilkan kata sandi')} aria-pressed={show} onClick={() => setShow((s) => !s)} className="min-h-11 w-11 px-0 sm:min-h-9 sm:w-9">
                      {show ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                    </Btn>
                  </div>
                </Field>
                <Btn variant="primary" disabled={!openPass} onClick={openWithPassphrase} className="self-start">{tx('Open note', 'Buka catatan')}</Btn>
              </>
            )}
            {openErr && <Notice tone="error">{tx(openErr.en, openErr.id)}</Notice>}
          </Section>
        </Column>
      </Scroll>
    )
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx('Writes a note and turns it into a link. The encrypted note is in the part of the link after #, which browsers never send to any server.', 'Menulis catatan dan mengubahnya menjadi tautan. Catatan terenkripsi ada di bagian tautan setelah #, yang tidak pernah dikirim browser ke server mana pun.')}
        </p>
        <p className="text-xs text-d-muted">
          {tx('This page has no server storage: the note exists only in the link. Anyone who gets the full link can read the note once, so send it only through a channel you trust.', 'Halaman ini tidak punya penyimpanan server: catatan hanya ada di tautan. Siapa pun yang mendapat tautan lengkap bisa membaca catatan itu, jadi kirim lewat saluran yang Anda percaya.')}
        </p>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6 flex flex-col gap-6">
          <div className="flex flex-col gap-4">
            <Field id="nl-text" label={tx('Your note', 'Catatan Anda')} hint={`${[...text].length} / ${MAX_CHARS}`}>
              <TextArea id="nl-text" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={tx('Type the note here', 'Ketik catatan di sini')} />
            </Field>
            <Seg<Protect>
              label={tx('Protection', 'Perlindungan')}
              value={protect}
              onChange={setProtect}
              options={[
                { value: 'key', label: tx('Random key in link', 'Kunci acak di tautan') },
                { value: 'passphrase', label: tx('Passphrase', 'Kata sandi') },
              ]}
              className="self-start"
            />
            {protect === 'passphrase' && (
              <Field id="nl-pass" label={tx('Passphrase for the reader', 'Kata sandi untuk pembaca')} hint={tx('Share it separately from the link.', 'Bagikan terpisah dari tautan.')}>
                <TextInput id="nl-pass" type="password" autoComplete="off" spellCheck={false} value={pass} onChange={(e) => setPass(e.target.value)} />
              </Field>
            )}
            <Btn variant="primary" disabled={!text.trim() || (protect === 'passphrase' && !pass)} onClick={create} className="self-start">
              {tx('Create link', 'Buat tautan')}
            </Btn>
          </div>

          <div className="flex flex-col gap-4">
            {createErr && <Notice tone="error">{tx(createErr.en, createErr.id)}</Notice>}
            {link ? (
              <Section title={tx('Your link', 'Tautan Anda')}>
                <dl className="flex flex-col rounded-d border border-d-border bg-d-raised px-4">
                  <Row label={tx('Link', 'Tautan')} value={link} mono copy />
                </dl>
                <Notice tone="info">
                  {protect === 'key'
                    ? tx('The key is inside this link. Whoever has the link can read the note.', 'Kunci ada di dalam tautan ini. Siapa pun yang memiliki tautan bisa membaca catatan.')
                    : tx('Send the passphrase separately. The link alone cannot open the note.', 'Kirim kata sandi secara terpisah. Tautan saja tidak bisa membuka catatan.')}
                </Notice>
              </Section>
            ) : (
              <Notice tone="info">{tx('Write a note and create the link. It appears here.', 'Tulis catatan dan buat tautan. Tautan akan muncul di sini.')}</Notice>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
