const nf1 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 })
const nf2 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 })

export const fmtLength = (cm: number) => `${nf1.format(cm)} cm`
export const fmtWeight = (kg: number) => `${nf2.format(kg)} kg`

export const fmtNumber = (n: number) => nf1.format(n)
export const fmtPoints = (p: number) => `${nf1.format(p)} ${p === 1 ? 'Punkt' : 'Punkte'}`
export const fmtFactor = (f: number) => f.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 3 })

export function fmtDate(iso: string) {
  const [y, m, d] = iso.split('-')
  return `${d}.${m}.${y}`
}

export function todayIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function nowTime() {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function parseNumber(value: string): number | undefined {
  const n = Number(value.replace(',', '.').trim())
  return value.trim() && Number.isFinite(n) && n > 0 ? n : undefined
}

/** „Heute, 07:40“, „Gestern, 15:10“ oder das Datum */
export function fmtWhen(date: string, time?: string) {
  const days = Math.round((Date.parse(todayIso()) - Date.parse(date)) / 86_400_000)
  const day = days === 0 ? 'Heute' : days === 1 ? 'Gestern' : undefined
  return day ? (time ? `${day}, ${time}` : day) : fmtDate(date)
}

export const monthName = (d = new Date()) => d.toLocaleDateString('de-DE', { month: 'long' })
export const longToday = () => new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })

const dayMonth = (iso: string, withYear: boolean) =>
  new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', ...(withYear ? { year: 'numeric' } : {}) })

/** Zeitraum in Worten, z. B. „20. bis 28. Dezember“; die Jahreszahl nur, wenn es nicht das laufende Jahr ist */
export function fmtRange(start: string, end: string) {
  const year = String(new Date().getFullYear())
  const withYear = !start.startsWith(year) || !end.startsWith(year)
  if (start.slice(0, 10) === end.slice(0, 10)) return dayMonth(start, withYear)
  const from =
    start.slice(0, 7) === end.slice(0, 7) ? `${Number(start.slice(8, 10))}.` : dayMonth(start, start.slice(0, 4) !== end.slice(0, 4))
  return `${from} bis ${dayMonth(end, withYear)}`
}

/** Entfernung zwischen zwei Koordinaten in Metern */
export function distance(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000
  const toRad = (x: number) => (x * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}
