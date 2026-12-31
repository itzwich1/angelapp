import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import type { FriendCatchData } from '../lib/api'
import { fmtDate, fmtLength, fmtWeight } from '../lib/format'
import { best } from '../lib/stats'
import { setRemote, useRemote } from '../lib/useRemote'
import { Avatar } from '../components/Avatar'
import { FriendPhoto } from '../components/FriendPhoto'
import { BackIcon, ChevronRightIcon, LockIcon } from '../components/Icons'
import { PetriButton } from '../components/PetriButton'
import { Screen } from '../components/Screen'

export function FriendCatch({ owner, id }: { owner: string; id: string }) {
  const path = `/catches/${owner}/${id}`
  const { data: c, error } = useRemote<FriendCatchData>(path)
  const speciesName = c?.species
  const myRecord = useLiveQuery(async () => {
    const mine = speciesName ? await db.species.where('name').equalsIgnoreCase(speciesName).first() : undefined
    return mine && best(await db.catches.where('speciesId').equals(mine.id).toArray())
  }, [speciesName])

  const rows: [string, string][] = c
    ? [
        ['Länge', fmtLength(c.length)],
        ...(c.weight ? [['Gewicht', fmtWeight(c.weight)] as [string, string]] : []),
        ['Datum', fmtDate(c.date) + (c.time ? `, ${c.time} Uhr` : '')],
        ...(c.water ? [['Gewässer', c.water] as [string, string]] : []),
        ...(myRecord ? [[`Dein Rekord beim ${c.species}`, fmtLength(myRecord.length)] as [string, string]] : []),
      ]
    : []

  return (
    <Screen>
      <a href="#/freunde" className="flex min-h-11 items-center gap-1.5 pt-12 text-[13px] text-muted">
        <BackIcon />
        Freunde
      </a>
      {!c && error && <p className="mt-4 text-sm text-muted">{error.status === 404 ? 'Diesen Fang gibt es nicht mehr.' : error.message}</p>}
      {c && (
        <>
          <div className="mt-1 flex items-center gap-3">
            <h1 className="font-display text-[32px] font-medium leading-tight tracking-[-0.02em]">{c.species}</h1>
            {c.record && <span className="badge">Rekord</span>}
          </div>
          <a href={`#/freunde/${c.user.id}`} className="mt-2 flex min-h-11 items-center gap-2.5 text-[15px]">
            <Avatar name={c.user.name} size="sm" />
            <span className="min-w-0 flex-1 truncate">{c.user.name}</span>
            <span className="text-muted">
              <ChevronRightIcon />
            </span>
          </a>
          <div className="mt-3">
            <FriendPhoto c={c} kind="photo" alt={`Fang: ${c.species} von ${c.user.name}`} className="aspect-[4/3] w-full rounded-2xl" />
          </div>
          <dl className="mt-4">
            {rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 border-b border-line-soft py-3">
                <dt className="text-sm text-muted">{k}</dt>
                <dd className="text-right text-[15px]">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 flex items-center gap-2.5 text-[13px] text-muted">
            <LockIcon />
            Den genauen Fangplatz sieht nur {c.user.name}.
          </p>
          <PetriButton c={c} onChange={(n) => void setRemote(path, n)} className="mt-6" />
        </>
      )}
    </Screen>
  )
}
