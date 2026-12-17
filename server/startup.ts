/** A deployment setting that is missing or wrong. Its message names the setting and is safe to show visitors. */
export class ConfigError extends Error {
  override name = 'ConfigError'
}
/**
 * The public address of the site, as scheme://host[:port]. ORIGIN pins it; a trailing slash or path is ignored.
 * On Vercel it defaults to the project's production domain, which is always served over HTTPS.
 */
export function siteOrigin(env: Record<string, string | undefined> = process.env) {
  const host = env.VERCEL ? env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL : undefined
  const derived = host ? 'https://' + host : undefined
  // Dashboard values often lack the scheme or keep the quotes they had in a .env file.
  let pinned = env.ORIGIN?.trim()
    .replace(/^(['"])(.*)\1$/, '$2')
    .trim()
  if (!pinned) return derived
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(pinned)) pinned = 'https://' + pinned
  let url: URL | undefined
  try {
    url = new URL(pinned)
  } catch {}
  if (url && ['https:', 'http:'].includes(url.protocol))
    // Vercel serves every deployment over HTTPS.
    return env.VERCEL ? 'https://' + url.host : url.origin
  if (env.VERCEL) {
    console.warn('Ignoring ORIGIN, which is not a web address; using ' + (derived ?? 'the request host'))
    return derived
  }
  throw new ConfigError('ORIGIN must be the site address, such as https://your-project.vercel.app.')
}
const database: Record<string, string> = {
  '28P01': 'the database rejected the user name or password in SUPABASE_DB_URL',
  '28000': 'the database rejected the user in SUPABASE_DB_URL',
  '3D000': 'the database named in SUPABASE_DB_URL does not exist',
  '42501': 'the database user may not create the forma schema',
  ENOTFOUND: 'the database host in SUPABASE_DB_URL was not found',
  EAI_AGAIN: 'the database host in SUPABASE_DB_URL could not be looked up',
  ECONNREFUSED: 'the database refused the connection',
  ECONNRESET: 'the database closed the connection',
  ETIMEDOUT: 'the database did not answer in time',
}
/** What a visitor sees when the server cannot start. Database errors are described without connection details. */
export function startupMessage(e: unknown) {
  if (e instanceof ConfigError) return 'Server configuration: ' + e.message
  const code = String((e as { code?: unknown })?.code ?? ''),
    message = String((e as { message?: unknown })?.message ?? '')
  const reason =
    database[code] ??
    (/certificate|cert_|self[-_ ]signed|ssl|tls/i.test(message + ' ' + code)
      ? 'its TLS certificate could not be verified'
      : /timeout|timed out/i.test(message)
        ? 'the database did not answer in time'
        : undefined)
  if (reason) return 'Database unavailable: ' + reason + '.'
  return 'The server could not start' + (code ? ' (' + code + ')' : '') + '. Check the deployment logs.'
}
