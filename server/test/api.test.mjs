import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { login, startServer } from './harness.mjs'

let server, anna, ben, cleo
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
const hecht = { species: 'Hecht', length: 92, weight: 5.8, date: '2026-12-29', time: '07:40', water: 'See', lat: 50.1, lng: 11.9, createdAt: 1 }

before(async () => {
  server = await startServer()
  anna = await login(server, 'anna', 'Anna_1', 'Anna')
  ben = await login(server, 'ben', 'ben', 'Ben')
  cleo = await login(server, 'cleo', 'cleo', 'Cleo')
})
after(() => server?.stop())

test('Anmeldung: Code nur einmal und nur mit Geheimnis, fremde Rücksprungadresse abgelehnt', async () => {
  assert.equal((await anna.post('falsch')).status, 400)
  const evil = await fetch(`${server.base}/auth/google/start?challenge=${'a'.repeat(64)}&return=https://boese.example/`, { redirect: 'manual' })
  assert.equal(evil.status, 400)
  const noCookie = await fetch(`${server.base}/auth/google/callback?state=x&code=anna`, { redirect: 'manual' })
  assert.equal(noCookie.status, 400)
  server.google.aud = 'andere-app'
  assert.match((await login(server, 'anna')).location, /fehler\/google/)
  delete server.google.aud
  assert.equal((await login(server, 'anna')).user.username, 'anna_1')
  assert.equal((await fetch(server.base + '/feed')).status, 401)
})

test('CORS nur für die App', async () => {
  const from = async (Origin) => (await fetch(server.base + '/me', { headers: { Origin } })).headers.get('access-control-allow-origin')
  assert.equal(await from(server.app), server.app)
  assert.equal(await from('https://boese.example'), null)
})

test('Benutzername: Regeln und Eindeutigkeit', async () => {
  assert.equal((await ben.call('PUT', '/me', { username: 'a b', name: 'Ben' })).status, 400)
  assert.equal((await ben.call('PUT', '/me', { username: 'ANNA_1', name: 'Ben' })).data.error, 'username_taken')
  const neu = await login(server, 'neu')
  assert.equal((await neu.call('GET', '/feed')).data.error, 'setup')
  assert.equal((await neu.call('DELETE', '/me')).status, 200)
  assert.equal((await neu.call('GET', '/me')).status, 401)
})

test('Fänge sehen nur bestätigte Freunde, ohne genauen Fangplatz', async () => {
  const id = randomUUID()
  assert.equal((await anna.call('PUT', `/mine/${id}`, hecht)).status, 200)
  assert.equal((await anna.call('PUT', `/mine/${id}/thumb`, jpeg)).status, 200)
  assert.equal((await anna.call('PUT', `/mine/${id}/photo`, jpeg)).status, 200)
  assert.equal((await anna.call('PUT', `/mine/${id}/photo`, new Uint8Array([1, 2, 3]))).status, 400)
  const path = `/catches/${anna.id}/${id}`
  const hidden = async (who) => {
    assert.deepEqual((await who.call('GET', '/feed')).data.catches, [])
    for (const p of [path, `${path}/photo`, `/friends/${anna.id}`]) assert.equal((await who.call('GET', p)).status, 404, p)
    assert.equal((await who.call('PUT', `${path}/petri`)).status, 404)
  }

  await hidden(ben)
  assert.equal((await ben.call('GET', '/users/ANNA_1')).data.relation, 'none')
  assert.equal((await ben.call('GET', '/users/anna')).status, 404)
  await ben.call('POST', '/friends', { id: anna.id })
  await ben.call('POST', '/friends', { id: anna.id })
  await hidden(ben) // eigene Anfrage zweimal schicken ist keine Zusage
  assert.equal((await ben.call('POST', `/friends/${anna.id}/accept`)).status, 404)
  assert.equal((await anna.call('GET', '/friends')).data.incoming[0].username, 'ben')
  assert.equal((await anna.call('POST', `/friends/${ben.id}/accept`)).status, 200)

  const [c] = (await ben.call('GET', '/feed')).data.catches
  assert.equal(c.species, 'Hecht')
  assert.equal(c.record, true)
  assert.equal(c.photo, true)
  for (const p of ['/feed', path, `/friends/${anna.id}`]) assert.doesNotMatch(JSON.stringify((await ben.call('GET', p)).data), /"l(at|ng)"|50\.1/)
  assert.deepEqual((await ben.call('GET', `${path}/photo`)).data, jpeg)
  await hidden(cleo)

  assert.equal((await ben.call('PUT', `${path}/petri`)).data.petri, 1)
  assert.equal((await ben.call('PUT', `${path}/petri`)).data.petri, 1)
  const mine = (await anna.call('GET', '/mine')).data.catches[0]
  assert.equal(mine.petri, 1)
  assert.equal(mine.lat, 50.1)
  assert.equal((await ben.call('DELETE', `${path}/petri`)).data.petri, 0)

  await ben.call('DELETE', `/friends/${anna.id}`)
  await hidden(ben)
})

test('Gegenseitige Anfrage macht Freunde; Liste neueste zuerst, seitenweise, Rekord je Art', async () => {
  await anna.call('POST', '/friends', { id: cleo.id })
  await cleo.call('POST', '/friends', { id: anna.id })
  for (let i = 1; i <= 25; i++)
    await cleo.call('PUT', `/mine/${randomUUID()}`, { species: i % 2 ? 'Barsch' : 'Zander', length: 20 + i, date: `2026-06-${String(i).padStart(2, '0')}` })
  const first = (await anna.call('GET', '/feed')).data
  assert.equal(first.catches.length, 20)
  assert.equal(first.catches[0].date, '2026-06-25')
  const second = (await anna.call('GET', `/feed?before=${encodeURIComponent(first.next)}`)).data
  assert.equal(second.next, null)
  const all = [...first.catches, ...second.catches]
  assert.equal(new Set(all.map((c) => c.id)).size, 25)
  assert.deepEqual(all.filter((c) => c.record).map((c) => c.length), [45, 44])
})

test('Gelöschter Fang bleibt gelöscht, Konto löschen entfernt alles', async () => {
  const id = randomUUID()
  await cleo.call('PUT', `/mine/${id}`, hecht)
  await cleo.call('PUT', `/mine/${id}/thumb`, jpeg)
  await cleo.call('DELETE', `/mine/${id}`)
  assert.equal((await cleo.call('PUT', `/mine/${id}`, hecht)).status, 410)
  assert.equal((await anna.call('GET', `/catches/${cleo.id}/${id}/thumb`)).status, 404)
  const gone = (await cleo.call('GET', '/mine')).data.catches.find((c) => c.id === id)
  assert.deepEqual([gone.deleted, gone.lat, gone.water], [true, null, null])
  assert.equal((await cleo.call('DELETE', '/me')).status, 200)
  assert.deepEqual((await anna.call('GET', '/feed')).data.catches, [])
  assert.equal((await anna.call('GET', '/users/cleo')).status, 404)
})

test('Höchstzahl an Konten', async () => {
  for (const s of ['x1', 'x2', 'x3']) await login(server, s)
  assert.match((await login(server, 'x4')).location, /fehler\/voll/)
  assert.ok((await login(server, 'anna')).user)
})
