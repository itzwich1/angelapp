import Dexie, { type EntityTable } from 'dexie'

export interface Species {
  id: number
  name: string
  createdAt: number
}

export interface Catch {
  id: number
  speciesId: number
  /** Länge in cm */
  length: number
  /** Gewicht in kg, optional */
  weight?: number
  /** Datum als YYYY-MM-DD */
  date: string
  /** Uhrzeit als HH:MM */
  time?: string
  /** Gewässer / Teich */
  water?: string
  lat?: number
  lng?: number
  photo?: Blob
  thumb?: Blob
  /** Turnier, für das der Fang zählt */
  tournamentId?: number
  createdAt: number
}

export interface Tournament {
  id: number
  name: string
  /** Beginn und Ende in Ortszeit als YYYY-MM-DDTHH:MM */
  start: string
  end: string
  water?: string
  /** true: jede Fischart zählt, false: nur die Arten in `factors` */
  allSpecies: boolean
  /** Multiplikator je Fischart (Schlüssel: speciesId) */
  factors: Record<number, number>
  /** total: Punkte aller Fänge, best: nur der Fang mit den meisten Punkten */
  scoring: 'total' | 'best'
  createdAt: number
}

export const db = new Dexie('angelapp') as Dexie & {
  species: EntityTable<Species, 'id'>
  catches: EntityTable<Catch, 'id'>
  tournaments: EntityTable<Tournament, 'id'>
}

db.version(1).stores({
  species: '++id, &name',
  catches: '++id, speciesId, date, length, createdAt',
})

// Version 2: Turniere. Vorhandene Arten und Fänge bleiben unverändert.
db.version(2).stores({
  catches: '++id, speciesId, date, length, createdAt, tournamentId',
  tournaments: '++id, start, end',
})

const DEFAULT_SPECIES = ['Hecht', 'Zander', 'Barsch', 'Wels', 'Karpfen', 'Forelle', 'Aal', 'Schleie']

db.on('populate', async (tx) => {
  const now = Date.now()
  await tx.table('species').bulkAdd(DEFAULT_SPECIES.map((name, i) => ({ name, createdAt: now + i })))
})

export async function addSpecies(name: string): Promise<number> {
  const clean = name.trim().replace(/\s+/g, ' ')
  if (!clean) throw new Error('Bitte einen Namen eingeben.')
  const existing = await db.species.where('name').equalsIgnoreCase(clean).first()
  if (existing) return existing.id
  return db.species.add({ name: clean, createdAt: Date.now() }) as Promise<number>
}

/** Löscht ein Turnier. Die zugeordneten Fänge bleiben im Fangbuch. */
export async function deleteTournament(id: number) {
  await db.transaction('rw', db.tournaments, db.catches, async () => {
    await db.catches.where('tournamentId').equals(id).modify((c) => {
      delete c.tournamentId
    })
    await db.tournaments.delete(id)
  })
}

/** Bittet den Browser, die Daten nicht automatisch zu löschen (wichtig auf iOS). */
export async function requestPersistentStorage() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist()
    }
  } catch {
    /* nicht unterstützt */
  }
}
