import { deviceOnly } from './device'
import { deviceInterpret } from './deviceProviders'
import { patchSchema, type Graph, type Patch } from '../shared-code/model'
type Request = { graph: Graph; text: string; focus?: string; partial?: boolean }
/**
 * Asks the server to interpret a statement and streams the answer: `progress` receives every
 * intermediate change set (cards and links completed so far), the promise resolves with the final one.
 */
export async function interpret(
  body: Request,
  progress?: (p: Patch) => void,
  signal?: AbortSignal,
  warn?: (message: string) => void,
) {
  if (deviceOnly) return deviceInterpret(body, { signal, warn, progress })
  const res = await fetch('/api/interpret', {
    method: 'POST',
    headers: { 'x-forma': '1', 'content-type': 'application/json' },
    body: JSON.stringify({ ...body, stream: true }),
    signal,
  })
  if (!res.ok || !res.body) {
    const reply = await res.json().catch(() => ({}))
    throw Error(reply.error || 'Server unavailable')
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = '',
    result: Patch | undefined
  const handle = (line: string) => {
    if (!line.trim()) return
    const message = JSON.parse(line)
    if (message.type === 'error') throw Error(message.message || 'Request unsuccessful. Please retry.')
    if (message.type === 'final') {
      result = patchSchema.parse(message.patch)
      // One of the two readings (operations or screens) failed while the other succeeded.
      if (message.warning && warn) warn(String(message.warning))
    } else if (message.type === 'progress' && progress) {
      const step = patchSchema.safeParse(message.patch)
      if (step.success) progress(step.data)
    }
  }
  for (;;) {
    const { value, done } = await reader.read()
    if (value) buffer += value
    let end
    while ((end = buffer.indexOf('\n')) >= 0) {
      handle(buffer.slice(0, end))
      buffer = buffer.slice(end + 1)
    }
    if (done) break
  }
  handle(buffer)
  if (!result) throw Error('The connection closed before the model finished. Try again.')
  return result
}
