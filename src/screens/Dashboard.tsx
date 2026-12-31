import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { fmtDate, fmtLength, longToday, monthName } from '../lib/format'
import { best, summarize } from '../lib/stats'
import { navigate } from '../lib/router'
import { setPendingPhoto } from '../lib/pendingPhoto'
import { CameraButton } from '../components/CameraButton'
import { CameraIcon, GalleryIcon, PinIcon } from '../components/Icons'
import { Screen } from '../components/Screen'

const display = 'font-display tracking-[-0.02em]'

export function Dashboard() {
  const data = useLiveQuery(async () => ({
    species: await db.species.toArray(),
    catches: await db.catches.toArray(),
  }))

  if (!data) return <Screen>{null}</Screen>

  const now = new Date()
  const year = String(now.getFullYear())
  const month = `${year}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const yearCount = data.catches.filter((c) => c.date.startsWith(year)).length
  const monthCount = data.catches.filter((c) => c.date.startsWith(month)).length
  const biggest = best(data.catches)
  const biggestSpecies = biggest && data.species.find((s) => s.id === biggest.speciesId)
  const records = summarize(data.species, data.catches)
    .filter((s) => s.record)
    .sort((a, b) => b.record!.length - a.record!.length)
  const lastWater = [...data.catches].sort((a, b) => b.createdAt - a.createdAt).find((c) => c.water)?.water

  const onPhoto = (file: File) => {
    setPendingPhoto(file)
    navigate('/fang/neu')
  }

  return (
    <Screen>
      <header className="flex items-start justify-between pt-14">
        <div className="flex flex-col gap-1.5">
          <span className="eyebrow">{longToday()}</span>
          <h1 className={`${display} text-[28px] font-medium leading-tight`}>Petri Heil</h1>
        </div>
        {lastWater && (
          <div className="flex max-w-[45%] items-center gap-1.5 pt-1 text-xs text-muted">
            <PinIcon size={14} />
            <span className="truncate">{lastWater}</span>
          </div>
        )}
      </header>

      <section aria-label="Statistik" className="mt-9">
        <div className="text-xs text-muted">Fänge {year}</div>
        <div className={`${display} mt-1 text-[72px] font-light leading-none tracking-[-0.04em]`}>{yearCount}</div>
        <div className="mt-5.5 grid grid-cols-2 border-t border-line">
          <div className="border-r border-line pt-4 pr-4">
            <div className="text-xs text-muted">Im {monthName(now)}</div>
            <div className={`${display} mt-1 text-[30px] font-light leading-tight`}>{monthCount}</div>
          </div>
          <div className="min-w-0 pt-4 pl-5">
            <div className="text-xs text-muted">Größter Fisch</div>
            {biggest ? (
              <a href={`#/fang/${biggest.id}`} className="block">
                <div className={`${display} mt-1 text-[30px] font-light leading-tight`}>
                  {new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(biggest.length)}{' '}
                  <span className="text-base text-muted">cm</span>
                </div>
                <div className="mt-0.5 truncate text-xs text-muted">
                  {biggestSpecies?.name}
                  {biggest.water ? ` · ${biggest.water}` : ''}
                </div>
              </a>
            ) : (
              <div className={`${display} mt-1 text-[30px] font-light leading-tight text-faint`}>–</div>
            )}
          </div>
        </div>
      </section>

      <section aria-label="Persönliche Rekorde" className="mt-9">
        <div className="flex items-baseline justify-between border-b border-line pb-2.5">
          <h2 className="eyebrow">Persönliche Rekorde</h2>
          <a href="#/arten" className="text-xs text-muted">
            Alle Arten
          </a>
        </div>
        {records.length === 0 ? (
          <p className="py-5 text-sm leading-relaxed text-muted">
            Noch keine Fänge. Fotografiere deinen ersten Fisch, dann erscheint hier dein Rekord pro Fischart.
          </p>
        ) : (
          records.map(({ species, record }) => (
            <a
              key={species.id}
              href={`#/arten/${species.id}`}
              className="flex items-center justify-between gap-4 border-b border-line-soft py-3 last:border-b-0"
            >
              <div className="min-w-0">
                <div className="text-[15px]">{species.name}</div>
                <div className="mt-0.5 truncate text-xs text-muted">
                  {[record!.water, fmtDate(record!.date)].filter(Boolean).join(' · ')}
                </div>
              </div>
              <div className={`${display} shrink-0 text-xl tracking-[-0.01em] text-accent`}>{fmtLength(record!.length)}</div>
            </a>
          ))
        )}
      </section>

      <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+84px)] z-10 bg-gradient-to-t from-bg via-bg/90 to-transparent pt-6 pb-6">
        <div className="mx-auto flex max-w-md gap-2.5 px-7">
          <CameraButton
            onPhoto={onPhoto}
            className="flex h-14 flex-1 items-center justify-center gap-2.5 rounded-[14px] bg-ink text-[15px] font-medium text-bg active:opacity-90"
          >
            <CameraIcon size={20} />
            Fang erfassen
          </CameraButton>
          <CameraButton
            source="gallery"
            onPhoto={onPhoto}
            ariaLabel="Fang mit Foto aus der Galerie erfassen"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[14px] border border-field bg-surface text-ink active:opacity-90"
          >
            <GalleryIcon size={22} />
          </CameraButton>
        </div>
      </div>
    </Screen>
  )
}
