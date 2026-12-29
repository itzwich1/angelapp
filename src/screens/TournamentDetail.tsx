import type { ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, deleteTournament } from '../lib/db'
import { fmtDate, fmtFactor, fmtLength, fmtNumber, fmtPoints, fmtWeight } from '../lib/format'
import { byDateDesc } from '../lib/stats'
import { factorOf, mismatch, mismatchText, pointsOf, standing, statusOf, timeUntil } from '../lib/tournament'
import { navigate } from '../lib/router'
import { setPendingPhoto } from '../lib/pendingPhoto'
import { CameraButton } from '../components/CameraButton'
import { ConfirmButton } from '../components/ConfirmButton'
import { FriendsLater } from '../components/FriendsLater'
import { BackIcon, CameraIcon } from '../components/Icons'
import { Photo } from '../components/Photo'
import { Screen } from '../components/Screen'
import { Stats } from '../components/Stats'

const STATUS_LABEL = { running: 'Läuft', planned: 'Geplant', finished: 'Beendet' }

const fmtMoment = (iso: string) => `${fmtDate(iso.slice(0, 10))}, ${iso.slice(11)} Uhr`

export function TournamentDetail({ id }: { id: number }) {
  const data = useLiveQuery(async () => {
    const t = await db.tournaments.get(id)
    if (!t) return null
    return {
      t,
      catches: await db.catches.where('tournamentId').equals(id).toArray(),
      species: await db.species.orderBy('name').toArray(),
    }
  }, [id])

  if (data === undefined) return <Screen>{null}</Screen>
  if (data === null)
    return (
      <Screen>
        <p className="pt-14 text-muted">Dieses Turnier wurde gelöscht.</p>
      </Screen>
    )

  const { t, catches, species } = data
  const status = statusOf(t)
  const { count, points } = standing(t, catches)
  const list = catches
    .map((c) => ({ c, reason: mismatch(t, c), points: pointsOf(t, c) }))
    .sort((a, b) => b.points - a.points || byDateDesc(a.c, b.c))
  const nameOf = (speciesId: number) => species.find((s) => s.id === speciesId)?.name ?? 'Unbekannte Art'
  const rated = species.filter((s) => t.allSpecies || s.id in t.factors)

  const time =
    status === 'running'
      ? { label: 'Noch', value: timeUntil(t.end) }
      : status === 'planned'
        ? { label: 'Beginnt in', value: timeUntil(t.start).replace(/Tage$/, 'Tagen') }
        : { label: 'Beendet am', value: fmtDate(t.end.slice(0, 10)).slice(0, 6) }

  const rules: [string, ReactNode][] = [
    ['Beginn', fmtMoment(t.start)],
    ['Ende', fmtMoment(t.end)],
    ...(t.water ? [['Gewässer', t.water] as [string, ReactNode]] : []),
    ['Multiplikatoren', rated.map((s) => <div key={s.id}>{`${s.name} × ${fmtFactor(factorOf(t, s.id))}`}</div>)],
    ['Wertung', t.scoring === 'best' ? 'Bester Fang' : 'Gesamtpunkte'],
  ]

  const onPhoto = (file: File) => {
    setPendingPhoto(file)
    navigate(`/fang/neu/${id}`)
  }

  async function remove() {
    await deleteTournament(id)
    navigate('/turniere', true)
  }

  return (
    <Screen>
      <a href="#/turniere" className="flex min-h-11 items-center gap-1.5 pt-12 text-[13px] text-muted">
        <BackIcon />
        Turniere
      </a>
      <div className="mt-1 flex items-center gap-3">
        <h1 className="min-w-0 font-display text-[32px] font-medium leading-tight tracking-[-0.02em] wrap-break-word">{t.name}</h1>
        <span className="badge shrink-0">{STATUS_LABEL[status]}</span>
      </div>

      <div className="mt-4.5">
        <Stats items={[{ label: 'Fänge', value: String(count) }, { label: 'Punkte', value: fmtNumber(points), accent: true }, time]} />
      </div>

      {status !== 'planned' && (
        <div className="mt-5.5 flex flex-col gap-2.5">
          {status === 'running' && (
            <CameraButton
              onPhoto={onPhoto}
              className="flex h-14 w-full items-center justify-center gap-2.5 rounded-[14px] bg-ink text-[15px] font-medium text-bg active:opacity-90"
            >
              <CameraIcon size={20} />
              Fang erfassen
            </CameraButton>
          )}
          <a href={`#/turniere/${id}/zuordnen`} className="flex h-13 items-center justify-center rounded-[14px] border border-field text-[15px]">
            Vorhandene Fänge zuordnen
          </a>
        </div>
      )}

      <section className="mt-8.5">
        <h2 className="eyebrow border-b border-line pb-2.5">Rangliste</h2>
        <div className="flex items-center gap-4 py-3.5">
          <span className="font-display text-xl font-light text-muted">1</span>
          <span className="flex-1 text-[15px]">Du</span>
          <span className="font-display text-xl text-accent">{fmtPoints(points)}</span>
        </div>
        <FriendsLater />
      </section>

      <section className="mt-8.5">
        <h2 className="eyebrow border-b border-line pb-2.5">Fänge im Turnier</h2>
        {list.length === 0 ? (
          <p className="py-4 text-sm leading-relaxed text-muted">
            {status === 'planned' ? 'Sobald das Turnier läuft, kannst du hier Fänge sammeln.' : 'Noch kein Fang für dieses Turnier.'}
          </p>
        ) : (
          <ul>
            {list.map(({ c, reason, points }) => (
              <li key={c.id} className="border-b border-line-soft last:border-b-0">
                <a href={`#/fang/${c.id}`} className="flex items-center gap-3.5 py-2.5">
                  <Photo blob={c.thumb} alt="" label="Foto" className="h-14 w-14 shrink-0 rounded-[10px] [&_span]:text-[9px]" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px]">
                      {[nameOf(c.speciesId), fmtLength(c.length), c.weight && fmtWeight(c.weight)].filter(Boolean).join(' · ')}
                    </div>
                    <div className={`mt-0.5 truncate text-xs ${reason ? 'text-danger' : 'text-muted'}`}>
                      {fmtDate(c.date)} · {reason ? mismatchText[reason] : `${fmtNumber(c.length)} × ${fmtFactor(factorOf(t, c.speciesId))}`}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className={`font-display text-lg leading-tight ${reason ? 'text-muted' : 'text-accent'}`}>{fmtNumber(points)}</div>
                    <div className="text-[11px] text-muted">{points === 1 ? 'Punkt' : 'Punkte'}</div>
                  </div>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8.5">
        <div className="flex items-baseline justify-between border-b border-line pb-2.5">
          <h2 className="eyebrow">Regeln</h2>
          <a href={`#/turniere/${id}/bearbeiten`} className="-my-3.5 py-3.5 pl-4 text-xs text-muted">
            Bearbeiten
          </a>
        </div>
        <dl>
          {rules.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 border-b border-line-soft py-3">
              <dt className="text-sm text-muted">{k}</dt>
              <dd className="text-right text-[15px]">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="mt-6">
        <ConfirmButton label="Turnier löschen" question="Turnier löschen? Deine Fänge bleiben im Fangbuch." onConfirm={remove} />
      </div>
    </Screen>
  )
}
