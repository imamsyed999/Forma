import { createHash } from 'node:crypto'
import type { Config } from './db.js'
import { isSoniox, sttKey } from './keys.js'
/** What the browser needs to stream audio straight to Soniox. The long-lived key never leaves the server. */
export type SonioxSession = {
  key: string
  expiresAt: string
  url: string
  model: string
  language: string
  vocabulary: string
}
/** The REST host that matches a real-time host: stt-rt.soniox.com → api.soniox.com, stt-rt.eu.soniox.com → api.eu.soniox.com. */
export const sonioxApi = (url: string) =>
  'https://' + new URL(url).hostname.replace(/^stt-rt\./, 'api.') + '/v1/auth/temporary-api-key'
export async function sonioxSession(c: Config, user: string): Promise<SonioxSession> {
  const key = sttKey(c)
  if (c.speech !== 'Soniox' || !isSoniox(c.url) || !key)
    throw Object.assign(Error('Configure Soniox speech recognition in Settings.'), { statusCode: 400 })
  let r: Response
  try {
    r = await fetch(sonioxApi(c.url), {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        usage_type: 'transcribe_websocket',
        // The browser connects immediately; the key only has to survive the handshake.
        expires_in_seconds: 60,
        single_use: true,
        max_session_duration_seconds: 10800,
        client_reference_id: 'forma-' + createHash('sha256').update(user).digest('hex').slice(0, 16),
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    })
  } catch {
    throw Object.assign(Error('Soniox is unreachable. Check the network and retry.'), { statusCode: 422 })
  }
  if (!r.ok)
    throw Object.assign(
      Error(
        r.status === 401 || r.status === 403
          ? 'Soniox rejected the API key. Check SONIOX_API_KEY or the speech key in Settings.'
          : r.status === 402
            ? 'The Soniox account has no remaining balance.'
            : r.status === 429
              ? 'Soniox rate limit reached. Retry in a moment.'
              : 'Soniox returned HTTP ' + r.status + '.',
      ),
      { statusCode: r.status === 429 ? 429 : 422 },
    )
  const data = (await r.json()) as { api_key?: string; expires_at?: string }
  if (!data.api_key) throw Object.assign(Error('Soniox returned no temporary key.'), { statusCode: 422 })
  return {
    key: data.api_key,
    expiresAt: data.expires_at ?? '',
    url: c.url,
    model: c.sttModel || 'stt-rt-v6',
    language: c.language,
    vocabulary: c.vocabulary,
  }
}
