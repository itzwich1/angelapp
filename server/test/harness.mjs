import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash, randomBytes } from 'node:crypto'

/** Startet den Server lokal (mit leerer Datenbank) und einen Ersatz für die Google-Anmeldung. */
export async function startServer({ port = 8787, googlePort = 8788, app = 'http://localhost:5173' } = {}) {
  // Wer sich als Nächstes „bei Google“ anmeldet
  const google = { sub: 'anna', port: googlePort }
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const fake = createServer((req, res) => {
    const url = new URL(req.url, 'http://x')
    if (url.pathname === '/auth') {
      const back = new URL(url.searchParams.get('redirect_uri'))
      back.searchParams.set('state', url.searchParams.get('state'))
      back.searchParams.set('code', google.sub)
      res.writeHead(302, { Location: back.href }).end()
      return
    }
    let body = ''
    req.on('data', (d) => (body += d))
    req.on('end', () => {
      const sub = new URLSearchParams(body).get('code')
      const claims = { sub, aud: google.aud ?? 'test-client', iss: 'https://accounts.google.com', exp: Date.now() / 1000 + 600 }
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ id_token: `${b64({})}.${b64(claims)}.x` }))
    })
  }).listen(googlePort, '127.0.0.1')

  const state = mkdtempSync(join(tmpdir(), 'angelapp-'))
  const vars = {
    APP_ORIGINS: app,
    MAX_USERS: '5',
    GOOGLE_CLIENT_ID: 'test-client',
    GOOGLE_CLIENT_SECRET: 'test-secret',
    GOOGLE_AUTH_URL: `http://127.0.0.1:${googlePort}/auth`,
    GOOGLE_TOKEN_URL: `http://127.0.0.1:${googlePort}/token`,
  }
  const child = spawn(
    'node',
    ['node_modules/wrangler/bin/wrangler.js', 'dev', '--port', String(port), '--persist-to', state, ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])],
    { cwd: join(import.meta.dirname, '..'), stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' } },
  )
  let log = ''
  child.stdout.on('data', (d) => (log += d))
  child.stderr.on('data', (d) => (log += d))
  const base = `http://localhost:${port}`
  for (let i = 0; ; i++) {
    if (i > 120 || child.exitCode !== null) throw new Error('Server startet nicht:\n' + log)
    if (await fetch(base + '/me').then((r) => r.status === 401, () => false)) break
    await new Promise((r) => setTimeout(r, 500))
  }
  return {
    base,
    app,
    google,
    log: () => log,
    async stop() {
      child.kill('SIGTERM')
      fake.close()
      await new Promise((r) => (child.exitCode === null ? child.once('exit', r) : r()))
      rmSync(state, { recursive: true, force: true })
    },
  }
}

/** Meldet jemanden an wie die App und gibt eine Funktion für weitere Anfragen zurück */
export async function login(server, sub, username, name) {
  server.google.sub = sub
  const verifier = randomBytes(32).toString('hex')
  const challenge = createHash('sha256').update(verifier).digest('hex')
  const start = await fetch(`${server.base}/auth/google/start?challenge=${challenge}&return=${encodeURIComponent(server.app + '/')}`, { redirect: 'manual' })
  const cookie = start.headers.get('set-cookie').split(';')[0]
  const toGoogle = await fetch(start.headers.get('location'), { redirect: 'manual' })
  const done = await fetch(toGoogle.headers.get('location'), { redirect: 'manual', headers: { cookie } })
  const location = done.headers.get('location')
  const code = location.split('/anmelden/code/')[1]
  if (!code) return { location }
  const post = (v) => fetch(`${server.base}/auth/exchange`, { method: 'POST', body: JSON.stringify({ code, verifier: v }) })
  const { token, user } = await (await post(verifier)).json()
  const call = async (method, path, data) => {
    const raw = data instanceof Uint8Array
    const res = await fetch(server.base + path, { method, headers: { Authorization: `Bearer ${token}` }, body: raw ? data : data && JSON.stringify(data) })
    const type = res.headers.get('content-type') ?? ''
    return { status: res.status, data: type.includes('json') ? await res.json() : new Uint8Array(await res.arrayBuffer()) }
  }
  if (username) await call('PUT', '/me', { username, name })
  return { id: user.id, user, call, code, post, location, token }
}
