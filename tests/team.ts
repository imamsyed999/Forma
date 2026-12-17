import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { strict as assert } from 'node:assert'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
const base = 'http://127.0.0.1:3799'
const pass = randomBytes(18).toString('hex')
const env = {
  ...process.env,
  HOST: '127.0.0.1',
  PORT: '3799',
  ORIGIN: base,
  ADMIN_EMAIL: 'admin@example.com',
  ADMIN_PASSWORD: pass,
  APP_SECRET: randomBytes(32).toString('hex'),
  DATA_DIR: await mkdtemp(tmpdir() + '/forma-test-'),
  DATABASE_URL: '',
  OPENAI_API_KEY: '',
}
const proc = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
  env,
  stdio: ['ignore', 'pipe', 'inherit'],
})
try {
  await new Promise((resolve, reject) => {
    proc.stdout.on('data', (chunk) => {
      if (String(chunk).includes('Forma ready')) resolve(1)
    })
    proc.once('exit', () => reject(Error('Server failed')))
  })
  function agent() {
    let cookie = ''
    return async (path: string, data?: any, status = 200) => {
      const res = await fetch(base + '/api/' + path, {
        method: data ? 'POST' : 'GET',
        headers: { 'content-type': 'application/json', 'x-forma': '1', origin: base, cookie },
        body: data ? JSON.stringify(data) : undefined,
      })
      if (res.headers.has('set-cookie'))
        cookie = res.headers
          .getSetCookie()
          .map((c) => c.split(';')[0])
          .join('; ')
      const result = (await res.json()) as any
      assert.equal(res.status, status, path + ' ' + result.error)
      return result
    }
  }
  const admin = agent(),
    user = agent()
  assert((await admin('init')).login)
  await admin('login', { email: env.ADMIN_EMAIL, password: pass })
  const info = await admin('init')
  assert(info.user.admin)
  const cfg = await admin('settings', { ...info.config, key: 'secret-test-string' })
  assert(cfg.hasKey && !JSON.stringify(cfg).includes('secret-test-string'))
  assert((await admin('init')).config.hasKey)
  const email = 'host@example.com'
  await user('login', { email, password: pass }, 401)
  const { invite } = await admin('invite', { email })
  await user('login', { email, invite, password: pass })
  const other = await user('init')
  assert(!other.user.admin && other.project.id !== info.project.id)
  await user('settings', info.config, 403)
  await user('projects/' + info.project.id, undefined, 404)
  await user('logout', {})
  assert((await user('init')).login)
  console.log('Administrator, invite, private projects, settings access, secret masking and sign-out passed')
} finally {
  proc.kill('SIGTERM')
}
