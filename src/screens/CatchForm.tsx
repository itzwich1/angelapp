import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { addCatch, addSpecies, db, requestPersistentStorage, updateCatch, type Catch } from '../lib/db'
import { distance, fmtFactor, fmtNumber, fmtPoints, nowTime, parseNumber, todayIso } from '../lib/format'
import { calcPoints, factorOf, mismatch, mismatchText } from '../lib/tournament'
import { getCatchDraft, setCatchDraft } from '../lib/catchDraft'
import { processPhoto } from '../lib/image'
import { navigate } from '../lib/router'
import { takePendingPhoto } from '../lib/pendingPhoto'
import { useObjectUrl } from '../lib/useObjectUrl'
import { GalleryIcon } from '../components/Icons'
import { CameraButton } from '../components/CameraButton'
import { CameraIcon, ChevronDownIcon, CloseIcon, CupIcon, PinIcon } from '../components/Icons'
import { Screen } from '../components/Screen'
import { TournamentPicker } from '../components/TournamentPicker'

const NEW_SPECIES = '__new__'

type LocState = { status: 'idle' } | { status: 'loading' } | { status: 'ok'; lat: number; lng: number; acc: number } | { status: 'error'; msg: string }

export function CatchForm({ editId, forTournament }: { editId?: number; forTournament?: number }) {
  const species = useLiveQuery(() => db.species.orderBy('name').toArray())
  const knownWaters = useLiveQuery(async () => {
    const all = await db.catches.toArray()
    return all
  })

  const tournaments = useLiveQuery(() => db.tournaments.orderBy('end').toArray())

  // Zurück vom Anlegen eines Turniers: die begonnenen Eingaben wiederherstellen
  const [draft] = useState(() => (getCatchDraft()?.editId === editId ? getCatchDraft() : undefined))
  useEffect(() => setCatchDraft(undefined), [])

  const [loaded, setLoaded] = useState(editId === undefined || !!draft)
  const [photo, setPhoto] = useState<{ photo: Blob; thumb: Blob } | undefined>(draft?.photo)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [speciesId, setSpeciesId] = useState<string>(draft?.speciesId ?? '')
  const [newSpecies, setNewSpecies] = useState(draft?.newSpecies ?? '')
  const [length, setLength] = useState(draft?.length ?? '')
  const [weight, setWeight] = useState(draft?.weight ?? '')
  const [date, setDate] = useState(draft?.date ?? todayIso())
  const [time, setTime] = useState(draft?.time ?? nowTime())
  const [water, setWater] = useState(draft?.water ?? '')
  const [loc, setLoc] = useState<LocState>(draft?.location ? { status: 'ok', ...draft.location } : { status: 'idle' })
  /** undefined: Vorschlag übernehmen, null: bewusst kein Turnier */
  const [tournamentChoice, setTournamentChoice] = useState<number | null | undefined>(draft?.tournament)
  const [picking, setPicking] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const photoUrl = useObjectUrl(photo?.photo)

  // Foto übernehmen, das auf dem Dashboard aufgenommen wurde
  useEffect(() => {
    const pending = takePendingPhoto()
    if (pending) handlePhoto(pending)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Beim Bearbeiten bestehende Daten laden
  useEffect(() => {
    if (editId === undefined || draft) return
    db.catches.get(editId).then((c) => {
      if (!c) return navigate('/', true)
      if (c.photo && c.thumb) setPhoto({ photo: c.photo, thumb: c.thumb })
      setSpeciesId(String(c.speciesId))
      setLength(String(c.length).replace('.', ','))
      setWeight(c.weight ? String(c.weight).replace('.', ',') : '')
      setDate(c.date)
      setTime(c.time ?? '')
      setWater(c.water ?? '')
      if (c.lat !== undefined && c.lng !== undefined) setLoc({ status: 'ok', lat: c.lat, lng: c.lng, acc: 0 })
      setTournamentChoice(c.tournamentId ?? null)
      setLoaded(true)
    })
  }, [editId, draft])

  // Ohne Auswahl die zuletzt gefangene Art vorschlagen
  useEffect(() => {
    if (editId !== undefined || speciesId || !species) return
    db.catches
      .orderBy('createdAt')
      .last()
      .then((last) => setSpeciesId(String(last?.speciesId ?? species[0]?.id ?? NEW_SPECIES)))
  }, [species, speciesId, editId])

  const waters = useMemo(() => {
    const names = new Set<string>()
    knownWaters?.forEach((c) => c.water && names.add(c.water))
    return [...names].sort((a, b) => a.localeCompare(b, 'de'))
  }, [knownWaters])

  const info = { speciesId: speciesId && speciesId !== NEW_SPECIES ? Number(speciesId) : undefined, date, time: time || undefined }
  // Vorschlag: das Turnier, aus dem man kommt, sonst das passende, das als Erstes endet
  const fitting = tournaments?.filter((t) => date && !mismatch(t, info)) ?? []
  const suggested = fitting.find((t) => t.id === forTournament) ?? fitting[0]
  const tournament = tournamentChoice === undefined ? suggested : tournaments?.find((t) => t.id === tournamentChoice)
  const tournamentMismatch = tournament && mismatch(tournament, info)
  const cm = parseNumber(length)

  function createTournament() {
    setCatchDraft({
      editId,
      photo,
      speciesId,
      newSpecies,
      length,
      weight,
      date,
      time,
      water,
      location: loc.status === 'ok' ? { lat: loc.lat, lng: loc.lng, acc: loc.acc } : undefined,
      tournament: tournamentChoice,
    })
    navigate('/turniere/neu')
  }

  async function handlePhoto(file: File) {
    setPhotoBusy(true)
    setError('')
    try {
      setPhoto(await processPhoto(file))
    } catch {
      setError('Das Foto konnte nicht gelesen werden.')
    } finally {
      setPhotoBusy(false)
    }
  }

  function captureLocation() {
    if (!('geolocation' in navigator)) {
      setLoc({ status: 'error', msg: 'Standort wird von diesem Gerät nicht unterstützt.' })
      return
    }
    setLoc({ status: 'loading' })
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const here = { lat: pos.coords.latitude, lng: pos.coords.longitude }
        setLoc({ status: 'ok', ...here, acc: pos.coords.accuracy })
        // Gewässernamen aus einem früheren Fang in der Nähe (unter 1 km) übernehmen
        if (!water.trim() && knownWaters) {
          const near = knownWaters
            .filter((c) => c.water && c.lat !== undefined && c.lng !== undefined)
            .map((c) => ({ c, d: distance(here, { lat: c.lat!, lng: c.lng! }) }))
            .filter((x) => x.d < 1000)
            .sort((a, b) => a.d - b.d)[0]
          if (near) setWater(near.c.water!)
        }
      },
      (err) =>
        setLoc({
          status: 'error',
          msg: err.code === err.PERMISSION_DENIED ? 'Standortzugriff wurde nicht erlaubt.' : 'Standort konnte nicht ermittelt werden.',
        }),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    )
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    const len = parseNumber(length)
    const wt = weight.trim() ? parseNumber(weight) : undefined
    if (!len) return setError('Bitte die Länge in cm angeben.')
    if (weight.trim() && !wt) return setError('Das Gewicht ist keine gültige Zahl.')
    if (!date) return setError('Bitte ein Datum angeben.')
    if (!speciesId || (speciesId === NEW_SPECIES && !newSpecies.trim())) return setError('Bitte eine Fischart wählen oder anlegen.')

    setSaving(true)
    try {
      const sid = speciesId === NEW_SPECIES ? await addSpecies(newSpecies) : Number(speciesId)
      const record: Omit<Catch, 'id'> = {
        speciesId: sid,
        length: len,
        weight: wt,
        date,
        time: time || undefined,
        water: water.trim() || undefined,
        lat: loc.status === 'ok' ? loc.lat : undefined,
        lng: loc.status === 'ok' ? loc.lng : undefined,
        photo: photo?.photo,
        thumb: photo?.thumb,
        tournamentId: tournament?.id,
        createdAt: Date.now(),
      }
      if (editId !== undefined) {
        const { createdAt: _keep, ...changes } = record
        void _keep
        await updateCatch(editId, changes)
        navigate(`/fang/${editId}`, true)
      } else {
        const id = await addCatch(record)
        requestPersistentStorage()
        navigate(forTournament !== undefined && tournament?.id === forTournament ? `/turniere/${forTournament}` : `/fang/${id}`, true)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Speichern fehlgeschlagen.')
      setSaving(false)
    }
  }

  if (!loaded) return <Screen withTabs={false}>{null}</Screen>

  return (
    <Screen withTabs={false}>
      <header className="grid grid-cols-[44px_1fr_44px] items-center pt-12">
        <button
          type="button"
          aria-label="Schließen"
          onClick={() => (history.length > 1 ? history.back() : navigate('/'))}
          className="flex h-11 w-11 items-center text-muted"
        >
          <CloseIcon />
        </button>
        <h1 className="text-center font-display text-lg font-medium tracking-[-0.01em]">
          {editId !== undefined ? 'Fang bearbeiten' : 'Neuer Fang'}
        </h1>
        <span />
      </header>

      <CameraButton
        onPhoto={handlePhoto}
        ariaLabel={photo ? 'Foto neu aufnehmen' : 'Foto aufnehmen'}
        className="relative mt-4 flex aspect-[16/10] w-full items-center justify-center overflow-hidden rounded-2xl border border-line bg-surface text-muted"
      >
        {photoUrl ? (
          <>
            <img src={photoUrl} alt="Foto vom Fang" className="h-full w-full object-cover" />
            <span className="absolute right-3 bottom-3 flex h-9 w-9 items-center justify-center rounded-full bg-bg/70 text-ink backdrop-blur">
              <CameraIcon size={18} />
            </span>
          </>
        ) : (
          <span className="flex flex-col items-center gap-2 text-[13px]">
            <CameraIcon size={24} />
            {photoBusy ? 'Foto wird verarbeitet …' : 'Foto vom Fang aufnehmen'}
          </span>
        )}
      </CameraButton>
      <CameraButton
        source="gallery"
        onPhoto={handlePhoto}
        className="mt-1 flex min-h-11 items-center gap-2 text-[13px] text-muted"
      >
        <GalleryIcon size={18} />
        {photo ? 'Anderes Foto aus Galerie wählen' : 'Foto aus Galerie wählen'}
      </CameraButton>

      <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-5" noValidate>
        <label className="flex flex-col gap-1.5">
          <span className="eyebrow">Fischart</span>
          <div className="relative">
            <select value={speciesId} onChange={(e) => setSpeciesId(e.target.value)} className="field pr-6">
              {species?.map((s) => (
                <option key={s.id} value={s.id} className="bg-surface">
                  {s.name}
                </option>
              ))}
              <option value={NEW_SPECIES} className="bg-surface">
                + Neue Art anlegen
              </option>
            </select>
            <span className="pointer-events-none absolute top-2 right-0 text-muted">
              <ChevronDownIcon />
            </span>
          </div>
        </label>

        {speciesId === NEW_SPECIES && (
          <label className="flex flex-col gap-1.5">
            <span className="eyebrow">Name der neuen Art</span>
            <input
              autoFocus
              value={newSpecies}
              onChange={(e) => setNewSpecies(e.target.value)}
              placeholder="z. B. Rapfen"
              className="field"
              autoCapitalize="words"
            />
          </label>
        )}

        <div className="grid grid-cols-2 gap-5">
          <label className="flex flex-col gap-1.5">
            <span className="eyebrow">Länge (cm)</span>
            <input inputMode="decimal" value={length} onChange={(e) => setLength(e.target.value)} placeholder="82" className="field" required />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="eyebrow">Gewicht (kg)</span>
            <input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="optional" className="field" />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-5">
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="eyebrow">Datum</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="field min-h-[39px]" />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="eyebrow">Uhrzeit</span>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="field min-h-[39px]" />
          </label>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="eyebrow">Gewässer / Teich</span>
          <input
            value={water}
            onChange={(e) => setWater(e.target.value)}
            placeholder="z. B. Weißenstadter See"
            list="waters"
            className="field"
            autoCapitalize="words"
          />
          <datalist id="waters">
            {waters.map((w) => (
              <option key={w} value={w} />
            ))}
          </datalist>
        </label>

        <div className="-mt-2 flex flex-wrap items-center gap-x-3">
          <button
            type="button"
            onClick={captureLocation}
            className={`flex min-h-11 items-center gap-2 text-[13px] ${loc.status === 'ok' ? 'text-accent' : 'text-muted'}`}
          >
            <PinIcon />
            {loc.status === 'loading'
              ? 'Standort wird ermittelt …'
              : loc.status === 'ok'
                ? `Standort gespeichert · ${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}`
                : 'Aktuellen Standort verwenden'}
          </button>
          {loc.status === 'ok' && (
            <button type="button" onClick={() => setLoc({ status: 'idle' })} className="min-h-11 text-[13px] text-faint underline-offset-2 hover:underline">
              entfernen
            </button>
          )}
          {loc.status === 'error' && <span className="text-[13px] text-danger">{loc.msg}</span>}
        </div>

        <div className="flex flex-col gap-1.5">
          <span id="tournament-label" className="eyebrow">
            Zählt für Turnier
          </span>
          <button
            type="button"
            aria-haspopup="dialog"
            aria-labelledby="tournament-label tournament-value"
            onClick={() => setPicking(true)}
            className={`flex min-h-11 items-center gap-2.5 border-b border-field pb-1 text-left text-base ${tournament ? 'text-ink' : 'text-muted'}`}
          >
            <CupIcon size={20} />
            <span id="tournament-value" className="min-w-0 flex-1 truncate">
              {tournament?.name ?? 'Kein Turnier'}
            </span>
            <span className="text-muted">
              <ChevronDownIcon />
            </span>
          </button>
          {tournament && tournamentMismatch && (
            <p className="text-xs leading-relaxed text-danger">Dieser Fang bekommt keine Punkte: {mismatchText[tournamentMismatch]}.</p>
          )}
          {tournament && !tournamentMismatch && (
            <>
              {tournamentChoice === undefined && (
                <p className="text-xs leading-relaxed text-muted">Vorgeschlagen, weil Datum und Fischart zum Turnier passen.</p>
              )}
              <div
                aria-live="polite"
                className="mt-2.5 flex items-baseline justify-between gap-3 rounded-[14px] border border-accent-line px-4 py-3.5"
              >
                <span className="text-[13px] text-muted">
                  {cm ? `${fmtNumber(cm)} cm × ${fmtFactor(factorOf(tournament, info.speciesId))}` : 'Punkte erscheinen mit der Länge'}
                </span>
                <span className="shrink-0 font-display text-[22px] leading-tight text-accent">
                  {cm ? fmtPoints(calcPoints(cm, factorOf(tournament, info.speciesId))) : '–'}
                </span>
              </div>
            </>
          )}
        </div>

        <div className="fixed inset-x-0 bottom-0 z-10 bg-bg/95 pt-3 pb-[calc(env(safe-area-inset-bottom)+20px)] backdrop-blur">
          <div className="mx-auto max-w-md px-7">
            {error && (
              <p role="alert" className="pb-3 text-sm text-danger">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={saving || photoBusy || !tournaments}
              className="h-14 w-full rounded-[14px] bg-ink text-[15px] font-medium text-bg disabled:opacity-50"
            >
              {saving ? 'Wird gespeichert …' : 'Fang speichern'}
            </button>
          </div>
        </div>
      </form>

      {picking && (
        <TournamentPicker
          tournaments={tournaments ?? []}
          value={tournament?.id}
          info={info}
          onChange={setTournamentChoice}
          onClose={() => setPicking(false)}
          onCreate={createTournament}
        />
      )}
    </Screen>
  )
}
