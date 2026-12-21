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
  createdAt: number
}

export const db = new Dexie('angelapp') as Dexie & {
  species: EntityTable<Species, 'id'>
  catches: EntityTable<Catch, 'id'>
}

db.version(1).stores({
  species: '++id, &name',
  catches: '++id, speciesId, date, length, createdAt',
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
