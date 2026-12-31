import type { FriendCatchData, FriendLists, Me, Person } from './api'

/**
 * Erfundene Freunde und Fänge, solange kein Server eingerichtet ist (VITE_API_URL leer).
 * Beantwortet dieselben Anfragen wie der Server; Änderungen gelten bis zum Neuladen der App.
 */
export const demoMe: Me = { id: 'du', username: 'dein_name', name: 'Du' }

const person = (id: string, name: string, username: string): Person => ({ id, name, username })
const jonas = person('jonas', 'Jonas', 'jonas_h')
const lena = person('lena', 'Lena', 'lena_am_see')
const tobi = person('tobi', 'Tobi', 'tobi.angelt')
const miriam = person('miriam', 'Miriam', 'miriam_k')
const sophie = person('sophie', 'Sophie', 'sophie.am.see')
const erik = person('erik', 'Erik', 'erik_angelt')
const people = [jonas, lena, tobi, miriam, sophie, erik]

const lists: FriendLists = { friends: [jonas, lena, miriam, tobi], incoming: [sophie], outgoing: [] }

function daysAgo(n: number) {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-')
}

let count = 0
const fang = (user: Person, species: string, length: number, weight: number | undefined, days: number, time: string, water: string, petri: number): FriendCatchData => ({
  id: `beispiel-${++count}`,
  ...{ user, species, length, weight, time, water, petri },
  date: daysAgo(days),
  photo: true,
  version: 1,
  record: false,
  mine: false,
})

const catches = [
  fang(jonas, 'Hecht', 92, 5.8, 0, '07:40', 'Weißenstadter See', 2),
  fang(lena, 'Barsch', 41, 1.1, 1, '15:10', 'Förmitzspeicher', 3),
  fang(tobi, 'Zander', 67, 2.7, 3, '20:25', 'Untreusee', 1),
  fang(sophie, 'Barsch', 36, 0.7, 4, '16:30', 'Untreusee', 0),
  fang(lena, 'Zander', 58, 1.9, 9, '18:45', 'Förmitzspeicher', 0),
  fang(tobi, 'Zander', 74, 3.8, 22, '21:05', 'Untreusee', 4),
  fang(jonas, 'Barsch', 38, undefined, 40, '10:20', 'Untreusee', 1),
  fang(jonas, 'Hecht', 71, 2.6, 58, '08:15', 'Weißenstadter See', 0),
  fang(lena, 'Barsch', 33, 0.5, 75, '11:50', 'Förmitzspeicher', 0),
  fang(jonas, 'Zander', 64, 2.3, 96, '21:30', 'Förmitzspeicher', 2),
]
for (const c of catches) c.record = !catches.some((o) => o.user === c.user && o.species === c.species && o.length > c.length)

const visible = () => catches.filter((c) => lists.friends.includes(c.user))
const without = (id: string) => {
  for (const k of ['friends', 'incoming', 'outgoing'] as const) lists[k] = lists[k].filter((p) => p.id !== id)
}
const befriend = (p: Person) => {
  without(p.id)
  lists.friends = [...lists.friends, p].sort((a, b) => a.name.localeCompare(b.name, 'de'))
}

/** undefined: gibt es nicht */
export function demoAnswer(method: string, path: string, data?: unknown): unknown {
  const url = new URL(path, 'http://demo')
  const [area, a, b, c] = url.pathname.split('/').filter(Boolean).map(decodeURIComponent)
  const known = people.find((p) => p.id === a)

  if (area === 'friends') {
    if (!a && method === 'GET') return { ...lists }
    if (!a) {
      const p = people.find((x) => x.id === (data as { id?: string }).id)
      if (p && lists.incoming.includes(p)) befriend(p)
      else if (p && !lists.friends.includes(p) && !lists.outgoing.includes(p)) lists.outgoing = [...lists.outgoing, p]
      return { ok: true }
    }
    if (method === 'DELETE') {
      without(a)
      return { ok: true }
    }
    if (known && b === 'accept') {
      befriend(known)
      return { ok: true }
    }
    return known && lists.friends.includes(known) ? { user: known, catches: visible().filter((x) => x.user === known) } : undefined
  }
  if (area === 'users') {
    const p = people.find((x) => x.username === a)
    if (!p) return a === demoMe.username ? { ...demoMe, relation: 'self' } : undefined
    const relation = lists.friends.includes(p) ? 'friend' : lists.incoming.includes(p) ? 'incoming' : lists.outgoing.includes(p) ? 'outgoing' : 'none'
    return { ...p, relation }
  }
  if (area === 'feed') {
    const friend = url.searchParams.get('friend')
    return { catches: visible().filter((x) => !friend || x.user.id === friend), next: null }
  }
  if (area === 'catches') {
    const i = catches.findIndex((x) => x.id === b && lists.friends.includes(x.user))
    if (i < 0) return undefined
    const mine = method === 'PUT'
    if (c === 'petri' && catches[i].mine !== mine) catches[i] = { ...catches[i], mine, petri: catches[i].petri + (mine ? 1 : -1) }
    return catches[i]
  }
  return undefined
}

// ---------- Zeichnungen statt Fotos ----------

const FISH: Record<string, string> = {
  Hecht:
    'M14 56C30 48 46 42 66 39C100 34 140 36 172 42C186 45 196 47 204 48L226 32C222 44 222 56 228 70L204 56C194 58 184 61 172 63C138 70 98 71 66 66C46 63 28 61 14 56ZM14 56C26 55 36 55 46 57M160 40C166 28 176 24 188 27C186 34 186 40 188 45M160 65C166 76 174 80 184 77C182 70 182 66 184 60M112 69C116 78 124 81 130 79C128 74 128 71 128 69M74 60C80 67 88 69 94 65M64 40C70 48 70 58 64 65M46 48a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  Barsch:
    'M30 56C44 38 66 24 96 22C132 21 160 36 186 46L212 30C206 44 206 58 212 72L186 58C160 70 130 80 98 78C66 77 44 68 30 56ZM82 23C88 8 98 4 106 6L110 10L116 8L121 13L127 13L131 19L137 20L140 28M144 30C150 20 158 20 166 24C164 30 165 35 168 39M100 26C104 36 104 48 101 56M118 25C122 37 122 49 119 60M136 29C140 39 140 49 137 58M154 35C157 43 157 50 155 57M72 30C80 42 80 60 72 72M30 56C38 56 44 57 50 60M82 58C90 66 98 68 106 64M142 74C146 84 154 88 162 84C160 76 162 70 166 66M92 78C94 88 102 92 108 90C106 84 108 80 110 77M54 45a2.500 2.500 0 1 0 5 0a2.500 2.500 0 1 0-5 0',
  Zander:
    'M18 56C36 42 60 34 90 32C128 30 160 38 194 47L218 32C212 44 212 58 218 70L194 56C160 66 126 72 92 71C58 70 36 64 18 56ZM78 33C84 18 94 15 104 17L109 21L115 20L120 25L126 26L130 32M136 33C142 22 154 22 168 29C166 34 168 38 170 41M68 37C75 46 75 58 68 67M18 56C28 55 36 56 44 59M78 58C86 65 94 66 100 62M142 68C146 78 156 81 164 77C162 70 164 65 167 62M90 71C93 80 100 83 106 81C104 76 105 73 107 71M46 47a2.500 2.500 0 1 0 5 0a2.500 2.500 0 1 0-5 0',
}

export function demoPhoto(c: FriendCatchData, kind: 'photo' | 'thumb'): Blob {
  // Kleine Bilder sind quadratisch und brauchen kräftigere Linien
  const [box, line] = kind === 'thumb' ? ['-10 -80 260 260', 7] : ['-40 -50 320 200', 1.5]
  const [x, y, w, h] = box.split(' ')
  return new Blob(
    [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="${Number(w) * 4}" height="${Number(h) * 4}">` +
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#1a1d1b"/>` +
        `<path d="${FISH[c.species]}" fill="none" stroke="#8e918c" stroke-width="${line}" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    ],
    { type: 'image/svg+xml' },
  )
}
