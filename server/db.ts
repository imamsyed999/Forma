import { PGlite } from '@electric-sql/pglite'
import { drizzle as embedded } from 'drizzle-orm/pglite'
import { drizzle as postgres } from 'drizzle-orm/node-postgres'
import { sql, type SQL } from 'drizzle-orm'
import { pgTable, text, timestamp, boolean } from 'drizzle-orm/pg-core'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import pg from 'pg'
import fs from 'node:fs'
import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'node:crypto'
import {
  defaults,
  browserDefaults,
  anthropicDefaults,
  openaiDefaults,
  openaiSpeechDefaults,
  sonioxDefaults,
  type Settings,
} from '../shared-code/model.js'
import { serverKeysAllowed } from './keys.js'
import { ConfigError, siteOrigin } from './startup.js'
const env = process.env
export const guest = !env.ADMIN_EMAIL
if (env.VERCEL && !env.SUPABASE_DB_URL?.trim())
  throw new ConfigError('Set SUPABASE_DB_URL in the Vercel project settings, then redeploy.')
function supabaseConnection(uri: string) {
  let url: URL
  try {
    // Values pasted into a dashboard sometimes keep the quotes they had in a .env file.
    url = new URL(uri.trim().replace(/^(['"])(.*)\1$/, '$2'))
  } catch {
    throw new ConfigError('SUPABASE_DB_URL is not a valid postgresql:// address.')
  }
  if (url.searchParams.get('sslmode') !== 'verify-full')
    throw new ConfigError('Add sslmode=verify-full to SUPABASE_DB_URL.')
  // SET requires a direct connection or a session-mode pooler.
  if (url.port === '6543')
    throw new ConfigError('Use the Supabase session pooler on port 5432 in SUPABASE_DB_URL.')
  if (!url.searchParams.has('sslrootcert')) url.searchParams.set('sslrootcert', 'server/supabase-ca.crt')
  return url.href
}
const connectionString = env.SUPABASE_DB_URL?.trim()
  ? supabaseConnection(env.SUPABASE_DB_URL)
  : env.DATABASE_URL
export const origin = siteOrigin()
if (env.NODE_ENV === 'production' || env.VERCEL) {
  // Vercel always serves HTTPS, so there ORIGIN is optional.
  const missing = [
    !connectionString && 'SUPABASE_DB_URL or DATABASE_URL',
    !env.APP_SECRET && 'APP_SECRET',
    // An ORIGIN that is set must be HTTPS: browsers call a Vercel site over HTTPS and would be refused.
    (!env.VERCEL || env.ORIGIN?.trim()) && !origin?.startsWith('https://') && 'an HTTPS ORIGIN',
  ].filter(Boolean)
  if (missing.length) throw new ConfigError('Set ' + missing.join(', ') + ' for production.')
}
if (env.APP_SECRET && env.APP_SECRET.length < 32)
  throw new ConfigError('APP_SECRET must be a random value of at least 32 characters.')
const path = env.DATA_DIR || '.data'
if (!connectionString || !env.APP_SECRET) fs.mkdirSync(path, { recursive: true, mode: 0o700 })
export const token = () => randomBytes(32).toString('hex')
export const hash = (s: string) => createHash('sha256').update(s).digest('hex')
const secret =
  env.APP_SECRET ||
  (() => {
    if (!fs.existsSync(path + '/secret')) fs.writeFileSync(path + '/secret', token(), { mode: 0o600 })
    return fs.readFileSync(path + '/secret', 'utf8')
  })()
const key = Buffer.from(hash('vault' + secret), 'hex')
// Keep Forma tables outside the Supabase Data API's default public schema.
const pool = connectionString
  ? new pg.Pool({
      connectionString,
      max: 2,
      idleTimeoutMillis: 5000,
      onConnect: async (client) => {
        if (env.SUPABASE_DB_URL) await client.query('SET search_path TO forma')
      },
      connectionTimeoutMillis: 15000,
    })
  : null
// The pooler may close an idle connection. The pool replaces it; without a listener the process would crash.
pool?.on('error', (e) => console.error('Database connection closed:', e.message))
const db = pool ? postgres(pool) : embedded(new PGlite(path + '/postgres'))
export async function rows<T = Record<string, any>>(s: SQL) {
  return (await db.execute(s)).rows as T[]
}
export async function first(s: SQL) {
  return (await rows(s))[0]
}
const base = () => ({
  id: text().primaryKey(),
  createdAt: timestamp().notNull(),
  updatedAt: timestamp().notNull(),
})
const user = pgTable('auth_user', {
  ...base(),
  name: text().notNull(),
  email: text().unique().notNull(),
  emailVerified: boolean().notNull(),
  image: text(),
})
const session = pgTable('auth_session', {
  ...base(),
  expiresAt: timestamp().notNull(),
  token: text().unique().notNull(),
  ipAddress: text(),
  userAgent: text(),
  userId: text().notNull(),
})
const account = pgTable('auth_account', {
  ...base(),
  accountId: text().notNull(),
  providerId: text().notNull(),
  userId: text().notNull(),
  accessToken: text(),
  refreshToken: text(),
  idToken: text(),
  accessTokenExpiresAt: timestamp(),
  refreshTokenExpiresAt: timestamp(),
  scope: text(),
  password: text(),
})
const verification = pgTable('auth_verification', {
  ...base(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: timestamp().notNull(),
})
const setup = [
  'create table if not exists auth_user(id text primary key, name text not null,email text unique not null,"emailVerified" boolean not null,image text,"createdAt" timestamp,"updatedAt" timestamp)',
  'create table if not exists auth_session(id text primary key,"expiresAt" timestamp,token text unique,"ipAddress" text,"userAgent" text,"userId" text references auth_user(id) on delete cascade,"createdAt" timestamp,"updatedAt" timestamp)',
  'create table if not exists auth_account(id text primary key,"accountId" text,"providerId" text,"userId" text references auth_user(id) on delete cascade,"accessToken" text,"refreshToken" text,"idToken" text,"accessTokenExpiresAt" timestamp,"refreshTokenExpiresAt" timestamp,scope text,password text,"createdAt" timestamp,"updatedAt" timestamp)',
  'create table if not exists auth_verification(id text primary key,identifier text,value text,"expiresAt" timestamp,"createdAt" timestamp,"updatedAt" timestamp)',
  'create table if not exists projects(id text primary key,owner text not null,name text not null,rev int default 1,graph jsonb not null,share text unique,updated timestamptz default now())',
  'create index if not exists project_owner on projects(owner, updated desc)',
  'create table if not exists versions(project text references projects(id) on delete cascade,rev int,graph jsonb,created timestamptz default now(),primary key(project, rev))',
  'create table if not exists config(owner text primary key,secret text)',
  'create table if not exists invites(id text primary key,email text not null,created timestamptz default now())',
]
export const auth = betterAuth({
  baseURL: origin || 'http://localhost:3000',
  secret,
  database: drizzleAdapter(db, { provider: 'pg', schema: { user, session, account, verification } }),
  emailAndPassword: { enabled: true, minPasswordLength: 10 },
})
async function prepare() {
  if (pool && env.SUPABASE_DB_URL) {
    // Serialize simultaneous cold starts and create all private objects atomically.
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query("SELECT pg_advisory_xact_lock(hashtext('forma.setup'))")
      await client.query('CREATE SCHEMA IF NOT EXISTS forma')
      await client.query(setup.join(';'))
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {})
      throw error
    } finally {
      client.release()
    }
  } else for (const statement of setup) await rows(sql.raw(statement))
  if (!guest && !(await first(sql`select id from auth_user where email=${env.ADMIN_EMAIL!.toLowerCase()}`))) {
    if (!env.ADMIN_PASSWORD)
      throw new ConfigError('Set ADMIN_PASSWORD for the first startup with ADMIN_EMAIL.')
    try {
      await auth.api.signUpEmail({
        body: { email: env.ADMIN_EMAIL!, password: env.ADMIN_PASSWORD, name: 'Admin' },
      })
    } catch (e: any) {
      // Better Auth rejects the address or password with a reason; database failures are passed on.
      if (!e?.body) throw e
      throw new ConfigError(
        'The administrator could not be created (' +
          (e.body.message || e.message) +
          '). Check ADMIN_EMAIL and ADMIN_PASSWORD.',
      )
    }
  }
}
let ready: Promise<void> | undefined
/**
 * Connects and creates the tables and the administrator, once. A configuration error stays until the settings change;
 * any other failure, such as a brief database outage, is tried again by a request a few seconds later.
 */
export function init() {
  return (ready ??= prepare().catch((e) => {
    if (!(e instanceof ConfigError)) setTimeout(() => (ready = undefined), 5000).unref()
    throw e
  }))
}
/** `shared` is computed per request and never stored: it allows falling back to server environment keys. */
export type Config = Settings & { key: string; speechKey: string; shared?: boolean }
export async function readConfig(owner: string): Promise<Config> {
  const shared = serverKeysAllowed(owner)
  const record = await first(sql`select secret from config where owner=${owner}`)
  if (!record) {
    // Without a server Anthropic key, a private team can still be seeded with OPENAI_API_KEY.
    const openai = owner === 'team' && !(shared && env.ANTHROPIC_API_KEY) ? (env.OPENAI_API_KEY ?? '') : ''
    return {
      ...defaults,
      ...(openai ? openaiDefaults : {}),
      ...(!(shared && env.SONIOX_API_KEY) ? (openai ? openaiSpeechDefaults : browserDefaults) : {}),
      key: openai,
      speechKey: '',
      shared,
    }
  }
  const b = Buffer.from(record.secret, 'base64')
  const d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12))
  d.setAuthTag(b.subarray(12, 28))
  const c: Config = JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'))
  c.shared = shared
  // Settings saved before the server keys existed, and holding no key of their own, move to the server providers.
  if (shared && env.ANTHROPIC_API_KEY && !c.key && c.engine === 'OpenAI') Object.assign(c, anthropicDefaults)
  if (
    shared &&
    env.SONIOX_API_KEY &&
    !c.speechKey &&
    c.speech === 'OpenAI Realtime' &&
    !(c.engine === 'OpenAI' && c.key)
  )
    Object.assign(c, sonioxDefaults)
  return c
}
export async function saveConfig(owner: string, settings: Config) {
  const { shared: _, ...stored } = settings
  const iv = randomBytes(12),
    c = createCipheriv('aes-256-gcm', key, iv)
  const data = Buffer.concat([c.update(JSON.stringify(stored)), c.final()])
  const secret = Buffer.concat([iv, c.getAuthTag(), data]).toString('base64')
  await rows(
    sql`insert into config values(${owner},${secret}) on conflict(owner) do update set secret=excluded.secret`,
  )
}
