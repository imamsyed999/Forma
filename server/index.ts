import Fastify, { type FastifyRequest } from 'fastify'
import serve from '@fastify/static'
import ws from '@fastify/websocket'
import { type WebSocket } from 'ws'
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { resolve } from 'node:path'
import { auth, guest, token, hash, readConfig, saveConfig, rows, first, init, type Config } from './db.js'
export { init }
import { clipSpeech, geminiBase, openaiAudio } from '../shared-code/providers.js'
import { graphSchema, projectSchema, sample, sampleProjectName, uid, type Project } from '../shared-code/model.js'
import { infer, transcribe, bridge, validateEndpoint } from './provider.js'
import { speechReady, llmReady, serverModel, serverSpeech, isSoniox, modelRefused } from './keys.js'
import { sonioxSession } from './soniox.js'
import { siteOrigin } from './startup.js'
export const app = Fastify({ bodyLimit: 8 * 1024 * 1024 })
await app.register(ws, { options: { maxPayload: 64000 } })
const viewers = new Map<string, Set<WebSocket>>()
function broadcast(id: string, p?: Project) {
  const set = viewers.get(id)
  if (!set) return
  if (!p) {
    set.forEach((w) => w.close(4001))
    viewers.delete(id)
    return
  }
  const data = JSON.stringify({ ...p, graph: { ...p.graph, log: [], questions: [] } })
  set.forEach((w) => w.readyState === 1 && w.send(data))
}
function fail(message: string, statusCode = 400): never {
  throw Object.assign(Error(message), { statusCode })
}
app.setErrorHandler((e: any, req, reply) => {
  const code = e instanceof z.ZodError ? 400 : e.statusCode || 500
  if (code >= 500) console.warn(req.routeOptions.url, e.name, e.code || code)
  reply.status(code).send({
    error:
      e instanceof z.ZodError
        ? 'Invalid input. Check names, fields and connections.'
        : code < 500
          ? e.message
          : 'Request unsuccessful. Please retry.',
  })
})
const limits = new Map<string, number>()
setInterval(() => limits.clear(), 60000).unref()
const limit = (key: string, n: number) => {
  const i = (limits.get(key) || 0) + 1
  limits.set(key, i)
  if (i > n) fail('Please wait a minute before retrying.', 429)
}
// ORIGIN, when set, is the only address allowed to call the API. Without it, requests must come from the host they
// were sent to. Vercel deployments are always HTTPS.
const pinnedOrigin = process.env.ORIGIN?.trim() ? siteOrigin() : undefined,
  secure = !!process.env.VERCEL || !!siteOrigin()?.startsWith('https://')
app.addHook('onRequest', async (req, res) => {
  if (!req.url.startsWith('/api/')) return
  res.header('Cache-Control', 'no-store')
  const origin = req.headers.origin
  // The site's own pages are always allowed; ORIGIN can name one more address, such as a custom domain.
  if (origin && origin !== pinnedOrigin) {
    let host = ''
    try {
      host = new URL(origin).host
    } catch {}
    if (!host || (host !== req.headers.host && host !== req.headers['x-forwarded-host']))
      fail('Invalid origin', 403)
  }
  if (req.method !== 'GET' && req.headers['x-forma'] !== '1') fail('Invalid request', 403)
})
const cookies = (r: FastifyRequest) => new Headers({ cookie: r.headers.cookie || '' })
type Identity = { id: string; name: string; admin: boolean; scope: string }
async function identity(req: FastifyRequest): Promise<Identity | null> {
  if (!guest) {
    const s = await auth.api.getSession({ headers: cookies(req) })
    return s
      ? {
          id: s.user.id,
          name: s.user.name,
          admin: s.user.email.toLowerCase() === process.env.ADMIN_EMAIL!.toLowerCase(),
          scope: 'team',
        }
      : null
  }
  const cookie = req.headers.cookie?.match(/(?:^|;\s*)forma=([a-f0-9]{64})/)?.[1]
  if (!cookie) return null
  const id = hash(cookie)
  return { id, name: 'Guest', admin: true, scope: id }
}
async function who(r: FastifyRequest) {
  return (await identity(r)) ?? fail('Sign in required', 401)
}
async function admin(r: FastifyRequest) {
  const u = await who(r)
  if (!u.admin) fail('Administrator only', 403)
  return u
}
const pId = (r: FastifyRequest) => (r.params as { id: string }).id
app.post('/api/login', async (req, res) => {
  limit(req.ip + 'login', 12)
  if (guest) fail('Private team access is disabled')
  const b = z
    .object({
      email: z.string().email(),
      password: z.string().min(10),
      invite: z.string().optional(),
      name: z.string().optional(),
    })
    .parse(req.body)
  let response
  try {
    if (b.invite) {
      const record = await first(
        sql`delete from invites where id=${hash(b.invite)} and email=${b.email.toLowerCase()} and created>now()-interval '7 days' returning id`,
      )
      if (!record) fail('Invalid invitation')
      response = await auth.api.signUpEmail({
        body: { email: b.email, password: b.password, name: b.name || b.email.split('@')[0] },
        asResponse: true,
      })
    } else
      response = await auth.api.signInEmail({
        body: { email: b.email, password: b.password },
        asResponse: true,
      })
  } catch {
    fail('Invalid sign-in or invitation.', 401)
  }
  if (!response.ok) fail('Check your credentials or invitation.', 401)
  res.header('set-cookie', response.headers.getSetCookie())
  return { ok: true }
})
app.post('/api/logout', async (req, res) => {
  if (!guest) {
    const r = await auth.api.signOut({ headers: cookies(req), asResponse: true })
    res.header('set-cookie', r.headers.getSetCookie())
  }
  return { ok: true }
})
app.post('/api/invite', async (req) => {
  await admin(req)
  if (guest) fail('Team mode required')
  const email = z
      .string()
      .email()
      .parse((req.body as any).email)
      .toLowerCase(),
    invite = token()
  await rows(sql`insert into invites(id,email) values(${hash(invite)},${email})`)
  return { invite }
})
const safe = (c: Config) => {
  const { key, speechKey, shared, ...rest } = c
  // Serverless functions cannot hold a speech WebSocket. Soniox streams from the browser with a temporary key.
  if (process.env.VERCEL && !clipSpeech(c.speech) && c.speech !== 'Soniox') rest.speech = 'Browser'
  return {
    ...rest,
    serverless: !!process.env.VERCEL,
    hasKey: llmReady(c),
    hasSpeechKey: speechReady(c),
    usesModelKey: !speechKey && speechReady(c) && ['OpenAI', 'Gemini', 'OpenAI Realtime'].includes(c.speech),
    serverModel: serverModel(c),
    serverSpeech: serverSpeech(c),
  }
}
async function insert(owner: string, b: z.infer<typeof projectSchema>) {
  const id = uid()
  await rows(
    sql`insert into projects(id,owner,name,graph) values(${id},${owner},${b.name},${JSON.stringify(b.graph)}::jsonb)`,
  )
  return { id, ...b, rev: 1 }
}
app.get('/api/init', async (req, res) => {
  let user = await identity(req)
  if (!user) {
    if (!guest) return { login: true }
    const value = token(),
      id = hash(value)
    res.header(
      'set-cookie',
      'forma=' +
        value +
        '; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax' +
        (secure || req.protocol === 'https' ? '; Secure' : ''),
    )
    user = { id, admin: true, name: 'Guest', scope: id }
  }
  const list = await rows(sql`select id,name,rev from projects where owner=${user.id} order by updated desc`)
  const project = list.length
    ? await first(sql`select id,name,rev,graph from projects where id=${list[0].id}`)
    : await insert(user.id, { name: sampleProjectName, graph: sample() })
  return {
    guest,
    user: { name: user.name, admin: user.admin },
    project,
    list: list.length ? list : [{ id: project.id, name: project.name }],
    config: safe(await readConfig(user.scope)),
  }
})
app.post('/api/projects', async (req) => insert((await who(req)).id, projectSchema.parse(req.body)))
app.get('/api/projects/:id', async (req) => {
  const u = await who(req)
  return (
    (await first(sql`select id,name,rev,graph from projects where owner=${u.id} and id=${pId(req)}`)) ??
    fail('Project unavailable', 404)
  )
})
app.put('/api/projects/:id', async (req) => {
  const u = await who(req),
    id = pId(req),
    b = projectSchema.extend({ rev: z.number().int() }).parse(req.body)
  const result =
    await first(sql`with prev as (select id,rev,graph from projects where id=${id} and rev=${b.rev} and owner=${u.id} for update),
 saved as (insert into versions(project,rev,graph) select id,rev,graph from prev returning project)
 update projects set rev=rev+1,graph=${JSON.stringify(b.graph)}::jsonb,name=${b.name},updated=now() where id in (select project from saved) returning rev`)
  if (!result) fail('A newer version exists. Export your edits before reloading.', 409)
  broadcast(id, { ...b, id, rev: result.rev })
  return result
})
app.delete('/api/projects/:id', async (req) => {
  const u = await who(req),
    id = pId(req)
  if (await first(sql`delete from projects where id=${id} and owner=${u.id} returning id`)) broadcast(id)
  return { ok: true }
})
app.get('/api/projects/:id/history', async (req) => {
  const u = await who(req)
  return rows(
    sql`select v.rev,created from versions v join projects p on p.id=v.project where owner=${u.id} and p.id=${pId(req)} order by v.rev desc limit 100`,
  )
})
app.get('/api/projects/:id/history/:rev', async (req) => {
  const u = await who(req)
  return (
    (await first(
      sql`select v.graph from versions v join projects p on p.id=v.project where owner=${u.id} and p.id=${pId(req)} and v.rev=${Number((req.params as any).rev)}`,
    )) ?? fail('Version missing', 404)
  )
})
app.post('/api/projects/:id/share', async (req) => {
  const u = await who(req),
    id = pId(req),
    share = (req.body as any)?.revoke ? '' : token()
  if (
    !(await first(
      sql`update projects set share=${share ? hash(share) : null} where owner=${u.id} and id=${id} returning id`,
    ))
  )
    fail('Project unavailable', 404)
  broadcast(id)
  return { share }
})
app.get('/api/watch/:id', async (req) => {
  const known = (req.query as { rev?: string }).rev ?? ''
  const found = await first(
    sql`select id,name,rev,case when rev::text=${String(known)} then null else graph - 'log' - 'questions' end as graph from projects where share=${hash(pId(req))}`,
  )
  if (!found) return { revoked: true }
  if (!found.graph) return { unchanged: true }
  return { ...found, graph: { ...found.graph, log: [], questions: [] } }
})
app.get('/api/view/:id', { websocket: true }, async (socket, req) => {
  const q = hash(pId(req))
  const found = await first(sql`select id,name,rev,graph from projects where share=${q}`)
  if (!found || socket.readyState !== 1) {
    socket.close(4001)
    return
  }
  const id = found.id
  const set = viewers.get(id) ?? new Set()
  viewers.set(id, set)
  set.add(socket)
  socket.on('close', () => set.delete(socket))
  broadcast(id, found as Project)
})
const configSchema = z.object({
  base: z.string(),
  engine: z.enum(['OpenAI', 'Compatible', 'Anthropic', 'Gemini']),
  model: z.string().min(1),
  speech: z.enum([
    'Gemini',
    'OpenAI',
    'Soniox',
    'OpenAI Realtime',
    'Custom WebSocket',
    'HTTP transcription',
    'Browser',
  ]),
  url: z.string(),
  sttModel: z.string(),
  language: z.string().max(20),
  vocabulary: z.string().max(1000),
  labels: z.enum(['English', 'Arabic', 'Match speaker']),
  key: z.string().optional(),
  speechKey: z.string().optional(),
})
app.post('/api/settings', async (req) => {
  const u = await admin(req),
    cfg = configSchema.parse(req.body),
    old = await readConfig(u.scope)
  const next = {
    ...cfg,
    key: cfg.key ?? (cfg.engine === old.engine && cfg.base === old.base ? old.key : ''),
    speechKey: cfg.speechKey ?? (cfg.speech === old.speech && cfg.url === old.url ? old.speechKey : ''),
    shared: old.shared,
  }
  if (['OpenAI', 'Gemini'].includes(cfg.speech) && (!speechReady(next) || !cfg.sttModel.trim()))
    fail('Enter a speech model and API key.')
  try {
    await validateEndpoint(cfg.base, false)
    if (cfg.speech !== 'Browser') await validateEndpoint(cfg.url, !clipSpeech(cfg.speech))
    if (
      (cfg.engine === 'Gemini' && cfg.base !== geminiBase) ||
      (cfg.speech === 'Gemini' && cfg.url !== geminiBase) ||
      (cfg.speech === 'OpenAI' && cfg.url !== openaiAudio) ||
      (cfg.engine === 'OpenAI' && new URL(cfg.base).hostname !== 'api.openai.com') ||
      (cfg.speech === 'OpenAI Realtime' && new URL(cfg.url).hostname !== 'api.openai.com') ||
      (cfg.speech === 'Soniox' && !isSoniox(cfg.url))
    )
      fail('Select a custom provider for this endpoint')
  } catch (e: any) {
    fail(e.message)
  }
  const refused = modelRefused(next)
  if (refused) fail(refused)
  await saveConfig(u.scope, next)
  return safe(next)
})
app.post('/api/interpret', async (req, reply) => {
  const u = await who(req)
  // Interim previews and final statements share this budget.
  limit('model' + u.id, 150)
  const cfg = await readConfig(u.scope)
  if (!llmReady(cfg)) fail(modelRefused(cfg) ?? 'Set a model key first')
  const { graph, text, partial, focus, stream } = z
    .object({
      graph: graphSchema,
      text: z.string().min(1).max(8000),
      partial: z.boolean().optional(),
      focus: z.string().max(100).optional(),
      stream: z.boolean().optional(),
    })
    .parse(req.body)
  if (!stream)
    try {
      return await infer(cfg, graph, text, { partial, focus })
    } catch (e: any) {
      fail(e.message, 422)
    }
  // Newline-delimited JSON: {"type":"progress"} as each card or link is completed, then "final" or "error".
  reply.hijack()
  const res = reply.raw,
    abort = new AbortController()
  res.writeHead(200, {
    'content-type': 'application/x-ndjson; charset=utf-8',
    'cache-control': 'no-store',
    'x-accel-buffering': 'no',
  })
  const line = (data: object) => {
    if (!res.writableEnded && !res.destroyed) res.write(JSON.stringify(data) + '\n')
  }
  res.on('close', () => abort.abort())
  try {
    const warnings: string[] = []
    const patch = await infer(cfg, graph, text, {
      partial,
      focus,
      signal: abort.signal,
      progress: (p) => line({ type: 'progress', patch: p }),
      warn: (w) => warnings.push(w),
    })
    line({ type: 'final', patch, ...(warnings.length ? { warning: warnings.join(' ') } : {}) })
  } catch (e: any) {
    line({
      type: 'error',
      message: String(e?.message || 'Request unsuccessful. Please retry.').slice(0, 300),
    })
  }
  res.end()
})
app.get('/api/speech', { websocket: true }, async (socket, req) => {
  try {
    const u = await who(req)
    limit('speech' + u.id, 30)
    const c = await readConfig(u.scope)
    if (!speechReady(c) || !['OpenAI Realtime', 'Custom WebSocket'].includes(c.speech))
      throw Error('Configure speech')
    await bridge(c, socket, !!(req.query as any).test)
  } catch {
    socket.close(4003)
  }
})
// Soniox streams straight from the browser. This returns a short-lived, single-use key for one stream.
app.post('/api/speech/session', async (req) => {
  const u = await who(req)
  limit('speech' + u.id, 30)
  return sonioxSession(await readConfig(u.scope), u.id)
})
app.addContentTypeParser('audio/wav', { parseAs: 'buffer' }, (_, body, done) => done(null, body))
app.post('/api/speech', async (req) => {
  const u = await who(req)
  limit('chunks' + u.id, 100)
  const c = await readConfig(u.scope)
  if (!clipSpeech(c.speech) || !Buffer.isBuffer(req.body)) fail('Configure HTTP transcription')
  try {
    return { text: await transcribe(c, req.body) }
  } catch (e: any) {
    fail(e.message, 422)
  }
})
if (!process.env.VERCEL && !process.env.FORMA_HANDLER_ONLY) {
  await init()
  // DIST_DIR serves another build of the client (tests build into their own folder).
  await app.register(serve, { root: resolve(process.env.DIST_DIR || 'dist') })
  await app.listen({ host: process.env.HOST || '0.0.0.0', port: Number(process.env.PORT || 3000) })
  console.log('Forma ready on port ' + (process.env.PORT || 3000))
}
