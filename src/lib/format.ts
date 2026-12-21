const nf1 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 })
const nf2 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 })

export const fmtLength = (cm: number) => `${nf1.format(cm)} cm`
export const fmtWeight = (kg: number) => `${nf2.format(kg)} kg`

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

export const monthName = (d = new Date()) => d.toLocaleDateString('de-DE', { month: 'long' })
export const longToday = () => new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })

/** Entfernung zwischen zwei Koordinaten in Metern */
export function distance(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000
  const toRad = (x: number) => (x * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}
