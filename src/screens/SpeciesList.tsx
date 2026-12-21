import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { fmtLength } from '../lib/format'
import { summarize } from '../lib/stats'
import { Photo } from '../components/Photo'
import { Screen } from '../components/Screen'

export function SpeciesList() {
  const data = useLiveQuery(async () => summarize(await db.species.toArray(), await db.catches.toArray()))
  if (!data) return <Screen>{null}</Screen>

  const caught = data.filter((s) => s.catches.length).sort((a, b) => b.catches.length - a.catches.length)
  const total = caught.reduce((n, s) => n + s.catches.length, 0)

  return (
    <Screen>
      <header className="flex flex-col gap-1.5 pt-14">
        <span className="eyebrow">
          {caught.length} {caught.length === 1 ? 'Art' : 'Arten'} · {total} {total === 1 ? 'Fang' : 'Fänge'}
        </span>
        <h1 className="font-display text-[28px] font-medium leading-tight tracking-[-0.02em]">Meine Arten</h1>
      </header>

      {caught.length === 0 ? (
        <p className="mt-7 text-sm leading-relaxed text-muted">
          Hier erscheint jede Fischart, die du gefangen hast, mit deinem ersten Foto. Leg los über{' '}
          <a href="#/fang/neu" className="text-ink underline underline-offset-2">
            Fang erfassen
          </a>
          .
        </p>
      ) : (
        <div className="mt-7 grid grid-cols-2 gap-x-3.5 gap-y-6">
          {caught.map(({ species, catches, first, record }) => (
            <a key={species.id} href={`#/arten/${species.id}`} className="flex flex-col gap-2.5">
              <Photo blob={first?.thumb} alt={`Erster Fang: ${species.name}`} label={species.name} className="aspect-[4/5] w-full rounded-[14px]" />
              <div>
                <div className="font-display text-[17px] font-medium leading-tight tracking-[-0.01em]">{species.name}</div>
                <div className="mt-0.5 text-xs text-muted">
                  {catches.length} {catches.length === 1 ? 'Fang' : 'Fänge'} · Rekord {fmtLength(record!.length)}
                </div>
              </div>
            </a>
          ))}
        </div>
      )}
    </Screen>
  )
}
