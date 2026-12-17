import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { listen, testMic } from '../src/io'
import { browserDefaults, defaults } from '../shared-code/model'

const config = { ...defaults, ...browserDefaults }
const track = { stop: vi.fn() }
const stream = { getTracks: () => [track], getAudioTracks: () => [track] }
const getUserMedia = vi.fn(async () => stream)
const cb = { error: vi.fn(), done: vi.fn(), partial: vi.fn(), final: vi.fn() }
const start = vi.fn()
let recognizer: any

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } })
  vi.stubGlobal('document', { documentElement: { lang: 'en' } })
  vi.stubGlobal('window', {
    SpeechRecognition: class {
      start = start
      constructor() {
        recognizer = this
      }
    },
  })
})
afterEach(() => vi.unstubAllGlobals())

it('checks microphone access in Settings and releases the test stream', async () => {
  await expect(testMic(config)).resolves.toContain('Microphone access confirmed')
  expect(track.stop).toHaveBeenCalledOnce()
  expect(start).not.toHaveBeenCalled()
})

it('reports site or device denial before starting recognition', async () => {
  getUserMedia.mockRejectedValueOnce(new DOMException('Blocked', 'NotAllowedError'))
  await listen(config, cb)
  await vi.waitFor(() => expect(cb.done).toHaveBeenCalledOnce())
  expect(cb.error).toHaveBeenCalledWith(expect.stringContaining('Microphone blocked'))
  expect(start).not.toHaveBeenCalled()
})

it('distinguishes speech service denial after a microphone grant and releases the track', async () => {
  await listen(config, cb)
  await vi.waitFor(() => expect(start).toHaveBeenCalledWith(track))
  recognizer.onerror({ error: 'not-allowed' })
  recognizer.onend()
  expect(cb.error).toHaveBeenCalledWith(expect.stringContaining('speech recognition is blocked'))
  expect(track.stop).toHaveBeenCalledOnce()
  expect(cb.done).toHaveBeenCalledOnce()
})

it('does not start listening after Stop while permission is pending', async () => {
  let grant!: (value: typeof stream) => void
  getUserMedia.mockReturnValueOnce(
    new Promise((resolve) => {
      grant = resolve
    }),
  )
  const stop = await listen(config, cb)
  stop()
  grant(stream)
  await vi.waitFor(() => expect(track.stop).toHaveBeenCalledOnce())
  expect(start).not.toHaveBeenCalled()
  expect(cb.done).toHaveBeenCalledOnce()
})
