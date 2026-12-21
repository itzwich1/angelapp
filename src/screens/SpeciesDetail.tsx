import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { fmtDate, fmtLength, fmtWeight } from '../lib/format'
import { summarize, byDateDesc } from '../lib/stats'
import { navigate } from '../lib/router'
import { Photo } from '../components/Photo'
import { BackIcon } from '../components/Icons'
import { Screen } from '../components/Screen'
import { ConfirmButton } from '../components/ConfirmButton'

const statValue = 'mt-0.5 font-display text-2xl font-light tracking-[-0.02em]'

export function SpeciesDetail({ id }: { id: number }) {
  const data = useLiveQuery(async () => {
    const s = await db.species.get(id)
    if (!s) return null
    return summarize([s], await db.catches.where('speciesId').equals(id).toArray())[0]
  }, [id])

  if (data === undefined) return <Screen>{null}</Screen>
  if (data === null)
    return (
      <Screen>
        <p className="pt-14 text-muted">Diese Fischart gibt es nicht mehr.</p>
      </Screen>
    )

  const { species, catches, record, avg } = data
  const list = [...catches].sort(byDateDesc)

  async function removeSpecies() {
    await db.species.delete(species.id)
    navigate('/arten', true)
  }

  return (
    <Screen>
      <a href="#/arten" className="-mb-1 flex min-h-11 items-center gap-1.5 self-start pt-12 text-[13px] text-muted">
        <BackIcon />
        Meine Arten
      </a>
      <h1 className="mt-1 font-display text-[32px] font-medium leading-tight tracking-[-0.02em]">{species.name}</h1>

      {record ? (
        <>
          <a href={`#/fang/${record.id}`} className="mt-4.5 block">
            <Photo blob={record.photo} alt={`Rekordfang ${species.name}`} label="Rekordfang" className="aspect-video w-full rounded-2xl" />
          </a>
          <div className="mt-4.5 grid grid-cols-3 border-y border-line">
            <div className="py-3">
              <div className="text-xs text-muted">Fänge</div>
              <div className={statValue}>{catches.length}</div>
            </div>
            <div className="border-l border-line py-3 pl-4">
              <div className="text-xs text-muted">Rekord</div>
              <div className={`${statValue} text-accent`}>{fmtLength(record.length)}</div>
            </div>
            <div className="border-l border-line py-3 pl-4">
              <div className="text-xs text-muted">Schnitt</div>
              <div className={statValue}>{fmtLength(Math.round(avg! * 10) / 10)}</div>
            </div>
          </div>

          <h2 className="eyebrow mt-5.5 mb-0.5">Alle Fänge</h2>
          <ul>
            {list.map((c) => (
              <li key={c.id} className="border-b border-line-soft last:border-b-0">
                <a href={`#/fang/${c.id}`} className="flex items-center gap-3.5 py-2.5">
                  <Photo blob={c.thumb} alt="" label="Foto" className="h-14 w-14 shrink-0 rounded-[10px] [&_span]:text-[9px]" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[15px]">
                      {fmtLength(c.length)}
                      {c.weight ? ` · ${fmtWeight(c.weight)}` : ''}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-muted">{[c.water, fmtDate(c.date)].filter(Boolean).join(' · ')}</div>
                  </div>
                  {c.id === record.id && (
                    <span className="rounded border border-accent-line px-1.5 py-0.5 text-[10px] tracking-[0.14em] text-accent uppercase">Rekord</span>
                  )}
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="mt-6 text-sm leading-relaxed text-muted">
          <p>Noch kein {species.name} gefangen.</p>
          <div className="mt-4">
            <ConfirmButton label="Fischart entfernen" question={`„${species.name}“ entfernen?`} onConfirm={removeSpecies} />
          </div>
        </div>
      )}
    </Screen>
  )
}
