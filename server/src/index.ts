import { SCHEMA } from './schema'

export interface Env {
  DB: D1Database
  PHOTOS: R2Bucket
  APP_ORIGINS: string
  MAX_USERS: string
  GOOGLE_CLIENT_ID: string
  GOOGLE_CLIENT_SECRET: string
  /** Nur für lokale Tests: Ersatz für die Google-Adressen */
  GOOGLE_AUTH_URL?: string
  GOOGLE_TOKEN_URL?: string
}

interface User {
  id: string
  username: string | null
  name: string | null
}

const DAY = 86_400_000
const SESSION_MS = 365 * DAY
const CODE_MS = 5 * 60_000
const MAX_CATCHES = 3000
const MAX_FRIENDS = 100
const PAGE = 20
const PHOTO_LIMIT = { photo: 3_000_000, thumb: 400_000 }
const ID = /^[0-9a-f-]{36}$/
const USERNAME = /^[a-z0-9_.]{3,20}$/

class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code)
  }
}
const fail = (status: number, code: string): never => {
  throw new HttpError(status, code)
}

let schemaReady: Promise<unknown> | undefined

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    const origin = req.headers.get('Origin') ?? ''
    const cors: Record<string, string> = allowed(env, origin)
      ? {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE',
          'Access-Control-Allow-Headers': 'Authorization, Content-Type',
          'Access-Control-Max-Age': '86400',
        }
      : {}
    let res: Response
    if (req.method === 'OPTIONS') {
      res = new Response(null, { status: 204 })
    } else {
      try {
        schemaReady ??= env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)))
        await schemaReady.catch((e) => {
          schemaReady = undefined
          throw e
        })
        res = await route(req, env, url)
      } catch (e) {
        if (!(e instanceof HttpError)) console.error(e)
        res = e instanceof HttpError ? json({ error: e.code }, e.status) : json({ error: 'server' }, 500)
      }
    }
    const headers = new Headers(res.headers)
    for (const [k, v] of Object.entries(cors)) headers.set(k, v)
    headers.append('Vary', 'Origin')
    headers.set('X-Content-Type-Options', 'nosniff')
    if (!headers.has('Cache-Control')) headers.set('Cache-Control', 'no-store')
    return new Response(res.body, { status: res.status, headers })
  },
} satisfies ExportedHandler<Env>

async function route(req: Request, env: Env, url: URL): Promise<Response> {
  const parts = url.pathname.split('/').filter(Boolean).map(decode)
  const [area, a, b, c] = parts
  const is = (method: string, length: number) => req.method === method && parts.length === length

  if (area === 'auth' && a === 'google' && b === 'start' && is('GET', 3)) return startLogin(env, url)
  if (area === 'auth' && a === 'google' && b === 'callback' && is('GET', 3)) return finishLogin(req, env, url)
  if (area === 'auth' && a === 'exchange' && is('POST', 2)) return exchange(req, env)

  const { user, tokenHash } = await authenticate(req, env)
  if (area === 'me') {
    if (is('GET', 1)) return json(user)
    if (is('PUT', 1)) return updateMe(req, env, user)
    if (is('DELETE', 1)) return deleteAccount(env, user)
  }
  if (area === 'logout' && is('POST', 1)) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run()
    return json({ ok: true })
  }

  if (!user.username) fail(403, 'setup')

  if (area === 'mine') {
    if (is('GET', 1)) return myCatches(env, user)
    if (a && !ID.test(a)) fail(400, 'id')
    if (is('PUT', 2)) return putCatch(req, env, user, a)
    if (is('DELETE', 2)) return deleteCatch(env, user, a)
    if (is('PUT', 3) && (b === 'photo' || b === 'thumb')) return putPhoto(req, env, user, a, b)
  }
  if (area === 'friends') {
    if (is('GET', 1)) return friends(env, user)
    if (is('POST', 1)) return requestFriend(req, env, user)
    if (is('GET', 2)) return profile(env, user, a)
    if (is('DELETE', 2)) return removeFriend(env, user, a)
    if (b === 'accept' && is('POST', 3)) return acceptFriend(env, user, a)
  }
  if (area === 'users' && is('GET', 2)) return findUser(env, user, a)
  if (area === 'feed' && is('GET', 1)) return feed(env, user, url)
  if (area === 'catches') {
    if (is('GET', 3)) return catchDetail(env, user, a, b)
    if (c === 'petri' && (is('PUT', 4) || is('DELETE', 4))) return petri(env, user, a, b, req.method === 'PUT')
    if ((c === 'photo' || c === 'thumb') && is('GET', 4)) return getPhoto(env, user, a, b, c)
  }
  return fail(404, 'not_found')
}

// ---------- Anmeldung ----------

/**
 * Ablauf: App → Google → hierher zurück → App mit Einmalcode → App tauscht den Code gegen eine Sitzung.
 * Der Code gilt nur zusammen mit dem Geheimnis (`verifier`), dessen Prüfsumme (`challenge`) die App anfangs schickt.
 */
function startLogin(env: Env, url: URL): Response {
  const challenge = url.searchParams.get('challenge') ?? ''
  const back = url.searchParams.get('return') ?? ''
  if (!/^[0-9a-f]{64}$/.test(challenge) || !URL.canParse(back) || !allowed(env, new URL(back).origin)) fail(400, 'login')
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) fail(503, 'google_setup')
  const state = randomToken()
  const target = new URL(env.GOOGLE_AUTH_URL ?? 'https://accounts.google.com/o/oauth2/v2/auth')
  target.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: `${url.origin}/auth/google/callback`,
    response_type: 'code',
    scope: 'openid',
    state,
    prompt: 'select_account',
  }).toString()
  const cookie = encodeURIComponent(JSON.stringify({ state, challenge, back }))
  return redirect(target.href, loginCookie(url, cookie, 600))
}

async function finishLogin(req: Request, env: Env, url: URL): Promise<Response> {
  const raw = /(?:^|;\s*)login=([^;]+)/.exec(req.headers.get('Cookie') ?? '')?.[1]
  let saved: { state: string; challenge: string; back: string } | undefined
  try {
    saved = raw ? JSON.parse(decodeURIComponent(raw)) : undefined
  } catch {
    /* unten behandelt */
  }
  if (!saved || saved.state !== url.searchParams.get('state') || !URL.canParse(saved.back) || !allowed(env, new URL(saved.back).origin))
    return new Response('Die Anmeldung ist abgelaufen. Bitte in der App noch einmal starten.', {
      status: 400,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })

  const app = saved.back.split('#')[0]
  const clear = loginCookie(url, '', 0)
  const code = url.searchParams.get('code')
  if (!code) return redirect(`${app}#/anmelden/fehler/abgebrochen`, clear)

  const answer = await fetch(env.GOOGLE_TOKEN_URL ?? 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${url.origin}/auth/google/callback`,
      grant_type: 'authorization_code',
    }),
  })
  // Das ID-Token kommt direkt von Google über HTTPS, deshalb genügt die Prüfung der Angaben darin.
  const claims = answer.ok ? readClaims(((await answer.json()) as { id_token?: string }).id_token) : undefined
  const valid =
    claims?.sub &&
    claims.aud === env.GOOGLE_CLIENT_ID &&
    (claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com') &&
    (claims.exp ?? 0) * 1000 > Date.now()
  if (!valid) {
    console.error('Google-Anmeldung abgelehnt', answer.status)
    return redirect(`${app}#/anmelden/fehler/google`, clear)
  }

  // Einfügen nur, solange die Höchstzahl an Konten nicht erreicht ist
  await env.DB.prepare(
    `INSERT INTO users (id, google_sub, created_at)
     SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM users) < ?4
     ON CONFLICT (google_sub) DO NOTHING`,
  )
    .bind(crypto.randomUUID(), claims.sub, Date.now(), Number(env.MAX_USERS) || 30)
    .run()
  const user = await env.DB.prepare('SELECT id FROM users WHERE google_sub = ?').bind(claims.sub).first<{ id: string }>()
  if (!user) return redirect(`${app}#/anmelden/fehler/voll`, clear)

  const once = randomToken()
  await env.DB.batch([
    env.DB.prepare('DELETE FROM login_codes WHERE expires_at < ?').bind(Date.now()),
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(Date.now()),
    env.DB.prepare('INSERT INTO login_codes VALUES (?, ?, ?, ?)').bind(await sha256(once), user.id, saved.challenge, Date.now() + CODE_MS),
  ])
  return redirect(`${app}#/anmelden/code/${once}`, clear)
}

async function exchange(req: Request, env: Env): Promise<Response> {
  const { code, verifier } = await body(req)
  if (typeof code !== 'string' || typeof verifier !== 'string') return fail(400, 'login')
  const row = await env.DB.prepare('DELETE FROM login_codes WHERE code_hash = ? RETURNING user_id, challenge, expires_at')
    .bind(await sha256(code))
    .first<{ user_id: string; challenge: string; expires_at: number }>()
  if (!row || row.expires_at < Date.now() || row.challenge !== (await sha256(verifier))) return fail(400, 'login')
  const token = randomToken()
  await env.DB.prepare('INSERT INTO sessions VALUES (?, ?, ?)').bind(await sha256(token), row.user_id, Date.now() + SESSION_MS).run()
  const user = await env.DB.prepare('SELECT id, username, name FROM users WHERE id = ?').bind(row.user_id).first<User>()
  return json({ token, user })
}

async function authenticate(req: Request, env: Env) {
  const token = /^Bearer (.+)$/.exec(req.headers.get('Authorization') ?? '')?.[1]
  if (!token) return fail(401, 'login')
  const tokenHash = await sha256(token)
  const user = await env.DB.prepare(
    'SELECT u.id, u.username, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?',
  )
    .bind(tokenHash, Date.now())
    .first<User>()
  return user ? { user, tokenHash } : fail(401, 'login')
}

// ---------- Konto ----------

async function updateMe(req: Request, env: Env, user: User) {
  const input = await body(req)
  const username = typeof input.username === 'string' ? input.username.trim().toLowerCase().replace(/^@/, '') : ''
  const name = text(input.name, 30)
  if (!USERNAME.test(username)) fail(400, 'username')
  if (!name) return fail(400, 'name')
  try {
    await env.DB.prepare('UPDATE users SET username = ?, name = ? WHERE id = ?').bind(username, name, user.id).run()
  } catch (e) {
    if (String(e).includes('UNIQUE')) fail(409, 'username_taken')
    throw e
  }
  return json({ id: user.id, username, name })
}

async function deleteAccount(env: Env, user: User) {
  // Immer wieder die ersten Einträge holen, bis nichts mehr da ist
  for (;;) {
    const list = await env.PHOTOS.list({ prefix: `${user.id}/`, limit: 1000 })
    if (!list.objects.length) break
    await env.PHOTOS.delete(list.objects.map((o) => o.key))
  }
  const del = (sql: string) => env.DB.prepare(sql).bind(user.id)
  await env.DB.batch([
    del('DELETE FROM petri WHERE owner_id = ?1 OR user_id = ?1'),
    del('DELETE FROM catches WHERE user_id = ?1'),
    del('DELETE FROM friendships WHERE requester = ?1 OR addressee = ?1'),
    del('DELETE FROM login_codes WHERE user_id = ?1'),
    del('DELETE FROM sessions WHERE user_id = ?1'),
    del('DELETE FROM users WHERE id = ?1'),
  ])
  return json({ ok: true })
}

// ---------- Eigene Fänge ----------

async function myCatches(env: Env, user: User) {
  const { results } = await env.DB.prepare(
    `SELECT id, species, length, weight, date, time, water, lat, lng, has_photo AS photo, created_at AS createdAt, version, deleted,
       (SELECT COUNT(*) FROM petri p WHERE p.owner_id = c.user_id AND p.catch_id = c.id) AS petri
     FROM catches c WHERE user_id = ?`,
  )
    .bind(user.id)
    .all<Record<string, unknown>>()
  return json({ catches: results.map((r) => ({ ...r, photo: !!r.photo, deleted: !!r.deleted })) })
}

async function putCatch(req: Request, env: Env, user: User, id: string) {
  const c = await body(req)
  const species = text(c.species, 60)
  const length = number(c.length, 0, 1000)
  const date = typeof c.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(c.date) ? c.date : null
  const time = typeof c.time === 'string' && /^\d\d:\d\d$/.test(c.time) ? c.time : null
  if (!species || !length || !date) return fail(400, 'catch')

  const { count } = (await env.DB.prepare('SELECT COUNT(*) AS count FROM catches WHERE user_id = ? AND id <> ?')
    .bind(user.id, id)
    .first<{ count: number }>())!
  if (count >= MAX_CATCHES) fail(403, 'full')

  // Ein auf einem anderen Gerät gelöschter Fang bleibt gelöscht
  const row = await env.DB.prepare(
    `INSERT INTO catches (user_id, id, species, length, weight, date, time, at, water, lat, lng, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
     ON CONFLICT (user_id, id) DO UPDATE SET
       species = ?3, length = ?4, weight = ?5, date = ?6, time = ?7, at = ?8, water = ?9, lat = ?10, lng = ?11, version = version + 1
       WHERE deleted = 0
     RETURNING version`,
  )
    .bind(
      user.id,
      id,
      species,
      length,
      number(c.weight, 0, 1000),
      date,
      time,
      `${date}T${time ?? '00:00'}`,
      text(c.water, 120),
      number(c.lat, -90, 90),
      number(c.lng, -180, 180),
      number(c.createdAt, 0, 1e14) ?? Date.now(),
    )
    .first<{ version: number }>()
  return row ? json(row) : fail(410, 'deleted')
}

async function putPhoto(req: Request, env: Env, user: User, id: string, kind: 'photo' | 'thumb') {
  if (Number(req.headers.get('Content-Length') ?? 0) > PHOTO_LIMIT[kind]) fail(413, 'photo_size')
  const known = await env.DB.prepare('SELECT 1 FROM catches WHERE user_id = ? AND id = ? AND deleted = 0').bind(user.id, id).first()
  if (!known) fail(404, 'not_found')
  const data = await req.arrayBuffer()
  const head = new Uint8Array(data.slice(0, 3))
  if (data.byteLength > PHOTO_LIMIT[kind]) fail(413, 'photo_size')
  if (head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) fail(400, 'photo')
  await env.PHOTOS.put(`${user.id}/${id}/${kind}`, data, { httpMetadata: { contentType: 'image/jpeg' } })
  // Erst das große Foto (kommt als Zweites) macht das Bild für andere sichtbar
  const row = await env.DB.prepare(
    `UPDATE catches SET has_photo = MAX(has_photo, ?), version = version + 1 WHERE user_id = ? AND id = ? AND deleted = 0 RETURNING version`,
  )
    .bind(kind === 'photo' ? 1 : 0, user.id, id)
    .first<{ version: number }>()
  if (!row) {
    await env.PHOTOS.delete(`${user.id}/${id}/${kind}`)
    return fail(410, 'deleted')
  }
  return json(row)
}

async function deleteCatch(env: Env, user: User, id: string) {
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE catches SET deleted = 1, has_photo = 0, species = '', length = 0, weight = NULL, time = NULL, water = NULL, lat = NULL, lng = NULL,
       version = version + 1 WHERE user_id = ? AND id = ?`,
    ).bind(user.id, id),
    env.DB.prepare('DELETE FROM petri WHERE owner_id = ? AND catch_id = ?').bind(user.id, id),
  ])
  await env.PHOTOS.delete([`${user.id}/${id}/photo`, `${user.id}/${id}/thumb`])
  return json({ ok: true })
}

// ---------- Freunde ----------

const pairOf = (x: string, y: string) => [x, y].sort().join(':')

async function areFriends(env: Env, x: string, y: string) {
  return !!(await env.DB.prepare('SELECT 1 FROM friendships WHERE pair = ? AND accepted = 1').bind(pairOf(x, y)).first())
}

async function friends(env: Env, user: User) {
  const { results } = await env.DB.prepare(
    `SELECT u.id, u.username, u.name, f.accepted, f.requester = ?1 AS mine
     FROM friendships f JOIN users u ON u.id = CASE WHEN f.requester = ?1 THEN f.addressee ELSE f.requester END
     WHERE f.requester = ?1 OR f.addressee = ?1 ORDER BY u.name COLLATE NOCASE`,
  )
    .bind(user.id)
    .all<User & { accepted: number; mine: number }>()
  const pick = (test: (r: { accepted: number; mine: number }) => boolean) =>
    results.filter(test).map(({ id, username, name }) => ({ id, username, name }))
  return json({
    friends: pick((r) => !!r.accepted),
    incoming: pick((r) => !r.accepted && !r.mine),
    outgoing: pick((r) => !r.accepted && !!r.mine),
  })
}

/** Nur exakte Treffer, damit niemand die Benutzerliste durchsuchen kann */
async function findUser(env: Env, user: User, username: string) {
  const found = await env.DB.prepare('SELECT id, username, name FROM users WHERE username = ?').bind(username.toLowerCase()).first<User>()
  if (!found) return fail(404, 'not_found')
  if (found.id === user.id) return json({ ...found, relation: 'self' })
  const f = await env.DB.prepare('SELECT requester, accepted FROM friendships WHERE pair = ?')
    .bind(pairOf(user.id, found.id))
    .first<{ requester: string; accepted: number }>()
  return json({ ...found, relation: !f ? 'none' : f.accepted ? 'friend' : f.requester === user.id ? 'outgoing' : 'incoming' })
}

async function requestFriend(req: Request, env: Env, user: User) {
  const { id } = await body(req)
  if (typeof id !== 'string' || id === user.id) return fail(400, 'id')
  const other = await env.DB.prepare('SELECT 1 FROM users WHERE id = ? AND username IS NOT NULL').bind(id).first()
  if (!other) fail(404, 'not_found')
  const { count } = (await env.DB.prepare('SELECT COUNT(*) AS count FROM friendships WHERE requester = ?1 OR addressee = ?1')
    .bind(user.id)
    .first<{ count: number }>())!
  if (count >= MAX_FRIENDS) fail(403, 'full')
  // Hat der andere schon angefragt, gilt die eigene Anfrage als Zusage
  await env.DB.prepare(
    `INSERT INTO friendships (pair, requester, addressee, created_at) VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT (pair) DO UPDATE SET accepted = 1 WHERE addressee = ?2`,
  )
    .bind(pairOf(user.id, id), user.id, id, Date.now())
    .run()
  return json({ ok: true })
}

async function acceptFriend(env: Env, user: User, id: string) {
  const r = await env.DB.prepare('UPDATE friendships SET accepted = 1 WHERE pair = ? AND addressee = ?').bind(pairOf(user.id, id), user.id).run()
  return r.meta.changes ? json({ ok: true }) : fail(404, 'not_found')
}

/** Ablehnen, zurückziehen oder Freundschaft beenden */
async function removeFriend(env: Env, user: User, id: string) {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM friendships WHERE pair = ?').bind(pairOf(user.id, id)),
    env.DB.prepare('DELETE FROM petri WHERE (owner_id = ?1 AND user_id = ?2) OR (owner_id = ?2 AND user_id = ?1)').bind(user.id, id),
  ])
  return json({ ok: true })
}

// ---------- Fänge von Freunden ----------

/**
 * Fänge der bestätigten Freunde von ?1. Der genaue Fangplatz (lat, lng) wird hier bewusst nie ausgelesen.
 * Rekord ist je Person und Fischart der längste Fang, bei Gleichstand der schwerere, dann der frühere.
 */
const FRIEND_CATCHES = `
  WITH circle AS (
    SELECT CASE WHEN requester = ?1 THEN addressee ELSE requester END AS id
    FROM friendships WHERE accepted = 1 AND (requester = ?1 OR addressee = ?1)
  ), ranked AS (
    SELECT c.user_id, c.id, c.species, c.length, c.weight, c.date, c.time, c.at, c.water, c.has_photo, c.version,
      ROW_NUMBER() OVER (PARTITION BY c.user_id, lower(c.species) ORDER BY c.length DESC, COALESCE(c.weight, 0) DESC, c.at, c.created_at) = 1 AS record
    FROM catches c WHERE c.deleted = 0 AND c.user_id IN (SELECT id FROM circle)
  )
  SELECT r.*, u.name, u.username,
    (SELECT COUNT(*) FROM petri p WHERE p.owner_id = r.user_id AND p.catch_id = r.id) AS petri,
    EXISTS (SELECT 1 FROM petri p WHERE p.owner_id = r.user_id AND p.catch_id = r.id AND p.user_id = ?1) AS mine
  FROM ranked r JOIN users u ON u.id = r.user_id`

type Row = Record<string, unknown> & { user_id: string; at: string; id: string }

const toCatch = (r: Row) => ({
  id: r.id,
  user: { id: r.user_id, name: r.name, username: r.username },
  species: r.species,
  length: r.length,
  weight: r.weight ?? undefined,
  date: r.date,
  time: r.time ?? undefined,
  water: r.water ?? undefined,
  photo: !!r.has_photo,
  version: r.version,
  record: !!r.record,
  petri: r.petri,
  mine: !!r.mine,
})

async function feed(env: Env, user: User, url: URL) {
  const friend = url.searchParams.get('friend')
  const [at, id] = (url.searchParams.get('before') ?? '').split('_')
  const { results } = await env.DB.prepare(
    `${FRIEND_CATCHES} WHERE (?2 IS NULL OR r.user_id = ?2) AND (?3 IS NULL OR (r.at, r.id) < (?3, ?4))
     ORDER BY r.at DESC, r.id DESC LIMIT ${PAGE + 1}`,
  )
    .bind(user.id, friend, at || null, id ?? '')
    .all<Row>()
  const page = results.slice(0, PAGE)
  const last = page[page.length - 1]
  return json({ catches: page.map(toCatch), next: results.length > PAGE ? `${last.at}_${last.id}` : null })
}

async function profile(env: Env, user: User, id: string) {
  if (!(await areFriends(env, user.id, id))) fail(404, 'not_found')
  const friend = await env.DB.prepare('SELECT id, username, name FROM users WHERE id = ?').bind(id).first<User>()
  const { results } = await env.DB.prepare(`${FRIEND_CATCHES} WHERE r.user_id = ?2 ORDER BY r.at DESC, r.id DESC`).bind(user.id, id).all<Row>()
  return json({ user: friend, catches: results.map(toCatch) })
}

async function catchDetail(env: Env, user: User, owner: string, id: string) {
  const row = await env.DB.prepare(`${FRIEND_CATCHES} WHERE r.user_id = ?2 AND r.id = ?3`).bind(user.id, owner, id).first<Row>()
  return row ? json(toCatch(row)) : fail(404, 'not_found')
}

async function petri(env: Env, user: User, owner: string, id: string, on: boolean) {
  if (!(await areFriends(env, user.id, owner))) fail(404, 'not_found')
  if (on)
    await env.DB.prepare(
      `INSERT INTO petri (owner_id, catch_id, user_id)
       SELECT user_id, id, ?3 FROM catches WHERE user_id = ?1 AND id = ?2 AND deleted = 0
       ON CONFLICT DO NOTHING`,
    )
      .bind(owner, id, user.id)
      .run()
  else await env.DB.prepare('DELETE FROM petri WHERE owner_id = ? AND catch_id = ? AND user_id = ?').bind(owner, id, user.id).run()
  return catchDetail(env, user, owner, id)
}

async function getPhoto(env: Env, user: User, owner: string, id: string, kind: 'photo' | 'thumb') {
  if (!ID.test(owner) || !ID.test(id)) fail(400, 'id')
  if (owner !== user.id && !(await areFriends(env, user.id, owner))) fail(404, 'not_found')
  const file = await env.PHOTOS.get(`${owner}/${id}/${kind}`)
  if (!file) return fail(404, 'not_found')
  return new Response(file.body, { headers: { 'Content-Type': 'image/jpeg' } })
}

// ---------- Hilfen ----------

const json = (data: unknown, status = 200) => Response.json(data, { status })

const allowed = (env: Env, origin: string) => !!origin && env.APP_ORIGINS.split(/\s+/).includes(origin)

const redirect = (location: string, cookie: string) =>
  new Response(null, { status: 302, headers: { Location: location, 'Set-Cookie': cookie, 'Referrer-Policy': 'no-referrer' } })

const loginCookie = (url: URL, value: string, maxAge: number) =>
  `login=${value}; Path=/auth/google; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${url.protocol === 'https:' ? '; Secure' : ''}`

function decode(part: string) {
  try {
    return decodeURIComponent(part)
  } catch {
    return fail(400, 'url')
  }
}

async function body(req: Request): Promise<Record<string, unknown>> {
  const raw = await req.text()
  if (raw.length > 10_000) fail(413, 'body')
  try {
    const data = JSON.parse(raw)
    if (data && typeof data === 'object') return data
  } catch {
    /* unten behandelt */
  }
  return fail(400, 'body')
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) || null : null)

const number = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null)

const hex = (bytes: Uint8Array) => [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('')

const randomToken = () => hex(crypto.getRandomValues(new Uint8Array(32)))

const sha256 = async (s: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))))

function readClaims(token?: string): { sub?: string; aud?: string; iss?: string; exp?: number } | undefined {
  try {
    const part = token!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(part))
  } catch {
    return undefined
  }
}
