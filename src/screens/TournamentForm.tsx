import { useEffect, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, requestPersistentStorage, type Tournament } from '../lib/db'
import { fmtFactor, fmtPoints, parseNumber, todayIso } from '../lib/format'
import { calcPoints } from '../lib/tournament'
import { getCatchDraft, setCatchDraft } from '../lib/catchDraft'
import { navigate } from '../lib/router'
import { CloseIcon } from '../components/Icons'
import { FriendsLater } from '../components/FriendsLater'
import { Screen } from '../components/Screen'

const SCORING: { value: Tournament['scoring']; name: string; info: string }[] = [
  { value: 'total', name: 'Gesamtpunkte', info: 'Die Punkte aller Fänge werden addiert' },
  { value: 'best', name: 'Bester Fang', info: 'Nur der Fang mit den meisten Punkten zählt' },
]

export function TournamentForm({ editId }: { editId?: number }) {
  const species = useLiveQuery(() => db.species.orderBy('name').toArray())
  const waters = useLiveQuery(async () => {
    const names = (await db.catches.toArray()).flatMap((c) => c.water ?? [])
    return [...new Set(names)].sort((a, b) => a.localeCompare(b, 'de'))
  })

  const [loaded, setLoaded] = useState(editId === undefined)
  const [name, setName] = useState('')
  const [startDate, setStartDate] = useState(todayIso())
  const [startTime, setStartTime] = useState('06:00')
  const [endDate, setEndDate] = useState(todayIso())
  const [endTime, setEndTime] = useState('18:00')
  const [water, setWater] = useState('')
  /** Leere Auswahl bedeutet: alle Arten zählen */
  const [selected, setSelected] = useState<number[]>([])
  const [factors, setFactors] = useState<Record<number, string>>({})
  const [scoring, setScoring] = useState<Tournament['scoring']>('total')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (editId === undefined) return
    db.tournaments.get(editId).then((t) => {
      if (!t) return navigate('/turniere', true)
      setName(t.name)
      setStartDate(t.start.slice(0, 10))
      setStartTime(t.start.slice(11))
      setEndDate(t.end.slice(0, 10))
      setEndTime(t.end.slice(11))
      setWater(t.water ?? '')
      setSelected(t.allSpecies ? [] : Object.keys(t.factors).map(Number))
      setFactors(Object.fromEntries(Object.entries(t.factors).map(([id, f]) => [id, fmtFactor(f)])))
      setScoring(t.scoring)
      setLoaded(true)
    })
  }, [editId])

  if (!loaded || !species) return <Screen withTabs={false}>{null}</Screen>

  const chosen = species.filter((s) => selected.includes(s.id))
  const all = chosen.length === 0
  const counting = all ? species : chosen
  const factorText = (id: number) => factors[id] ?? '1,0'

  const toggle = (id: number) => setSelected((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))

  function changeStartDate(value: string) {
    setStartDate(value)
    if (value > endDate) setEndDate(value)
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!name.trim()) return setError('Bitte einen Namen eingeben.')
    if (!startDate || !startTime || !endDate || !endTime) return setError('Bitte Beginn und Ende mit Uhrzeit angeben.')
    const start = `${startDate}T${startTime}`
    const end = `${endDate}T${endTime}`
    if (end <= start) return setError('Das Ende muss nach dem Beginn liegen.')

    const parsed: Record<number, number> = {}
    for (const s of counting) {
      const f = parseNumber(factorText(s.id))
      if (!f) return setError(`Der Multiplikator für ${s.name} muss größer als 0 sein.`)
      parsed[s.id] = f
    }

    setSaving(true)
    try {
      const record = { name: name.trim(), start, end, water: water.trim() || undefined, allSpecies: all, factors: parsed, scoring }
      if (editId !== undefined) {
        await db.tournaments.update(editId, record)
        navigate(`/turniere/${editId}`, true)
        return
      }
      const id = (await db.tournaments.add({ ...record, createdAt: Date.now() } as Tournament)) as number
      requestPersistentStorage()
      const draft = getCatchDraft()
      if (draft) {
        // Aus dem Fang-Formular gekommen: dorthin zurück, das neue Turnier ist gewählt
        setCatchDraft({ ...draft, tournament: id })
        history.back()
      } else {
        navigate(`/turniere/${id}`, true)
      }
    } catch {
      setError('Speichern fehlgeschlagen.')
      setSaving(false)
    }
  }

  const chip = (on: boolean) => `min-h-11 rounded-full border px-4 text-sm ${on ? 'border-ink bg-ink text-bg' : 'border-field text-ink'}`

  return (
    <Screen withTabs={false}>
      <header className="grid grid-cols-[44px_1fr_44px] items-center pt-12">
        <button
          type="button"
          aria-label="Schließen"
          onClick={() => (history.length > 1 ? history.back() : navigate('/turniere'))}
          className="flex h-11 w-11 items-center text-muted"
        >
          <CloseIcon />
        </button>
        <h1 className="text-center font-display text-lg font-medium tracking-[-0.01em]">
          {editId !== undefined ? 'Turnier bearbeiten' : 'Neues Turnier'}
        </h1>
        <span />
      </header>

      <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-6" noValidate>
        <label className="flex flex-col gap-1.5">
          <span className="eyebrow">Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Vereinspokal" className="field" autoCapitalize="words" />
        </label>

        <div className="grid grid-cols-2 gap-5">
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="eyebrow">Beginn</span>
            <input type="date" value={startDate} onChange={(e) => changeStartDate(e.target.value)} className="field min-h-[39px]" />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="eyebrow">Uhrzeit</span>
            <input
              type="time"
              aria-label="Uhrzeit Beginn"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="field min-h-[39px]"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-5">
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="eyebrow">Ende</span>
            <input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} className="field min-h-[39px]" />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="eyebrow">Uhrzeit</span>
            <input
              type="time"
              aria-label="Uhrzeit Ende"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="field min-h-[39px]"
            />
          </label>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="eyebrow">Gewässer / Teich</span>
          <input
            value={water}
            onChange={(e) => setWater(e.target.value)}
            placeholder="optional"
            list="tournament-waters"
            className="field"
            autoCapitalize="words"
          />
          <datalist id="tournament-waters">
            {waters?.map((w) => (
              <option key={w} value={w} />
            ))}
          </datalist>
        </label>

        <fieldset className="mt-1.5 min-w-0">
          <legend className="eyebrow">Welche Fische zählen?</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" aria-pressed={all} onClick={() => setSelected([])} className={chip(all)}>
              Alle Arten
            </button>
            {species.map((s) => {
              const on = selected.includes(s.id)
              return (
                <button key={s.id} type="button" aria-pressed={on} onClick={() => toggle(s.id)} className={chip(on)}>
                  {s.name}
                </button>
              )
            })}
          </div>
        </fieldset>

        <section className="mt-1.5">
          <h2 className="eyebrow">Punkte je Fischart</h2>
          <p className="mt-2 mb-1.5 text-xs text-muted">Länge in cm × Multiplikator = Punkte</p>
          {counting.map((s) => {
            const f = parseNumber(factorText(s.id))
            return (
              <label key={s.id} className="flex min-h-14 items-center gap-3 border-b border-line-soft">
                <span className="min-w-0 flex-1 truncate text-[15px]">{s.name}</span>
                <span aria-hidden="true" className="text-muted">
                  ×
                </span>
                <input
                  inputMode="decimal"
                  aria-label={`Multiplikator ${s.name}`}
                  value={factorText(s.id)}
                  onChange={(e) => setFactors((all) => ({ ...all, [s.id]: e.target.value }))}
                  className="h-11 w-16 rounded-[10px] border border-field bg-surface text-center text-base text-accent"
                />
                <span className="w-[118px] shrink-0 text-right text-xs text-muted">{f ? `50 cm = ${fmtPoints(calcPoints(50, f))}` : '–'}</span>
              </label>
            )
          })}
        </section>

        <fieldset className="mt-1.5 min-w-0">
          <legend className="eyebrow">Wertung</legend>
          <div className="mt-1">
            {SCORING.map((o) => (
              <label key={o.value} className="flex min-h-11 items-center gap-3.5 border-b border-line-soft py-2.5">
                <input type="radio" name="scoring" checked={scoring === o.value} onChange={() => setScoring(o.value)} className="choice" />
                <span>
                  <span className="block text-[15px]">{o.name}</span>
                  <span className="mt-0.5 block text-xs text-muted">{o.info}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <section className="mt-1.5">
          <h2 className="eyebrow mb-3">Teilnehmer</h2>
          <FriendsLater />
        </section>

        <div className="fixed inset-x-0 bottom-0 z-10 bg-bg/95 pt-3 pb-[calc(env(safe-area-inset-bottom)+20px)] backdrop-blur">
          <div className="mx-auto max-w-md px-7">
            {error && (
              <p role="alert" className="pb-3 text-sm text-danger">
                {error}
              </p>
            )}
            <button type="submit" disabled={saving} className="h-14 w-full rounded-[14px] bg-ink text-[15px] font-medium text-bg disabled:opacity-50">
              {saving ? 'Wird gespeichert …' : editId !== undefined ? 'Änderungen speichern' : 'Turnier anlegen'}
            </button>
          </div>
        </div>
      </form>
    </Screen>
  )
}
