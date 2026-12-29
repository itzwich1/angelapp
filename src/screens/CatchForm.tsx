import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { addSpecies, db, requestPersistentStorage, type Catch } from '../lib/db'
import { distance, nowTime, parseNumber, todayIso } from '../lib/format'
import { processPhoto } from '../lib/image'
import { navigate } from '../lib/router'
import { takePendingPhoto } from '../lib/pendingPhoto'
import { useObjectUrl } from '../lib/useObjectUrl'
import { GalleryIcon } from '../components/Icons'
import { CameraButton } from '../components/CameraButton'
import { CameraIcon, ChevronDownIcon, CloseIcon, PinIcon } from '../components/Icons'
import { Screen } from '../components/Screen'

const NEW_SPECIES = '__new__'

type LocState = { status: 'idle' } | { status: 'loading' } | { status: 'ok'; lat: number; lng: number; acc: number } | { status: 'error'; msg: string }

export function CatchForm({ editId }: { editId?: number }) {
  const species = useLiveQuery(() => db.species.orderBy('name').toArray())
  const knownWaters = useLiveQuery(async () => {
    const all = await db.catches.toArray()
    return all
  })

  const [loaded, setLoaded] = useState(editId === undefined)
  const [photo, setPhoto] = useState<{ photo: Blob; thumb: Blob }>()
  const [photoBusy, setPhotoBusy] = useState(false)
  const [speciesId, setSpeciesId] = useState<string>('')
  const [newSpecies, setNewSpecies] = useState('')
  const [length, setLength] = useState('')
  const [weight, setWeight] = useState('')
  const [date, setDate] = useState(todayIso())
  const [time, setTime] = useState(nowTime())
  const [water, setWater] = useState('')
  const [loc, setLoc] = useState<LocState>({ status: 'idle' })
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
    if (editId === undefined) return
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
      setLoaded(true)
    })
  }, [editId])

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
        createdAt: Date.now(),
      }
      if (editId !== undefined) {
        const { createdAt: _keep, ...changes } = record
        void _keep
        await db.catches.update(editId, changes)
        navigate(`/fang/${editId}`, true)
      } else {
        const id = await db.catches.add(record as Catch)
        requestPersistentStorage()
        navigate(`/fang/${id}`, true)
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

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}

        <div className="fixed inset-x-0 bottom-0 z-10 bg-bg/95 pt-3 pb-[calc(env(safe-area-inset-bottom)+20px)] backdrop-blur">
          <div className="mx-auto max-w-md px-7">
            <button
              type="submit"
              disabled={saving || photoBusy}
              className="h-14 w-full rounded-[14px] bg-ink text-[15px] font-medium text-bg disabled:opacity-50"
            >
              {saving ? 'Wird gespeichert …' : 'Fang speichern'}
            </button>
          </div>
        </div>
      </form>
    </Screen>
  )
}
