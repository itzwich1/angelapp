import { useLiveQuery } from 'dexie-react-hooks'
import { db, deleteCatch } from '../lib/db'
import { fmtDate, fmtLength, fmtPoints, fmtWeight } from '../lib/format'
import { best } from '../lib/stats'
import { mismatch, pointsOf } from '../lib/tournament'
import { navigate } from '../lib/router'
import { Photo } from '../components/Photo'
import { BackIcon, PinIcon } from '../components/Icons'
import { Screen } from '../components/Screen'
import { ConfirmButton } from '../components/ConfirmButton'

export function CatchDetail({ id }: { id: number }) {
  const data = useLiveQuery(async () => {
    const c = await db.catches.get(id)
    if (!c) return null
    const species = await db.species.get(c.speciesId)
    const siblings = await db.catches.where('speciesId').equals(c.speciesId).toArray()
    const tournament = c.tournamentId === undefined ? undefined : await db.tournaments.get(c.tournamentId)
    const petri = (await db.sync.where('catchId').equals(id).first())?.petri
    return { c, species, tournament, petri, isRecord: best(siblings)?.id === c.id }
  }, [id])

  if (data === undefined) return <Screen>{null}</Screen>
  if (data === null)
    return (
      <Screen>
        <p className="pt-14 text-muted">Dieser Fang wurde gelöscht.</p>
      </Screen>
    )
  const { c, species, tournament, petri, isRecord } = data

  async function remove() {
    await deleteCatch(c.id)
    navigate(`/arten/${c.speciesId}`, true)
  }

  const rows: [string, string][] = [
    ['Länge', fmtLength(c.length)],
    ...(c.weight ? [['Gewicht', fmtWeight(c.weight)] as [string, string]] : []),
    ['Datum', fmtDate(c.date) + (c.time ? `, ${c.time} Uhr` : '')],
    ...(c.water ? [['Gewässer', c.water] as [string, string]] : []),
    ...(petri ? [['Petri!', `von ${petri} ${petri === 1 ? 'Freund' : 'Freunden'}`] as [string, string]] : []),
  ]

  return (
    <Screen>
      <a href={`#/arten/${c.speciesId}`} className="flex min-h-11 items-center gap-1.5 pt-12 text-[13px] text-muted">
        <BackIcon />
        {species?.name ?? 'Zurück'}
      </a>
      <div className="mt-1 flex items-center gap-3">
        <h1 className="font-display text-[32px] font-medium leading-tight tracking-[-0.02em]">{species?.name}</h1>
        {isRecord && (
          <span className="rounded border border-accent-line px-1.5 py-0.5 text-[10px] tracking-[0.14em] text-accent uppercase">Rekord</span>
        )}
      </div>

      <Photo blob={c.photo} alt={`Fang: ${species?.name ?? ''}`} className="mt-4.5 aspect-[4/3] w-full rounded-2xl" />

      <dl className="mt-5">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 border-b border-line-soft py-3">
            <dt className="text-sm text-muted">{k}</dt>
            <dd className="text-right text-[15px]">{v}</dd>
          </div>
        ))}
        {tournament && (
          <div className="flex justify-between gap-4 border-b border-line-soft py-3">
            <dt className="text-sm text-muted">Turnier</dt>
            <dd className="min-w-0 text-right text-[15px]">
              <a href={`#/turniere/${tournament.id}`} className="block truncate underline decoration-field underline-offset-4">
                {tournament.name}
              </a>
              <span className="mt-0.5 block text-xs text-accent">
                {mismatch(tournament, c) ? 'zählt nicht' : fmtPoints(pointsOf(tournament, c))}
              </span>
            </dd>
          </div>
        )}
      </dl>

      {c.lat !== undefined && c.lng !== undefined && (
        <a
          href={`https://www.openstreetmap.org/?mlat=${c.lat}&mlon=${c.lng}#map=15/${c.lat}/${c.lng}`}
          target="_blank"
          rel="noreferrer"
          className="mt-2 flex min-h-11 items-center gap-2 text-[13px] text-muted"
        >
          <PinIcon />
          Fangplatz auf der Karte · {c.lat.toFixed(4)}, {c.lng.toFixed(4)}
        </a>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-x-6">
        <a href={`#/fang/${c.id}/bearbeiten`} className="flex min-h-11 items-center text-sm text-ink">
          Bearbeiten
        </a>
        <ConfirmButton label="Löschen" question="Fang samt Foto löschen?" onConfirm={remove} />
      </div>
    </Screen>
  )
}
