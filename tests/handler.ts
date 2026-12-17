import { strict as assert } from 'node:assert'
import { createServer } from 'node:http'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
Object.assign(process.env, {
  VITE_FORMA_SERVER: 'true',
  FORMA_HANDLER_ONLY: '1',
  NODE_ENV: 'test',
  VERCEL: '',
  SUPABASE_DB_URL: '',
  DATABASE_URL: '',
  ADMIN_EMAIL: '',
  ORIGIN: '',
  APP_SECRET: randomBytes(32).toString('hex'),
  DATA_DIR: await mkdtemp(join(tmpdir(), 'forma-handler-')),
})
const { default: handler } = await import('../api/index.js')
const server = createServer(handler)
await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
try {
  const address = server.address()
  assert(address && typeof address !== 'string')
  const base = 'http://127.0.0.1:' + address.port + '/api?route='
  const init = await fetch(base + 'init')
  assert.equal(init.status, 200)
  const cookie = init.headers.get('set-cookie')!.split(';')[0]
  const { guest, project, config } = await init.json()
  assert(guest && !config.hasKey)
  const url = base + encodeURIComponent('projects/' + project.id)
  project.graph.sketches = [
    [
      [1, 2],
      [3, 4],
    ],
  ]
  const response = await fetch(url, {
    method: 'PUT',
    headers: { cookie, 'content-type': 'application/json', 'x-forma': '1' },
    body: JSON.stringify(project),
  })
  assert.equal(response.status, 200)
  const read = await fetch(url, { headers: { cookie } })
  assert.deepEqual((await read.json()).graph, project.graph)
  const second = await fetch(base + 'init')
  const other = second.headers.get('set-cookie')!.split(';')[0]
  assert.equal((await fetch(url, { headers: { cookie: other } })).status, 404)
  console.log('Function handler passed guest init, nested routes, sketch persistence and session isolation')
} finally {
  server.close()
}
