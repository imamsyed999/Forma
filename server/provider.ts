import WebSocket from 'ws'
import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { type Config } from './db.js'
import { llmKey, sttKey } from './keys.js'
import type { Graph } from '../shared-code/model.js'
import { appOutput } from '../shared-code/designer.js'
import { inferWith, modelOutput, system, type Job, type Options } from '../shared-code/inference.js'
import { requestJson, transcribeClip } from '../shared-code/providers.js'
export { completed, openPage, context, recentOf, tidy, modelOutput } from '../shared-code/inference.js'
export { llmReady, speechReady, sttKey, llmKey } from './keys.js'
export async function validateEndpoint(value: string, ws: boolean) {
  const u = new URL(value)
  if (u.username || u.password || u.protocol !== (ws ? 'wss:' : 'https:'))
    throw Error('A secure endpoint is required')
  const allowed = (
    'api.openai.com,api.anthropic.com,generativelanguage.googleapis.com,stt-rt.soniox.com,api.soniox.com,' +
    (process.env.PROVIDER_HOSTS ?? '')
  )
    .split(',')
    .map((s) => s.trim())
  if (!allowed.includes(u.hostname)) throw Error('Add the provider hostname to PROVIDER_HOSTS on the server')
  return value
}
const clients = new Map<string, Anthropic>()
function anthropic(apiKey: string, base: string) {
  const baseURL = base.replace(/\/+$/, '').replace(/\/v1$/, '')
  const id = baseURL + ' ' + apiKey
  let client = clients.get(id)
  if (!client) {
    if (clients.size > 50) clients.clear()
    client = new Anthropic({ apiKey, baseURL, timeout: 25000, maxRetries: 1 })
    clients.set(id, client)
  }
  return client
}
const efforts = ['low', 'medium', 'high'] as const
const effort = (value: string | undefined, fallback: (typeof efforts)[number]) =>
  efforts.find((e) => e === value?.trim().toLowerCase()) ?? fallback
async function ask(s: Config, key: string, job: Job, statement: string, opts: Options) {
  const partial = !!opts.partial
  // Parsing a truncated or refused answer fails inside the SDK, so remember why generation stopped.
  let stop: string | null = null
  const stopped = () => {
    if (stop === 'refusal') return Error('The model declined this statement.')
    if (stop === 'max_tokens')
      return Error('The statement produced too many changes. Split it into shorter statements.')
  }
  try {
    const stream = anthropic(key, s.base).messages.stream(
      {
        model: s.model,
        max_tokens: partial ? 4096 : 16000,
        system: [{ type: 'text', text: system(s, false, job.design), cache_control: { type: 'ephemeral' } }],
        messages: [
          {
            role: 'user',
            content: [
              // Interim transcripts of one utterance share the diagram block, so it is cached separately.
              {
                type: 'text',
                text: (job.design ? 'Current design:\n' : 'Current diagram:\n') + job.ctx,
                cache_control: { type: 'ephemeral' },
              },
              { type: 'text', text: statement },
            ],
          },
        ],
        output_config: {
          format: job.design ? zodOutputFormat(appOutput) : zodOutputFormat(modelOutput),
          effort: partial
            ? effort(process.env.ANTHROPIC_PREVIEW_EFFORT, 'low')
            : effort(process.env.ANTHROPIC_EFFORT, 'low'),
        },
      },
      { signal: opts.signal },
    )
    stream.on('streamEvent', (event) => {
      if (event.type === 'message_delta') stop = event.delta.stop_reason
    })
    if (job.progress)
      stream.on('text', (delta, snapshot) => {
        if (delta.includes('}') || delta.includes('[')) job.progress!(snapshot)
      })
    const response = await stream.finalMessage()
    stop = response.stop_reason
    const reason = stopped()
    if (reason) throw reason
    return response.parsed_output as unknown
  } catch (e) {
    throw stopped() ?? e
  }
}
async function claude(s: Config, key: string, job: Job, statement: string, opts: Options) {
  try {
    return await ask(s, key, job, statement, opts)
  } catch (e) {
    if (e instanceof Anthropic.APIUserAbortError) throw Error('Interpretation cancelled.')
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError)
      throw Error('Anthropic rejected the API key. Check ANTHROPIC_API_KEY or the key in Settings.')
    if (e instanceof Anthropic.NotFoundError)
      throw Error('Model ' + s.model + ' is not available to this Anthropic key.')
    if (e instanceof Anthropic.RateLimitError) throw Error('Anthropic rate limit reached. Retry in a moment.')
    if (e instanceof Anthropic.BadRequestError)
      throw Error('Anthropic rejected the request: ' + (e.message || '').slice(0, 180))
    if (e instanceof Anthropic.APIConnectionTimeoutError) throw Error('The model timed out. Try again.')
    if (e instanceof Anthropic.APIConnectionError) throw Error('Anthropic is unreachable. Check the network.')
    if (e instanceof Anthropic.APIError)
      throw Error(
        e.status
          ? 'Anthropic returned HTTP ' + e.status + '. Try again.'
          : 'Anthropic is busy' + (e.type ? ' (' + e.type + ')' : '') + '. Try again.',
      )
    if (e instanceof Anthropic.AnthropicError)
      throw Error('The model returned an invalid diagram. Try again.')
    throw e
  }
}
export async function infer(s: Config, g: Graph, utterance: string, opts: Options = {}) {
  await validateEndpoint(s.base, false)
  const key = llmKey(s)
  const request = s.engine === 'Anthropic' ? claude : requestJson
  return inferWith((job, statement, options) => request(s, key, job, statement, options), g, utterance, opts)
}
export async function transcribe(s: Config, audio: Buffer) {
  await validateEndpoint(s.url, false)
  return transcribeClip(s, sttKey(s), new Blob([new Uint8Array(audio)], { type: 'audio/wav' }))
}
export async function bridge(s: Config, client: WebSocket, test = false) {
  const native = s.speech === 'OpenAI Realtime'
  const upstream = new WebSocket(await validateEndpoint(s.url, true), {
    headers: sttKey(s) ? { Authorization: 'Bearer ' + sttKey(s) } : {},
    handshakeTimeout: 9000,
    maxPayload: 2000000,
  })
  const event = (data: unknown) => {
    if (client.readyState === 1) client.send(JSON.stringify(data))
  }
  let ready = false
  const close = () => {
    if (upstream.readyState < 2) upstream.close()
    if (client.readyState < 2) client.close()
  }
  const fail = (message: string) => {
    event({ type: 'error', message })
    close()
  }
  const timer = setTimeout(() => {
    if (!ready) fail('Speech service timed out')
  }, 14000)
  client.once('close', () => {
    clearTimeout(timer)
    if (upstream.readyState < 2) upstream.close()
  })
  upstream.on('error', () => fail('Speech service connection failed. Check settings.'))
  upstream.on('close', () => {
    clearTimeout(timer)
    close()
  })
  upstream.on('open', () => {
    const transcription = {
      model: s.sttModel,
      ...(s.language
        ? s.sttModel === 'gpt-live-transcribe'
          ? { languages: [s.language] }
          : { language: s.language }
        : {}),
      ...(s.vocabulary ? { prompt: s.vocabulary } : {}),
    }
    upstream.send(
      JSON.stringify(
        native
          ? {
              type: 'session.update',
              session: {
                type: 'transcription',
                audio: {
                  input: { format: { type: 'audio/pcm', rate: 24000 }, transcription, turn_detection: null },
                },
              },
            }
          : { type: 'start', model: s.sttModel, language: s.language, format: 'pcm16', sampleRate: 24000 },
      ),
    )
  })
  client.on('message', (raw, binary) => {
    if (!ready || upstream.readyState !== 1) return
    if (upstream.bufferedAmount > 1000000) return fail('Speech service is falling behind')
    if (binary) {
      if (native)
        upstream.send(JSON.stringify({ type: 'input_audio_buffer.append', audio: raw.toString('base64') }))
      else upstream.send(raw)
    } else if (raw.toString() === 'commit')
      upstream.send(JSON.stringify({ type: native ? 'input_audio_buffer.commit' : 'commit' }))
  })
  const texts = new Map<string, string>()
  const ordered = new Set<string>()
  const completed = new Set<string>()
  const order: string[] = []
  const finals = new Map<string, string>()
  upstream.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString())
      if (msg.type === 'error')
        return fail('Speech service rejected the request. Check the model and language.')
      if (msg.type === (native ? 'session.updated' : 'ready')) {
        ready = true
        clearTimeout(timer)
        event({ type: 'ready' })
        if (test) close()
        return
      }
      if (!native) {
        if (['partial', 'final'].includes(msg.type) && typeof msg.text === 'string')
          event({ type: msg.type, id: msg.id, text: msg.text })
        return
      }
      const id = msg.item_id
      if (msg.type === 'input_audio_buffer.committed' && !ordered.has(id)) {
        order.push(id)
        ordered.add(id)
      }
      if (msg.type === 'conversation.item.input_audio_transcription.delta' && !completed.has(id)) {
        const text = (texts.get(id) || '') + msg.delta
        texts.set(id, text)
        event({ type: 'partial', id, text })
      }
      if (msg.type === 'conversation.item.input_audio_transcription.completed' && !completed.has(id)) {
        completed.add(id)
        finals.set(id, msg.transcript)
        texts.delete(id)
        while (order.length && finals.has(order[0])) {
          const next = order.shift()!
          event({ type: 'final', id: next, text: finals.get(next) })
          finals.delete(next)
        }
      }
      if (msg.type === 'conversation.item.input_audio_transcription.failed') fail('Transcription failed')
    } catch {
      fail('Malformed speech response')
    }
  })
}
