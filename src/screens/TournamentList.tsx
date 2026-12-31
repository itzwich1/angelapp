import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Tournament } from '../lib/db'
import { fmtNumber, fmtPoints, fmtRange } from '../lib/format'
import { standing, statusOf, timeUntil } from '../lib/tournament'
import { PlusIcon } from '../components/Icons'
import { Screen } from '../components/Screen'
import { Stats } from '../components/Stats'

const meta = (t: Tournament) => [fmtRange(t.start, t.end), t.water].filter(Boolean).join(' · ')

export function TournamentList() {
  const data = useLiveQuery(async () => {
    const catches = await db.catches.where('tournamentId').above(0).toArray()
    return (await db.tournaments.toArray()).map((t) => ({
      t,
      status: statusOf(t),
      ...standing(t, catches.filter((c) => c.tournamentId === t.id)),
    }))
  })
  if (!data) return <Screen>{null}</Screen>

  const running = data.filter((x) => x.status === 'running').sort((a, b) => a.t.end.localeCompare(b.t.end))
  const planned = data.filter((x) => x.status === 'planned').sort((a, b) => a.t.start.localeCompare(b.t.start))
  const finished = data.filter((x) => x.status === 'finished').sort((a, b) => b.t.end.localeCompare(a.t.end))
  const summary = [
    running.length && `${running.length} ${running.length === 1 ? 'läuft' : 'laufen'}`,
    planned.length && `${planned.length} geplant`,
    !running.length && !planned.length && finished.length && `${finished.length} beendet`,
  ].filter(Boolean)

  const row = (t: Tournament, info: string, value: string, valueClass: string) => (
    <a
      key={t.id}
      href={`#/turniere/${t.id}`}
      className="flex items-center justify-between gap-4 border-b border-line-soft py-3.5 last:border-b-0"
    >
      <div className="min-w-0">
        <div className="truncate text-[15px]">{t.name}</div>
        <div className="mt-0.5 truncate text-xs text-muted">{info}</div>
      </div>
      <div className={`shrink-0 font-display ${valueClass}`}>{value}</div>
    </a>
  )

  return (
    <Screen>
      <header className="flex flex-col gap-1.5 pt-14">
        <span className="eyebrow">{summary.length ? summary.join(' · ') : 'Noch keine'}</span>
        <h1 className="font-display text-[28px] font-medium leading-tight tracking-[-0.02em]">Turniere</h1>
      </header>

      {data.length === 0 && (
        <p className="mt-7 text-sm leading-relaxed text-muted">
          Lege ein Turnier an und bestimme, welche Fische wie viele Punkte bringen. Deine Fänge kannst du dann diesem Turnier zuordnen.
        </p>
      )}

      {running.map(({ t, count, points }) => (
        <a key={t.id} href={`#/turniere/${t.id}`} className="mt-8 block">
          <div className="flex items-center justify-between gap-3">
            <h2 className="min-w-0 truncate font-display text-2xl font-medium tracking-[-0.02em]">{t.name}</h2>
            <span className="badge shrink-0">Läuft</span>
          </div>
          <div className="mt-1 mb-4.5 truncate text-[13px] text-muted">{meta(t)}</div>
          <Stats
            items={[
              { label: 'Fänge', value: String(count) },
              { label: 'Punkte', value: fmtNumber(points), accent: true },
              { label: 'Noch', value: timeUntil(t.end) },
            ]}
          />
        </a>
      ))}

      {planned.length > 0 && (
        <section className="mt-8.5">
          <h2 className="eyebrow border-b border-line pb-2.5">Geplant</h2>
          {planned.map(({ t }) => row(t, meta(t), `in ${timeUntil(t.start).replace(/Tage$/, 'Tagen')}`, 'text-sm text-muted'))}
        </section>
      )}

      {finished.length > 0 && (
        <section className="mt-7.5">
          <h2 className="eyebrow border-b border-line pb-2.5">Beendet</h2>
          {finished.map(({ t, count, points }) =>
            row(t, `${fmtRange(t.start, t.end)} · ${count} ${count === 1 ? 'Fang' : 'Fänge'}`, fmtPoints(points), 'text-lg text-accent'),
          )}
        </section>
      )}

      <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+84px)] z-10 bg-gradient-to-t from-bg via-bg/90 to-transparent pt-6 pb-6">
        <div className="mx-auto max-w-md px-7">
          <a
            href="#/turniere/neu"
            className="flex h-14 w-full items-center justify-center gap-2.5 rounded-[14px] bg-ink text-[15px] font-medium text-bg active:opacity-90"
          >
            <PlusIcon />
            Turnier anlegen
          </a>
        </div>
      </div>
    </Screen>
  )
}
