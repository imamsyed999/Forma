import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaults } from '../shared-code/model'
import { SonioxTranscript, listen, sonioxContext, sonioxStart, testMic, type SonioxSession } from '../src/io'
const live = (text: string) => ({ text, is_final: false })
const done = (text: string) => ({ text, is_final: true })
describe('SonioxTranscript', () => {
  it('shows final text followed by the latest non-final tail', () => {
    const s = new SonioxTranscript()
    expect(s.push({ tokens: [live('We'), live(' have')] })).toEqual({ finals: [], partial: 'We have' })
    expect(s.push({ tokens: [done('We'), done(' have'), live(' three')] })).toEqual({
      finals: [],
      partial: 'We have three',
    })
    expect(s.push({ tokens: [done(' three'), live(' branches')] })).toEqual({
      finals: [],
      partial: 'We have three branches',
    })
  })
  it('replaces the non-final tail and stays quiet when the text did not change', () => {
    const s = new SonioxTranscript()
    s.push({ tokens: [done('Ship'), live(' ten'), live(' kilos')] })
    expect(s.push({ tokens: [live(' twelve'), live(' kilos')] }).partial).toBe('Ship twelve kilos')
    expect(s.push({ tokens: [live(' twelve'), live(' kilos')] })).toEqual({ finals: [] })
    expect(s.push({ tokens: [] }).partial).toBe('Ship')
    expect(s.push({ type: 'pong' } as any)).toEqual({ finals: [] })
  })
  it('closes an utterance at <end> and never shows the marker', () => {
    const s = new SonioxTranscript()
    s.push({ tokens: [done('One'), done(' kitchen'), live(' supplies')] })
    const r = s.push({ tokens: [done(' supplies'), done(' all'), done(' branches.'), done('<end>')] })
    expect(r).toEqual({ finals: ['One kitchen supplies all branches.'], partial: '' })
    expect(JSON.stringify(r)).not.toContain('<end>')
  })
  it('closes an utterance at <fin> after a manual finalize', () => {
    const s = new SonioxTranscript()
    s.push({ tokens: [done('Add'), live(' a'), live(' warehouse')] })
    expect(s.push({ tokens: [done(' a'), done(' warehouse'), done('<fin>')] })).toEqual({
      finals: ['Add a warehouse'],
      partial: '',
    })
  })
  it('splits several utterances in one message and keeps the next one live', () => {
    const s = new SonioxTranscript()
    const r = s.push({
      tokens: [
        done('Marina'),
        done(' is'),
        done(' a'),
        done(' branch.'),
        done('<end>'),
        done(' Rename'),
        done(' it'),
        done(' Marina'),
        done(' Walk.'),
        done('<end>'),
        done(' The'),
        live(' kitchen'),
      ],
    })
    expect(r).toEqual({ finals: ['Marina is a branch.', 'Rename it Marina Walk.'], partial: 'The kitchen' })
  })
  it('skips empty utterances', () => {
    const s = new SonioxTranscript()
    expect(s.push({ tokens: [done('<end>')] })).toEqual({ finals: [] })
    expect(s.push({ tokens: [done(' '), done('<fin>'), done('<end>')] })).toEqual({ finals: [] })
    expect(s.push({ tokens: [live('<end>')] })).toEqual({ finals: [] })
  })
  it('reports error frames', () => {
    const s = new SonioxTranscript()
    expect(
      s.push({ error_code: 401, error_type: 'unauthenticated', error_message: 'Invalid API key.' }),
    ).toEqual({ finals: [], error: 'Invalid API key.' })
    expect(s.push({ error_code: 503 }).error).toBe('Speech service connection failed. Check settings.')
  })
  it('delivers trailing final text when the stream finishes', () => {
    const s = new SonioxTranscript()
    s.push({ tokens: [done('Twelve'), done(' employees'), live(' per')] })
    expect(s.push({ tokens: [], finished: true })).toEqual({
      finals: ['Twelve employees'],
      partial: '',
      finished: true,
    })
    expect(s.flush()).toBe('')
  })
  it('flushes the open utterance including its non-final tail', () => {
    const s = new SonioxTranscript()
    s.push({ tokens: [done('Five'), done('  kg'), live(' of'), live(' sweets')] })
    expect(s.flush()).toBe('Five kg of sweets')
    expect(s.push({ tokens: [] })).toEqual({ finals: [] })
  })
  it('handles Arabic text and malformed tokens', () => {
    const s = new SonioxTranscript()
    const r = s.push({ tokens: [done('المطبخ'), {} as any, done(' المركزي'), done('<end>')] })
    expect(r.finals).toEqual(['المطبخ المركزي'])
    expect(s.push(null as any)).toEqual({ finals: [] })
  })
})
describe('Soniox start message', () => {
  const session: SonioxSession = {
    key: 'snx_temp_x',
    expiresAt: '',
    url: 'wss://stt-rt.soniox.com/transcribe-websocket',
    model: 'stt-rt-v6',
    language: '',
    vocabulary: 'Bonze Cafe, Jumeirah; bonze cafe\nMarina،  جميرا ',
  }
  it('dedupes vocabulary and card terms', () => {
    const context = sonioxContext(session.vocabulary, {
      terms: ['Central Kitchen', 'marina', ' ', 'Jumeirah'],
    })
    expect(context.terms).toEqual(['Bonze Cafe', 'Jumeirah', 'Marina', 'جميرا', 'Central Kitchen'])
    expect(context.general).toEqual([
      { key: 'domain', value: 'business operations, systems and process requirements' },
    ])
    expect(context.text).toBeUndefined()
    expect(sonioxContext('').terms).toBeUndefined()
  })
  it('keeps the context under the Soniox limit', () => {
    const terms = Array.from({ length: 2000 }, (_, i) => 'Card ' + i + ' ' + 'x'.repeat(200))
    const context = sonioxContext('', { terms, text: 'y'.repeat(5000) })
    expect(JSON.stringify(context).length).toBeLessThanOrEqual(9000)
    expect(context.text).toHaveLength(2000)
    expect(context.terms!.every((t) => t.length <= 100)).toBe(true)
    expect(context.terms!.length).toBeGreaterThan(50)
  })
  it('sends language hints only when a language is set', () => {
    const start = sonioxStart(session, 24000, { terms: ['Warehouse'] })
    expect(start).toMatchObject({
      model: 'stt-rt-v6',
      audio_format: 's16le',
      sample_rate: 24000,
      num_channels: 1,
      enable_endpoint_detection: true,
    })
    expect(start).not.toHaveProperty('language_hints')
    expect(JSON.stringify(start)).not.toContain('snx_temp_x')
    expect(sonioxStart({ ...session, language: 'en-US, ar' }, 48000).language_hints).toEqual(['en', 'ar'])
  })
})
describe('listen() with Soniox', () => {
  class FakeSocket {
    static last: FakeSocket | undefined
    readyState = 0
    bufferedAmount = 0
    sent: any[] = []
    closed = false
    onopen: any = null
    onmessage: any = null
    onclose: any = null
    constructor(
      public url: string,
      public protocols: string[],
    ) {
      FakeSocket.last = this
    }
    send(x: any) {
      this.sent.push(x)
    }
    close() {
      this.readyState = 3
      this.closed = true
    }
    open() {
      this.readyState = 1
      this.onopen?.()
    }
    receive(msg: object) {
      this.onmessage?.({ data: JSON.stringify(msg) })
    }
    drop() {
      this.readyState = 3
      this.onclose?.({ code: 1006 })
    }
  }
  let node: any, track: { stop: ReturnType<typeof vi.fn> }
  const session = { ...sessionFor(), key: 'snx_temp_1' }
  function sessionFor(): SonioxSession {
    return {
      key: '',
      expiresAt: '',
      url: 'wss://stt-rt.soniox.com/transcribe-websocket',
      model: 'stt-rt-v6',
      language: 'en',
      vocabulary: 'Bonze Cafe',
    }
  }
  const settle = async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve()
  }
  const callbacks = () => ({ partial: vi.fn(), final: vi.fn(), error: vi.fn(), done: vi.fn() })
  const frame = () => node.port.onmessage?.({ data: new Int16Array(1200) })
  beforeEach(() => {
    FakeSocket.last = undefined
    track = { stop: vi.fn() }
    vi.stubGlobal('window', globalThis)
    vi.stubGlobal('WebSocket', FakeSocket)
    vi.stubGlobal(
      'AudioContext',
      class {
        sampleRate = 24000
        destination = {}
        audioWorklet = { addModule: async () => {} }
        createMediaStreamSource = () => ({ connect() {} })
        resume = async () => {}
        close = async () => {}
      },
    )
    vi.stubGlobal(
      'AudioWorkletNode',
      class {
        port = { onmessage: null }
        constructor() {
          node = this
        }
        connect() {}
      },
    )
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [track] }) } })
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => session }))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  const settings = { ...defaults, hasSpeechKey: true }
  it('streams queued audio after the config and delivers the last words on stop', async () => {
    const cb = callbacks()
    const stop = await listen(settings, cb, { terms: ['Marina Walk'] })
    frame()
    await settle()
    const ws = FakeSocket.last!
    expect(ws.url).toBe(session.url)
    expect(ws.protocols).toEqual(['soniox-api-key', 'snx_temp_1'])
    ws.open()
    const config = JSON.parse(ws.sent[0])
    expect(config).toMatchObject({ model: 'stt-rt-v6', sample_rate: 24000, language_hints: ['en'] })
    expect(config.context.terms).toEqual(['Bonze Cafe', 'Marina Walk'])
    expect(config).not.toHaveProperty('api_key')
    expect(ws.sent[1]).toBeInstanceOf(Int16Array)
    frame()
    expect(ws.sent).toHaveLength(3)
    ws.receive({ tokens: [done('Add'), live(' a')] })
    expect(cb.partial).toHaveBeenLastCalledWith('Add a')
    stop()
    expect(track.stop).toHaveBeenCalled()
    expect(ws.sent.slice(-2)).toEqual([JSON.stringify({ type: 'finalize' }), ''])
    frame()
    expect(ws.sent).toHaveLength(5)
    ws.receive({ tokens: [done(' a'), done(' warehouse'), done('<fin>')] })
    expect(cb.final).toHaveBeenCalledWith('Add a warehouse')
    expect(cb.done).not.toHaveBeenCalled()
    ws.receive({ tokens: [], finished: true })
    expect(cb.done).toHaveBeenCalledTimes(1)
    expect(ws.closed).toBe(true)
    ws.drop()
    stop()
    expect(cb.error).not.toHaveBeenCalled()
    expect(cb.final).toHaveBeenCalledTimes(1)
    expect(cb.done).toHaveBeenCalledTimes(1)
  })
  it('emits each utterance as Soniox detects its end', async () => {
    const cb = callbacks()
    await listen(settings, cb)
    await settle()
    const ws = FakeSocket.last!
    ws.open()
    ws.receive({ tokens: [done('We have one kitchen.'), done('<end>'), live(' It')] })
    expect(cb.final).toHaveBeenCalledWith('We have one kitchen.')
    expect(cb.partial).toHaveBeenLastCalledWith('It')
    expect(cb.done).not.toHaveBeenCalled()
  })
  it('finishes on its own when Soniox does not confirm the end of stream', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    const cb = callbacks()
    const stop = await listen(settings, cb)
    await settle()
    const ws = FakeSocket.last!
    ws.open()
    ws.receive({ tokens: [done('Twelve'), live(' employees')] })
    stop()
    vi.advanceTimersByTime(3900)
    expect(cb.done).not.toHaveBeenCalled()
    vi.advanceTimersByTime(200)
    expect(cb.final).toHaveBeenCalledWith('Twelve employees')
    expect(cb.done).toHaveBeenCalledTimes(1)
    expect(cb.error).not.toHaveBeenCalled()
  })
  it('keeps an idle stream alive', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'],
    })
    await listen(settings, callbacks())
    await settle()
    const ws = FakeSocket.last!
    ws.open()
    vi.advanceTimersByTime(11000)
    expect(ws.sent).toContain(JSON.stringify({ type: 'keepalive' }))
  })
  it('reports a lost connection once and keeps what was said', async () => {
    const cb = callbacks()
    const stop = await listen(settings, cb)
    await settle()
    const ws = FakeSocket.last!
    ws.open()
    ws.receive({ tokens: [done('Five'), done(' kg')] })
    ws.drop()
    expect(cb.error).toHaveBeenCalledWith('Speech connection lost. Restart the microphone to reconnect.')
    expect(cb.final).toHaveBeenCalledWith('Five kg')
    expect(cb.done).toHaveBeenCalledTimes(1)
    stop()
    expect(cb.done).toHaveBeenCalledTimes(1)
  })
  it('shows Soniox error messages', async () => {
    const cb = callbacks()
    await listen(settings, cb)
    await settle()
    const ws = FakeSocket.last!
    ws.open()
    ws.receive({ error_code: 401, error_type: 'unauthenticated', error_message: 'Invalid API key.' })
    ws.drop()
    expect(cb.error).toHaveBeenCalledTimes(1)
    expect(cb.error).toHaveBeenCalledWith('Invalid API key.')
    expect(cb.done).toHaveBeenCalledTimes(1)
  })
  it('reports session errors from the server', async () => {
    vi.stubGlobal('fetch', async () => ({
      ok: false,
      json: async () => ({ error: 'Configure Soniox speech recognition in Settings.' }),
    }))
    const cb = callbacks()
    await listen(settings, cb)
    await settle()
    expect(FakeSocket.last).toBeUndefined()
    expect(cb.error).toHaveBeenCalledWith('Configure Soniox speech recognition in Settings.')
    expect(cb.done).toHaveBeenCalledTimes(1)
  })
  it('stops at once when nothing was captured yet', async () => {
    const cb = callbacks()
    const stop = await listen(settings, cb)
    stop()
    expect(cb.done).toHaveBeenCalledTimes(1)
    await settle()
    expect(FakeSocket.last).toBeUndefined()
  })
  it('stops when the speech service cannot keep up', async () => {
    const cb = callbacks()
    await listen(settings, cb)
    await settle()
    const ws = FakeSocket.last!
    ws.open()
    ws.bufferedAmount = 3_000_000
    frame()
    expect(cb.error).toHaveBeenCalledWith('Speech service is falling behind')
    expect(cb.done).toHaveBeenCalledTimes(1)
  })
  it('tests the connection with a ping', async () => {
    const result = testMic(settings)
    await settle()
    const ws = FakeSocket.last!
    ws.open()
    expect(JSON.parse(ws.sent[1])).toEqual({ type: 'ping', id: 1 })
    ws.receive({ type: 'pong', id: 1 })
    await expect(result).resolves.toBe('Connected to Soniox (stt-rt-v6).')
    expect(ws.sent.at(-1)).toBe('')
    expect(ws.closed).toBe(true)
  })
  it('rejects the connection test with the Soniox error', async () => {
    const result = testMic(settings)
    await settle()
    const ws = FakeSocket.last!
    ws.open()
    ws.receive({ error_code: 401, error_message: 'Invalid temporary API key.' })
    await expect(result).rejects.toThrow('Invalid temporary API key.')
  })
})
