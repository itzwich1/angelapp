import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Catch } from '../lib/db'
import { fmtDate, fmtLength, fmtPoints, fmtWeight } from '../lib/format'
import { byDateDesc } from '../lib/stats'
import { mismatch, mismatchText, pointsOf } from '../lib/tournament'
import { navigate } from '../lib/router'
import { CloseIcon } from '../components/Icons'
import { Photo } from '../components/Photo'
import { Screen } from '../components/Screen'

export function TournamentAssign({ id }: { id: number }) {
  const data = useLiveQuery(async () => {
    const t = await db.tournaments.get(id)
    if (!t) return null
    return { t, tournaments: await db.tournaments.toArray(), catches: await db.catches.toArray(), species: await db.species.toArray() }
  }, [id])
  /** Nur die Änderungen gegenüber dem gespeicherten Stand */
  const [changed, setChanged] = useState<Record<number, boolean>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  if (data === undefined) return <Screen withTabs={false}>{null}</Screen>
  if (data === null)
    return (
      <Screen withTabs={false}>
        <p className="pt-14 text-muted">Dieses Turnier wurde gelöscht.</p>
      </Screen>
    )

  const { t, tournaments, catches, species } = data
  const rated = catches.map((c) => ({ c, reason: mismatch(t, c) })).sort((a, b) => byDateDesc(a.c, b.c))
  const fitting = rated.filter((x) => !x.reason).map((x) => x.c)
  // Fänge außerhalb des Zeitraums wären das halbe Fangbuch, deshalb nur solche, die schon zugeordnet sind
  const excluded = rated.filter((x) => x.reason === 'species' || (x.reason && x.c.tournamentId === id))
  const isOn = (c: Catch) => changed[c.id] ?? c.tournamentId === id
  const count = fitting.filter(isOn).length

  const title = (c: Catch) =>
    [species.find((s) => s.id === c.speciesId)?.name ?? 'Unbekannte Art', fmtLength(c.length), c.weight && fmtWeight(c.weight)]
      .filter(Boolean)
      .join(' · ')
  const otherName = (c: Catch) =>
    c.tournamentId !== undefined && c.tournamentId !== id ? tournaments.find((x) => x.id === c.tournamentId)?.name : undefined

  async function save() {
    setSaving(true)
    try {
      await db.transaction('rw', db.catches, async () => {
        for (const c of fitting) {
          const on = isOn(c)
          if (on !== (c.tournamentId === id)) await db.catches.update(c.id, { tournamentId: on ? id : undefined })
        }
      })
      navigate(`/turniere/${id}`, true)
    } catch {
      setError('Speichern fehlgeschlagen.')
      setSaving(false)
    }
  }

  const photo = (c: Catch) => <Photo blob={c.thumb} alt="" label="Foto" className="h-14 w-14 shrink-0 rounded-[10px] [&_span]:text-[9px]" />

  return (
    <Screen withTabs={false}>
      <header className="grid grid-cols-[44px_1fr_44px] items-center pt-12">
        <button
          type="button"
          aria-label="Schließen"
          onClick={() => (history.length > 1 ? history.back() : navigate(`/turniere/${id}`))}
          className="flex h-11 w-11 items-center text-muted"
        >
          <CloseIcon />
        </button>
        <div className="min-w-0 text-center">
          <h1 className="font-display text-lg font-medium tracking-[-0.01em]">Fänge zuordnen</h1>
          <div className="mt-0.5 truncate text-xs text-muted">{t.name}</div>
        </div>
        <span />
      </header>

      <section className="mt-6.5">
        <h2 className="eyebrow border-b border-line pb-2.5">Passen zum Turnier</h2>
        {fitting.length === 0 && (
          <p className="py-4 text-sm leading-relaxed text-muted">Im Zeitraum des Turniers gibt es noch keinen passenden Fang.</p>
        )}
        {fitting.map((c) => {
          const other = otherName(c)
          return (
            <label key={c.id} className="flex items-center gap-3.5 border-b border-line-soft py-2.5">
              {photo(c)}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px]">{title(c)}</span>
                <span className="mt-0.5 block text-xs text-muted">
                  {fmtDate(c.date)} · {fmtPoints(pointsOf(t, c))}
                </span>
                {other && (
                  <span className="mt-0.5 block text-xs text-accent">
                    {isOn(c) ? `Wechselt von „${other}“ hierher` : `Zählt bisher für „${other}“`}
                  </span>
                )}
              </span>
              <input
                type="checkbox"
                checked={isOn(c)}
                onChange={(e) => {
                  const on = e.target.checked
                  setChanged((prev) => ({ ...prev, [c.id]: on }))
                }}
                className="choice"
              />
            </label>
          )
        })}
      </section>

      {excluded.length > 0 && (
        <section className="mt-7.5">
          <h2 className="eyebrow border-b border-line pb-2.5">Zählen nicht</h2>
          <ul>
            {excluded.map(({ c, reason }) => (
              <li key={c.id} className="flex items-center gap-3.5 border-b border-line-soft py-2.5 text-muted">
                {photo(c)}
                <div className="min-w-0">
                  <div className="truncate text-[15px]">{title(c)}</div>
                  <div className="mt-0.5 text-xs">
                    {fmtDate(c.date)} · {mismatchText[reason!]}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="fixed inset-x-0 bottom-0 z-10 bg-bg/95 pt-3 pb-[calc(env(safe-area-inset-bottom)+20px)] backdrop-blur">
        <div className="mx-auto max-w-md px-7">
          {error && (
            <p role="alert" className="pb-3 text-sm text-danger">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={save}
            disabled={saving || fitting.length === 0}
            className="h-14 w-full rounded-[14px] bg-ink text-[15px] font-medium text-bg disabled:opacity-50"
          >
            {count === 0 ? 'Ohne Fänge speichern' : count === 1 ? '1 Fang übernehmen' : `${count} Fänge übernehmen`}
          </button>
        </div>
      </div>
    </Screen>
  )
}
