import { afterEach, describe, expect, it, vi } from 'vitest'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { tidyApp, designContext, appOutput, noScreens } from '../server/designer'
import { openPage, completed, modelOutput, infer } from '../server/provider'
import { mergeApp, appPatchSchema, appSchema } from '../shared-code/app'
import { empty, merge, defaults, sample, graphSchema, type Graph } from '../shared-code/model'

const keys = ['roles', 'crud', 'pages'] as const
/** A page of the designer's answer, with every required key. */
const page = (fields: Record<string, unknown>) => ({
  ref: '',
  name: '',
  type: '',
  roles: [],
  dropRoles: [],
  menu: 'keep',
  detail: '',
  order: [],
  drop: [],
  blocks: [],
  ...fields,
})
const answer = (pages: unknown[], rest: Record<string, unknown> = {}) => ({
  roles: [],
  pages,
  remove: [],
  answers: [],
  questions: [],
  ...rest,
})

describe('Designer answers', () => {
  it('lower-cases enums and turns chart types into chart blocks with a variant', () => {
    const { app } = tidyApp(
      answer(
        [
          page({
            name: 'Sales',
            type: 'Dashboard',
            roles: ['Admin'],
            menu: 'Show',
            blocks: [
              {
                ref: '',
                type: 'Bar Chart',
                title: 'Revenue',
                size: 'Half',
                items: [
                  { name: 'Revenue', type: 'Currency', flags: ['Required', 'NoSort', 'bogus', 'required'] },
                ],
              },
              { ref: '', type: 'stacked bar chart', title: 'Mix' },
              { ref: '', type: 'donut chart', title: 'Share' },
              { ref: '', type: 'chart', title: 'Plain' },
              {
                ref: '',
                type: 'Table',
                title: 'Orders',
                actions: [
                  { name: 'Export', place: 'Toolbar', to: '' },
                  { name: 'View', place: 'nowhere', to: 'Order Details', detail: '' },
                ],
              },
              { ref: '', type: 'sparkline', title: 'Unknown types are left out' },
            ],
          }),
        ],
        { roles: [{ ref: '', name: ' Admin ', detail: '', home: '' }] },
      ),
    )
    expect(app.roles).toEqual([{ name: 'Admin' }])
    const [sales] = app.pages
    expect(sales).toMatchObject({ name: 'Sales', type: 'dashboard', roles: ['Admin'], menu: 'show' })
    expect(sales.blocks.map((b) => [b.type, b.variant, b.title])).toEqual([
      ['chart', 'bar', 'Revenue'],
      ['chart', 'stacked', 'Mix'],
      ['chart', 'donut', 'Share'],
      ['chart', 'bar', 'Plain'],
      ['table', undefined, 'Orders'],
    ])
    expect(sales.blocks[0].size).toBe('half')
    expect(sales.blocks[0].items).toEqual([
      { name: 'Revenue', type: 'currency', flags: ['required', 'nosort'] },
    ])
    expect(sales.blocks[4].actions).toEqual([
      { name: 'Export', place: 'toolbar' },
      { name: 'View', place: 'toolbar', to: 'Order Details' },
    ])
  })

  it('reads "" and "keep" as unchanged', () => {
    const { app } = tidyApp(
      answer(
        [
          page({
            name: 'Orders',
            type: 'list',
            blocks: [
              {
                ref: '',
                type: 'table',
                title: 'Orders',
                detail: '',
                items: [{ name: 'Total', type: 'currency', value: '', rule: '', flags: [] }],
                settings: [],
                actions: [{ name: 'Go', place: 'row', to: '', detail: '' }],
                drop: [],
              },
            ],
          }),
        ],
        { roles: [{ ref: '', name: 'Clerk', detail: '', home: '' }] },
      ),
    )
    expect(app.roles).toEqual([{ name: 'Clerk' }])
    const [orders] = app.pages
    for (const key of ['ref', 'menu', 'detail'] as const) expect(orders[key]).toBeUndefined()
    expect(orders.blocks).toEqual([
      {
        type: 'table',
        title: 'Orders',
        items: [{ name: 'Total', type: 'currency' }],
        settings: [],
        actions: [{ name: 'Go', place: 'row' }],
        renames: [],
        drop: [],
      },
    ])
    // Merged, they leave the design as it was.
    const before = mergeApp(
      undefined,
      appPatchSchema.parse({
        roles: [{ name: 'Clerk', detail: 'Takes orders', home: 'Orders' }],
        pages: [{ name: 'Orders', type: 'list', menu: 'hide', detail: 'All orders' }],
      }),
      's1',
      () => {},
    )
    const after = mergeApp(before, app, 's2', () => {})
    expect(after.pages[0]).toMatchObject({ menu: false, detail: 'All orders' })
    expect(after.roles[0]).toMatchObject({ detail: 'Takes orders', home: before.pages[0].id })
  })

  it('turns pages of type crud into manage requests', () => {
    const { app } = tidyApp(
      answer([
        page({
          name: 'Patient',
          type: 'CRUD',
          roles: ['Receptionist'],
          detail: 'node7',
          blocks: [
            {
              ref: '',
              type: 'table',
              title: 'Patients',
              items: [
                { name: 'Name', type: 'text', flags: ['required'] },
                { name: 'Phone', type: 'phone' },
              ],
            },
          ],
        }),
        page({ name: 'Doctor', type: 'crud' }),
      ]),
    )
    expect(app.pages).toEqual([])
    expect(app.crud).toEqual([
      {
        entity: 'Patient',
        card: 'node7',
        roles: ['Receptionist'],
        fields: [
          { name: 'Name', type: 'text', flags: ['required'] },
          { name: 'Phone', type: 'phone' },
        ],
      },
      { entity: 'Doctor', roles: [], fields: [] },
    ])
    expect(noScreens(app)).toBe(false)
    const made = mergeApp(undefined, app, 's', () => {})
    expect(made.pages.map((p) => p.name)).toEqual([
      'Patients',
      'Patient details',
      'Patient form',
      'Doctors',
      'Doctor details',
      'Doctor form',
    ])
  })

  it('keeps only additions while the person is still speaking', () => {
    const raw = answer(
      [
        page({
          name: 'Orders',
          type: 'list',
          dropRoles: ['Admin'],
          drop: ['b_old'],
          order: ['b_two'],
          blocks: [
            {
              ref: '',
              type: 'table',
              title: 'Orders',
              drop: ['Old Column'],
              items: [{ name: 'New', type: 'text' }],
            },
          ],
        }),
      ],
      { remove: ['p_old'], answers: [{ id: 'q1', answer: 'Yes' }], questions: ['Which columns?'] },
    )
    const full = tidyApp(raw)
    expect(full.app.remove).toEqual(['p_old'])
    expect(full.answers).toEqual([{ id: 'q1', answer: 'Yes' }])
    expect(full.questions).toEqual(['Which columns?'])
    expect(full.app.pages[0]).toMatchObject({ dropRoles: ['Admin'], drop: ['b_old'], order: ['b_two'] })
    expect(full.app.pages[0].blocks[0].drop).toEqual(['Old Column'])
    const partial = tidyApp(raw, true)
    expect(partial.app.remove).toEqual([])
    expect(partial.answers).toEqual([])
    expect(partial.questions).toEqual([])
    expect(partial.app.pages[0]).toMatchObject({ dropRoles: [], drop: [], order: ['b_two'] })
    expect(partial.app.pages[0].blocks[0]).toMatchObject({ drop: [], items: [{ name: 'New', type: 'text' }] })
  })

  it('keeps buttons and columns the same answer restates, places "after", and keeps axes and filters apart', () => {
    const r = tidyApp({
      roles: [],
      pages: [
        page({
          ref: 'p_1',
          name: 'Orders',
          type: 'list',
          blocks: [
            {
              ref: 'b_1',
              type: 'table',
              title: 'Orders',
              drop: ['Submit', 'Items'],
              items: [
                { name: 'Shipping', type: 'text', after: 'Customer' },
                { name: 'Code', type: 'text', after: 'first' },
                { name: 'Status', type: 'status', flags: ['filter'] },
              ],
              settings: [{ name: 'Filters', value: 'Status, Date range' }],
              actions: [{ name: 'Submit', place: 'footer', to: 'My Requests' }],
            },
            {
              ref: '',
              type: 'donut chart',
              title: 'Sales',
              items: [
                { name: 'Sales', type: 'currency', flags: ['dimension'] },
                { name: 'Category', type: 'text', flags: ['dimension'] },
              ],
            },
          ],
        }),
      ],
      remove: [],
      answers: [],
      questions: [],
    })
    const [table, chart] = r.app!.pages[0].blocks
    // A drop of a name the block gives again is a slip: the button stays.
    expect(table.drop).toEqual(['Items'])
    expect(table.actions).toEqual([{ name: 'Submit', place: 'footer', to: 'My Requests' }])
    expect(table.items.map((i) => i.after)).toEqual(['Customer', '', undefined])
    // A column flagged as a filter is not repeated in the Filters setting.
    expect(table.settings).toEqual([{ name: 'Filters', value: 'Date range' }])
    // Only a text field is the axis of a chart; the measure loses the dimension flag.
    expect(chart.variant).toBe('donut')
    expect(chart.items.map((i) => [i.name, i.flags ?? []])).toEqual([
      ['Sales', []],
      ['Category', ['dimension']],
    ])
  })
  it("reads the renames and moves listed in a block's changes", () => {
    const r = tidyApp(
      answer([
        page({
          ref: 'p_1',
          name: 'Customers',
          type: 'list',
          blocks: [
            {
              ref: 'b_1',
              type: 'table',
              title: 'Customers',
              items: [{ name: 'Country', type: 'text' }],
              changes: [
                'Phone => Mobile',
                'Call -> Dial',
                'Same => same',
                'Broken',
                'move Country after Name',
                'move City first',
              ],
            },
          ],
        }),
      ]),
    )
    const [b] = r.app!.pages[0].blocks
    expect(b.renames).toEqual([
      { from: 'Phone', to: 'Mobile' },
      { from: 'Call', to: 'Dial' },
    ])
    expect(b.items).toEqual([
      { name: 'Country', type: 'text', after: 'Name' },
      { name: 'City', after: '' },
    ])
  })
  it('turns a kanban grouped by a listed status into one lane per option', () => {
    const lanes = (items: unknown[]) =>
      tidyApp(
        answer([
          page({
            name: 'Board',
            type: 'board',
            blocks: [{ ref: '', type: 'kanban', title: 'Shipments', items }],
          }),
        ]),
      ).app!.pages[0].blocks[0].items.map((i) => i.name)
    expect(
      lanes([{ name: 'Status', type: 'status', value: 'Pending, Picked up, In transit and Failed' }]),
    ).toEqual(['Pending', 'Picked up', 'In transit', 'Failed'])
    expect(
      lanes([
        { name: 'Pending', type: 'status' },
        { name: 'Done', type: 'status' },
      ]),
    ).toEqual(['Pending', 'Done'])
    expect(lanes([{ name: 'Priority', type: 'select', value: 'High' }])).toEqual(['Priority'])
  })
  it('keeps block sizes only when the person talks about width', () => {
    const raw = answer([
      page({
        name: 'Warehouse',
        type: 'list',
        blocks: [
          { ref: '', type: 'table', title: 'Stock', size: 'half', items: [{ name: 'SKU', type: 'text' }] },
          {
            ref: '',
            type: 'table',
            title: 'Shipments',
            size: 'half',
            items: [{ name: 'Supplier', type: 'text' }],
          },
        ],
      }),
    ])
    const sizes = (said?: string) => tidyApp(raw, false, said).app!.pages[0].blocks.map((b) => b.size)
    expect(sizes('Warehouse page with two tables: stock and shipments.')).toEqual([undefined, undefined])
    expect(sizes('Put the stock and shipments tables side by side.')).toEqual(['half', 'half'])
    expect(sizes('ضع الجدولين بجانب بعض')).toEqual(['half', 'half'])
    expect(sizes()).toEqual(['half', 'half'])
  })
  it('keeps untitled blocks, which the schema requires to have a title', () => {
    const r = tidyApp(
      answer([
        page({
          ref: 'p_1',
          name: 'Orders',
          type: 'list',
          blocks: [
            { ref: '', type: 'filters', title: '', items: [{ name: 'Status', type: 'status' }] },
            { ref: 'b_x', type: 'table', items: [{ name: 'Total', type: 'currency' }] },
          ],
        }),
      ]),
    )
    expect(r.app!.pages[0].blocks.map((b) => [b.type, b.title])).toEqual([
      ['filters', ''],
      ['table', ''],
    ])
  })
  it('survives malformed answers', () => {
    expect(noScreens(tidyApp(undefined).app)).toBe(true)
    expect(noScreens(tidyApp({ pages: 'none', roles: 3 }).app)).toBe(true)
    const { app, answers, questions } = tidyApp({
      pages: [
        { name: '', type: 'list' },
        { name: 'Unknown', type: 'nonsense' },
        { name: 'Long', type: 'list', detail: 'd'.repeat(5000), blocks: 'none', roles: 'Admin' },
      ],
      answers: [
        { id: 'bad id!', answer: 'x' },
        { id: 'q_1', answer: ' ' },
        { id: 'q_2', answer: 'ok' },
      ],
      questions: ['', 7, 'Which role?'],
    })
    expect(app.pages.map((p) => p.name)).toEqual(['Long'])
    expect(app.pages[0].detail).toHaveLength(2000)
    expect(app.pages[0].roles).toEqual([])
    expect(answers).toEqual([{ id: 'q_2', answer: 'ok' }])
    expect(questions).toEqual(['7', 'Which role?'])
  })
})

describe('Design context', () => {
  it('describes roles, pages, blocks and the selection', () => {
    const g = sample(8)
    const app = g.app!
    app.pages[1] = { ...app.pages[1], aliases: ['Delivery'], locked: true }
    app.pages.push({
      ...app.pages[1],
      id: 'p_stub',
      name: 'Help',
      aliases: undefined,
      locked: undefined,
      stub: true,
      blocks: [],
    })
    const table = app.pages[0].blocks[4]
    const ctx = designContext(g, ['recent statement'], table.id)
    expect(ctx.roles).toEqual([
      {
        id: 'r_demo0',
        name: 'Branch Manager',
        detail: 'Confirms deliveries and watches stock',
        home: 'Dashboard',
      },
      { id: 'r_demo1', name: 'Kitchen Staff', detail: 'Maintains the product list', home: 'Products' },
    ])
    const [dashboard, details] = ctx.pages as any[]
    expect(dashboard).toMatchObject({
      id: 'p_demo0',
      name: 'Dashboard',
      type: 'dashboard',
      roles: ['Branch Manager'],
      menu: true,
    })
    expect(dashboard.blocks.map((b: any) => b.type)).toEqual(['kpi', 'kpi', 'kpi', 'bar chart', 'table'])
    expect(dashboard.blocks[3]).toMatchObject({
      title: 'Sweets Delivered per Branch',
      size: 'full',
      items: ['Sweets: number = kg', 'Branch: text [dimension]'],
      settings: ['Date range = This week'],
    })
    expect(dashboard.blocks[4].items[3]).toBe('Status: status = On the way, Delivered, Confirmed')
    expect(dashboard.blocks[4].actions).toEqual(['Open delivery (open) -> Delivery Details'])
    expect(details).toMatchObject({ formerNames: ['Delivery'], locked: true })
    expect(details.blocks[0].actions).toEqual([
      'Confirm receipt (toolbar) -> Dashboard · Updates the inventory',
    ])
    expect(ctx.pages.at(-1)).toMatchObject({ name: 'Help', placeholder: true })
    expect(ctx.selected).toEqual({
      id: table.id,
      type: 'block',
      title: "Today's Deliveries",
      page: 'Dashboard',
      pageId: 'p_demo0',
    })
    expect(designContext(g, [], 'p_demo1').selected).toEqual({
      id: 'p_demo1',
      type: 'page',
      name: 'Delivery Details',
    })
    expect(designContext(g, [], g.nodes[0].id).selected).toEqual({
      id: g.nodes[0].id,
      type: 'card',
      name: 'Downtown',
    })
    expect(designContext(g, []).selected).toBeNull()
    expect(ctx.recent).toEqual(['recent statement'])
    expect(ctx.cards).toHaveLength(g.nodes.length)
    expect(designContext(empty(), []).pages).toEqual([])
  })

  it('stays compact for a 200-page design', () => {
    // 67 "manage" statements give 201 pages with their tables, details, forms and buttons.
    let g: Graph = empty()
    for (let k = 0; k < 67; k++)
      g = merge(
        g,
        {
          nodes: [],
          edges: [],
          questions: [],
          app: appPatchSchema.parse({
            crud: [
              {
                entity: 'Record ' + k,
                plural: 'Records ' + k,
                roles: ['Admin'],
                fields: ['Name', 'Status', 'Owner', 'Created', 'Amount', 'Notes'].map((name) => ({
                  name,
                  flags: ['filter'],
                })),
              },
            ],
          }),
        },
        { id: 's' + k, text: 'Manage records', time: k, mode: 'typed' },
      )
    const app = g.app!
    expect(app.pages).toHaveLength(201)
    graphSchema.parse(g)
    const focus = app.pages[4].blocks[0].id
    const ctx = designContext(g, [], focus)
    const size = JSON.stringify(ctx.pages).length
    expect(size).toBeLessThanOrEqual(30000)
    expect(size).toBeLessThan(JSON.stringify(app.pages).length / 5)
    // The page in focus and those changed by the last statements stay in full; the others keep their outline.
    const pages = ctx.pages as any[]
    expect(pages[4].blocks[0]).toMatchObject({
      id: focus,
      items: expect.any(Array),
      actions: expect.any(Array),
    })
    expect(pages[200].blocks[0]).toHaveProperty('actions')
    expect(pages[0]).toEqual({
      id: app.pages[0].id,
      name: 'Records 0',
      type: 'list',
      roles: ['Admin'],
      blocks: [app.pages[0].blocks[0].id + ' table: Records 0'],
    })
  })
})

describe('Streamed design answers', () => {
  const streamed = JSON.stringify(
    answer(
      [
        page({
          name: 'Orders',
          type: 'list',
          detail: 'All orders {open} [closed]',
          blocks: [
            { ref: '', type: 'table', title: 'Orders "live"', items: [{ name: 'Total', type: 'currency' }] },
            { ref: '', type: 'kpi', title: 'Open' },
          ],
        }),
        page({
          name: 'Order Details',
          type: 'detail',
          blocks: [{ ref: '', type: 'details', title: 'Order' }],
        }),
      ],
      { roles: [{ ref: '', name: 'Admin', detail: '', home: '' }] },
    ),
  )
  const upTo = (s: string, from = 0) => streamed.slice(0, streamed.indexOf(s, from))

  it('finds the page being written and the blocks finished so far', () => {
    expect(openPage(upTo('"blocks"'))).toBeUndefined()
    // The page appears as soon as its header is complete.
    expect(openPage(upTo('"blocks"') + '"blocks":[')).toMatchObject({
      name: 'Orders',
      detail: 'All orders {open} [closed]',
      blocks: [],
    })
    // Then it fills in block by block.
    const kpi = streamed.indexOf('{"ref":"","type":"kpi"')
    expect(openPage(streamed.slice(0, kpi))).toMatchObject({
      name: 'Orders',
      blocks: [{ title: 'Orders "live"' }],
    })
    expect(openPage(streamed.slice(0, kpi + 20))).toMatchObject({ blocks: [{ type: 'table' }] })
    // A finished page is complete and no longer open.
    const next = upTo('{"ref":"","name":"Order Details"')
    expect(openPage(next)).toBeUndefined()
    expect(completed(next, keys).pages).toMatchObject([{ name: 'Orders' }])
    expect(openPage(upTo('"title":"Order"}'))).toMatchObject({ name: 'Order Details', blocks: [] })
    expect(openPage(upTo(']}]', streamed.indexOf('"title":"Order"}')))).toMatchObject({
      name: 'Order Details',
      blocks: [{ title: 'Order' }],
    })
    expect(openPage(streamed)).toBeUndefined()
    const done = completed(streamed, keys)
    expect(done.roles).toMatchObject([{ name: 'Admin' }])
    expect(done.crud).toEqual([])
    expect(done.pages.map((p: any) => p.name)).toEqual(['Orders', 'Order Details'])
  })

  it('turns every prefix into a valid draft', () => {
    let pages = 0
    for (let i = 0; i <= streamed.length; i++) {
      const prefix = streamed.slice(0, i)
      const done = completed(prefix, keys)
      const open = openPage(prefix)
      const { app } = tidyApp({ ...done, pages: open ? [...done.pages, open] : done.pages }, true)
      const draft = mergeApp(undefined, app, 'partial', () => {})
      appSchema.parse(draft)
      pages = Math.max(pages, draft.pages.length)
    }
    expect(pages).toBe(2)
  })
})

/** Optional properties and union-typed parameters of a JSON schema, counting every use of a shared definition. */
function limits(schema: any) {
  let optional = 0,
    unions = 0
  const defs = schema.$defs ?? {}
  const walk = (s: any, seen: string[]) => {
    if (!s || typeof s !== 'object') return
    if (typeof s.$ref === 'string') {
      const name = s.$ref.split('/').pop()
      if (!seen.includes(name)) walk(defs[name], [...seen, name])
    }
    if (s.anyOf || s.oneOf || Array.isArray(s.type)) unions++
    if (s.properties) {
      const required = new Set(s.required ?? [])
      optional += Object.keys(s.properties).filter((k) => !required.has(k)).length
      for (const p of Object.values(s.properties)) walk(p, seen)
    }
    for (const key of ['items', 'additionalProperties']) walk(s[key], seen)
    for (const key of ['anyOf', 'oneOf', 'allOf']) for (const x of s[key] ?? []) walk(x, seen)
  }
  walk({ ...schema, $defs: undefined }, [])
  return { optional, unions }
}

/** A minimal Anthropic Messages SSE stream that returns `text` as one text block. */
function sse(text: string) {
  const events: [string, unknown][] = [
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
    ['content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } }],
    ['content_block_stop', { type: 'content_block_stop', index: 0 }],
    [
      'message_delta',
      {
        type: 'message_delta',
        delta: { stop_reason: 'end_turn', stop_sequence: null },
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

describe('Structured outputs', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('keeps the designer and the diagram schemas within the structured-output limits', () => {
    for (const schema of [appOutput, modelOutput]) {
      const { optional, unions } = limits(zodOutputFormat(schema).schema)
      expect(optional).toBeGreaterThan(0)
      expect(optional).toBeLessThanOrEqual(24)
      expect(unions).toBeLessThanOrEqual(16)
    }
    // The counter sees unions and optional keys where they exist.
    expect(
      limits({
        type: 'object',
        properties: { a: { anyOf: [{ type: 'string' }, { type: 'null' }] }, b: { type: ['string', 'null'] } },
      }),
    ).toEqual({
      optional: 2,
      unions: 2,
    })
  })

  it('asks the diagram interpreter and the screen designer in two separate requests', async () => {
    const bodies: any[] = []
    const designed = answer([
      page({
        name: 'Orders',
        type: 'list',
        blocks: [
          {
            ref: '',
            type: 'table',
            title: 'Orders',
            drop: [],
            changes: [],
            items: [{ name: 'Total', type: 'currency' }],
          },
        ],
      }),
    ])
    const designs = (body: any) => 'pages' in body.output_config.format.schema.properties
    const fake = vi.fn(async (_: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body))
      bodies.push(body)
      const design = designs(body)
      return sse(
        JSON.stringify(
          design
            ? designed
            : {
                nodes: [{ name: 'Shop', kind: 'branch' }],
                edges: [],
                remove: [],
                answers: [],
                questions: [],
              },
        ),
      )
    })
    vi.stubGlobal('fetch', fake)
    const patch = await infer(
      { ...defaults, key: 'test', speechKey: 'test' },
      empty(),
      'One shop with an orders page',
    )
    expect(fake).toHaveBeenCalledTimes(2)
    const ops = bodies.find((b) => !designs(b)),
      design = bodies.find(designs)
    expect(Object.keys(ops.output_config.format.schema.properties)).toEqual([
      'nodes',
      'edges',
      'remove',
      'answers',
      'questions',
    ])
    expect(Object.keys(design.output_config.format.schema.properties)).toEqual([
      'roles',
      'pages',
      'remove',
      'answers',
      'questions',
    ])
    expect(ops.system[0].text).toContain('live diagram interpreter')
    expect(design.system[0].text).toContain('live screen designer')
    expect(design.messages[0].content[0].text).toMatch(/^Current design:/)
    expect(patch.nodes).toMatchObject([{ name: 'Shop', kind: 'branch' }])
    expect(patch.app?.pages).toMatchObject([{ name: 'Orders', type: 'list' }])
    const g = graphSchema.parse(merge(empty(), patch, { id: 's', text: 'x', time: 1, mode: 'typed' }))
    expect(g.nodes).toHaveLength(1)
    expect(g.app!.pages[0].blocks[0].items).toEqual([{ name: 'Total', type: 'currency' }])
  })
})
