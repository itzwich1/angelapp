import { liveQuery } from 'dexie'
import { addSpecies, db, type Catch, type SyncState } from './db'
import { API, ApiError, api, getMe, messageOf, onSession, request } from './api'

/**
 * Gleicht die eigenen Fänge mit dem Online-Speicher ab. Gespeichert wird immer zuerst auf dem Gerät;
 * hochgeladen wird, sobald Netz da ist. Turniere und die Zuordnung dazu bleiben auf dem Gerät.
 */
interface ServerCatch {
  id: string
  species: string
  length: number
  weight: number | null
  date: string
  time: string | null
  water: string | null
  lat: number | null
  lng: number | null
  photo: boolean
  createdAt: number
  version: number
  deleted: boolean
  petri: number
}

const newId = () => crypto.randomUUID()

let running = false
let again = false
let error = ''
const listeners = new Set<() => void>()
export const onSyncError = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
export const getSyncError = () => error
function setError(e: string) {
  error = e
  listeners.forEach((l) => l())
}

export async function sync(): Promise<void> {
  if (!API || !getMe()?.username || !navigator.onLine) return
  if (running) {
    again = true
    return
  }
  running = true
  try {
    do {
      again = false
      // Ist die App doppelt offen, gleicht nur eine davon ab
      if (navigator.locks) await navigator.locks.request('angelapp-sync', run)
      else await run()
    } while (again)
    setError('')
  } catch (e) {
    if (!(e instanceof ApiError)) console.error(e)
    setError(messageOf(e))
  } finally {
    running = false
  }
}

async function run() {
  await db.transaction('rw', db.catches, db.sync, async () => {
    const known = new Set((await db.sync.toArray()).map((s) => s.catchId))
    const ids = (await db.catches.toCollection().primaryKeys()).filter((id) => !known.has(id))
    await db.sync.bulkAdd(ids.map((catchId): SyncState => ({ uid: newId(), catchId, dirty: 1, rev: 0 })))
  })

  for (const s of await db.sync.where('dirty').equals(1).toArray()) {
    if (s.catchId !== undefined) continue
    await request('DELETE', `/mine/${s.uid}`)
    await db.sync.delete(s.uid)
  }

  await pull()

  for (const s of await db.sync.where('dirty').equals(1).toArray()) if (s.catchId !== undefined) await push(s, s.catchId)
}

async function push(s: SyncState, catchId: number) {
  const c = await db.catches.get(catchId)
  if (!c) return
  const species = await db.species.get(c.speciesId)
  try {
    const { length, weight, date, time, water, lat, lng, createdAt } = c
    let { version } = await api<{ version: number }>('PUT', `/mine/${s.uid}`, {
      species: species?.name ?? 'Unbekannte Art',
      ...{ length, weight, date, time, water, lat, lng, createdAt },
    })
    if (c.photo && c.thumb) {
      await request('PUT', `/mine/${s.uid}/thumb`, c.thumb)
      ;({ version } = await api<{ version: number }>('PUT', `/mine/${s.uid}/photo`, c.photo))
    }
    await db.sync.where('uid').equals(s.uid).modify((now) => {
      now.version = version
      if (now.rev === s.rev && now.catchId !== undefined) now.dirty = 0
    })
  } catch (e) {
    // Auf einem anderen Gerät gelöscht
    if (e instanceof ApiError && e.code === 'deleted') await removeLocal(s)
    else throw e
  }
}

const removeLocal = (s: SyncState) =>
  db.transaction('rw', db.catches, db.sync, async () => {
    if (s.catchId !== undefined) await db.catches.delete(s.catchId)
    await db.sync.delete(s.uid)
  })

async function pull() {
  const { catches } = await api<{ catches: ServerCatch[] }>('GET', '/mine')
  const local = new Map((await db.sync.toArray()).map((s) => [s.uid, s]))
  for (const r of catches) {
    const s = local.get(r.id)
    local.delete(r.id)
    if (r.deleted) {
      if (s) await removeLocal(s)
    } else if (!s) {
      const c = await download(r)
      await db.transaction('rw', db.catches, db.sync, async () => {
        const catchId = await db.catches.add({ ...c, createdAt: r.createdAt } as Catch)
        await db.sync.add({ uid: r.id, catchId, dirty: 0, rev: 0, version: r.version, petri: r.petri })
      })
    } else if (!s.dirty && s.version !== r.version) {
      const c = await download(r)
      await db.transaction('rw', db.catches, db.sync, async () => {
        const now = await db.sync.get(r.id)
        if (!now || now.dirty || now.catchId === undefined) return
        await db.catches.update(now.catchId, c)
        await db.sync.update(r.id, { version: r.version })
      })
    }
    if (s && s.petri !== r.petri) await db.sync.update(r.id, { petri: r.petri })
  }
  // Schon einmal hochgeladen, auf dem Server aber unbekannt: noch einmal hochladen
  for (const s of local.values()) if (!s.dirty) await db.sync.update(s.uid, { dirty: 1 })
}

async function download(r: ServerCatch): Promise<Omit<Catch, 'id' | 'createdAt' | 'tournamentId'>> {
  const get = async (kind: string) => {
    const blob = await (await request('GET', `/catches/${getMe()?.id}/${r.id}/${kind}`)).blob()
    return new Blob([await blob.arrayBuffer()], { type: 'image/jpeg' })
  }
  const [photo, thumb] = r.photo ? await Promise.all([get('photo'), get('thumb')]) : []
  return {
    speciesId: await addSpecies(r.species),
    length: r.length,
    weight: r.weight ?? undefined,
    date: r.date,
    time: r.time ?? undefined,
    water: r.water ?? undefined,
    lat: r.lat ?? undefined,
    lng: r.lng ?? undefined,
    ...(photo && thumb ? { photo, thumb } : {}),
  }
}

/** Fänge, die noch nicht im Online-Speicher sind */
export async function countPending() {
  const states = await db.sync.toArray()
  const uploaded = states.filter((s) => s.catchId !== undefined && !s.dirty).length
  return (await db.catches.count()) - uploaded
}

export function startSync() {
  if (!API) return
  const go = () => void sync()
  window.addEventListener('online', go)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && go())
  onSession(go)
  // Neuer, geänderter oder gelöschter Fang
  let last = ''
  liveQuery(async () => {
    const dirty = await db.sync.where('dirty').equals(1).toArray()
    return [await db.catches.count(), ...dirty.map((s) => `${s.uid}:${s.rev}:${s.catchId}`)].join()
  }).subscribe((now) => {
    if (now !== last) go()
    last = now
  })
}
