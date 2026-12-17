import { deviceOnly, projects } from './device'
import {
  deviceInterpret,
  deviceSession,
  deviceTranscriber,
  loadSettings,
  saveSettings,
} from './deviceProviders'
import { clipSpeech } from '../shared-code/providers'
import type { Settings } from '../shared-code/model'
export async function api(path: string, data?: unknown, method = data === undefined ? 'GET' : 'POST') {
  if (deviceOnly) {
    if (path === 'init') return { ...(await projects(path, data, method)), config: loadSettings() }
    if (path === 'settings') return saveSettings(data as Settings)
    if (path === 'interpret') return deviceInterpret(data as Parameters<typeof deviceInterpret>[0])
    if (path === 'speech/session') return deviceSession()
    if (path === 'speech') return deviceTranscriber()(data as Blob)
    if (path === 'projects' || path.startsWith('projects/')) return projects(path, data, method)
    throw Error('Unavailable in this browser workspace.')
  }
  const audio = data instanceof Blob
  const res = await fetch('/api/' + path, {
    method,
    headers: {
      'x-forma': '1',
      ...(data === undefined ? {} : { 'content-type': audio ? 'audio/wav' : 'application/json' }),
    },
    body: audio ? data : data === undefined ? undefined : JSON.stringify(data),
  })
  // A platform error page is not JSON: report the server as unavailable rather than a parse error.
  const reply = await res.json().catch(() => undefined)
  if (!res.ok || reply === undefined) throw Error(reply?.error || 'Server unavailable')
  return reply
}
export function socket(path: string) {
  if (deviceOnly) throw Error('Unavailable in this browser workspace.')
  return new WebSocket(
    (location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + location.host + '/api/' + path,
  )
}
export function wave(data: Int16Array[]) {
  const buf = new ArrayBuffer(44),
    v = new DataView(buf)
  const len = data.reduce((a, b) => a + b.byteLength, 0)
  const word = (s: string, i: number) => [...s].forEach((c, j) => v.setUint8(i + j, c.charCodeAt(0)))
  word('RIFF', 0)
  v.setUint32(4, 36 + len, true)
  word('WAVEfmt ', 8)
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, 24000, true)
  v.setUint32(28, 48000, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  word('data', 36)
  v.setUint32(40, len, true)
  return new Blob([buf, ...data.map((d) => d.buffer as ArrayBuffer)], { type: 'audio/wav' })
}
type Callbacks = {
  partial: (s: string) => void
  final: (s: string) => void
  error: (s: string) => void
  done: () => void
}
/** Words that help recognition spell this project: card names and aliases first, plus optional recent statements. */
export type SpeechContext = { terms?: string[]; text?: string }
const recognition = () =>
  typeof window === 'undefined'
    ? undefined
    : (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
export function browserMode(c: Settings) {
  return c.speech === 'Browser' || !c.hasSpeechKey
}
const blockedMic =
  'Microphone blocked. Allow Microphone in this site’s settings and in your device’s privacy settings, then reload.'
const speechBlocked =
  'The microphone works, but browser speech recognition is blocked. Allow speech recognition or choose another speech provider in Settings.'
const micUnavailable = 'Cannot open the microphone. Check your input device and close other apps using it.'
async function microphone() {
  if (!navigator.mediaDevices?.getUserMedia)
    throw Error('Open Forma directly in a browser over HTTPS or localhost to use the microphone.')
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    })
  } catch (error) {
    if (error instanceof DOMException) {
      if (['NotAllowedError', 'SecurityError'].includes(error.name)) throw Error(blockedMic)
      if (['NotFoundError', 'NotReadableError', 'AbortError'].includes(error.name))
        throw Error(micUnavailable)
    }
    throw Error('Cannot access microphone. Allow microphone access or type instead.')
  }
}

/** One Soniox stream from POST /api/speech/session. The key is temporary and single-use. */
export type SonioxSession = {
  key: string
  expiresAt: string
  url: string
  model: string
  language: string
  vocabulary: string
}
export type SonioxToken = { text?: string; is_final?: boolean }
export type SonioxMessage = {
  tokens?: SonioxToken[]
  finished?: boolean
  error_code?: number
  error_type?: string
  error_message?: string
  type?: string
}
/** The result of one Soniox message. `partial` is present only when the live text changed. */
export type TranscriptUpdate = { finals: string[]; partial?: string; error?: string; finished?: boolean }
const marker = (text: string) => text === '<end>' || text === '<fin>'
const clean = (text: string) => text.replace(/\s+/g, ' ').trim()
/**
 * Assembles Soniox tokens into utterances. Final tokens arrive once and accumulate. Non-final tokens are re-sent
 * with every message and replace the previous tail. `<end>` (endpoint detected) and `<fin>` (manual finalize)
 * close the current utterance. A finished stream closes whatever text remains.
 */
export class SonioxTranscript {
  private done = ''
  private tail = ''
  private shown = ''
  push(msg: SonioxMessage): TranscriptUpdate {
    const update: TranscriptUpdate = { finals: [] }
    if (!msg || typeof msg !== 'object') return update
    if (msg.error_code != null || msg.error_message) {
      update.error =
        msg.error_message || msg.error_type || 'Speech service connection failed. Check settings.'
      return update
    }
    if (Array.isArray(msg.tokens)) {
      let tail = ''
      for (const token of msg.tokens) {
        const text = typeof token?.text === 'string' ? token.text : ''
        if (!token?.is_final) tail += marker(text) ? '' : text
        else if (marker(text)) this.close(update)
        else this.done += text
      }
      this.tail = tail
    }
    if (msg.finished) {
      this.done += this.tail
      this.tail = ''
      this.close(update)
      update.finished = true
    }
    const live = clean(this.done + this.tail)
    if (live !== this.shown) update.partial = this.shown = live
    return update
  }
  /** Returns the text of the open utterance, including the non-final tail, and resets. */
  flush() {
    const text = clean(this.done + this.tail)
    this.done = this.tail = this.shown = ''
    return text
  }
  private close(update: TranscriptUpdate) {
    const text = clean(this.done)
    if (text) update.finals.push(text)
    this.done = ''
  }
}
/** Characters of JSON allowed for the Soniox context. Soniox rejects roughly 10,000 and above. */
const CONTEXT_LIMIT = 9000
/** The `context` of a Soniox start message: domain, optional recent text and deduplicated project terms. */
export function sonioxContext(vocabulary: string, extra: SpeechContext = {}) {
  const context: { general: { key: string; value: string }[]; text?: string; terms?: string[] } = {
    general: [{ key: 'domain', value: 'business operations, systems and process requirements' }],
  }
  const text = clean(typeof extra.text === 'string' ? extra.text : '').slice(-2000)
  if (text) context.text = text
  const terms: string[] = [],
    seen = new Set<string>()
  let size = JSON.stringify(context).length + 12
  for (const raw of [...(vocabulary || '').split(/[,;\n\r،؛]+/), ...(extra.terms ?? [])]) {
    const term = typeof raw === 'string' ? clean(clean(raw).slice(0, 100)) : ''
    const key = term.toLocaleLowerCase()
    if (!term || seen.has(key)) continue
    const cost = JSON.stringify(term).length + 1
    if (size + cost > CONTEXT_LIMIT) continue
    seen.add(key)
    terms.push(term)
    size += cost
  }
  if (terms.length) context.terms = terms
  return context
}
/** The first message of a Soniox stream: raw 16-bit mono PCM, semantic endpointing and project context. */
export function sonioxStart(s: SonioxSession, sampleRate: number, extra?: SpeechContext) {
  const hints = [
    ...new Set(
      (s.language || '')
        .split(/[\s,;]+/)
        .map((l) => l.split(/[-_]/)[0].toLowerCase())
        .filter((l) => /^[a-z]{2,3}$/.test(l)),
    ),
  ]
  return {
    model: s.model,
    audio_format: 's16le',
    sample_rate: sampleRate,
    num_channels: 1,
    ...(hints.length ? { language_hints: hints } : {}),
    enable_endpoint_detection: true,
    max_endpoint_delay_ms: 1500,
    context: sonioxContext(s.vocabulary, extra),
  }
}
const OPEN = 1
const sonioxSocket = (s: SonioxSession) => new WebSocket(s.url, ['soniox-api-key', s.key])
async function testSoniox() {
  const s: SonioxSession = await api('speech/session', {})
  return new Promise<string>((resolve, reject) => {
    let ws: WebSocket,
      timer = 0
    try {
      ws = sonioxSocket(s)
    } catch {
      return reject(Error('Speech service connection failed. Check settings.'))
    }
    const settle = (result: string | Error) => {
      clearTimeout(timer)
      ws.onopen = ws.onmessage = ws.onclose = null
      if (ws.readyState === OPEN) ws.send('')
      ws.close(1000)
      if (typeof result === 'string') resolve(result)
      else reject(result)
    }
    timer = window.setTimeout(() => settle(Error('Speech service timed out')), 8000)
    ws.onopen = () => {
      ws.send(JSON.stringify(sonioxStart(s, 24000)))
      ws.send(JSON.stringify({ type: 'ping', id: 1 }))
    }
    ws.onmessage = (e) => {
      let msg: SonioxMessage
      try {
        msg = JSON.parse(e.data)
      } catch {
        return settle(Error('Malformed speech response'))
      }
      const { error } = new SonioxTranscript().push(msg)
      if (error) settle(Error(error))
      else if (msg.type === 'pong') settle('Connected to Soniox (' + s.model + ').')
    }
    ws.onclose = () => settle(Error('Speech service connection failed. Check settings.'))
  })
}
async function tap(audio: AudioContext, stream: MediaStream) {
  await audio.audioWorklet.addModule('/capture.js')
  const node = new AudioWorkletNode(audio, 'capture')
  audio.createMediaStreamSource(stream).connect(node)
  node.connect(audio.destination)
  return node
}
/** Streams microphone audio straight from the browser to Soniox. The server only mints the temporary key. */
async function sonioxListen(cb: Callbacks, extra?: SpeechContext) {
  let audio = new AudioContext({ sampleRate: 24000 })
  const stream = await microphone().catch((e) => {
    audio.close()
    throw e
  })
  let node: AudioWorkletNode
  try {
    try {
      node = await tap(audio, stream)
    } catch {
      // Some browsers cannot resample a microphone into a 24 kHz context. Soniox accepts the native rate.
      audio.close().catch(() => {})
      audio = new AudioContext()
      node = await tap(audio, stream)
    }
    await audio.resume()
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop())
    audio.close().catch(() => {})
    throw e
  }
  const rate = audio.sampleRate,
    transcript = new SonioxTranscript()
  let state: 'live' | 'stopping' | 'done' = 'live',
    ws: WebSocket | null = null,
    opened = false,
    ready = false,
    released = false,
    timer = 0,
    last = 0,
    queue: Int16Array[] = [],
    queued = 0
  // Audio normally flows without pause. If the browser suspends capture, keep the stream open.
  const idle = window.setInterval(() => {
    if (ready && state === 'live' && performance.now() - last > 5000) {
      ws!.send(JSON.stringify({ type: 'keepalive' }))
      last = performance.now()
    }
  }, 5000)
  function release() {
    if (released) return
    released = true
    node.port.onmessage = null
    stream.getTracks().forEach((t) => t.stop())
    audio.close().catch(() => {})
  }
  /** Ends the session once: trailing text first, then done. No callback runs afterwards. */
  function finish() {
    if (state === 'done') return
    state = 'done'
    clearTimeout(timer)
    clearInterval(idle)
    release()
    if (ws) {
      ws.onopen = ws.onmessage = ws.onclose = null
      if (ws.readyState <= OPEN) ws.close(1000)
    }
    const rest = transcript.flush()
    if (rest) cb.final(rest)
    cb.done()
  }
  function fail(message: string) {
    if (state === 'done') return
    cb.error(message)
    finish()
  }
  function end() {
    ws!.send(JSON.stringify({ type: 'finalize' }))
    ws!.send('')
    clearTimeout(timer)
    timer = window.setTimeout(finish, 4000)
  }
  function stop() {
    if (state !== 'live') return
    state = 'stopping'
    release()
    if (ready) end()
    // Nothing was captured before the connection opened, so there is nothing to transcribe.
    else if (!queue.length) finish()
    // Let the pending connection deliver the audio captured so far.
    else timer = window.setTimeout(finish, 8000)
  }
  node.port.onmessage = ({ data }: MessageEvent<Int16Array>) => {
    if (state !== 'live') return
    if (ready && ws) {
      if (ws.bufferedAmount > 2_000_000) return fail('Speech service is falling behind')
      ws.send(data)
      last = performance.now()
      return
    }
    queue.push(data)
    queued += data.length
    if (queued > rate * 10) fail('Speech service timed out')
  }
  async function connect() {
    const s: SonioxSession = await api('speech/session', {})
    if (state === 'done') return
    let socket: WebSocket
    try {
      socket = sonioxSocket(s)
    } catch {
      return fail('Speech service connection failed. Check settings.')
    }
    ws = socket
    socket.onopen = () => {
      opened = true
      socket.send(JSON.stringify(sonioxStart(s, rate, extra)))
      for (const frame of queue) socket.send(frame)
      queue = []
      ready = true
      last = performance.now()
      if (state === 'stopping') end()
    }
    socket.onmessage = (e) => {
      if (typeof e.data !== 'string') return
      let msg: SonioxMessage
      try {
        msg = JSON.parse(e.data)
      } catch {
        return fail('Malformed speech response')
      }
      const update = transcript.push(msg)
      for (const text of update.finals) if (state !== 'done') cb.final(text)
      if (update.partial !== undefined && state !== 'done') cb.partial(update.partial)
      if (update.error) fail(update.error)
      else if (update.finished) finish()
    }
    socket.onclose = () => {
      if (state === 'stopping' && opened) finish()
      else
        fail(
          opened
            ? 'Speech connection lost. Restart the microphone to reconnect.'
            : 'Speech service connection failed. Check settings.',
        )
    }
  }
  // Network and malformed replies surface as TypeError or SyntaxError; server refusals carry their message.
  connect().catch((e) =>
    fail(
      e instanceof TypeError || e instanceof SyntaxError
        ? 'Server unavailable'
        : e?.message || 'Server unavailable',
    ),
  )
  return stop
}
export async function testMic(c: Settings) {
  if (c.speech === 'Soniox') return testSoniox()
  if (clipSpeech(c.speech) && !c.hasSpeechKey) throw Error('Enter a speech model and API key.')
  if (browserMode(c)) {
    if (!recognition()) throw Error('Speech recognition needs a provider in this browser.')
    const stream = await microphone()
    stream.getTracks().forEach((track) => track.stop())
    return 'Microphone access confirmed. Use Start speaking to check transcription.'
  }
  if (clipSpeech(c.speech)) {
    await api('speech', wave([new Int16Array(24000)]))
    return 'HTTP service accepted an audio clip.'
  }
  const ws = socket('speech?test=1')
  return new Promise<string>((resolve, reject) => {
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data)
      if (msg.type === 'ready') resolve('Connected to speech service.')
      else reject(Error(msg.message))
    }
    ws.onclose = () => reject(Error('Speech service unavailable'))
  })
}
/**
 * Starts the microphone. Resolves with a stop function once audio is flowing; rejects without calling back.
 * Soniox: `partial` carries the live text of the open utterance, `final` each completed utterance, and stopping
 * finalizes the stream so the last words still arrive through `final` before `done`.
 */
export async function listen(c: Settings, cb: Callbacks, context?: SpeechContext) {
  if (c.speech === 'Soniox' && !browserMode(c)) return sonioxListen(cb, context)
  if (browserMode(c)) {
    const Recognition = recognition()
    if (!Recognition)
      throw Error('No browser transcription. Connect a speech service in settings or type below.')
    const rec = new Recognition()
    let stream: MediaStream | undefined
    let ended = false
    const release = () => {
      stream?.getTracks().forEach((track) => track.stop())
      stream = undefined
    }
    const finish = () => {
      if (ended) return
      ended = true
      release()
      cb.done()
    }
    rec.continuous = true
    rec.interimResults = true
    rec.lang = c.language || (document.documentElement.lang === 'ar' ? 'ar-SA' : 'en-US')
    rec.onresult = (event: any) => {
      if (ended) return
      let current = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const r = event.results[i]
        if (r.isFinal) cb.final(r[0].transcript)
        else current += r[0].transcript
      }
      cb.partial(current)
    }
    rec.onerror = ({ error }: { error: string }) => {
      if (ended) return
      if (error === 'not-allowed' || error === 'service-not-allowed') cb.error(speechBlocked)
      else if (error === 'audio-capture') cb.error(micUnavailable)
      else if (error !== 'aborted')
        cb.error('Browser transcription unavailable (' + error + '). Connect a speech provider in Settings.')
      finish()
    }
    rec.onend = finish
    // Request access on the click. Older recognizers ignore the optional audio track.
    // Return the stop handler immediately so Stop also cancels a pending permission prompt.
    void microphone()
      .then((input) => {
        stream = input
        if (ended) return release()
        rec.start(input.getAudioTracks()[0])
      })
      .catch((error) => {
        if (ended) return
        cb.error(error.name === 'NotAllowedError' ? speechBlocked : error.message)
        finish()
      })
    return () => {
      if (ended) return
      if (!stream) return finish()
      // Preserve final words delivered between stop() and the end event.
      try {
        rec.stop()
      } finally {
        release()
      }
    }
  }
  const audio = new AudioContext({ sampleRate: 24000 })
  const stream = await microphone().catch((e) => {
    audio.close()
    throw e
  })
  const sendClip = deviceOnly ? deviceTranscriber() : (file: Blob) => api('speech', file)
  const ws = clipSpeech(c.speech) ? null : socket('speech')
  let closed = false,
    ready = !ws,
    chain = Promise.resolve(),
    silence = 0,
    talking = false
  let chunks: Int16Array[] = [],
    pre: Int16Array[] = []
  function commit() {
    if (chunks.length >= 3 && talking) {
      if (ws && ws.readyState === 1) ws.send('commit')
      else if (!ws) {
        const file = wave(chunks)
        chain = chain
          .then(async () => {
            const r = await sendClip(file)
            if (r.text) cb.final(r.text)
          })
          .catch((e) => cb.error(e.message))
      }
    }
    chunks = []
    silence = 0
    talking = false
  }
  function stop() {
    if (closed) return
    closed = true
    stream.getTracks().forEach((t) => t.stop())
    audio.close()
    commit()
    if (ws) setTimeout(() => ws.close(), 4500)
    cb.done()
  }
  if (ws) {
    const seen = new Set()
    ws.onmessage = (e) => {
      const r = JSON.parse(e.data)
      if (r.type === 'ready') ready = true
      if (r.type === 'partial' && !closed && !seen.has(r.id)) cb.partial(r.text)
      if (r.type === 'final' && !seen.has(r.id)) {
        if (r.id) seen.add(r.id)
        cb.final(r.text)
      }
      if (r.type === 'error') {
        cb.error(r.message)
        stop()
      }
    }
    ws.onclose = () => {
      if (!closed) {
        cb.error('Speech connection lost. Restart the microphone to reconnect.')
        stop()
      }
    }
  }
  try {
    await audio.audioWorklet.addModule('/capture.js')
    const capture = new AudioWorkletNode(audio, 'capture')
    audio.createMediaStreamSource(stream).connect(capture)
    capture.connect(audio.destination)
    capture.port.onmessage = ({ data }: { data: Int16Array }) => {
      if (closed) return
      const loud = data.reduce((a, v) => a + Math.abs(v), 0) / data.length > 170
      if (!talking && !loud) {
        pre.push(data)
        if (pre.length > 4) pre.shift()
        return
      }
      if (!talking) {
        talking = true
        chunks.push(...pre)
        pre = []
      }
      chunks.push(data)
      silence = loud ? 0 : silence + 1
      if (!ready) {
        if (chunks.length > 300) stop()
        return
      }
      if (ws) {
        if (ws.readyState !== 1) return
        for (const frame of chunks) if (frame.length) ws.send(frame)
        chunks = Array(chunks.length).fill(new Int16Array(0))
      }
      if (silence >= 10 || chunks.length >= (ws ? 300 : 95)) commit()
    }
    await audio.resume()
    return stop
  } catch (e) {
    stop()
    throw e
  }
}
