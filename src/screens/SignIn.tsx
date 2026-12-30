import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { API, finishLogin, getMe, logout, messageOf, saveProfile, startLogin, useMe } from '../lib/api'
import { navigate } from '../lib/router'
import { Screen } from '../components/Screen'

const primary = 'flex h-14 w-full items-center justify-center rounded-[14px] bg-ink text-[15px] font-medium text-bg disabled:opacity-50'
const title = 'font-display text-[28px] font-medium leading-tight tracking-[-0.02em]'

/** Zeigt den Inhalt erst, wenn man angemeldet ist und einen Benutzernamen hat */
export function SignedIn({ children }: { children: ReactNode }) {
  const me = useMe()
  if (!API)
    return (
      <Screen>
        <p className="pt-14 text-sm text-muted">Freunde sind in dieser Version der App noch nicht eingerichtet.</p>
      </Screen>
    )
  if (!me) return <SignIn />
  if (!me.username) return <ChooseName />
  return children
}

function SignIn({ error }: { error?: string }) {
  const [busy, setBusy] = useState(false)
  // Kommt man von Google per „Zurück“ wieder, ist der Knopf sonst noch gesperrt
  useEffect(() => {
    const reset = () => setBusy(false)
    window.addEventListener('pageshow', reset)
    return () => window.removeEventListener('pageshow', reset)
  }, [])
  return (
    <Screen>
      <h1 className={`${title} pt-14`}>Fänge von Freunden</h1>
      <p className="mt-4 text-[15px] leading-relaxed text-muted">
        Melde dich an, um deine Freunde hinzuzufügen und ihre aktuellen Fänge zu sehen.
      </p>
      <ul className="mt-6 border-t border-line-soft text-sm leading-relaxed">
        {[
          'Deine Fänge und Fotos werden online gesichert und sind nach einem Handywechsel wieder da.',
          'Nur Freunde, die du bestätigt hast, sehen deine Fänge.',
          'Deine Freunde sehen das Gewässer, aber nie den genauen Fangplatz.',
        ].map((t) => (
          <li key={t} className="border-b border-line-soft py-3">
            {t}
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="mt-6 text-sm leading-relaxed text-danger">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true)
          void startLogin()
        }}
        className={`${primary} mt-7`}
      >
        Mit Google anmelden
      </button>
    </Screen>
  )
}

const REASONS: Record<string, string> = {
  abgebrochen: 'Die Anmeldung wurde abgebrochen.',
  voll: 'Es gibt schon die Höchstzahl an Konten.',
}

let pending: { code: string; done: Promise<void> } | undefined

/** Rückkehr von Google: #/anmelden/code/… oder #/anmelden/fehler/… */
export function FinishLogin({ status, value }: { status?: string; value: string }) {
  const [error, setError] = useState(status === 'code' ? '' : (REASONS[value] ?? 'Die Anmeldung hat nicht geklappt. Bitte versuche es noch einmal.'))
  useEffect(() => {
    if (status !== 'code') return
    // Der Code gilt nur einmal, React ruft Effekte beim Entwickeln aber doppelt auf
    if (pending?.code !== value) pending = { code: value, done: finishLogin(value) }
    pending.done.then(
      () => navigate('/freunde', true),
      (e) => (getMe() ? navigate('/freunde', true) : setError(messageOf(e))),
    )
  }, [status, value])
  if (error) return <SignIn error={error} />
  return (
    <Screen>
      <p role="status" className="pt-14 text-sm text-muted">
        Du wirst angemeldet …
      </p>
    </Screen>
  )
}

function ChooseName() {
  const [username, setUsername] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await saveProfile(username, name)
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }
  return (
    <Screen>
      <h1 className={`${title} pt-14`}>Wie heißt du?</h1>
      <p className="mt-4 text-[15px] leading-relaxed text-muted">Über den Benutzernamen finden dich deine Freunde.</p>
      <form onSubmit={submit} noValidate className="mt-7 flex flex-col gap-6">
        <label className="flex flex-col gap-1.5">
          <span className="eyebrow">Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} autoComplete="given-name" placeholder="z. B. Jonas" className="field" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="eyebrow">Benutzername</span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
            maxLength={21}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="username"
            placeholder="z. B. jonas_angelt"
            className="field"
          />
        </label>
        {error && (
          <p role="alert" className="text-sm leading-relaxed text-danger">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className={primary}>
          Weiter
        </button>
        <button type="button" onClick={() => void logout()} className="min-h-11 self-start text-sm text-muted">
          Abbrechen
        </button>
      </form>
    </Screen>
  )
}
