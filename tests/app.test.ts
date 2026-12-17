import { describe, expect, it } from 'vitest'
import type { z } from 'zod'
import {
  appPatchSchema,
  appSchema,
  appIds,
  mergeApp,
  pageLayout,
  pageSize,
  blockHeight,
  spanOf,
  toolbar,
  has,
  PAGE,
  routesOf,
  access,
  locate,
  appBounds,
  dropPage,
  dropBlock,
  dropRole,
  editPage,
  addPage,
  newBlock,
  steadyIds,
  guessType,
  inMenu,
  emptyApp,
  exampleScreens,
  blockTypes,
  sizes,
  places,
  type App,
  type Block,
  type Page,
  type Size,
} from '../shared-code/app'
import {
  merge,
  empty,
  sample,
  exampleLines,
  firstScreenStep,
  graphSchema,
  type Graph,
  type Patch,
} from '../shared-code/model'
import { local } from '../shared-code/local'

type Change = z.input<typeof appPatchSchema>
type PageChange = NonNullable<Change['pages']>[number]
type BlockChange = NonNullable<PageChange['blocks']>[number]
type ItemChange = NonNullable<BlockChange['items']>[number]
type ActionChange = NonNullable<BlockChange['actions']>[number]
type Cards = Parameters<typeof mergeApp>[4]
/** Applies a change set directly and collects the questions it raises. */
function apply(app: App | undefined, change: Change, source = 'once', nodes?: Cards) {
  const questions: string[] = []
  const next = mergeApp(app, appPatchSchema.parse(change), source, (q) => questions.push(q), nodes)
  // Every merged design must still pass the schema the server validates on save.
  appSchema.parse(next)
  return { app: next, questions }
}
let said = 0
/** Applies a change set the way the app does: as the screens part of a statement's patch. */
function state(g: Graph, change: Change, extra: Partial<Patch> = {}, id = 'said' + ++said) {
  const patch: Patch = { nodes: [], edges: [], questions: [], ...extra, app: appPatchSchema.parse(change) }
  return graphSchema.parse(merge(g, patch, { id, text: 'statement', time: 1, mode: 'typed' }))
}
const byName = (app: App, name: string) => {
  const page = app.pages.find((p) => p.name === name)
  if (!page) throw Error('No page ' + name)
  return page
}
const actionsOf = (page: Page) => page.blocks.flatMap((b) => b.actions)
const blankPage = (blocks: Block[], type: Page['type'] = 'dashboard'): Page => ({
  id: 'p_page',
  name: 'Page',
  type,
  roles: [],
  menu: true,
  detail: '',
  blocks,
  x: 0,
  y: 0,
  sources: [],
})
const blankBlock = (type: Block['type'], id: string, extra: Partial<Block> = {}): Block => ({
  id,
  type,
  title: id,
  items: [],
  settings: [],
  actions: [],
  ...extra,
})

describe('Screens: pages and roles', () => {
  it('creates roles and pages with blocks from a statement', () => {
    const g = state(
      empty(),
      {
        roles: [{ name: 'Receptionist', detail: 'Books visits', home: 'Front Desk' }],
        pages: [
          {
            name: 'Front Desk',
            type: 'dashboard',
            roles: ['Receptionist'],
            detail: 'Today at a glance',
            blocks: [
              { type: 'kpi', title: 'Visits Today', detail: 'Visits booked for today' },
              {
                type: 'chart',
                variant: 'line',
                title: 'Visits per Day',
                items: [
                  { name: 'Visits', type: 'number' },
                  { name: 'Day', type: 'date', flags: ['dimension'] },
                ],
                settings: [{ name: 'Date range', value: 'Last 30 days' }],
              },
              { type: 'chart', title: 'Visits per Doctor' },
              {
                type: 'table',
                title: 'Appointments',
                items: [
                  { name: 'Patient', flags: ['search'] },
                  { name: 'Time', type: 'time', flags: ['sort'] },
                  { name: 'Status', type: 'status', value: 'Booked, Arrived, Cancelled', flags: ['filter'] },
                ],
                settings: [{ name: 'Pagination', value: '20 per page' }],
              },
            ],
          },
        ],
      },
      {},
      'first',
    )
    const app = g.app!
    expect(app.roles).toMatchObject([{ name: 'Receptionist', detail: 'Books visits', sources: ['first'] }])
    const page = app.pages[0]
    expect(page).toMatchObject({
      name: 'Front Desk',
      type: 'dashboard',
      roles: [app.roles[0].id],
      menu: true,
      detail: 'Today at a glance',
      sources: ['first'],
      x: 0,
      y: 0,
    })
    expect(app.roles[0].home).toBe(page.id)
    expect(page.blocks.map((b) => [b.type, b.variant, b.title])).toEqual([
      ['kpi', undefined, 'Visits Today'],
      ['chart', 'line', 'Visits per Day'],
      // A chart without a stated type is a bar chart.
      ['chart', 'bar', 'Visits per Doctor'],
      ['table', undefined, 'Appointments'],
    ])
    expect(page.blocks[0].detail).toBe('Visits booked for today')
    expect(page.blocks[3].items).toEqual([
      { name: 'Patient', type: 'text', flags: ['search'] },
      { name: 'Time', type: 'time', flags: ['sort'] },
      { name: 'Status', type: 'status', value: 'Booked, Arrived, Cancelled', flags: ['filter'] },
    ])
    expect(has(page.blocks[3], 'pagination')?.value).toBe('20 per page')
    expect(g.questions).toEqual([])
    // The same statement id is applied once.
    expect(merge(g, { nodes: [], edges: [], questions: [], app: appPatchSchema.parse({}) }, g.log[0])).toBe(g)
  })

  it('gives every role, page and block a unique prefixed id and records the statements that touched them', () => {
    let { app } = apply(
      undefined,
      {
        roles: [{ name: 'Admin' }, { name: 'Clerk' }],
        crud: [{ entity: 'Order', roles: ['Clerk'], fields: [{ name: 'Total', type: 'currency' }] }],
        pages: [
          {
            name: 'Home',
            type: 'dashboard',
            roles: ['Manager'],
            blocks: [
              { type: 'kpi', title: 'Sales' },
              { type: 'kpi', title: 'Orders' },
              {
                type: 'actions',
                title: '',
                actions: [{ name: 'Help', place: 'toolbar', to: 'Help Center' }],
              },
            ],
          },
        ],
      },
      's1',
    )
    const ids = [...appIds(app)]
    expect(ids).toHaveLength(app.roles.length + app.pages.length + app.pages.flatMap((p) => p.blocks).length)
    const short = '[a-km-np-z2-9]{6}'
    for (const r of app.roles) expect(r.id).toMatch(new RegExp('^r_' + short + '$'))
    for (const p of app.pages) {
      expect(p.id).toMatch(new RegExp('^p_' + short + '$'))
      for (const b of p.blocks) expect(b.id).toMatch(new RegExp('^b_' + short + '$'))
      expect(p.sources).toEqual(['s1'])
    }
    expect(app.roles.map((r) => [r.name, r.sources])).toEqual([
      ['Admin', ['s1']],
      ['Clerk', ['s1']],
      ['Manager', ['s1']],
    ])
    // Later statements add their id to what they change, and only to that.
    app = apply(
      app,
      { roles: [{ name: 'Admin', detail: 'Runs the shop' }], pages: [{ name: 'Home', type: 'dashboard' }] },
      's2',
    ).app
    expect(byName(app, 'Home').sources).toEqual(['s1', 's2'])
    expect(byName(app, 'Orders').sources).toEqual(['s1'])
    expect(app.roles.map((r) => r.sources)).toEqual([['s1', 's2'], ['s1'], ['s1']])
  })

  it('updates a page by name or by ref, and only a ref renames it or changes its type', () => {
    let { app } = apply(
      undefined,
      { pages: [{ name: 'Orders', type: 'list', blocks: [{ type: 'table', title: 'Orders' }] }] },
      's1',
    )
    const id = app.pages[0].id
    // By name, in any case: the same page, with its type unchanged.
    app = apply(
      app,
      {
        pages: [
          {
            name: 'orders',
            type: 'report',
            detail: 'Every order',
            blocks: [{ type: 'kpi', title: 'Open Orders' }],
          },
        ],
      },
      's2',
    ).app
    expect(app.pages).toHaveLength(1)
    expect(app.pages[0]).toMatchObject({
      id,
      name: 'Orders',
      type: 'list',
      detail: 'Every order',
      sources: ['s1', 's2'],
    })
    expect(app.pages[0].blocks.map((b) => b.title)).toEqual(['Orders', 'Open Orders'])
    // By ref: renamed and retyped, and the former name is remembered.
    app = apply(app, { pages: [{ ref: id, name: 'Purchases', type: 'report' }] }, 's3').app
    expect(app.pages[0]).toMatchObject({ id, name: 'Purchases', type: 'report', aliases: ['Orders'] })
    // The former name still finds the page, without renaming it back.
    app = apply(app, { pages: [{ name: 'Orders', type: 'list', detail: 'All purchases' }] }, 's4').app
    expect(app.pages).toHaveLength(1)
    expect(app.pages[0]).toMatchObject({
      id,
      name: 'Purchases',
      type: 'report',
      detail: 'All purchases',
      aliases: ['Orders'],
    })
    // Renaming it back by ref swaps name and alias.
    app = apply(app, { pages: [{ ref: id, name: 'Orders', type: 'report' }] }, 's5').app
    expect(app.pages[0]).toMatchObject({ name: 'Orders', aliases: ['Purchases'] })
    // A page called like an existing one only loosely is a different page.
    app = apply(app, { pages: [{ name: 'Order', type: 'detail' }] }).app
    expect(app.pages.map((p) => p.name)).toEqual(['Orders', 'Order'])
  })

  it('renames roles by ref and finds them by former or close names', () => {
    let { app } = apply(undefined, { roles: [{ name: 'Doctor', detail: 'Sees patients' }] })
    const id = app.roles[0].id
    app = apply(app, { roles: [{ ref: id, name: 'Physician' }] }).app
    expect(app.roles[0]).toMatchObject({
      id,
      name: 'Physician',
      aliases: ['Doctor'],
      detail: 'Sees patients',
    })
    app = apply(app, {
      roles: [{ name: 'Doctor', detail: 'Treats patients' }],
      pages: [{ name: 'Visits', type: 'list', roles: ['doctor', 'Physicians'] }],
    }).app
    expect(app.roles).toHaveLength(1)
    expect(app.roles[0]).toMatchObject({ name: 'Physician', aliases: ['Doctor'], detail: 'Treats patients' })
    expect(byName(app, 'Visits').roles).toEqual([id])
  })

  it('gives and takes page access by role; everyone opens the page to all', () => {
    let { app } = apply(undefined, {
      roles: [{ name: 'Admin' }, { name: 'Doctor' }],
      pages: [{ name: 'Reports', type: 'report', roles: ['Admin', 'admin', 'Nurse'] }],
    })
    const [admin, doctor, nurse] = app.roles
    // Naming a role that does not exist creates it.
    expect(nurse.name).toBe('Nurse')
    expect(byName(app, 'Reports').roles).toEqual([admin.id, nurse.id])
    app = apply(app, {
      pages: [{ name: 'Reports', type: 'report', roles: ['Doctors'], dropRoles: ['nurse', 'Unknown'] }],
    }).app
    expect(byName(app, 'Reports').roles).toEqual([admin.id, doctor.id])
    expect(app.roles).toHaveLength(3)
    expect(access(app, nurse.id).pages).toEqual([])
    app = apply(app, { pages: [{ name: 'Reports', type: 'report', roles: ['Everyone'] }] }).app
    expect(byName(app, 'Reports').roles).toEqual([])
    expect(access(app, nurse.id).pages.map((p) => p.name)).toEqual(['Reports'])
  })

  it('keeps, shows or hides a page in the sidebar', () => {
    let { app } = apply(undefined, {
      pages: [
        { name: 'Orders', type: 'list' },
        { name: 'Order Form', type: 'form' },
      ],
    })
    const menus = () => app.pages.map((p) => p.menu)
    expect(menus()).toEqual([true, false])
    app = apply(app, {
      pages: [
        { name: 'Orders', type: 'list', menu: 'hide' },
        { name: 'Order Form', type: 'form', menu: 'show' },
      ],
    }).app
    expect(menus()).toEqual([false, true])
    // Without a menu change, the sidebar stays as it is.
    app = apply(app, { pages: [{ name: 'Orders', type: 'list', detail: 'All orders' }] }).app
    expect(menus()).toEqual([false, true])
    expect(access(app, 'r_anyone').menu.map((p) => p.name)).toEqual(['Order Form'])
  })

  it('resolves role homes by id, name, loose name or a new placeholder', () => {
    let { app } = apply(undefined, {
      roles: [
        { name: 'Admin', home: 'the dashboard page' },
        { name: 'Clerk', home: 'Orders' },
        { name: 'Guest', home: 'Welcome' },
      ],
      pages: [
        { name: 'Dashboard', type: 'dashboard' },
        { name: 'Orders', type: 'list' },
      ],
    })
    const home = (name: string) =>
      app.pages.find((p) => p.id === app.roles.find((r) => r.name === name)?.home)
    expect(home('Admin')?.name).toBe('Dashboard')
    expect(home('Clerk')?.name).toBe('Orders')
    expect(home('Guest')).toMatchObject({ name: 'Welcome', stub: true })
    const orders = byName(app, 'Orders').id
    app = apply(app, { roles: [{ name: 'Admin', home: orders }] }).app
    expect(home('Admin')?.name).toBe('Orders')
    expect(app.pages).toHaveLength(3)
  })
})

describe('Screens: blocks', () => {
  it('updates a block by ref, or by the same title and type', () => {
    let { app } = apply(undefined, {
      pages: [
        {
          name: 'Sales',
          type: 'dashboard',
          blocks: [
            { type: 'chart', title: 'Revenue', items: [{ name: 'Revenue', type: 'currency' }] },
            { type: 'kpi', title: 'Revenue' },
            { type: 'text', title: '' },
          ],
        },
      ],
    })
    const [chart, kpi] = app.pages[0].blocks
    expect(chart.variant).toBe('bar')
    // The same title and type: the chart changes; the KPI with the same title does not.
    app = apply(app, {
      pages: [
        {
          name: 'Sales',
          type: 'dashboard',
          blocks: [{ type: 'chart', variant: 'line', title: 'Revenue', size: 'full', detail: 'Monthly' }],
        },
      ],
    }).app
    expect(app.pages[0].blocks).toHaveLength(3)
    expect(app.pages[0].blocks[0]).toMatchObject({
      id: chart.id,
      variant: 'line',
      size: 'full',
      detail: 'Monthly',
    })
    expect(app.pages[0].blocks[1]).toEqual(kpi)
    // The same title with another type is a new block, and so is every untitled block.
    app = apply(app, {
      pages: [
        {
          name: 'Sales',
          type: 'dashboard',
          blocks: [
            { type: 'table', title: 'Revenue' },
            { type: 'text', title: '' },
          ],
        },
      ],
    }).app
    expect(app.pages[0].blocks.map((b) => b.type)).toEqual(['chart', 'kpi', 'text', 'table', 'text'])
    // A ref may change the type, and the chart variant goes with it.
    app = apply(app, {
      pages: [
        {
          name: 'Sales',
          type: 'dashboard',
          blocks: [{ ref: chart.id, type: 'table', title: 'Revenue by Month' }],
        },
      ],
    }).app
    const changed = app.pages[0].blocks[0]
    expect(changed).toMatchObject({ id: chart.id, type: 'table', title: 'Revenue by Month', size: 'full' })
    expect(changed).not.toHaveProperty('variant')
    expect(changed.items).toEqual([{ name: 'Revenue', type: 'currency' }])
  })

  it('adds, updates, renames and drops items', () => {
    const table = (items: ItemChange[], drop: string[] = []): Change => ({
      pages: [
        { name: 'Patients', type: 'list', blocks: [{ type: 'table', title: 'Patients', items, drop }] },
      ],
    })
    let { app } = apply(
      undefined,
      table([
        { name: 'Name', flags: ['required'] },
        { name: 'Birth Date', type: 'date', rule: 'Not in the future' },
        { name: 'Phone', type: 'phone', value: '+971 50 000 0000', flags: ['search'] },
        { name: 'Status', type: 'status', value: 'Active, Inactive' },
      ]),
    )
    const items = () => app.pages[0].blocks[0].items
    // A new item without a type is text.
    expect(items()[0]).toEqual({ name: 'Name', type: 'text', flags: ['required'] })
    // Missing values keep the old ones. "text" never overrides a type given on purpose; another type does.
    app = apply(
      app,
      table([
        { name: 'birth date', type: 'text' },
        { name: 'Phone', type: 'text', value: '' },
        { name: 'Status', type: 'select', value: 'Active, Inactive, Archived' },
        { name: 'Name', type: 'longtext' },
      ]),
    ).app
    expect(items()).toEqual([
      { name: 'Name', type: 'longtext', flags: ['required'] },
      { name: 'Birth Date', type: 'date', rule: 'Not in the future' },
      { name: 'Phone', type: 'phone', value: '+971 50 000 0000', flags: ['search'] },
      { name: 'Status', type: 'select', value: 'Active, Inactive, Archived' },
    ])
    // A rename names the current item in "from": it keeps its place and details.
    app = apply(app, table([{ name: 'Mobile', from: 'Phone', rule: '10 digits' }])).app
    expect(items()[2]).toEqual({
      name: 'Mobile',
      type: 'phone',
      value: '+971 50 000 0000',
      rule: '10 digits',
      flags: ['search'],
    })
    // A drop alone deletes; a new name alone is added at the end.
    app = apply(app, table([], ['status'])).app
    app = apply(app, table([{ name: 'Email', type: 'email', flags: ['unique'] }])).app
    expect(items().map((i) => i.name)).toEqual(['Name', 'Birth Date', 'Mobile', 'Email'])
  })

  it('never pairs a dropped item or button with an unrelated new one', () => {
    let { app } = apply(undefined, {
      pages: [
        {
          name: 'Contacts',
          type: 'list',
          blocks: [
            {
              type: 'table',
              title: 'Contacts',
              items: [
                { name: 'Name' },
                { name: 'Phone', type: 'phone', rule: '10 digits', flags: ['required'] },
                { name: 'City' },
              ],
              actions: [{ name: 'Edit', place: 'row', to: 'Contact form' }],
            },
          ],
        },
      ],
    })
    const block = () => app.pages[0].blocks[0]
    // "Add an Email column and rename Phone to Mobile."
    app = apply(app, {
      pages: [
        {
          name: 'Contacts',
          type: 'list',
          blocks: [
            {
              type: 'table',
              title: 'Contacts',
              items: [{ name: 'Email' }, { name: 'Mobile', from: 'Phone' }],
            },
          ],
        },
      ],
    }).app
    expect(block().items).toEqual([
      { name: 'Name', type: 'text' },
      { name: 'Mobile', type: 'phone', rule: '10 digits', flags: ['required'] },
      { name: 'City', type: 'text' },
      { name: 'Email', type: 'text' },
    ])
    // "Remove the Edit button and the City column; add an Archive button."
    app = apply(app, {
      pages: [
        {
          name: 'Contacts',
          type: 'list',
          blocks: [
            {
              type: 'table',
              title: 'Contacts',
              drop: ['Edit', 'City'],
              items: [{ name: 'Country' }],
              actions: [{ name: 'Archive', place: 'row', detail: 'Sets Status to Archived' }],
            },
          ],
        },
      ],
    }).app
    expect(block().actions).toEqual([{ name: 'Archive', place: 'row', detail: 'Sets Status to Archived' }])
    expect(block().items.map((i) => [i.name, i.rule])).toEqual([
      ['Name', undefined],
      ['Mobile', '10 digits'],
      ['Email', undefined],
      ['Country', undefined],
    ])
  })

  it('places new and moved items where the person says', () => {
    const table = (items: ItemChange[]): Change => ({
      pages: [{ name: 'Orders', type: 'list', blocks: [{ type: 'table', title: 'Orders', items }] }],
    })
    let { app } = apply(undefined, table(['Id', 'Customer', 'Total', 'Status'].map((name) => ({ name }))))
    const names = () => app.pages[0].blocks[0].items.map((i) => i.name)
    app = apply(app, table([{ name: 'Date', type: 'date', after: 'id' }])).app
    expect(names()).toEqual(['Id', 'Date', 'Customer', 'Total', 'Status'])
    app = apply(app, table([{ name: 'Status', after: '' }])).app
    expect(names()).toEqual(['Status', 'Id', 'Date', 'Customer', 'Total'])
    app = apply(app, table([{ name: 'Status', after: 'Total' }])).app
    expect(names()).toEqual(['Id', 'Date', 'Customer', 'Total', 'Status'])
    app = apply(app, table([{ name: 'Id', after: 'Customer' }])).app
    expect(names()).toEqual(['Date', 'Customer', 'Id', 'Total', 'Status'])
    // After an item that does not exist, or after itself, nothing moves; the position is not stored.
    app = apply(
      app,
      table([
        { name: 'Total', after: 'Discount' },
        { name: 'Date', after: 'Date' },
      ]),
    ).app
    expect(names()).toEqual(['Date', 'Customer', 'Id', 'Total', 'Status'])
    expect(app.pages[0].blocks[0].items[0]).toEqual({ name: 'Date', type: 'date' })
  })

  it('adds flags and undoes them with their opposite words', () => {
    const column = (flags: ItemChange['flags']): Change => ({
      pages: [
        {
          name: 'Orders',
          type: 'list',
          blocks: [{ type: 'table', title: 'Orders', items: [{ name: 'Total', type: 'currency', flags }] }],
        },
      ],
    })
    let { app } = apply(
      undefined,
      column(['sort', 'required', 'filter', 'search', 'readonly', 'hidden', 'unique', 'dimension']),
    )
    const item = () => app.pages[0].blocks[0].items[0]
    // Flags are stored once each, in a fixed order.
    expect(item().flags).toEqual([
      'required',
      'readonly',
      'unique',
      'filter',
      'sort',
      'search',
      'dimension',
      'hidden',
    ])
    app = apply(app, column(['optional', 'editable', 'nofilter', 'nosort', 'nosearch', 'visible'])).app
    expect(item().flags).toEqual(['unique', 'dimension'])
    // No flags in the change keeps them.
    app = apply(app, column([])).app
    expect(item().flags).toEqual(['unique', 'dimension'])
    // Undoing a flag that is not set changes nothing; with no flags left, the key goes.
    app = apply(app, column(['optional'])).app
    expect(item().flags).toEqual(['unique', 'dimension'])
    app = apply(app, {
      pages: [
        { name: 'Orders', type: 'list', blocks: [{ type: 'table', title: 'Orders', drop: ['Total'] }] },
      ],
    }).app
    app = apply(app, column(['visible', 'nosort'])).app
    expect(item()).toEqual({ name: 'Total', type: 'currency' })
  })

  it('reorders only the named blocks, in the places they held', () => {
    let { app } = apply(undefined, {
      pages: [
        {
          name: 'Home',
          type: 'dashboard',
          blocks: ['A', 'B', 'C', 'D', 'E'].map((title) => ({ type: 'kpi' as const, title })),
        },
      ],
    })
    const titles = () => app.pages[0].blocks.map((b) => b.title)
    const d = app.pages[0].blocks[3].id
    app = apply(app, { pages: [{ name: 'Home', type: 'dashboard', order: [d, 'b', 'unknown', 'B'] }] }).app
    expect(titles()).toEqual(['A', 'D', 'C', 'B', 'E'])
    app = apply(app, { pages: [{ name: 'Home', type: 'dashboard', order: ['E', 'D', 'C', 'B', 'A'] }] }).app
    expect(titles()).toEqual(['E', 'D', 'C', 'B', 'A'])
  })

  it('drops blocks by id or title', () => {
    let { app } = apply(undefined, {
      pages: [
        {
          name: 'Home',
          type: 'dashboard',
          blocks: ['A', 'B', 'C'].map((title) => ({ type: 'kpi' as const, title })),
        },
      ],
    })
    const a = app.pages[0].blocks[0].id
    app = apply(app, { pages: [{ name: 'Home', type: 'dashboard', drop: [a, 'c'] }] }).app
    expect(app.pages[0].blocks.map((b) => b.title)).toEqual(['B'])
  })

  it('adds, changes and drops settings; an empty value means on', () => {
    const table = (settings: { name: string; value: string }[], drop: string[] = []) => ({
      pages: [
        {
          name: 'Orders',
          type: 'list' as const,
          blocks: [{ type: 'table' as const, title: 'Orders', settings, drop }],
        },
      ],
    })
    let { app } = apply(
      undefined,
      table([
        { name: 'Search', value: '' },
        { name: 'Pagination', value: '20 per page' },
        { name: 'Sort', value: 'Date, newest first' },
      ]),
    )
    const block = () => app.pages[0].blocks[0]
    expect(has(block(), 'search')).toEqual({ name: 'Search', value: '' })
    expect(toolbar(block())).toBe(true)
    app = apply(app, table([{ name: 'pagination', value: '50 per page' }])).app
    expect(block().settings).toEqual([
      { name: 'Search', value: '' },
      { name: 'Pagination', value: '50 per page' },
      { name: 'Sort', value: 'Date, newest first' },
    ])
    app = apply(app, table([], ['Search', 'sort'])).app
    expect(block().settings).toEqual([{ name: 'Pagination', value: '50 per page' }])
    expect(has(block(), 'Search')).toBeUndefined()
    expect(toolbar(block())).toBe(false)
  })
})

describe('Screens: buttons and the pages they open', () => {
  it('finds targets by id, exact name or a loose name in singular or plural', () => {
    let { app } = apply(undefined, {
      pages: [
        { name: 'Orders', type: 'list' },
        { name: 'Order Details', type: 'detail' },
        { name: 'Categories', type: 'list' },
      ],
    })
    const [orders, details, categories] = app.pages
    const to = (name: string, target: string) => ({ name, place: 'toolbar' as const, to: target })
    app = apply(app, {
      pages: [
        {
          name: 'Home',
          type: 'dashboard',
          blocks: [
            {
              type: 'actions',
              title: 'Shortcuts',
              actions: [
                to('All orders', 'Orders'),
                to('Orders page', 'the orders page'),
                to('One order', 'order'),
                to('Details', 'order details screen'),
                to('Category', 'Category'),
                to('By id', orders.id),
              ],
            },
          ],
        },
      ],
    }).app
    expect(actionsOf(byName(app, 'Home')).map((a) => a.to)).toEqual([
      orders.id,
      orders.id,
      orders.id,
      details.id,
      categories.id,
      orders.id,
    ])
    expect(app.pages).toHaveLength(4)
  })

  it('makes a placeholder for an unknown target, which takes the type it is later given', () => {
    let { app } = apply(
      undefined,
      {
        pages: [
          {
            name: 'Home',
            type: 'dashboard',
            blocks: [
              {
                type: 'table',
                title: 'Latest Orders',
                actions: [
                  { name: 'View all', place: 'toolbar', to: 'the orders page' },
                  { name: 'Open order', place: 'open', to: 'Order Details' },
                  { name: 'New order', place: 'toolbar', to: 'Order Form' },
                ],
              },
            ],
          },
        ],
      },
      's1',
    )
    const [home, orders, details, form] = app.pages
    expect(orders).toMatchObject({ name: 'Orders', type: 'list', menu: true, stub: true, sources: ['s1'] })
    expect(details).toMatchObject({ name: 'Order Details', type: 'detail', menu: false, stub: true })
    expect(form).toMatchObject({ name: 'Order Form', type: 'form', menu: false, stub: true })
    expect(actionsOf(home).map((a) => a.to)).toEqual([orders.id, details.id, form.id])
    // New pages start to the right of the others.
    expect(app.pages.map((p) => p.x)).toEqual([0, 1, 2, 3].map((i) => i * (PAGE.w + 140)))
    // A placeholder given only a sidebar choice is still a placeholder; one set by hand stays so.
    app = apply(app, { pages: [{ name: 'Orders', type: 'list', menu: 'hide' }] }).app
    expect(byName(app, 'Orders')).toMatchObject({ stub: true, menu: false })
    // Described by name, it takes the type it is given and is no longer a placeholder.
    app = apply(app, {
      pages: [
        {
          name: 'Orders',
          type: 'board',
          blocks: [{ type: 'kanban', title: 'Orders', items: [{ name: 'New' }] }],
        },
      ],
    }).app
    expect(byName(app, 'Orders')).toMatchObject({ type: 'board', menu: false })
    expect(byName(app, 'Orders')).not.toHaveProperty('stub')
    // Described by ref, it also takes the type, and its sidebar entry follows the type.
    app = apply(app, {
      pages: [{ ref: details.id, name: 'Order Details', type: 'report', detail: 'Order history' }],
    }).app
    expect(byName(app, 'Order Details')).toMatchObject({
      type: 'report',
      menu: true,
      detail: 'Order history',
    })
    expect(byName(app, 'Order Details')).not.toHaveProperty('stub')
    // A page that is not a placeholder keeps its type when it is named.
    app = apply(app, {
      pages: [{ name: 'Order Form', type: 'wizard', blocks: [{ type: 'form', title: 'Order' }] }],
    }).app
    app = apply(app, { pages: [{ name: 'Order Form', type: 'list' }] }).app
    expect(byName(app, 'Order Form').type).toBe('wizard')
    expect(app.pages).toHaveLength(4)
  })

  it('does not make a page out of an unknown page id', () => {
    const { app } = apply(undefined, {
      pages: [
        {
          name: 'Home',
          type: 'dashboard',
          blocks: [
            { type: 'actions', title: '', actions: [{ name: 'Go', place: 'toolbar', to: 'p_k3j9x2' }] },
          ],
        },
      ],
    })
    expect(app.pages.map((p) => p.name)).toEqual(['Home'])
    expect(actionsOf(app.pages[0])).toEqual([{ name: 'Go', place: 'toolbar' }])
  })

  it('relabels a button in place, keeping its target, and keeps targets that are not restated', () => {
    const orders = (actions: ActionChange[], drop: string[] = []): PageChange => ({
      name: 'Orders',
      type: 'list',
      blocks: [{ type: 'table', title: 'Orders', actions, drop }],
    })
    let { app } = apply(undefined, {
      pages: [
        orders([
          { name: 'Export', place: 'toolbar', detail: 'CSV' },
          { name: 'View', place: 'row', to: 'Order Details' },
          { name: 'Delete', place: 'row', detail: 'Asks Are you sure?' },
        ]),
        { name: 'Order Details', type: 'detail' },
      ],
    })
    const details = byName(app, 'Order Details').id
    app = apply(app, {
      pages: [
        orders([
          { name: 'Open', place: 'row', from: 'View' },
          { name: 'Delete', place: 'bulk' },
        ]),
      ],
    }).app
    expect(actionsOf(byName(app, 'Orders'))).toEqual([
      { name: 'Export', place: 'toolbar', detail: 'CSV' },
      { name: 'Open', place: 'row', to: details },
      { name: 'Delete', place: 'bulk', detail: 'Asks Are you sure?' },
    ])
    // Dropping a button without a replacement deletes it.
    app = apply(app, { pages: [orders([], ['Export'])] }).app
    expect(actionsOf(byName(app, 'Orders')).map((a) => a.name)).toEqual(['Open', 'Delete'])
  })

  it('keeps the target of a button mentioned twice in one change set', () => {
    const { app } = apply(undefined, {
      crud: [{ entity: 'Product', fields: [{ name: 'Name' }] }],
      pages: [
        {
          name: 'Products',
          type: 'list',
          blocks: [
            {
              type: 'table',
              title: 'Products',
              actions: [{ name: 'View', place: 'row', detail: 'Opens the product' }],
            },
          ],
        },
      ],
    })
    expect(actionsOf(byName(app, 'Products')).find((a) => a.name === 'View')).toEqual({
      name: 'View',
      place: 'row',
      to: byName(app, 'Product details').id,
      detail: 'Opens the product',
    })
  })
})

describe('Screens: manage requests', () => {
  it('expands into a list, a details page and a form wired to each other', () => {
    const { app, questions } = apply(undefined, {
      crud: [
        {
          entity: 'Patient',
          roles: ['Receptionist'],
          fields: [
            { name: 'Name', type: 'text', flags: ['required'] },
            { name: 'Phone', type: 'phone' },
          ],
        },
      ],
    })
    expect(questions).toEqual([])
    const [list, details, form] = app.pages
    expect(app.pages.map((p) => [p.name, p.type, p.menu])).toEqual([
      ['Patients', 'list', true],
      ['Patient details', 'detail', false],
      ['Patient form', 'form', false],
    ])
    for (const p of app.pages) {
      expect(p.roles).toEqual([app.roles[0].id])
      expect(p.blocks).toHaveLength(1)
      expect(p.blocks[0].items).toEqual([
        { name: 'Name', type: 'text', flags: ['required'] },
        { name: 'Phone', type: 'phone' },
      ])
    }
    expect(list.blocks[0]).toMatchObject({ type: 'table', title: 'Patients' })
    expect(list.blocks[0].actions).toEqual([
      { name: 'New patient', place: 'toolbar', to: form.id },
      { name: 'View', place: 'row', to: details.id },
      { name: 'Edit', place: 'row', to: form.id },
      { name: 'Delete', place: 'row' },
    ])
    expect(details.blocks[0]).toMatchObject({ type: 'details', title: 'Patient' })
    expect(details.blocks[0].actions).toEqual([
      { name: 'Edit', place: 'toolbar', to: form.id },
      { name: 'Delete', place: 'toolbar' },
    ])
    expect(form.blocks[0]).toMatchObject({ type: 'form', title: 'Patient' })
    expect(form.blocks[0].actions).toEqual([
      { name: 'Save', place: 'footer', to: list.id },
      { name: 'Cancel', place: 'footer', to: list.id },
    ])
    expect(routesOf(app).map((r) => [r.from, r.to])).toEqual([
      [list.id, form.id],
      [list.id, details.id],
      [details.id, form.id],
      [form.id, list.id],
    ])
  })

  it('names the pages after the plural of the entity', () => {
    const { app } = apply(undefined, {
      crud: [
        ...['Category', 'Box', 'Day', 'Branch'].map((entity) => ({ entity, fields: [{ name: 'Name' }] })),
        { entity: 'Person', plural: 'People', fields: [{ name: 'Name' }] },
      ],
    })
    expect(app.pages.filter((p) => p.type === 'list').map((p) => p.name)).toEqual([
      'Categories',
      'Boxes',
      'Days',
      'Branches',
      'People',
    ])
  })

  it('takes the columns from the operations card of the entity, even one added by the same statement', () => {
    const g = state(
      empty(),
      { crud: [{ entity: 'Supplier', roles: ['Buyer'] }] },
      {
        nodes: [
          {
            name: 'Suppliers',
            kind: 'person',
            fields: [
              { name: 'Company', value: '' },
              { name: 'Credit Days', value: '30', type: 'Number' },
              { name: 'Since', value: '2020', type: 'Date' },
              { name: 'Active', value: 'yes', type: 'Boolean' },
              { name: 'Branch', value: 'Marina', type: 'Reference' },
            ],
          },
        ],
      },
    )
    expect(g.nodes.map((n) => n.name)).toEqual(['Suppliers'])
    expect(g.app!.pages[0].blocks[0].items).toEqual([
      { name: 'Company', type: 'text' },
      { name: 'Credit Days', type: 'number' },
      { name: 'Since', type: 'date' },
      { name: 'Active', type: 'boolean' },
      { name: 'Branch', type: 'select' },
    ])
    expect(g.questions).toEqual([])
    // The card may also be named by id or by name.
    const cards = [
      { id: 'n1', name: 'Stock', fields: [{ name: 'Sku' }, { name: 'Quantity', type: 'Number' }] },
    ]
    for (const card of ['n1', 'stock']) {
      const { app } = apply(undefined, { crud: [{ entity: 'Item', card }] }, 's', cards)
      expect(app.pages[0].blocks[0].items).toEqual([
        { name: 'Sku', type: 'text' },
        { name: 'Quantity', type: 'number' },
      ])
    }
  })

  it('starts with a Name column and asks for the rest when nothing names the fields', () => {
    const g = state(empty(), { crud: [{ entity: 'Invoice' }] }, {}, 'ask')
    for (const p of g.app!.pages) expect(p.blocks[0].items).toEqual([{ name: 'Name', type: 'text' }])
    expect(g.questions).toMatchObject([
      { text: 'Which details should the Invoices pages show?', source: 'ask' },
    ])
  })

  it('names Arabic pages and buttons in Arabic', () => {
    const { app } = apply(undefined, { crud: [{ entity: 'مريض' }] })
    expect(app.pages.map((p) => p.name)).toEqual(['مريض', 'تفاصيل مريض', 'نموذج مريض'])
    expect(app.pages[0].blocks[0].actions.map((a) => a.name)).toEqual(['إضافة مريض', 'عرض', 'تعديل', 'حذف'])
    expect(app.pages[2].blocks[0].actions.map((a) => a.name)).toEqual(['حفظ', 'إلغاء'])
    expect(app.pages[0].blocks[0].items).toEqual([{ name: 'الاسم', type: 'text' }])
  })

  it('updates the same pages when asked again', () => {
    let { app } = apply(undefined, { crud: [{ entity: 'Product', fields: [{ name: 'Name' }] }] })
    const ids = app.pages.map((p) => p.id)
    app = apply(app, { crud: [{ entity: 'Product', fields: [{ name: 'Price', type: 'currency' }] }] }).app
    expect(app.pages.map((p) => p.id)).toEqual(ids)
    expect(app.pages[0].blocks[0].items.map((i) => i.name)).toEqual(['Name', 'Price'])
    expect(app.pages[0].blocks[0].actions).toHaveLength(4)
    // Asked again without fields, the pages gain the role and keep their columns; nothing is asked.
    app = apply(app, {
      pages: [
        { name: 'Products', type: 'list', blocks: [{ type: 'table', title: 'Products', drop: ['Name'] }] },
      ],
    }).app
    const again = apply(app, { crud: [{ entity: 'Product', roles: ['Cashier'] }] })
    expect(again.questions).toEqual([])
    expect(byName(again.app, 'Products').blocks[0].items).toEqual([{ name: 'Price', type: 'currency' }])
    for (const p of again.app.pages) expect(p.roles).toEqual([again.app.roles[0].id])
  })
})

describe('Screens: removals, locks and limits', () => {
  it('removes pages and roles last and cleans up what pointed at them', () => {
    let { app } = apply(undefined, {
      roles: [
        { name: 'Admin', home: 'Reports' },
        { name: 'Clerk', home: 'Orders' },
      ],
      pages: [
        {
          name: 'Orders',
          type: 'list',
          roles: ['Clerk', 'Admin'],
          blocks: [
            {
              type: 'table',
              title: 'Orders',
              actions: [
                { name: 'Report', place: 'toolbar', to: 'Reports' },
                { name: 'Refresh', place: 'toolbar', to: 'Orders' },
              ],
            },
          ],
        },
        { name: 'Reports', type: 'report', roles: ['Admin'] },
      ],
    })
    const admin = app.roles[0]
    app = apply(app, {
      remove: [byName(app, 'Reports').id, 'clerks'],
      pages: [{ name: 'Orders', type: 'list', detail: 'Changed before the removal' }],
    }).app
    expect(app.pages.map((p) => p.name)).toEqual(['Orders'])
    expect(app.roles.map((r) => r.name)).toEqual(['Admin'])
    expect(app.roles[0]).not.toHaveProperty('home')
    const orders = app.pages[0]
    expect(orders.roles).toEqual([admin.id])
    expect(orders.detail).toBe('Changed before the removal')
    expect(actionsOf(orders)).toEqual([
      { name: 'Report', place: 'toolbar' },
      { name: 'Refresh', place: 'toolbar', to: orders.id },
    ])
    // A page that opens itself draws no route.
    expect(routesOf(app)).toEqual([])
  })

  it('gives a new page the access of the pages that open it', () => {
    const { app } = apply(undefined, {
      pages: [
        {
          name: 'Dashboard',
          type: 'dashboard',
          roles: ['Manager'],
          blocks: [
            {
              type: 'table',
              title: 'Deliveries',
              actions: [{ name: 'Open', place: 'open', to: 'Delivery' }],
            },
          ],
        },
        {
          name: 'Delivery',
          type: 'detail',
          blocks: [
            {
              type: 'details',
              title: 'Delivery',
              actions: [{ name: 'Report', place: 'toolbar', to: 'Report' }],
            },
          ],
        },
        { name: 'Report', type: 'modal' },
        {
          name: 'Help',
          type: 'custom',
          roles: ['everyone'],
          blocks: [{ type: 'actions', title: '', actions: [{ name: 'FAQ', place: 'toolbar', to: 'FAQ' }] }],
        },
      ],
    })
    const manager = app.roles[0].id
    expect(byName(app, 'Delivery').roles).toEqual([manager])
    // Through a chain of new pages, and onto placeholders made for a button.
    expect(byName(app, 'Report').roles).toEqual([manager])
    expect(byName(app, 'Help').roles).toEqual([])
    expect(byName(app, 'FAQ').roles).toEqual([])
  })

  it('reads "everyone except" on an open page, and keeps names, limits and close names apart', () => {
    let { app } = apply(undefined, {
      roles: [{ name: 'Admin' }, { name: 'Driver' }, { name: 'Dispatcher' }],
      pages: [
        {
          name: 'Patients',
          type: 'list',
          blocks: [
            { type: 'kpi', title: 'Patients' },
            {
              type: 'table',
              title: 'Patients',
              actions: [{ name: 'Open', place: 'open', to: 'Patient' }],
            },
          ],
        },
        { name: 'Reports', type: 'report' },
      ],
    })
    // "Drivers must not see the reports page."
    const driver = app.roles.find((r) => r.name === 'Driver')!.id
    let next = apply(app, { pages: [{ name: 'Reports', type: 'report', dropRoles: ['Driver'] }] })
    expect(byName(next.app, 'Reports').roles).toEqual(app.roles.map((r) => r.id).filter((r) => r !== driver))
    expect(next.questions).toEqual([])
    // A row of Patients opening "Patient" opens a new page, not the list itself.
    expect(byName(app, 'Patient')).toMatchObject({ stub: true })
    const open = byName(app, 'Patients').blocks[1].actions[0]
    expect(open.to).toBe(byName(app, 'Patient').id)
    // A title two blocks share is not enough to delete one of them.
    next = apply(app, { pages: [{ name: 'Patients', type: 'list', drop: ['Patients'] }] })
    expect(byName(next.app, 'Patients').blocks).toHaveLength(2)
    expect(next.questions).toEqual(['Which Patients block should be removed from Patients?'])
    // At most 60 roles.
    for (let i = 0; i < 3; i++)
      app = apply(app, { roles: Array.from({ length: 25 }, (_, j) => ({ name: 'Role ' + i + '-' + j })) }).app
    expect(app.roles).toHaveLength(60)
    expect(appSchema.safeParse(app).success).toBe(true)
  })

  it('asks who may open a page whose last role is taken away', () => {
    const { app } = apply(undefined, {
      pages: [
        { name: 'Payroll', type: 'list', roles: ['Accountant'] },
        { name: 'Leave', type: 'list', roles: ['Manager', 'Accountant'] },
      ],
    })
    const removed = apply(app, { remove: ['Accountant'] })
    expect(byName(removed.app, 'Payroll').roles).toEqual([])
    expect(byName(removed.app, 'Leave').roles).toHaveLength(1)
    expect(removed.questions).toEqual(['Who should be able to open Payroll now? It is open to everyone.'])
    const dropped = apply(app, { pages: [{ name: 'Payroll', type: 'list', dropRoles: ['Accountant'] }] })
    expect(dropped.questions).toEqual(['Who should be able to open Payroll now? It is open to everyone.'])
  })

  it('replaces a removed page with a new one of the same name', () => {
    let { app } = apply(undefined, {
      pages: [
        { name: 'Reports', type: 'report' },
        {
          name: 'Home',
          type: 'dashboard',
          blocks: [
            { type: 'actions', title: '', actions: [{ name: 'Reports', place: 'toolbar', to: 'Reports' }] },
          ],
        },
      ],
    })
    const old = byName(app, 'Reports').id
    app = apply(app, {
      remove: ['Reports'],
      pages: [{ name: 'Reports', type: 'list', blocks: [{ type: 'table', title: 'Reports' }] }],
    }).app
    expect(app.pages.map((p) => p.name)).toEqual(['Home', 'Reports'])
    expect(byName(app, 'Reports')).toMatchObject({ type: 'list' })
    expect(byName(app, 'Reports').id).not.toBe(old)
    // The button opened the removed page and opens nothing now.
    expect(actionsOf(byName(app, 'Home'))).toEqual([{ name: 'Reports', place: 'toolbar' }])
  })

  it('asks instead of changing or removing a locked page', () => {
    const made = apply(undefined, {
      pages: [{ name: 'Login', type: 'auth', blocks: [{ type: 'form', title: 'Sign in' }] }],
    }).app
    const app: App = { ...made, pages: made.pages.map((p) => ({ ...p, locked: true })) }
    const changed = apply(
      app,
      {
        pages: [{ name: 'login', type: 'auth', detail: 'New', blocks: [{ type: 'text', title: 'Welcome' }] }],
      },
      's2',
    )
    expect(changed.app).toEqual(app)
    expect(changed.questions).toEqual(['Review proposed changes to locked page Login'])
    const removed = apply(app, { remove: ['Login'] })
    expect(removed.app).toEqual(app)
    expect(removed.questions).toEqual(['Review the request to remove locked page Login'])
    // A button may still open a locked page.
    const linked = apply(app, {
      pages: [
        {
          name: 'Home',
          type: 'landing',
          blocks: [
            { type: 'actions', title: '', actions: [{ name: 'Sign in', place: 'toolbar', to: 'Login' }] },
          ],
        },
      ],
    }).app
    expect(actionsOf(byName(linked, 'Home'))[0].to).toBe(app.pages[0].id)
    // Through merge, the question belongs to the statement.
    const g = state({ ...empty(), app }, { remove: ['Login'] }, {}, 'unlock')
    expect(g.questions).toMatchObject([
      { text: 'Review the request to remove locked page Login', source: 'unlock' },
    ])
  })

  it('stops at the schema limits and asks instead of breaking the design', () => {
    let app: App | undefined
    const questions: string[] = []
    for (let i = 0; i < 3; i++) {
      const wall = Array.from({ length: 15 }, (_, j) => ({ type: 'kpi' as const, title: 'K' + i + '-' + j }))
      const r = apply(app, { pages: [{ name: 'Wall', type: 'dashboard', blocks: wall }] })
      app = r.app
      questions.push(...r.questions)
    }
    expect(app!.pages[0].blocks).toHaveLength(40)
    expect(questions[0]).toBe('Too many blocks on Wall. Split it into more pages.')
    // Blocks that exist still change at the limit.
    const edit = apply(app, {
      pages: [
        { name: 'Wall', type: 'dashboard', blocks: [{ type: 'kpi', title: 'K0-0', detail: 'Changed' }] },
      ],
    })
    expect(edit.app.pages[0].blocks[0].detail).toBe('Changed')
    expect(edit.questions).toEqual([])
    const full: App = {
      roles: [],
      pages: Array.from({ length: 300 }, (_, i) => ({
        ...blankPage([]),
        id: 'p_full' + i,
        name: 'Page ' + i,
      })),
    }
    const more = apply(full, {
      pages: [
        { name: 'One more', type: 'list' },
        {
          name: 'Page 1',
          type: 'list',
          blocks: [
            { type: 'actions', title: '', actions: [{ name: 'Go', place: 'toolbar', to: 'Elsewhere' }] },
          ],
        },
      ],
    })
    expect(more.app.pages).toHaveLength(300)
    expect(more.questions).toEqual(['Too many pages to add One more. Remove unused pages first.'])
    expect(actionsOf(more.app.pages[1])).toEqual([{ name: 'Go', place: 'toolbar' }])
  })

  it('merges interim readings over a copy of the design, marking what they draw as partial', () => {
    const base = sample(6)
    const before = structuredClone(base)
    const draft = merge(
      base,
      {
        nodes: [],
        edges: [],
        questions: [],
        app: appPatchSchema.parse({
          pages: [
            { name: 'Dashboard', type: 'dashboard', blocks: [{ type: 'kpi', title: 'Late Deliveries' }] },
            { name: 'Stock', type: 'list' },
          ],
        }),
      },
      { id: 'partial', text: '', time: 1, mode: 'speech' },
    )
    expect(base).toEqual(before)
    expect(byName(draft.app!, 'Dashboard').sources).toEqual(['speech5', 'partial'])
    expect(byName(draft.app!, 'Stock').sources).toEqual(['partial'])
    expect(byName(base.app!, 'Dashboard').blocks).toHaveLength(5)
    expect(byName(draft.app!, 'Dashboard').blocks).toHaveLength(6)
  })
})

describe('Screens: page geometry', () => {
  /** A deterministic mix of every block type, size, item count, setting and button place. */
  function pages() {
    let seed = 7
    const rand = (n: number) => {
      seed = (seed * 16807) % 2147483647
      return seed % n
    }
    return Array.from({ length: 80 }, (_, i) =>
      blankPage(
        Array.from({ length: rand(14) }, (_, j) =>
          blankBlock(blockTypes[rand(blockTypes.length)], 'b' + i + '_' + j, {
            title: rand(3) ? 'Block ' + j : '',
            ...(rand(3) ? {} : { size: sizes[rand(sizes.length)] }),
            items: Array.from({ length: rand(12) }, (_, k) => ({
              name: 'Item ' + k,
              type: 'text' as const,
              ...(rand(4) ? {} : { flags: ['filter' as const] }),
            })),
            settings: rand(2)
              ? [{ name: 'Search', value: '' }]
              : rand(2)
                ? [{ name: 'Pagination', value: '20 per page' }]
                : [],
            actions: rand(2) ? [{ name: 'Go', place: places[rand(places.length)] }] : [],
          }),
        ),
        i % 9 ? 'dashboard' : 'modal',
      ),
    )
  }

  it('never overlaps blocks and keeps every block inside the page', () => {
    for (const p of pages()) {
      const { w, h, placed } = pageLayout(p)
      expect(w).toBe(p.type === 'modal' ? PAGE.modal : PAGE.w)
      expect(placed.map((x) => x.block)).toEqual(p.blocks)
      for (const a of placed) {
        expect(a.h).toBeGreaterThan(0)
        expect(a.y).toBeGreaterThanOrEqual(0)
        expect(a.col).toBeGreaterThanOrEqual(0)
        expect(a.col + a.span).toBeLessThanOrEqual(12)
        expect(a.span).toBe(p.type === 'modal' ? 12 : spanOf(a.block))
        expect(a.h).toBe(blockHeight(a.block, a.span))
        expect(PAGE.chrome + PAGE.head + PAGE.pad + a.y + a.h).toBeLessThanOrEqual(h - PAGE.pad)
      }
      placed.forEach((a, i) => {
        for (const b of placed.slice(i + 1)) {
          const apart =
            a.col + a.span <= b.col || b.col + b.span <= a.col || a.y + a.h <= b.y || b.y + b.h <= a.y
          expect(apart).toBe(true)
        }
      })
      // Rows read from top to bottom in block order.
      const ys = placed.map((x) => x.y)
      expect(ys).toEqual([...ys].sort((a, b) => a - b))
      expect(pageSize(p)).toEqual({ w, h })
    }
  })

  it('packs single KPI cards four to a row and gives full-width blocks their own row', () => {
    const kpi = (id: string) => blankBlock('kpi', id)
    const five = pageLayout(blankPage(['a', 'b', 'c', 'd', 'e'].map(kpi))).placed
    expect(five.map((p) => [p.col, p.span, p.y])).toEqual([
      [0, 3, 0],
      [3, 3, 0],
      [6, 3, 0],
      [9, 3, 0],
      [0, 3, five[0].h + PAGE.gap],
    ])
    const chart = (id: string, size?: Size) =>
      blankBlock('chart', id, { variant: 'bar', ...(size ? { size } : {}) })
    const mixed = pageLayout(
      blankPage([kpi('a'), chart('wide', 'full'), kpi('b'), chart('c'), chart('d')]),
    ).placed
    expect(mixed.map((p) => [p.col, p.span])).toEqual([
      [0, 3],
      [0, 12],
      [0, 3],
      [3, 6],
      [0, 6],
    ])
    expect(new Set(mixed.map((p) => p.y)).size).toBe(4)
    // Several KPIs in one block take the row and wrap their tiles four to a row.
    const tiles = (n: number) =>
      blankBlock('kpi', 'many', {
        items: Array.from({ length: n }, (_, i) => ({ name: 'K' + i, type: 'number' as const })),
      })
    expect(spanOf(tiles(2))).toBe(12)
    expect(blockHeight(tiles(4), 12)).toBe(blockHeight(tiles(2), 12))
    expect(blockHeight(tiles(5), 12)).toBeGreaterThan(blockHeight(tiles(4), 12))
    // A modal stacks its blocks at its own width.
    const modal = pageLayout(blankPage([kpi('a'), kpi('b')], 'modal'))
    expect(modal.w).toBe(PAGE.modal)
    expect(modal.placed.map((p) => [p.col, p.span])).toEqual([
      [0, 12],
      [0, 12],
    ])
    // An empty page keeps room for its placeholder.
    expect(pageSize(blankPage([])).h).toBe(PAGE.chrome + PAGE.head + PAGE.pad * 2 + PAGE.empty)
  })

  it('grows tables with their toolbar and footer', () => {
    const plain = blankBlock('table', 't', { items: [{ name: 'A', type: 'text' }] })
    const searched = { ...plain, settings: [{ name: 'Search', value: '' }] }
    const paged = {
      ...searched,
      settings: [...searched.settings, { name: 'Pagination', value: '50 per page' }],
    }
    expect(blockHeight(searched, 12)).toBeGreaterThan(blockHeight(plain, 12))
    expect(blockHeight(paged, 12)).toBeGreaterThan(blockHeight(searched, 12))
    const filtered = { ...plain, items: [{ name: 'A', type: 'text' as const, flags: ['filter' as const] }] }
    expect(blockHeight(filtered, 12)).toBe(blockHeight(searched, 12))
  })
})

describe('Screens: helpers', () => {
  const shop = () =>
    apply(undefined, {
      roles: [{ name: 'Admin' }, { name: 'Clerk', home: 'Orders' }],
      pages: [
        { name: 'Dashboard', type: 'dashboard', blocks: [{ type: 'kpi', title: 'Sales' }] },
        {
          name: 'Orders',
          type: 'list',
          roles: ['Clerk'],
          blocks: [
            {
              type: 'table',
              title: 'Orders',
              actions: [
                { name: 'View', place: 'row', to: 'Order Details' },
                { name: 'Open', place: 'open', to: 'Order Details' },
              ],
            },
            {
              type: 'actions',
              title: '',
              actions: [
                { name: 'Details', place: 'toolbar', to: 'Order Details' },
                { name: 'Print', place: 'toolbar' },
              ],
            },
          ],
        },
        {
          name: 'Order Details',
          type: 'detail',
          roles: ['Clerk'],
          blocks: [
            { type: 'details', title: 'Order', actions: [{ name: 'Back', place: 'toolbar', to: 'Orders' }] },
          ],
        },
        { name: 'Users', type: 'list', roles: ['Admin'] },
      ],
    }).app

  it('draws one route per ordered pair of pages', () => {
    const app = shop()
    const orders = byName(app, 'Orders'),
      details = byName(app, 'Order Details')
    const routes = routesOf(app)
    expect(routes.map((r) => [r.id, r.from, r.to, r.actions.map((x) => x.action.name)])).toEqual([
      ['nav-' + orders.id + '-' + details.id, orders.id, details.id, ['View', 'Open', 'Details']],
      ['nav-' + details.id + '-' + orders.id, details.id, orders.id, ['Back']],
    ])
    expect(routes[0].actions.map((x) => x.block)).toEqual([
      orders.blocks[0].id,
      orders.blocks[0].id,
      orders.blocks[1].id,
    ])
    // A target that no longer exists draws nothing.
    expect(routesOf({ ...app, pages: app.pages.filter((p) => p !== details) })).toEqual([])
  })

  it('lists the pages a role may open and those in its sidebar', () => {
    const app = shop()
    const [admin, clerk] = app.roles
    expect(access(app, clerk.id).pages.map((p) => p.name)).toEqual(['Dashboard', 'Orders', 'Order Details'])
    expect(access(app, clerk.id).menu.map((p) => p.name)).toEqual(['Dashboard', 'Orders'])
    expect(access(app, admin.id).pages.map((p) => p.name)).toEqual(['Dashboard', 'Users'])
  })

  it('locates pages and blocks by id and measures the design', () => {
    const app = shop()
    const page = byName(app, 'Orders'),
      block = page.blocks[1]
    expect(locate(app, page.id)).toEqual({ page, block: undefined })
    expect(locate(app, block.id)).toEqual({ page, block })
    expect(locate(app, 'b_none')).toBeUndefined()
    expect(locate(app, '')).toBeUndefined()
    expect(locate(undefined, page.id)).toBeUndefined()
    expect(Number.isFinite(appBounds(emptyApp()).left)).toBe(false)
    const moved: App = {
      ...app,
      pages: app.pages.map((p, i) => ({ ...p, x: i * 600 - 100, y: i === 2 ? -50 : i * 40 })),
    }
    const sizes = moved.pages.map(pageSize)
    expect(appBounds(moved)).toEqual({
      left: -100,
      top: -50,
      right: 3 * 600 - 100 + sizes[3].w,
      bottom: Math.max(...moved.pages.map((p, i) => p.y + sizes[i].h)),
    })
  })

  it('edits by hand without changing the design it was given', () => {
    const app = shop()
    const frozen = structuredClone(app)
    const orders = byName(app, 'Orders'),
      details = byName(app, 'Order Details')
    const [admin, clerk] = app.roles
    const noDetails = dropPage(app, details.id)
    expect(noDetails.pages.map((p) => p.name)).toEqual(['Dashboard', 'Orders', 'Users'])
    expect(actionsOf(byName(noDetails, 'Orders')).map((a) => a.to)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ])
    expect(actionsOf(byName(noDetails, 'Orders'))[0]).not.toHaveProperty('to')
    const noOrders = dropPage(app, orders.id)
    expect(noOrders.roles[1]).not.toHaveProperty('home')
    expect(noOrders.roles[0]).toBe(app.roles[0])
    expect(dropBlock(app, orders.blocks[0].id).pages[1].blocks.map((b) => b.type)).toEqual(['actions'])
    const noClerk = dropRole(app, clerk.id)
    expect(noClerk.roles).toEqual([admin])
    expect(noClerk.pages.map((p) => p.roles)).toEqual([[], [], [], [admin.id]])
    const renamed = editPage(app, details.blocks[0].id, (p) => ({ ...p, name: 'Order' }))
    expect(renamed.pages.map((p) => p.name)).toEqual(['Dashboard', 'Orders', 'Order', 'Users'])
    expect(editPage(app, orders.id, (p) => ({ ...p, menu: false })).pages[1].menu).toBe(false)
    expect(app).toEqual(frozen)
  })

  it('adds pages with unique names to the right of the others, and new blocks', () => {
    let app = emptyApp()
    const names: string[] = []
    for (let i = 0; i < 3; i++) {
      const added = addPage(app, 'dashboard', 'Dashboard')
      app = added.app
      names.push(added.page.name)
    }
    expect(names).toEqual(['Dashboard', 'Dashboard 2', 'Dashboard 3'])
    expect(app.pages.map((p) => p.x)).toEqual([0, PAGE.w + 140, 2 * (PAGE.w + 140)])
    expect(app.pages[0]).toMatchObject({ type: 'dashboard', menu: true, roles: [], blocks: [], sources: [] })
    expect(addPage(app, 'form', 'Form').page.menu).toBe(inMenu('form'))
    appSchema.parse(app)
    const chart = newBlock(app, 'chart', 'Sales')
    expect(chart).toMatchObject({
      type: 'chart',
      variant: 'bar',
      title: 'Sales',
      items: [],
      settings: [],
      actions: [],
    })
    expect(chart.id).toMatch(/^b_/)
    expect(appIds(app).has(chart.id)).toBe(false)
    expect(newBlock(app, 'table', '')).not.toHaveProperty('variant')
  })

  it('keeps the ids of pages drawn from interim readings stable', () => {
    const base = apply(undefined, {
      pages: [{ name: 'Dashboard', type: 'dashboard', blocks: [{ type: 'kpi', title: 'Sales' }] }],
    }).app
    const keys = new Map<string, string>()
    const stable = (key: string, id: string) => {
      const value = keys.get(key) ?? id
      keys.set(key, value)
      return value
    }
    const words: Change = {
      roles: [{ name: 'Clerk', home: 'Orders' }],
      pages: [
        { name: 'Dashboard', type: 'dashboard', blocks: [{ type: 'chart', title: 'Sales by Day' }] },
        {
          name: 'Orders',
          type: 'list',
          roles: ['Clerk'],
          blocks: [
            {
              type: 'table',
              title: 'Orders',
              actions: [{ name: 'View', place: 'row', to: 'Order Details' }],
            },
          ],
        },
      ],
    }
    const reading = (change: Change) =>
      steadyIds(
        base,
        mergeApp(base, appPatchSchema.parse(change), 'partial', () => {}),
        stable,
      )
    const first = reading(words)
    const second = reading({
      ...words,
      pages: [
        ...words.pages!,
        { name: 'Order Details', type: 'detail', blocks: [{ type: 'details', title: 'Order' }] },
      ],
    })
    // Without stable ids, every reading would draw new pages.
    const fresh = mergeApp(base, appPatchSchema.parse(words), 'partial', () => {})
    expect(byName(fresh, 'Orders').id).not.toBe(byName(first, 'Orders').id)
    for (const app of [first, second]) appSchema.parse(app)
    expect(second.roles[0].id).toBe(first.roles[0].id)
    expect(second.roles[0].home).toBe(byName(first, 'Orders').id)
    for (const name of ['Dashboard', 'Orders', 'Order Details'])
      expect(byName(second, name).id).toBe(byName(first, name).id)
    for (const name of ['Dashboard', 'Orders'])
      expect(byName(second, name).blocks.map((b) => b.id)).toEqual(
        byName(first, name).blocks.map((b) => b.id),
      )
    // The placeholder of the first reading is the page described by the second.
    expect(byName(first, 'Order Details').stub).toBe(true)
    expect(byName(second, 'Order Details').blocks).toHaveLength(1)
    // Known ids never change; references follow the new ids.
    expect(byName(second, 'Dashboard').id).toBe(base.pages[0].id)
    expect(byName(second, 'Dashboard').blocks[0].id).toBe(base.pages[0].blocks[0].id)
    expect(byName(second, 'Orders').roles).toEqual([second.roles[0].id])
    expect(actionsOf(byName(second, 'Orders'))[0].to).toBe(byName(first, 'Order Details').id)
    // Nothing new: the reading is returned as it is.
    expect(steadyIds(base, base, stable)).toBe(base)
  })

  it('guesses the type of a page from the button that opens it', () => {
    const cases: [string, Page['type']][] = [
      ['Orders View all', 'list'],
      ['Order Details View', 'detail'],
      ['Patient form Add patient', 'form'],
      ['Sign in', 'auth'],
      ['Sales overview', 'dashboard'],
      ['Settings', 'settings'],
      ['Monthly reports', 'report'],
      ['Schedule', 'calendar'],
      ['Pipeline', 'board'],
      ['Confirm dialog', 'modal'],
      ['Patients page', 'list'],
      ['Address', 'custom'],
      ['Welcome', 'custom'],
    ]
    expect(cases.map(([name]) => [name, guessType(name)])).toEqual(cases)
  })
})

describe('Screens: Bonze Cafe walkthrough', () => {
  it('designs the screens in its last steps with fixed ids and buttons that all open a page', () => {
    expect(firstScreenStep).toBe(exampleLines.length - exampleScreens.length + 1)
    expect(sample(firstScreenStep - 1).app).toBeUndefined()
    const g = sample(8)
    graphSchema.parse(g)
    const app = g.app!
    expect(app.pages.map((p) => [p.id, p.name])).toEqual([
      ['p_demo0', 'Dashboard'],
      ['p_demo1', 'Delivery Details'],
      ['p_demo2', 'Products'],
      ['p_demo3', 'Product details'],
      ['p_demo4', 'Product form'],
    ])
    expect(app.roles.map((r) => [r.id, r.name, r.home])).toEqual([
      ['r_demo0', 'Branch Manager', 'p_demo0'],
      ['r_demo1', 'Kitchen Staff', 'p_demo2'],
    ])
    for (const p of app.pages)
      p.blocks.forEach((b, j) => expect(b.id).toBe(p.id.replace('p_', 'b_') + '_' + j))
    const ids = new Set(app.pages.map((p) => p.id))
    const targets = app.pages.flatMap((p) => actionsOf(p).flatMap((a) => (a.to ? [a.to] : [])))
    expect(targets).toHaveLength(8)
    for (const t of targets) expect(ids.has(t)).toBe(true)
    expect(app.pages.some((p) => p.stub)).toBe(false)
    expect(g.questions).toEqual([])
    // Every run gives the same design, and each step keeps the ids of the steps before.
    expect(sample(8).app).toEqual(app)
    expect(sample(7).app!.pages.map((p) => p.id)).toEqual(['p_demo0', 'p_demo1'])
    expect(sample(6).app!.pages[0].blocks.map((b) => b.id)).toEqual(app.pages[0].blocks.map((b) => b.id))
    // The pages are placed apart.
    const boxes = app.pages.map((p) => ({ ...pageSize(p), x: p.x, y: p.y }))
    boxes.forEach((a, i) => {
      for (const b of boxes.slice(i + 1))
        expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true)
    })
  })
})

describe('Screens: local rules', () => {
  it.each([
    ['We need a patients page', 'Patients', 'list'],
    ['Add an order history screen', 'Order history', 'list'],
    ['Create a new login page', 'Login', 'auth'],
    ['The admin dashboard page shows revenue', 'Admin dashboard', 'dashboard'],
  ] as const)('reads "%s" as a page', (text, name, type) => {
    const p = local(empty(), text)
    expect(p.nodes).toEqual([])
    expect(p.edges).toEqual([])
    expect(p.app?.pages).toMatchObject([{ name, type }])
    const g = graphSchema.parse(merge(empty(), p, { id: 'local', text, time: 1, mode: 'typed' }))
    expect(g.app!.pages).toMatchObject([{ name, type, menu: inMenu(type), sources: ['local'] }])
    expect(local(empty(), text, true).app).toBeUndefined()
  })

  it('leaves operations statements to the diagram', () => {
    let g = empty()
    for (const [i, text] of exampleLines.slice(0, firstScreenStep - 1).entries())
      g = merge(g, local(g, text), { id: 'line' + i, text, time: i, mode: 'typed' })
    expect(g.app).toBeUndefined()
    expect(g.nodes.length).toBeGreaterThan(3)
    for (const text of [
      'The doctor pages the on-call nurse',
      'Nurses screen patients before the appointment',
      'Add a page for orders',
      'The receptionist books appointments',
      'The cashier enters the order on the POS screen and sends it to the kitchen.',
      'The kitchen sends a summary to the manager on one page.',
      'Customers track their order on the website and the driver updates the status on the delivery screen.',
      'The app has three pages: orders, customers and reports.',
      'المدير يراجع الطلبات على شاشة الكاشير ثم يرسلها إلى المطبخ',
    ]) {
      const p = local(empty(), text)
      expect(p.app).toBeUndefined()
      expect(p.nodes.length).toBeGreaterThan(0)
    }
  })
})
