import { describe, it, expect } from 'vitest'
import ELK from 'elkjs/lib/elk.bundled.js'
import { findDocks, arrange, crowded, routeOf, size, CHIP } from '../src/dock'
import { elkGraph, applyLayout } from '../src/layout'
import { graphSchema, width, type Graph, type Item, type Kind } from '../shared-code/model'

const slug = (name: string) => name.replace(/\s+/g, '_')
const card = (name: string, kind: Kind, extra: Partial<Item> = {}): Item => ({
  id: slug(name),
  name,
  kind,
  x: 0,
  y: 0,
  variant: 1,
  detail: '',
  fields: [],
  sources: [],
  ...extra,
})
const link = (from: string, to: string, name = 'Links') => ({
  id: slug(from) + '-' + slug(to),
  from: slug(from),
  to: slug(to),
  name,
  detail: '',
  fields: [],
  sources: [],
})
const graph = (nodes: Item[], edges: ReturnType<typeof link>[]): Graph => ({
  nodes,
  edges,
  log: [],
  questions: [],
})
const field = (name: string, value: string) => ({ name, value })

// A bakery described by voice: a kitchen, branches, managers, suppliers, systems and the things attached to them.
function bakery() {
  const nodes = [
    card('Kitchen', 'kitchen', { fields: [field('Location', 'Al Quoz'), field('Start', '2 am')] }),
    card('Omar', 'person', { fields: [field('Role', 'Head baker')] }),
    card('Croissants', 'product'),
    card('Sourdough', 'product'),
    card('Cakes', 'product'),
    card('Downtown', 'branch', { fields: [field('Staff', '8')] }),
    card('Marina', 'branch', { fields: [field('Staff', '5'), field('Seats', '40')] }),
    card('JLT', 'branch'),
    card('POS', 'system'),
    card('Sales Report', 'data', { fields: [field('Platform', 'Google Sheets')] }),
    card('Sara', 'person'),
    card('Ahmed', 'person'),
    card('Supplier', 'note', { fields: [field('Terms', 'Net 30'), field('Minimum', '2000 AED')] }),
    card('Flour', 'product'),
    card('Butter', 'product'),
    card('Cold Room', 'warehouse'),
    card('Online Orders', 'process'),
    card('Deliveroo', 'system', { fields: [field('Commission', '25%')] }),
    card('Talabat', 'system', { fields: [field('Commission', '22%')] }),
    card('Payroll', 'payment', { fields: [field('Day', '28th'), field('Method', 'WPS')] }),
    card('Mariam', 'person'),
  ]
  const edges = [
    link('Kitchen', 'Croissants', 'Bakes'),
    link('Kitchen', 'Sourdough', 'Bakes'),
    link('Kitchen', 'Cakes', 'Bakes'),
    link('Omar', 'Kitchen', 'Leads'),
    link('Kitchen', 'Downtown', 'Supplies'),
    link('Kitchen', 'Marina', 'Supplies'),
    link('Kitchen', 'JLT', 'Supplies'),
    link('Downtown', 'POS', 'Uses'),
    link('Marina', 'POS', 'Uses'),
    link('JLT', 'POS', 'Uses'),
    link('POS', 'Sales Report', 'Sends sales data'),
    link('Sara', 'Downtown', 'Manages'),
    link('Sara', 'Online Orders', 'Reviews'),
    link('Ahmed', 'Marina', 'Manages'),
    link('Ahmed', 'Online Orders', 'Reviews'),
    link('Supplier', 'Flour', 'Supplies'),
    link('Supplier', 'Butter', 'Supplies'),
    link('Butter', 'Cold Room', 'Stored in'),
    link('Flour', 'Kitchen', 'Used by'),
    link('Cold Room', 'Kitchen', 'Located in'),
    link('Deliveroo', 'Online Orders', 'Receives orders'),
    link('Talabat', 'Online Orders', 'Receives orders'),
    link('Online Orders', 'Downtown', 'Routes to nearest branch'),
    link('Online Orders', 'JLT', 'Routes to nearest branch'),
    link('Mariam', 'Payroll', 'Processes'),
  ]
  return graph(nodes, edges)
}

describe('chips', () => {
  it('docks cards with a single connection to that card, and keeps places as cards', () => {
    const docks = findDocks(bakery())
    expect(Object.fromEntries([...docks].map(([id, d]) => [id, d.parent]))).toEqual({
      Omar: 'Kitchen',
      Croissants: 'Kitchen',
      Sourdough: 'Kitchen',
      Cakes: 'Kitchen',
      Sales_Report: 'POS',
      Deliveroo: 'Online_Orders',
      Talabat: 'Online_Orders',
      // Of two cards linked only to each other, the richer one keeps the card.
      Mariam: 'Payroll',
    })
    expect(docks.get('Omar')!.links.map((l) => l.name)).toEqual(['Leads'])
  })
  it('leaves a small star as a row of cards, and does not dock across groups', () => {
    const star = graph(
      [card('Kitchen', 'kitchen'), card('A', 'product'), card('B', 'product'), card('C', 'product')],
      [link('Kitchen', 'A'), link('Kitchen', 'B'), link('Kitchen', 'C')],
    )
    expect(findDocks(star).size).toBe(0)
    const g = bakery()
    g.nodes = g.nodes.map((n) => (n.id === 'Omar' ? { ...n, group: 'Staff' } : n))
    expect(findDocks(g).has('Omar')).toBe(false)
  })
  it('places chips beside their card and moves any card that covers another', () => {
    const g = bakery()
    // Every card at the origin: the worst case of an old or broken layout.
    const drawn = arrange(g).graph
    const docks = findDocks(g)
    const box = (n: Item) => ({ x: n.x, y: n.y, ...size(drawn, n, docks.has(n.id)) })
    const boxes = drawn.nodes.map(box)
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i],
          b = boxes[j]
        expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false)
      }
    const kitchen = drawn.nodes.find((n) => n.id === 'Kitchen')!
    const chips = drawn.nodes.filter((n) => docks.get(n.id)?.parent === 'Kitchen')
    expect(chips.map((n) => n.id)).toEqual(['Omar', 'Croissants', 'Sourdough', 'Cakes'])
    for (const c of chips) expect(c.x).toBe(kitchen.x + width(kitchen) + CHIP.dock)
    expect(chips[0].y).toBe(kitchen.y)
    expect(chips[1].y).toBe(kitchen.y + size(drawn, chips[0], true).h + CHIP.gap)
    expect(crowded(g)).toBe(true)
    expect(arrange(g)).toBe(arrange(g))
  })
})

describe('automatic layout', () => {
  it('arranges cards and chips without overlap, with a route and a label for every link between cards', async () => {
    const g = bakery()
    const next = applyLayout(g, await new ELK().layout(elkGraph(g)))
    expect(graphSchema.safeParse(next).success).toBe(true)
    expect(crowded(next)).toBe(false)
    // Drawing changes nothing: no card had to be moved off another.
    expect(
      arrange(next).graph.nodes.every((n, i) => n.x === next.nodes[i].x && n.y === next.nodes[i].y),
    ).toBe(true)
    const docks = findDocks(next)
    const byId = new Map(next.nodes.map((n) => [n.id, n]))
    const between = next.edges.filter((e) => !docks.has(e.from) && !docks.has(e.to))
    expect(between).toHaveLength(17)
    for (const e of between) {
      const r = routeOf(next, e, byId.get(e.from)!, byId.get(e.to)!)
      expect(r, e.id).toBeTruthy()
      expect(r!.label).toBeTruthy()
      // Right angles only.
      for (let i = 1; i < r!.points.length; i++) {
        const [a, b] = [r!.points[i - 1], r!.points[i]]
        expect(a[0] === b[0] || a[1] === b[1]).toBe(true)
      }
    }
    // Each label sits on its own line.
    for (const e of between) {
      const [x, y] = e.route!.label!
      const near = e.route!.points.some((p, i) => {
        if (!i) return false
        const [a, b] = [e.route!.points[i - 1], p]
        const inX = x >= Math.min(a[0], b[0]) - 1 && x <= Math.max(a[0], b[0]) + 1
        const inY = y >= Math.min(a[1], b[1]) - 1 && y <= Math.max(a[1], b[1]) + 1
        return inX && inY
      })
      expect(near, e.id).toBe(true)
    }
    // Links to chips are drawn as connectors, not routed.
    expect(next.edges.filter((e) => docks.has(e.from) || docks.has(e.to)).every((e) => !e.route)).toBe(true)
    // Labels never sit on a card.
    const cards = next.nodes.map((n) => ({ x: n.x, y: n.y, ...size(next, n, docks.has(n.id)) }))
    for (const e of between) {
      const [x, y] = e.route!.label!
      expect(cards.some((c) => x > c.x + 4 && x < c.x + c.w - 4 && y > c.y + 4 && y < c.y + c.h - 4)).toBe(
        false,
      )
    }
  })
  it('keeps a route while its cards stay put, and drops it once a card moves', async () => {
    const g = bakery()
    const next = applyLayout(g, await new ELK().layout(elkGraph(g)))
    const e = next.edges.find((l) => l.id === 'Kitchen-Downtown')!
    const at = (graph: Graph, id: string) => graph.nodes.find((n) => n.id === id)!
    expect(routeOf(next, e, at(next, 'Kitchen'), at(next, 'Downtown'))).toBeTruthy()
    const moved = { ...next, nodes: next.nodes.map((n) => (n.id === 'Downtown' ? { ...n, x: n.x + 40 } : n)) }
    expect(routeOf(moved, e, at(moved, 'Kitchen'), at(moved, 'Downtown'))).toBeUndefined()
    // A card that only grows keeps its outgoing routes: the first run is straight down.
    const grown = {
      ...next,
      nodes: next.nodes.map((n) => (n.id === 'Kitchen' ? { ...n, detail: 'Bakes every night' } : n)),
    }
    const r = routeOf(grown, e, at(grown, 'Kitchen'), at(grown, 'Downtown'))
    expect(r?.points[0][1]).toBe(at(grown, 'Kitchen').y + size(grown, at(grown, 'Kitchen'), false).h)
  })
})

describe('tangles', () => {
  it('notices a link that runs behind a card that grew after the layout', async () => {
    const { tangled } = await import('../src/dock')
    const g = bakery()
    const next = applyLayout(g, await new ELK().layout(elkGraph(g)))
    expect(tangled(next)).toBe(false)
    // Push one card onto the path of a link between two other cards.
    const e = next.edges.find((l) => l.route && l.route.points.length > 2)!
    const [x, y] = e.route!.points[1]
    const other = next.nodes.find((n) => n.id !== e.from && n.id !== e.to && !findDocks(next).has(n.id))!
    const moved = {
      ...next,
      nodes: next.nodes.map((n) => (n === other ? { ...n, x: x - 20, y: y - 20 } : n)),
    }
    expect(crowded(moved)).toBe(false)
    expect(tangled(moved)).toBe(true)
  })
})

describe('drawn routes', () => {
  it('draws every route of a fresh layout, and none whose label is now under a card', async () => {
    const { routes } = await import('../src/dock')
    const g = bakery()
    const next = applyLayout(g, await new ELK().layout(elkGraph(g)))
    expect(routes(next).routes.size).toBe(17)
    expect(routes(next).stale).toEqual([])
    const e = next.edges.find((l) => l.route?.label)!
    const source = next.nodes.find((n) => n.id === e.from)!
    const covered = {
      ...next,
      edges: next.edges.map((l) =>
        l === e
          ? { ...l, route: { ...l.route!, label: [source.x + 30, source.y + 30] as [number, number] } }
          : l,
      ),
    }
    expect(routes(covered).stale).toEqual([e.id])
    expect(routes(covered).routes.has(e.id)).toBe(false)
  })
  it('stores what is drawn after a card is dropped on another', async () => {
    const { settle, tangled } = await import('../src/dock')
    const g = bakery()
    const next = applyLayout(g, await new ELK().layout(elkGraph(g)))
    const kitchen = next.nodes.find((n) => n.id === 'Kitchen')!
    const dropped = {
      ...next,
      nodes: next.nodes.map((n) =>
        n.id === 'Downtown' ? { ...n, x: kitchen.x + 20, y: kitchen.y + 20 } : n,
      ),
    }
    expect(crowded(dropped)).toBe(true)
    const settled = settle(dropped)
    expect(crowded(settled)).toBe(false)
    expect(tangled(settled)).toBe(false)
    expect(graphSchema.safeParse(settled).success).toBe(true)
    // Links of the moved card lose their route; the others keep theirs.
    expect(
      settled.edges.filter((e) => e.from === 'Downtown' || e.to === 'Downtown').every((e) => !e.route),
    ).toBe(true)
    expect(settled.edges.some((e) => e.route)).toBe(true)
    expect(settle(settled)).toBe(settled)
  })
})
