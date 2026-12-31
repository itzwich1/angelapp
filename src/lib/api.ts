import { useSyncExternalStore } from 'react'
import { db } from './db'
import { demoAnswer, demoMe, demoPhoto } from './demo'

/** Adresse des Servers. Leer: kein Online-Speicher, der Reiter „Freunde“ zeigt erfundene Beispiele. */
export const API = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')

export interface Me {
  id: string
  username: string | null
  name: string | null
}
export interface Person {
  id: string
  username: string
  name: string
}
export interface FriendCatchData {
  id: string
  user: Person
  species: string
  length: number
  weight?: number
  date: string
  time?: string
  water?: string
  photo: boolean
  version: number
  record: boolean
  petri: number
  /** Ich habe schon gratuliert */
  mine: boolean
}
export interface FriendLists {
  friends: Person[]
  incoming: Person[]
  outgoing: Person[]
}

const MESSAGES: Record<string, string> = {
  offline: 'Keine Verbindung. Bitte später noch einmal versuchen.',
  login: 'Bitte melde dich neu an.',
  other_account: 'Auf diesem Gerät liegen schon Fänge eines anderen Kontos. Bitte melde dich mit diesem Konto an.',
  not_found: 'Nicht gefunden.',
  username: 'Der Benutzername braucht 3 bis 20 Zeichen: Buchstaben a bis z, Ziffern, Punkt oder Unterstrich.',
  username_taken: 'Dieser Benutzername ist schon vergeben.',
  name: 'Bitte gib deinen Namen ein.',
  full: 'Die Höchstzahl ist erreicht.',
}

export class ApiError extends Error {
  constructor(
    public code: string,
    public status = 0,
  ) {
    super(MESSAGES[code] ?? 'Das hat nicht geklappt. Bitte versuche es noch einmal.')
  }
}
export const messageOf = (e: unknown) => (e instanceof ApiError ? e : new ApiError('unknown')).message

// ---------- Sitzung ----------

interface Session {
  token: string
  user: Me
}
const SESSION = 'session'
const VERIFIER = 'login-verifier'
/** Konto, dessen Fänge auf diesem Gerät liegen; bleibt auch nach dem Abmelden gemerkt */
const OWNER = 'sync-owner'

let session: Session | null = read()
const listeners = new Set<() => void>()

function read(): Session | null {
  try {
    return JSON.parse(localStorage.getItem(SESSION) ?? 'null')
  } catch {
    return null
  }
}
function setSession(s: Session | null) {
  session = s
  if (s) localStorage.setItem(SESSION, JSON.stringify(s))
  else localStorage.removeItem(SESSION)
  listeners.forEach((l) => l())
}
export const onSession = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
export const getMe = () => (API ? session?.user : demoMe)
export const useMe = () => useSyncExternalStore(onSession, getMe)

// ---------- Anfragen ----------

export async function request(method: string, path: string, data?: unknown): Promise<Response> {
  if (!API) {
    const answer = demoAnswer(method, path, data)
    if (answer === undefined) throw new ApiError('not_found', 404)
    return Response.json(answer)
  }
  const token = session?.token
  let res: Response
  try {
    res = await fetch(API + path, {
      method,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: data === undefined ? undefined : data instanceof Blob ? data : JSON.stringify(data),
    })
  } catch {
    throw new ApiError('offline')
  }
  if (res.ok) return res
  const { error = 'server' } = (await res.json().catch(() => ({}))) as { error?: string }
  if (res.status === 401 && token && token === session?.token) setSession(null)
  throw new ApiError(error, res.status)
}
export const api = async <T>(method: string, path: string, data?: unknown): Promise<T> => (await request(method, path, data)).json()

// ---------- Anmelden und Konto ----------

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('')

export async function startLogin() {
  const verifier = hex(crypto.getRandomValues(new Uint8Array(32)))
  localStorage.setItem(VERIFIER, verifier)
  const challenge = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
  const back = location.origin + location.pathname
  location.assign(`${API}/auth/google/start?${new URLSearchParams({ challenge, return: back })}`)
}

export async function finishLogin(code: string) {
  const verifier = localStorage.getItem(VERIFIER)
  if (!verifier) throw new ApiError('login')
  const next = await api<Session>('POST', '/auth/exchange', { code, verifier })
  localStorage.removeItem(VERIFIER)
  const owner = localStorage.getItem(OWNER)
  if (owner && owner !== next.user.id) {
    // Sonst würden die Fänge des einen Kontos im anderen landen
    void fetch(`${API}/logout`, { method: 'POST', headers: { Authorization: `Bearer ${next.token}` } }).catch(() => {})
    throw new ApiError('other_account')
  }
  localStorage.setItem(OWNER, next.user.id)
  setSession(next)
}

export async function saveProfile(username: string, name: string) {
  const user = await api<Me>('PUT', '/me', { username, name })
  if (session) setSession({ ...session, user })
}

async function forgetFriends() {
  await db.cache.clear()
  if ('caches' in window) await caches.delete(PHOTO_CACHE)
}

export async function logout() {
  await request('POST', '/logout').catch(() => {})
  setSession(null)
  await forgetFriends()
}

/** Löscht alles auf dem Server. Die Fänge auf diesem Gerät bleiben. */
export async function deleteAccount() {
  await request('DELETE', '/me')
  localStorage.removeItem(OWNER)
  setSession(null)
  await forgetFriends()
  await db.sync.clear()
}

// ---------- Fotos von Freunden ----------

const PHOTO_CACHE = 'freunde-fotos'
const MAX_PHOTOS = 200

/** Lädt ein Foto und hält es auf dem Gerät, damit es nur einmal übertragen wird */
export async function friendPhoto(c: FriendCatchData, kind: 'photo' | 'thumb'): Promise<Blob> {
  if (!API) return demoPhoto(c, kind)
  const path = `/catches/${c.user.id}/${c.id}/${kind}?v=${c.version}`
  const cache = 'caches' in window ? await caches.open(PHOTO_CACHE).catch(() => undefined) : undefined
  const hit = await cache?.match(API + path)
  if (hit) return hit.blob()
  const blob = await (await request('GET', path)).blob()
  if (cache) {
    await cache.put(API + path, new Response(blob)).catch(() => {})
    const keys = await cache.keys()
    await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_PHOTOS)).map((k) => cache.delete(k)))
  }
  return blob
}
