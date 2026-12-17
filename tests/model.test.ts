import { expect, it, describe, vi, afterEach } from 'vitest'
import {
  sample,
  merge,
  defaults,
  graphSchema,
  empty,
  uid,
  displayFields,
  type Graph,
  type Patch,
  type Entry,
} from '../shared-code/model'
import { local } from '../shared-code/local'
import { brief } from '../src/exports'
import { arrangeFan } from '../src/viewport'
import { infer, transcribe, validateEndpoint } from '../server/provider'
const input = (text: string): Entry => ({ id: uid(), text, mode: 'typed', time: 1 })
const apply = (g: Graph, s: string) => merge(g, local(g, s), input(s))
describe('Live diagram', () => {
  it('reconciles corrections and does not move unrelated cards', () => {
    const g = sample()
    const next = apply(g, 'Actually the second branch receives only five kilograms of sweets.')
    expect(next.nodes).toEqual(g.nodes)
    expect(next.edges.map((e) => e.fields)).toEqual(sample(4).edges.map((e) => e.fields))
    expect(brief({ id: 'id', rev: 2, name: 'Bonze Cafe', graph: next })).toContain('Sweets · 5 kg')
  })
  it('recognizes locations and transfers, then an approval rule', () => {
    let g = empty()
    for (const s of [
      'There are three coffee shops',
      'Our central kitchen sends sweets to the branches',
      'Each branch gets 10 kg of sweets and 20 L of milk',
      'The branch manager must confirm receipt before inventory is updated.',
    ])
      g = apply(g, s)
    expect(g.nodes.length).toBe(7)
    expect(g.edges.length).toBe(8)
    expect(g.edges[2].fields).toEqual([
      { name: 'Sweets', value: '10 kg' },
      { name: 'Milk', value: '20 L' },
    ])
    expect(g.edges[7].name).toBe('Updates')
    expect(g.nodes[5].kind).toBe('decision')
  })
  it('does not mistake the aggregate for a per-branch number', () => {
    const g = apply(sample(), 'Send a total of 45 kg of sweets across all branches')
    expect(g.questions).toHaveLength(1)
    expect(g.edges).toEqual(sample().edges)
  })
  it('retains aliases, rejects duplicate speech IDs and protects locked data', () => {
    const g = sample()
    const p: Patch = { nodes: [{ id: 'node0', name: 'Old Town', kind: 'branch' }], edges: [], questions: [] }
    const s = input('Rename Downtown to Old Town')
    const next = merge(g, p, s)
    expect(merge(next, p, s)).toBe(next)
    expect(next.nodes[0].aliases).toContain('Downtown')
    next.nodes[1].locked = true
    const again = apply(next, 'The second branch gets 5 kg of sweets')
    expect(again.edges[1].fields[0].value).toBe('10 kg')
    expect(again.questions.length).toBe(1)
  })
  it('maps other domains, mixed speech and non-Latin input', () => {
    const g = apply(empty(), 'Patient requests an appointment from a doctor')
    expect(g.nodes.map((n) => n.kind)).toEqual(['person', 'person'])
    expect(g.edges).toHaveLength(1)
    const ar = apply(empty(), 'لدينا ٣ فروع')
    expect(ar.nodes.length).toBe(3)
    const mixed = apply(sample(), 'الفرع الثاني receives ٥ kg of sweets')
    expect(displayFields(mixed, mixed.nodes[1])[0].value).toBe('5 kg')
  })
  it('validates links and stable layouts', () => {
    const g = sample()
    expect(arrangeFan(g)).toEqual(g)
    expect(graphSchema.safeParse({ ...g, nodes: g.nodes.slice(1) }).success).toBe(false)
  })
  it('validates a 300-card, 500-connection graph', () => {
    const g = sample()
    const nodes = Array.from({ length: 300 }, (_, i) => ({
      ...g.nodes[0],
      id: 'n' + i,
      x: (i % 20) * 360,
      y: Math.floor(i / 20) * 400,
    }))
    const edges = Array.from({ length: 500 }, (_, i) => ({
      ...g.edges[0],
      id: 'e' + i,
      from: 'n' + (i % 300),
      to: 'n' + ((i + (i < 300 ? 20 : 21)) % 300),
    }))
    expect(graphSchema.parse({ ...g, nodes, edges }).edges.length).toBe(500)
  })
})
/** A minimal Anthropic Messages SSE stream that returns `text` as one text block. */
export function sse(text: string, stop = 'end_turn') {
  const events = [
    [
      'message_start',
      {
        type: 'message_start',
        message: {
          id: 'msg_1',
          type: 'message',
          role: 'assistant',
          model: 'claude-haiku-5-5',
          content: [],
          stop_reason: null,
          stop_sequence: null,
          usage: { input_tokens: 1, output_tokens: 0 },
        },
      },
    ],
    [
      'content_block_start',
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    ],
    ...[text.slice(0, Math.ceil(text.length / 2)), text.slice(Math.ceil(text.length / 2))].map((t) => [
      'content_block_delta',
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: t } },
    ]),
    ['content_block_stop', { type: 'content_block_stop', index: 0 }],
    [
      'message_delta',
      {
        type: 'message_delta',
        delta: { stop_reason: stop, stop_sequence: null },
        usage: { output_tokens: 5 },
      },
    ],
    ['message_stop', { type: 'message_stop' }],
  ]
  return new Response(
    events.map(([e, d]) => 'event: ' + e + '\ndata: ' + JSON.stringify(d) + '\n\n').join(''),
    {
      headers: { 'content-type': 'text/event-stream' },
    },
  )
}
describe('AI protocols', () => {
  afterEach(() => vi.unstubAllGlobals())
  const cfg = { ...defaults, key: 'test', speechKey: 'test' }
  const patch = { nodes: [{ name: 'Shop', kind: 'branch' }], edges: [], questions: [] }
  it.each(['OpenAI', 'Compatible', 'Anthropic', 'Gemini'])('decodes %s responses', async (engine) => {
    const text = JSON.stringify({ ...patch, remove: [], answers: [] })
    const fake = vi.fn(async () =>
      engine === 'Anthropic'
        ? sse(text)
        : Response.json(
            engine === 'Gemini'
              ? { candidates: [{ content: { parts: [{ text }] } }] }
              : { choices: [{ message: { content: text } }] },
          ),
    )
    vi.stubGlobal('fetch', fake)
    expect(await infer({ ...cfg, engine }, empty(), 'One shop')).toMatchObject(patch)
    // The operations interpreter and the screen designer each make one request.
    expect(fake).toHaveBeenCalledTimes(2)
    const bodies = fake.mock.calls.map((c: unknown[]) => String((c[1] as RequestInit | undefined)?.body ?? ''))
    expect(bodies.filter((b) => b.includes("live screen designer"))).toHaveLength(1)
  })
  it('handles HTTP STT', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ text: 'spoken' })),
    )
    expect(
      await transcribe({ ...cfg, url: defaults.base + '/audio/transcriptions' }, Buffer.alloc(3000)),
    ).toBe('spoken')
  })
  it('does not accept malformed output or unapproved endpoints', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ choices: [{ message: { content: 'not json' } }] })),
    )
    await expect(infer({ ...cfg, engine: 'OpenAI' }, empty(), 'One shop')).rejects.toThrow('invalid diagram')
    await expect(validateEndpoint('https://unknown.invalid', false)).rejects.toThrow()
  })
})
