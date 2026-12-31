import { useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { API, api, ApiError, deleteAccount, logout, messageOf, useMe, type FriendLists, type Person } from '../lib/api'
import { countPending, getSyncError, onSyncError } from '../lib/sync'
import { useRemote } from '../lib/useRemote'
import { Avatar } from '../components/Avatar'
import { DemoNote } from '../components/DemoNote'
import { ConfirmButton } from '../components/ConfirmButton'
import { BackIcon } from '../components/Icons'
import { Screen } from '../components/Screen'

type Found = Person & { relation: 'none' | 'self' | 'friend' | 'incoming' | 'outgoing' }

const solid = 'min-h-11 shrink-0 rounded-xl bg-ink px-4 text-sm font-medium text-bg disabled:opacity-50'
const outline = 'min-h-11 shrink-0 rounded-xl border border-field px-4 text-sm disabled:opacity-50'

export function AddFriend() {
  const me = useMe()
  const { data: lists, reload } = useRemote<FriendLists>('/friends')
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<Found>()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useLiveQuery(countPending)
  const syncError = useSyncExternalStore(onSyncError, getSyncError)

  /** Führt eine Aktion aus und zeigt Fehler an */
  async function act(run: () => Promise<unknown>, done = '') {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await run()
      setMessage(done)
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }

  const lookUp = async (name: string) => {
    try {
      setFound(await api<Found>('GET', `/users/${encodeURIComponent(name)}`))
    } catch (e) {
      setFound(undefined)
      if (e instanceof ApiError && e.status === 404) return setMessage('Kein Benutzer mit diesem Namen. Der Name muss genau stimmen.')
      throw e
    }
  }
  async function search(e: FormEvent) {
    e.preventDefault()
    const name = query.trim().replace(/^@/, '')
    if (!name) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await lookUp(name)
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }
  const change = (method: string, path: string, done?: string, data?: unknown) =>
    act(async () => {
      await api(method, path, data)
      await reload()
      if (found) await lookUp(found.username)
    }, done)
  const accept = (p: Person) => change('POST', `/friends/${p.id}/accept`, `${p.name} und du seid jetzt Freunde.`)

  const relation: Record<Found['relation'], ReactNode> = {
    none: (
      <button type="button" disabled={busy} onClick={() => change('POST', '/friends', undefined, { id: found!.id })} className={solid}>
        Anfragen
      </button>
    ),
    incoming: (
      <button type="button" disabled={busy} onClick={() => accept(found!)} className={solid}>
        Annehmen
      </button>
    ),
    outgoing: <span className="text-sm text-muted">Angefragt</span>,
    friend: <span className="text-sm text-muted">Befreundet</span>,
    self: <span className="text-sm text-muted">Das bist du</span>,
  }

  return (
    <Screen>
      <a href="#/freunde" className="flex min-h-11 items-center gap-1.5 pt-12 text-[13px] text-muted">
        <BackIcon />
        Freunde
      </a>
      <h1 className="mt-1 font-display text-[32px] font-medium leading-tight tracking-[-0.02em]">Freund hinzufügen</h1>
      <DemoNote>Suche zum Ausprobieren nach „erik_angelt“.</DemoNote>

      <form onSubmit={search} className="mt-6 flex items-end gap-4">
        <label className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="eyebrow">Benutzername</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value.toLowerCase())}
            placeholder="z. B. erik_angelt"
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
            className="field"
          />
        </label>
        <button type="submit" disabled={busy || !query.trim()} className={outline}>
          Suchen
        </button>
      </form>
      {found && <PersonRow p={found}>{relation[found.relation]}</PersonRow>}
      <div aria-live="polite" className="text-sm leading-relaxed">
        {message && <p className="mt-4 text-muted">{message}</p>}
        {error && <p className="mt-4 text-danger">{error}</p>}
      </div>

      {!!lists?.incoming.length && (
        <section className="mt-9">
          <h2 className="eyebrow border-b border-line pb-2.5">Anfragen an dich</h2>
          {lists.incoming.map((p) => (
            <div key={p.id} className="border-b border-line-soft pb-3.5">
              <PersonRow p={p} plain />
              <div className="grid grid-cols-2 gap-2.5">
                <button type="button" disabled={busy} onClick={() => accept(p)} className={solid}>
                  Annehmen
                </button>
                <button type="button" disabled={busy} onClick={() => change('DELETE', `/friends/${p.id}`, 'Anfrage abgelehnt.')} className={outline}>
                  Ablehnen
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {!!lists?.outgoing.length && (
        <section className="mt-9">
          <h2 className="eyebrow border-b border-line pb-2.5">Von dir angefragt</h2>
          {lists.outgoing.map((p) => (
            <PersonRow key={p.id} p={p}>
              <button type="button" disabled={busy} onClick={() => change('DELETE', `/friends/${p.id}`)} className={outline}>
                Zurückziehen
              </button>
            </PersonRow>
          ))}
        </section>
      )}

      <section className="mt-9">
        <h2 className="eyebrow border-b border-line pb-2.5">Dein Konto</h2>
        <p className="mt-3.5 truncate font-display text-xl">@{me?.username}</p>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
          Gib den Namen weiter, damit Freunde dich finden. Deine Fänge sehen nur bestätigte Freunde.
        </p>
        {API && (
          <>
            <p role="status" className="mt-3 text-[13px] leading-relaxed text-muted">
              {pending === undefined
                ? ''
                : pending === 0
                  ? 'Alle Fänge sind online gesichert.'
                  : `${pending} ${pending === 1 ? 'Fang ist' : 'Fänge sind'} noch nicht online gesichert.${syncError ? ` ${syncError}` : ''}`}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-6">
              <button type="button" onClick={() => void logout()} className="min-h-11 text-sm">
                Abmelden
              </button>
              <ConfirmButton
                label="Konto löschen"
                question="Konto, Freunde und alle online gesicherten Fänge löschen? Die Fänge auf diesem Gerät bleiben."
                onConfirm={() => void act(deleteAccount)}
              />
            </div>
          </>
        )}
      </section>
    </Screen>
  )
}

function PersonRow({ p, plain, children }: { p: Person; plain?: boolean; children?: ReactNode }) {
  return (
    <div className={`flex items-center gap-3 py-3.5 ${plain ? '' : 'border-b border-line-soft'}`}>
      <Avatar name={p.name} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px]">{p.name}</div>
        <div className="mt-0.5 truncate text-xs text-muted">@{p.username}</div>
      </div>
      {children}
    </div>
  )
}
