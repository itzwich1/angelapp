import { useState } from 'react'
import { api, messageOf, type FriendCatchData, type FriendLists } from '../lib/api'
import { fmtLength, fmtWhen } from '../lib/format'
import { setRemote, useRemote } from '../lib/useRemote'
import { Avatar } from '../components/Avatar'
import { FriendPhoto } from '../components/FriendPhoto'
import { ChevronRightIcon, FishIcon, PlusIcon } from '../components/Icons'
import { DemoNote } from '../components/DemoNote'
import { PetriButton } from '../components/PetriButton'
import { Screen } from '../components/Screen'

export function FriendsFeed() {
  const { data: lists, error, reload } = useRemote<FriendLists>('/friends')
  const [who, setWho] = useState<string>()
  const friends = lists?.friends ?? []
  const friend = friends.find((f) => f.id === who)
  const incoming = lists?.incoming.length ?? 0

  return (
    <Screen>
      <header className="flex items-end justify-between pt-14">
        <div className="flex flex-col gap-1.5">
          <span className="eyebrow">{lists ? `${friends.length} ${friends.length === 1 ? 'Freund' : 'Freunde'}` : 'Freunde'}</span>
          <h1 className="font-display text-[28px] font-medium leading-tight tracking-[-0.02em]">Fänge von Freunden</h1>
        </div>
        <a href="#/freunde/hinzufuegen" aria-label="Freund hinzufügen" className="-mr-2.5 flex h-11 w-11 items-center justify-center">
          <PlusIcon size={22} />
        </a>
      </header>
      <DemoNote>Diese Freunde und Fänge sind erfunden. Echte Konten kommen später.</DemoNote>

      {incoming > 0 && (
        <a href="#/freunde/hinzufuegen" className="mt-5 flex min-h-12 items-center justify-between rounded-[14px] border border-accent-line px-4 text-sm text-accent">
          {incoming === 1 ? '1 neue Freundschaftsanfrage' : `${incoming} neue Freundschaftsanfragen`}
          <ChevronRightIcon />
        </a>
      )}

      {error && (
        <p role="status" className="mt-5 text-[13px] leading-relaxed text-muted">
          {error.code === 'offline' ? 'Keine Verbindung. Du siehst den zuletzt geladenen Stand.' : error.message}{' '}
          <button type="button" onClick={() => void reload()} className="min-h-11 text-ink underline underline-offset-4">
            Neu laden
          </button>
        </p>
      )}

      {lists && friends.length === 0 && (
        <div className="mt-7 text-sm leading-relaxed text-muted">
          <p>Hier erscheinen die neuesten Fänge deiner Freunde, sobald ihr verbunden seid.</p>
          <a
            href="#/freunde/hinzufuegen"
            className="mt-6 flex h-14 items-center justify-center rounded-[14px] bg-ink text-[15px] font-medium text-bg"
          >
            Freund hinzufügen
          </a>
        </div>
      )}

      {friends.length > 0 && (
        <>
          <div role="group" aria-label="Nach Freund filtern" className="-mx-7 mt-6 flex gap-3 overflow-x-auto px-7 py-1 [scrollbar-width:none]">
            {[undefined, ...friends].map((f) => {
              const on = f?.id === friend?.id
              return (
                <button
                  key={f?.id ?? 'alle'}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setWho(f?.id)}
                  className={`flex w-14 shrink-0 flex-col items-center gap-2 text-xs ${on ? 'text-ink' : 'text-muted'}`}
                >
                  <span
                    aria-hidden
                    className={`flex h-13 w-13 items-center justify-center rounded-full border bg-surface font-display text-lg ${on ? 'border-accent' : 'border-field'}`}
                  >
                    {f ? [...f.name][0]?.toUpperCase() : <FishIcon />}
                  </span>
                  <span className="w-full truncate text-center">{f?.name ?? 'Alle'}</span>
                </button>
              )
            })}
          </div>
          {friend && (
            <a href={`#/freunde/${friend.id}`} className="mt-5 flex min-h-12 items-center justify-between border-y border-line text-sm">
              Profil von {friend.name}
              <span className="text-muted">
                <ChevronRightIcon />
              </span>
            </a>
          )}
          <Feed key={friend?.id ?? 'alle'} friend={friend} />
        </>
      )}
    </Screen>
  )
}

interface Page {
  catches: FriendCatchData[]
  next: string | null
}

function Feed({ friend }: { friend?: { id: string; name: string } }) {
  const path = friend ? `/feed?friend=${friend.id}` : '/feed'
  const { data } = useRemote<Page>(path)
  const [more, setMore] = useState<{ from: string; page: Page }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!data) return null

  // Ältere Seiten gelten nur, solange die erste Seite an derselben Stelle endet
  const extra = more && more.from === data.next ? more.page : undefined
  const list = [...data.catches, ...(extra?.catches ?? [])]
  const next = extra ? extra.next : data.next

  async function loadMore() {
    setBusy(true)
    setError('')
    try {
      const page = await api<Page>('GET', `${path}${friend ? '&' : '?'}before=${encodeURIComponent(next!)}`)
      setMore({ from: data!.next!, page: { catches: [...(extra?.catches ?? []), ...page.catches], next: page.next } })
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  const replace = (c: FriendCatchData) => {
    const swap = (p: Page) => ({ ...p, catches: p.catches.map((x) => (x.id === c.id ? c : x)) })
    void setRemote(path, swap(data))
    if (more) setMore({ ...more, page: swap(more.page) })
  }

  if (!list.length)
    return (
      <p className="mt-7 text-sm leading-relaxed text-muted">
        {friend ? `${friend.name} hat noch keinen Fang eingetragen.` : 'Deine Freunde haben noch keinen Fang eingetragen.'}
      </p>
    )
  return (
    <div className="mt-7 flex flex-col gap-9">
      {list.map((c) => (
        <article key={c.id}>
          <a href={`#/freunde/${c.user.id}`} className="flex items-center gap-2.5">
            <Avatar name={c.user.name} size="sm" />
            <span className="min-w-0 flex-1 truncate text-[15px]">{c.user.name}</span>
            <span className="text-xs text-muted">{fmtWhen(c.date, c.time)}</span>
          </a>
          <a href={`#/freunde/fang/${c.user.id}/${c.id}`} aria-label={`${c.species}, ${fmtLength(c.length)} von ${c.user.name} ansehen`} className="mt-3 block">
            <FriendPhoto c={c} kind="photo" alt={`${c.species} von ${c.user.name}`} className="aspect-[16/10] w-full rounded-2xl" />
          </a>
          <div className="mt-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-display text-xl tracking-[-0.01em]">
                <span>
                  {c.species} <span className={c.record ? 'text-accent' : ''}>{fmtLength(c.length)}</span>
                </span>
                {c.record && <span className="badge font-sans">Rekord</span>}
              </div>
              {c.water && <div className="mt-1 truncate text-xs text-muted">{c.water}</div>}
            </div>
            <PetriButton c={c} onChange={replace} />
          </div>
        </article>
      ))}
      {next && (
        <button type="button" onClick={loadMore} disabled={busy} className="h-13 rounded-[14px] border border-field text-[15px] disabled:opacity-50">
          Ältere Fänge laden
        </button>
      )}
      {error && (
        <p role="alert" className="-mt-5 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
