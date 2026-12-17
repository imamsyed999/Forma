// Starts the Vercel handler with the environment it was given and prints what two /api/init requests answer.
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
const { default: handler } = await import('../api/index.js')
const server = createServer(handler)
await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api?route=init'
const first = await fetch(url)
const body = first.status === 404 ? {} : await first.json()
const second = await fetch(url)
console.log(JSON.stringify({ status: first.status, body, again: second.status }))
server.close()
process.exit(0)
