import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  merge,
  sample,
  empty,
  uid,
  width,
  height,
  defaults,
  FIELD_LIMIT,
  AUTO_WIDTH_LIMIT,
  type Graph,
  type Patch,
  type Entry,
} from '../shared-code/model'
import { tidy, completed, context, infer } from '../server/provider'
import { llmKey, sttKey, serverKeysAllowed, llmReady, speechReady, modelRefused } from '../server/keys'
import { fieldArt } from '../src/artwork'
import { Phone, Banknote, CalendarDays } from 'lucide-react'
import { sse } from './model.test'
const said = (text = 'statement'): Entry => ({ id: uid(), text, mode: 'typed', time: 1 })
const patch = (p: Partial<Patch>): Patch => ({ nodes: [], edges: [], questions: [], ...p })
const named = (g: Graph, name: string) => g.nodes.find((n) => n.name === name)!
describe('Editing by reference', () => {
  it('removes a card with its connections, and protects locked cards', () => {
    const g = sample()
    const marina = named(g, 'Marina')
    const next = merge(g, patch({ remove: [marina.id] }), said())
    expect(next.nodes.some((n) => n.name === 'Marina')).toBe(false)
    expect(next.edges.some((e) => e.to === marina.id || e.from === marina.id)).toBe(false)
    expect(next.edges.length).toBe(g.edges.length - 1)
    // By exact name as well
    expect(merge(g, patch({ remove: ['Downtown'] }), said()).nodes.length).toBe(g.nodes.length - 1)
    const locked = { ...g, nodes: g.nodes.map((n) => (n.id === marina.id ? { ...n, locked: true } : n)) }
    const kept = merge(locked, patch({ remove: [marina.id] }), said())
    expect(kept.nodes.length).toBe(g.nodes.length)
    expect(kept.questions.at(-1)?.text).toContain('Marina')
  })
  it('removes a single connection and a field, renames, and changes kind by id', () => {
    const g = sample()
    const link = g.edges[0]
    const kitchen = named(g, 'Central Kitchen')
    const next = merge(
      g,
      patch({
        remove: [link.id],
        nodes: [
          { id: kitchen.id, name: 'Main Bakery', kind: 'warehouse', fields: [{ name: 'Staff', value: '6' }] },
        ],
        edges: [
          {
            id: g.edges[1].id,
            from: kitchen.id,
            to: g.edges[1].to,
            name: 'Delivery',
            removeFields: ['milk'],
          },
        ],
      }),
      said(),
    )
    expect(next.edges.find((e) => e.id === link.id)).toBeUndefined()
    const bakery = next.nodes.find((n) => n.id === kitchen.id)!
    expect(bakery).toMatchObject({ name: 'Main Bakery', kind: 'warehouse', aliases: ['Central Kitchen'] })
    expect(bakery.fields).toEqual([{ name: 'Staff', value: '6' }])
    expect(next.edges.find((e) => e.id === g.edges[1].id)!.fields.map((f) => f.name)).toEqual(['Sweets'])
    // A name match without an id never changes the kind.
    const again = merge(next, patch({ nodes: [{ name: 'Main Bakery', kind: 'note' }] }), said())
    expect(again.nodes.find((n) => n.id === kitchen.id)!.kind).toBe('warehouse')
    // The former name still resolves.
    const viaAlias = merge(
      next,
      patch({ nodes: [{ name: 'Central Kitchen', kind: 'warehouse', detail: 'x' }] }),
      said(),
    )
    expect(viaAlias.nodes.length).toBe(next.nodes.length)
  })
  it('corrects a field in place and keeps its type, requirement and rule', () => {
    let g = merge(
      empty(),
      patch({
        nodes: [
          {
            name: 'Clinic',
            kind: 'branch',
            fields: [{ name: 'Fee', value: '$30', type: 'Number', required: true, rule: 'Due on no-show' }],
          },
        ],
      }),
      said(),
    )
    const id = g.nodes[0].id
    g = merge(
      g,
      patch({ nodes: [{ id, name: 'Clinic', kind: 'branch', fields: [{ name: 'fee', value: '$35' }] }] }),
      said(),
    )
    expect(g.nodes[0].fields).toEqual([
      { name: 'Fee', value: '$35', type: 'Number', required: true, rule: 'Due on no-show' },
    ])
  })
  it('moves a connection to a new source by id', () => {
    let g = sample()
    g = merge(g, patch({ nodes: [{ name: 'Warehouse', kind: 'warehouse' }] }), said())
    const link = g.edges[2]
    const next = merge(
      g,
      patch({ edges: [{ id: link.id, from: 'Warehouse', to: link.to, name: link.name }] }),
      said(),
    )
    const moved = next.edges.find((e) => e.id === link.id)!
    expect(moved.from).toBe(named(next, 'Warehouse').id)
    expect(moved.fields).toEqual(link.fields)
    expect(next.edges.length).toBe(g.edges.length)
  })
  it('answers open questions and caps fields', () => {
    let g = merge(
      empty(),
      patch({ nodes: [{ name: 'Shop', kind: 'branch' }], questions: ['Who approves refunds?'] }),
      said(),
    )
    const q = g.questions[0]
    g = merge(g, patch({ answers: [{ id: q.id, answer: 'The store manager' }] }), said())
    expect(g.questions[0].answer).toBe('The store manager')
    const many = Array.from({ length: FIELD_LIMIT + 5 }, (_, i) => ({ name: 'F' + i, value: String(i) }))
    g = merge(g, patch({ nodes: [{ name: 'Shop', kind: 'branch', fields: many }] }), said())
    expect(named(g, 'Shop').fields.length).toBe(FIELD_LIMIT)
    expect(g.questions.some((x) => x.text.startsWith('Too many data fields'))).toBe(true)
  })
  it('grows cards for long values up to a limit and keeps heights in step with visible rows', () => {
    const n = sample().nodes[0]
    expect(width(n)).toBe(248)
    const wide = { ...n, fields: [{ name: 'Email', value: 'reservations@grand-palace-hotel.com' }] }
    expect(width(wide)).toBeGreaterThan(248)
    expect(width({ ...n, fields: [{ name: 'Note', value: 'x'.repeat(300) }] })).toBe(AUTO_WIDTH_LIMIT)
    expect(width({ ...wide, width: 250 })).toBe(250)
    expect(height(n, 9)).toBe(height(n, 6))
    expect(height(n, 4)).toBe(84 + 4 * 30 + 14)
  })
})
describe('Model output', () => {
  it('trims oversized values instead of rejecting the whole statement', () => {
    const p = tidy({
      nodes: [
        {
          name: 'A'.repeat(400),
          kind: 'branch',
          fields: [
            { name: 'Phone', value: 5550182 },
            { name: '', value: 'x' },
          ],
        },
        { name: 'Bad', kind: 'planet' },
        { id: 'not an id!', name: 'Clinic', kind: 'branch', detail: 'd'.repeat(3000) },
      ],
      edges: [
        { from: 'A', to: 'Clinic', name: '' },
        { from: '', to: 'x', name: 'y' },
      ],
      remove: ['', 'node1'],
      answers: [{ id: 'q1', answer: '' }],
      questions: ['  ', 'Who pays?'],
    })
    expect(p.nodes).toHaveLength(2)
    expect(p.nodes[0].name).toHaveLength(160)
    expect(p.nodes[0].fields).toEqual([{ name: 'Phone', value: '5550182' }])
    expect(p.nodes[1].id).toBeUndefined()
    expect(p.nodes[1].detail).toHaveLength(2000)
    expect(p.edges).toEqual([{ from: 'A', to: 'Clinic', name: 'Connects' }])
    expect(p.remove).toEqual(['node1'])
    expect(p.answers).toEqual([])
    expect(p.questions).toEqual(['Who pays?'])
  })
  it('extracts completed cards and links from a partial answer', () => {
    const json = JSON.stringify({
      nodes: [
        { name: 'x"}{', kind: 'note' },
        { name: 'y', kind: 'branch' },
      ],
      edges: [{ from: 'x', to: 'y', name: 'z' }],
      questions: ['}'],
    })
    expect(completed(json.slice(0, json.indexOf('"y"')))).toEqual({
      nodes: [{ name: 'x"}{', kind: 'note' }],
      edges: [],
    })
    expect(completed(json).edges).toHaveLength(1)
  })
  it('gives the model ordinals, recent changes and the selected card', () => {
    const g = sample(4)
    const ctx = context(g, 'node1')
    expect(ctx.cards.filter((c) => c.kind === 'branch').map((c) => [c.name, c.order])).toEqual([
      ['Downtown', 1],
      ['Marina', 2],
      ['Jumeirah', 3],
    ])
    expect(ctx.selected).toEqual({ id: 'node1', name: 'Marina', type: 'card' })
    expect(ctx.recent.at(-1)!.said).toContain('second branch')
    expect(ctx.recent.at(-1)!.changed.join(' ')).toContain('Marina')
    expect(ctx.links[0]).toMatchObject({ fromName: 'Central Kitchen', toName: 'Downtown' })
    expect(JSON.stringify(ctx)).not.toContain('"x":')
  })
})
describe('Streaming', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('reports each completed card while the answer streams', async () => {
    const answer = JSON.stringify({
      nodes: [
        { name: 'Shop', kind: 'branch', fields: [{ name: 'Phone', value: '555-0182' }] },
        { name: 'Owner', kind: 'person' },
      ],
      edges: [{ from: 'Owner', to: 'Shop', name: 'Runs' }],
      remove: [],
      answers: [],
      questions: [],
    })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => sse(answer)),
    )
    const steps: number[] = []
    const result = await infer({ ...defaults, key: 'k', speechKey: '' }, empty(), 'x', {
      progress: (p) => steps.push(p.nodes.length + p.edges.length),
    })
    expect(result.nodes).toHaveLength(2)
    expect(result.edges).toHaveLength(1)
    expect(steps.length).toBeGreaterThan(0)
    expect(steps).toEqual([...steps].sort((a, b) => a - b))
  })
  it('turns a truncated answer into a clear error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => sse('{"nodes":[', 'max_tokens')),
    )
    // The SDK client is cached per key and keeps the fetch it was created with, so use a new key.
    await expect(infer({ ...defaults, key: 'k2', speechKey: '' }, empty(), 'x')).rejects.toThrow(
      'too many changes',
    )
  })
})
describe('Server keys', () => {
  const env = { ...process.env }
  afterEach(() => {
    process.env = { ...env }
  })
  it('falls back to the server keys only where allowed and never for other hosts', () => {
    process.env.ANTHROPIC_API_KEY = 'server-anthropic'
    process.env.SONIOX_API_KEY = 'server-soniox'
    const c = { ...defaults, key: '', speechKey: '', shared: true }
    expect(llmKey(c)).toBe('server-anthropic')
    expect(sttKey(c)).toBe('server-soniox')
    expect(llmReady(c) && speechReady(c)).toBe(true)
    expect(llmKey({ ...c, key: 'own' })).toBe('own')
    expect(llmKey({ ...c, shared: false })).toBe('')
    expect(llmKey({ ...c, base: 'https://proxy.example/v1' })).toBe('')
    expect(sttKey({ ...c, url: 'wss://evil.example/ws' })).toBe('')
    delete process.env.SERVER_KEYS
    expect(serverKeysAllowed('guest-hash')).toBe(true)
    process.env.SERVER_KEYS = 'team'
    expect([serverKeysAllowed('team'), serverKeysAllowed('guest-hash')]).toEqual([true, false])
    process.env.SERVER_KEYS = 'off'
    expect(serverKeysAllowed('team')).toBe(false)
  })
})
describe('Review fixes', () => {
  const env = { ...process.env }
  afterEach(() => {
    process.env = { ...env }
    vi.unstubAllGlobals()
  })
  it('creates a new card named like one removed in the same statement, and links go to it', () => {
    const g = sample()
    const marina = named(g, 'Marina')
    const next = merge(
      g,
      patch({
        remove: [marina.id],
        nodes: [{ name: 'Marina', kind: 'warehouse', fields: [{ name: 'Capacity', value: '400 crates' }] }],
        edges: [{ from: named(g, 'Central Kitchen').id, to: 'Marina', name: 'Stocks' }],
      }),
      said(),
    )
    const fresh = next.nodes.filter((n) => n.name === 'Marina')
    expect(fresh).toHaveLength(1)
    expect(fresh[0].id).not.toBe(marina.id)
    expect(fresh[0]).toMatchObject({ kind: 'warehouse', fields: [{ name: 'Capacity', value: '400 crates' }] })
    expect(next.edges.some((e) => e.to === fresh[0].id && e.name === 'Stocks')).toBe(true)
    expect(next.edges.some((e) => e.to === marina.id || e.from === marina.id)).toBe(false)
  })
  it('still deletes a card that is edited by id and removed in one statement', () => {
    const g = sample()
    const marina = named(g, 'Marina')
    const next = merge(
      g,
      patch({ remove: ['Marina'], nodes: [{ id: marina.id, name: 'Marina', kind: 'branch', detail: 'x' }] }),
      said(),
    )
    expect(next.nodes.some((n) => n.id === marina.id)).toBe(false)
  })
  it('erases a caption or a group only when asked explicitly', () => {
    let g = merge(
      empty(),
      patch({ nodes: [{ name: 'Clinic', kind: 'branch', detail: 'Old caption', group: 'Dubai' }] }),
      said(),
    )
    const id = g.nodes[0].id
    // Empty strings are "nothing to say".
    g = merge(g, tidy({ nodes: [{ id, name: 'Clinic', kind: 'branch', detail: '', group: '' }] }), said())
    expect(g.nodes[0]).toMatchObject({ detail: 'Old caption', group: 'Dubai' })
    g = merge(
      g,
      tidy({ nodes: [{ id, name: 'Clinic', kind: 'branch', clear: ['detail', 'group'] }] }),
      said(),
    )
    expect(g.nodes[0].detail).toBe('')
    expect(g.nodes[0].group).toBeUndefined()
  })
  it('keeps identifiers and amounts due on the right icon', () => {
    expect(fieldArt({ name: 'Account Number', value: '0123456789' })[0]).not.toBe(Phone)
    expect(fieldArt({ name: 'Contact', value: '050 123 4567' })[0]).toBe(Phone)
    expect(fieldArt({ name: 'Amount Due', value: '120' })[0]).toBe(Banknote)
    expect(fieldArt({ name: 'Due', value: '15 March' })[0]).toBe(CalendarDays)
  })
  it('runs the server key only for allowed models', () => {
    process.env.ANTHROPIC_API_KEY = 'server-anthropic'
    delete process.env.SERVER_MODELS
    const c = { ...defaults, key: '', speechKey: '', shared: true }
    expect(llmKey(c)).toBe('server-anthropic')
    expect(modelRefused(c)).toBeUndefined()
    expect(llmKey({ ...c, model: 'claude-opus-5-5' })).toBe('')
    expect(modelRefused({ ...c, model: 'claude-opus-5-5' })).toContain('claude-haiku-5-5')
    // An own key may run any model.
    expect(llmKey({ ...c, model: 'claude-opus-5-5', key: 'own' })).toBe('own')
    expect(modelRefused({ ...c, model: 'claude-opus-5-5', key: 'own' })).toBeUndefined()
    process.env.SERVER_MODELS = 'claude-haiku-5-5, claude-sonnet-5-5'
    expect(llmKey({ ...c, model: 'claude-sonnet-5-5' })).toBe('server-anthropic')
  })
  it('reports an error that arrives inside the stream without an HTTP status', async () => {
    const body =
      'event: message_start\ndata: ' +
      JSON.stringify({
        type: 'message_start',
        message: {
          id: 'm',
          type: 'message',
          role: 'assistant',
          model: 'claude-haiku-5-5',
          content: [],
          stop_reason: null,
          stop_sequence: null,
          usage: { input_tokens: 1, output_tokens: 0 },
        },
      }) +
      '\n\nevent: error\ndata: ' +
      JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }) +
      '\n\n'
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(body, { headers: { 'content-type': 'text/event-stream' } })),
    )
    await expect(infer({ ...defaults, key: 'k3', speechKey: '' }, empty(), 'x')).rejects.toThrow(/busy/)
  })
})
