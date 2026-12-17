import { afterEach, expect, it, vi } from 'vitest'
import { EventEmitter } from 'node:events'
import { defaults, openaiDefaults, openaiSpeechDefaults } from '../shared-code/model'
import { bridge } from '../server/provider'
const mocks = vi.hoisted(() => ({ upstream: null as any }))
vi.mock('ws', () => ({
  default: class {
    constructor() {
      return mocks.upstream
    }
  },
}))
class TestSocket extends EventEmitter {
  readyState = 1
  bufferedAmount = 0
  sent: any[] = []
  send(x: any) {
    this.sent.push(typeof x === 'string' ? JSON.parse(x) : x)
  }
  close() {
    this.readyState = 3
    this.emit('close')
  }
  receive(data: object) {
    this.emit('message', Buffer.from(JSON.stringify(data)), false)
  }
}
afterEach(() => vi.clearAllMocks())
it('reassembles ordered finals and deduplicates duplicate speech events', async () => {
  const client = new TestSocket(),
    upstream = (mocks.upstream = new TestSocket())
  await bridge(
    { ...defaults, ...openaiDefaults, ...openaiSpeechDefaults, key: 'test', speechKey: '' },
    client as any,
  )
  upstream.emit('open')
  expect(upstream.sent[0].session.audio.input.transcription.model).toBe('gpt-live-transcribe')
  upstream.receive({ type: 'session.updated' })
  client.emit('message', Buffer.from([1, 2]), true)
  client.emit('message', Buffer.from('commit'), false)
  expect(upstream.sent[1]).toEqual({ type: 'input_audio_buffer.append', audio: 'AQI=' })
  expect(upstream.sent[2].type).toBe('input_audio_buffer.commit')
  for (const delta of ['one', ' shop'])
    upstream.receive({ type: 'conversation.item.input_audio_transcription.delta', item_id: 'a', delta })
  expect(client.sent.at(-1).text).toBe('one shop')
  for (const item_id of ['a', 'b', 'a']) upstream.receive({ type: 'input_audio_buffer.committed', item_id })
  for (const item_id of ['b', 'b', 'a'])
    upstream.receive({
      type: 'conversation.item.input_audio_transcription.completed',
      item_id,
      transcript: item_id,
    })
  expect(client.sent.filter((m) => m.type === 'final').map((m) => m.id)).toEqual(['a', 'b'])
  client.close()
  expect(upstream.readyState).toBe(3)
})
it('exchanges raw PCM16 and normalized messages over custom WebSocket', async () => {
  const client = new TestSocket(),
    upstream = (mocks.upstream = new TestSocket())
  await bridge(
    { ...defaults, key: '', speechKey: '', speech: 'Custom WebSocket', url: 'wss://api.openai.com/custom' },
    client as any,
  )
  upstream.emit('open')
  expect(upstream.sent[0].sampleRate).toBe(24000)
  upstream.receive({ type: 'ready' })
  const bytes = Buffer.from([42, 11])
  client.emit('message', bytes, true)
  client.emit('message', Buffer.from('commit'), false)
  expect(upstream.sent[1]).toEqual(bytes)
  expect(upstream.sent[2].type).toBe('commit')
  upstream.receive({ type: 'partial', text: 'a', id: '1' })
  upstream.receive({ type: 'final', text: 'a branch', id: '1' })
  expect(client.sent.at(-1)).toEqual({ type: 'final', id: '1', text: 'a branch' })
  client.close()
})
