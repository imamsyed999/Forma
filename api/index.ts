import type { IncomingMessage, ServerResponse } from 'node:http'
import { startupMessage } from '../server/startup.js'
// The server is loaded on first use, so that a deployment problem is answered with its cause instead of a crash.
const loadServer = () => import('../server/index.js').then(async (m) => {
  await m.app.ready()
  return m
})
let server: ReturnType<typeof loadServer> | undefined
let logged: unknown
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (process.env.VITE_FORMA_SERVER !== 'true') {
    res.writeHead(404).end()
    return
  }
  let app
  try {
    const m = await (server ??= loadServer())
    // Connects and prepares the database; retried by later requests after a temporary failure.
    await m.init()
    app = m.app
  } catch (e) {
    if (e !== logged) console.error('Forma could not start:', (logged = e))
    res.writeHead(500, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    res.end(JSON.stringify({ error: startupMessage(e) }))
    return
  }
  const url = new URL(req.url ?? '/', 'http://localhost')
  const route = url.searchParams.get('route')
  if (route) {
    url.searchParams.delete('route')
    req.url = '/api/' + route.split('/').map(encodeURIComponent).join('/') + url.search
  }
  app.server.emit('request', req, res)
}
