import type { Catch, Tournament } from './db'
import { nowTime, todayIso } from './format'

export type TournamentStatus = 'running' | 'planned' | 'finished'
export type Mismatch = 'species' | 'before' | 'after'

/** Die Angaben eines Fangs, von denen Wertung und Punkte abhängen */
export type Scorable = Pick<Catch, 'length' | 'date' | 'time'> & { speciesId?: number }

const nowLocal = () => `${todayIso()}T${nowTime()}`

export function statusOf(t: Tournament, now = nowLocal()): TournamentStatus {
  return now < t.start ? 'planned' : now > t.end ? 'finished' : 'running'
}

/** Warum ein Fang nicht zählt; undefined, wenn er zählt. Ohne Uhrzeit entscheidet nur das Datum. */
export function mismatch(t: Tournament, c: Omit<Scorable, 'length'>): Mismatch | undefined {
  const at = c.time ? `${c.date}T${c.time}` : c.date
  if (at < t.start.slice(0, at.length)) return 'before'
  if (at > t.end.slice(0, at.length)) return 'after'
  if (!t.allSpecies && (c.speciesId === undefined || !(c.speciesId in t.factors))) return 'species'
  return undefined
}

export const mismatchText: Record<Mismatch, string> = {
  species: 'Fischart zählt nicht',
  before: 'vor dem Turnierbeginn',
  after: 'nach dem Turnierende',
}

export const factorOf = (t: Tournament, speciesId?: number) => (speciesId === undefined ? 1 : (t.factors[speciesId] ?? 1))

/** Länge in cm × Multiplikator, auf eine Nachkommastelle gerundet */
export const calcPoints = (length: number, factor: number) => Math.round(length * factor * 10 + 1e-6) / 10

export const pointsOf = (t: Tournament, c: Scorable) => (mismatch(t, c) ? 0 : calcPoints(c.length, factorOf(t, c.speciesId)))

/** Gewertete Fänge und Punktestand; `catches` sind die dem Turnier zugeordneten Fänge */
export function standing(t: Tournament, catches: Catch[]) {
  const valid = catches.filter((c) => !mismatch(t, c))
  const points = valid.map((c) => pointsOf(t, c))
  return {
    count: valid.length,
    points: t.scoring === 'best' ? Math.max(0, ...points) : points.reduce((a, b) => a + b, 0),
  }
}

/** Zeit bis zu einem Zeitpunkt, z. B. „6 Tage“ oder „5 Std.“ */
export function timeUntil(iso: string) {
  const midnight = (s: string) => new Date(`${s.slice(0, 10)}T00:00`).getTime()
  const days = Math.round((midnight(iso) - midnight(todayIso())) / 86_400_000)
  if (days >= 1) return `${days} ${days === 1 ? 'Tag' : 'Tage'}`
  const minutes = Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 60_000))
  return minutes >= 60 ? `${Math.floor(minutes / 60)} Std.` : `${minutes} Min.`
}
