import type { Catch, Species } from './db'

/** Sortierung: erst nach Datum, dann Uhrzeit, dann Erfassung */
export const byDateAsc = (a: Catch, b: Catch) =>
  a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.createdAt - b.createdAt
export const byDateDesc = (a: Catch, b: Catch) => byDateAsc(b, a)

/** Größter Fang einer Liste (bei gleicher Länge zählt das Gewicht, dann der frühere Fang) */
export function best(catches: Catch[]): Catch | undefined {
  return [...catches].sort((a, b) => b.length - a.length || (b.weight ?? 0) - (a.weight ?? 0) || byDateAsc(a, b))[0]
}

export interface SpeciesSummary {
  species: Species
  catches: Catch[]
  first?: Catch
  record?: Catch
  avg?: number
}

export function summarize(species: Species[], catches: Catch[]): SpeciesSummary[] {
  return species.map((s) => {
    const own = catches.filter((c) => c.speciesId === s.id).sort(byDateAsc)
    const firstWithPhoto = own.find((c) => c.thumb) ?? own[0]
    return {
      species: s,
      catches: own,
      first: firstWithPhoto,
      record: best(own),
      avg: own.length ? own.reduce((sum, c) => sum + c.length, 0) / own.length : undefined,
    }
  })
}
