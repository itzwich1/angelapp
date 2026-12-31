import { useState } from 'react'
import { api, messageOf, type FriendCatchData, type Person } from '../lib/api'
import { fmtDate, fmtLength, fmtWeight } from '../lib/format'
import { navigate } from '../lib/router'
import { useRemote } from '../lib/useRemote'
import { Avatar } from '../components/Avatar'
import { ConfirmButton } from '../components/ConfirmButton'
import { FriendPhoto } from '../components/FriendPhoto'
import { BackIcon, ChevronRightIcon } from '../components/Icons'
import { Screen } from '../components/Screen'
import { Stats } from '../components/Stats'

export function FriendProfile({ id }: { id: string }) {
  const { data, error } = useRemote<{ user: Person; catches: FriendCatchData[] }>(`/friends/${id}`)
  const [removeError, setRemoveError] = useState('')
  const year = String(new Date().getFullYear())
  const catches = data?.catches ?? []
  const records = catches.filter((c) => c.record).sort((a, b) => b.length - a.length)

  async function remove() {
    try {
      await api('DELETE', `/friends/${id}`)
      navigate('/freunde', true)
    } catch (e) {
      setRemoveError(messageOf(e))
    }
  }

  return (
    <Screen>
      <a href="#/freunde" className="flex min-h-11 items-center gap-1.5 pt-12 text-[13px] text-muted">
        <BackIcon />
        Freunde
      </a>
      {!data && error && <p className="mt-4 text-sm text-muted">{error.status === 404 ? 'Ihr seid nicht (mehr) befreundet.' : error.message}</p>}
      {data && (
        <>
          <div className="mt-2 flex items-center gap-4">
            <Avatar name={data.user.name} size="lg" />
            <div className="min-w-0">
              <h1 className="truncate font-display text-[28px] font-medium leading-tight tracking-[-0.02em]">{data.user.name}</h1>
              <div className="truncate text-[13px] text-muted">@{data.user.username}</div>
            </div>
          </div>
          <div className="mt-5.5">
            <Stats
              items={[
                { label: `Fänge ${year}`, value: String(catches.filter((c) => c.date.startsWith(year)).length) },
                { label: 'Arten', value: String(records.length) },
                { label: 'Größter Fisch', value: records[0] ? fmtLength(records[0].length) : '–', accent: !!records[0] },
              ]}
            />
          </div>

          {catches.length === 0 && <p className="mt-7 text-sm text-muted">{data.user.name} hat noch keinen Fang eingetragen.</p>}
          {catches.length > 0 && (
            <>
              <section className="mt-8">
                <h2 className="eyebrow border-b border-line pb-2.5">Rekorde</h2>
                <ul>
                  {records.map((c) => (
                    <li key={c.id} className="border-b border-line-soft">
                      <a href={`#/freunde/fang/${id}/${c.id}`} className="flex items-center justify-between gap-4 py-3">
                        <span className="text-[15px]">{c.species}</span>
                        <span className="font-display text-xl tracking-[-0.01em] text-accent">{fmtLength(c.length)}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="mt-8">
                <h2 className="eyebrow border-b border-line pb-2.5">Alle Fänge</h2>
                <ul>
                  {catches.map((c) => (
                    <li key={c.id} className="border-b border-line-soft">
                      <a href={`#/freunde/fang/${id}/${c.id}`} className="flex items-center gap-3.5 py-2.5">
                        <FriendPhoto c={c} kind="thumb" alt="" label="Foto" className="h-14 w-14 shrink-0 rounded-[10px] [&_span]:text-[9px]" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[15px]">
                            {[c.species, fmtLength(c.length), c.weight && fmtWeight(c.weight)].filter(Boolean).join(' · ')}
                          </div>
                          <div className="mt-0.5 truncate text-xs text-muted">{[c.water, fmtDate(c.date)].filter(Boolean).join(' · ')}</div>
                        </div>
                        <span className="text-muted">
                          <ChevronRightIcon />
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}
          <div className="mt-5">
            <ConfirmButton label="Freund entfernen" question={`${data.user.name} als Freund entfernen?`} confirm="Ja, entfernen" onConfirm={remove} />
            {removeError && (
              <p role="alert" className="text-sm text-danger">
                {removeError}
              </p>
            )}
          </div>
        </>
      )}
    </Screen>
  )
}
