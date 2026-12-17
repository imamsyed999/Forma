import { describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ConfigError, siteOrigin, startupMessage } from '../server/startup'
describe('Site address', () => {
  it('normalises ORIGIN and derives it on Vercel', () => {
    expect(siteOrigin({ ORIGIN: ' https://forma.example.com/ ' })).toBe('https://forma.example.com')
    expect(siteOrigin({ ORIGIN: 'https://forma.example.com/app' })).toBe('https://forma.example.com')
    expect(siteOrigin({ ORIGIN: 'forma.example.com' })).toBe('https://forma.example.com')
    expect(siteOrigin({ ORIGIN: '"https://forma.example.com/"' })).toBe('https://forma.example.com')
    expect(siteOrigin({ ORIGIN: 'http://localhost:3000' })).toBe('http://localhost:3000')
    expect(() => siteOrigin({ ORIGIN: 'ftp://forma.example.com' })).toThrow(ConfigError)
    // On Vercel the address is always HTTPS, and an unusable ORIGIN falls back to the project domain.
    expect(siteOrigin({ VERCEL: '1', ORIGIN: 'http://forma.vercel.app/' })).toBe('https://forma.vercel.app')
    expect(
      siteOrigin({ VERCEL: '1', ORIGIN: 'ftp://x', VERCEL_PROJECT_PRODUCTION_URL: 'forma.vercel.app' }),
    ).toBe('https://forma.vercel.app')
    expect(siteOrigin({ VERCEL: '1', VERCEL_PROJECT_PRODUCTION_URL: 'forma.vercel.app' })).toBe(
      'https://forma.vercel.app',
    )
    expect(siteOrigin({ VERCEL: '1', VERCEL_URL: 'forma-abc.vercel.app' })).toBe(
      'https://forma-abc.vercel.app',
    )
    expect(siteOrigin({ VERCEL_URL: 'forma-abc.vercel.app' })).toBeUndefined()
    expect(siteOrigin({})).toBeUndefined()
  })
  it('explains startup failures without connection details', () => {
    expect(startupMessage(new ConfigError('Set APP_SECRET for production.'))).toBe(
      'Server configuration: Set APP_SECRET for production.',
    )
    const auth = Object.assign(new Error('password authentication failed for user "postgres.abc"'), {
      code: '28P01',
    })
    expect(startupMessage(auth)).toContain('rejected the user name or password')
    expect(startupMessage(auth)).not.toContain('postgres.abc')
    expect(startupMessage(new Error('Connection terminated due to connection timeout'))).toContain('in time')
    expect(startupMessage(Object.assign(new Error('x'), { code: 'SELF_SIGNED_CERT_IN_CHAIN' }))).toContain(
      'TLS',
    )
    expect(startupMessage(Object.assign(new Error('secret detail'), { code: 'EWHAT' }))).toBe(
      'The server could not start (EWHAT). Check the deployment logs.',
    )
  })
})
describe('Vercel startup', () => {
  // The real handler, started as on Vercel, in a separate process with only the given settings.
  const start = (extra: Record<string, string>) => {
    const env: Record<string, string> = {}
    for (const [k, v] of Object.entries(process.env))
      if (
        v !== undefined &&
        !/^(SUPABASE_DB_URL|DATABASE_URL|ORIGIN|APP_SECRET|ADMIN_EMAIL|VERCEL.*)$/.test(k)
      )
        env[k] = v
    const run = spawnSync(process.execPath, ['--import', 'tsx', 'tests/startup-probe.ts'], {
      env: {
        ...env,
        VERCEL: '1',
        VITE_FORMA_SERVER: 'true',
        NODE_ENV: 'production',
        DATA_DIR: mkdtempSync(join(tmpdir(), 'forma-start-')),
        ...extra,
      },
      encoding: 'utf8',
      timeout: 60000,
    })
    const line = run.stdout.trim().split('\n').at(-1) ?? ''
    return JSON.parse(line) as { status: number; body: { error?: string }; again: number }
  }
  it('disables the API in a public build', () => {
    expect(start({ VITE_FORMA_SERVER: '' })).toMatchObject({ status: 404, again: 404 })
  })
  const secret = 'a'.repeat(64)
  it.each([
    [{ APP_SECRET: secret }, 'Set SUPABASE_DB_URL in the Vercel project settings'],
    [{ APP_SECRET: secret, SUPABASE_DB_URL: 'not a url' }, 'not a valid postgresql://'],
    [
      { APP_SECRET: secret, SUPABASE_DB_URL: 'postgresql://u:p@db.example.com:5432/postgres' },
      'sslmode=verify-full',
    ],
    [
      {
        APP_SECRET: secret,
        SUPABASE_DB_URL: 'postgresql://u:p@x.pooler.supabase.com:6543/postgres?sslmode=verify-full',
      },
      'port 5432',
    ],
    [
      {
        APP_SECRET: 'short',
        SUPABASE_DB_URL: 'postgresql://u:p@x.pooler.supabase.com:5432/postgres?sslmode=verify-full',
      },
      'at least 32 characters',
    ],
    [
      { SUPABASE_DB_URL: 'postgresql://u:p@x.pooler.supabase.com:5432/postgres?sslmode=verify-full' },
      'Set APP_SECRET',
    ],
  ])(
    'answers a misconfiguration with its cause %#',
    (extra, cause) => {
      const reply = start(extra)
      expect(reply.status).toBe(500)
      expect(reply.body.error).toContain('Server configuration: ')
      expect(reply.body.error).toContain(cause)
      expect(reply.body.error).not.toMatch(/u:p@|postgresql:\/\/u/)
      expect(reply.again).toBe(500)
    },
    70000,
  )
  it('answers an unreachable database without crashing, and keeps answering', () => {
    // Nothing listens on port 1, so the connection is refused at once.
    const reply = start({
      APP_SECRET: secret,
      SUPABASE_DB_URL: 'postgresql://u:p@127.0.0.1:1/postgres?sslmode=verify-full',
    })
    expect(reply).toEqual({
      status: 500,
      body: { error: 'Database unavailable: the database refused the connection.' },
      again: 500,
    })
  }, 70000)
})
