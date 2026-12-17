import { labelSize } from './labels'
import { t } from './lang'
import {
  type Graph,
  type Item,
  type Link,
  type Kind,
  width,
  height,
  displayFields,
} from '../shared-code/model'

/**
 * A card linked to exactly one other card is drawn as a small chip docked beside that card, so it reads as part
 * of it instead of as another box on the map. Places (branches, kitchens, warehouses) always stay full cards.
 */
const PLACES = new Set<Kind>(['branch', 'kitchen', 'warehouse'])
export const CHIP = {
  w: 236,
  /** Vertical space between chips. */
  gap: 10,
  /** Space between a card and its chips, where the connector runs. */
  dock: 34,
  /** Data rows a chip shows; the last becomes "+N more" when there are more. */
  rows: 3,
}
export const chipRows = (count: number) => Math.min(count, CHIP.rows)
export const chipHeight = (count: number) => 54 + (count ? chipRows(count) * 22 + 13 : 0)
/** Space kept clear around every card. */
const GAP = 24

/** A single source with a row of recipients. */
export function fan(g: Graph) {
  if (g.edges.length < 1 || g.edges.length !== g.nodes.length - 1) return
  const source = g.nodes.find((n) => n.id === g.edges[0].from)
  if (
    !source ||
    g.edges.some((e) => e.from !== source.id) ||
    new Set(g.edges.map((e) => e.to)).size !== g.edges.length
  )
    return
  const children = g.nodes.filter((n) => n !== source)
  return { source, children }
}

export type Dock = { parent: string; links: Link[] }
/** Which cards are chips, and of which card. A small star keeps its row of cards (see `arrangeFan`). */
export function findDocks(g: Graph) {
  const docks = new Map<string, Dock>()
  const star = fan(g)
  if (star && star.children.length <= 5) return docks
  const near = new Map<string, Set<string>>()
  for (const e of g.edges) {
    near.set(e.from, (near.get(e.from) ?? new Set()).add(e.to))
    near.set(e.to, (near.get(e.to) ?? new Set()).add(e.from))
  }
  const index = new Map(g.nodes.map((n, i) => [n.id, i]))
  const byId = new Map(g.nodes.map((n) => [n.id, n]))
  const score = (n: Item) => [
    PLACES.has(n.kind) ? 1 : 0,
    displayFields(g, n).length + (n.detail ? 1 : 0),
    g.edges.filter((e) => e.to === n.id).length,
    -index.get(n.id)!,
  ]
  // Of two cards linked only to each other, the richer one hosts the other.
  const hosts = (a: Item, b: Item) => {
    const x = score(a),
      y = score(b)
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] > y[i]
    return false
  }
  for (const n of g.nodes) {
    const ns = near.get(n.id)
    if (ns?.size !== 1 || PLACES.has(n.kind)) continue
    const host = byId.get([...ns][0])
    if (!host || (n.group ?? '') !== (host.group ?? '')) continue
    if (near.get(host.id)!.size === 1 && !hosts(host, n)) continue
    docks.set(n.id, {
      parent: host.id,
      links: g.edges.filter((e) => e.from === n.id || e.to === n.id),
    })
  }
  return docks
}

export type Box = { x: number; y: number; w: number; h: number }
export type Arranged = {
  /** The graph as drawn: chips beside their card, and no card on top of another. */
  graph: Graph
  docks: Map<string, Dock>
  /** Chip ids of each card that has chips, top to bottom. */
  chips: Map<string, string[]>
}
const cache = new WeakMap<Graph, Arranged>()
/** Size of a card, or of a chip when `chip` is set. */
export function size(g: Graph, n: Item, chip: boolean) {
  const count = displayFields(g, n).length
  return chip ? { w: CHIP.w, h: chipHeight(count) } : { w: width(n), h: height(n, count) }
}
/** A card with its chips: the room the pair takes on the canvas. */
function cluster(g: Graph, n: Item, chips: string[] | undefined, byId: Map<string, Item>) {
  const card = size(g, n, false)
  if (!chips?.length) return { ...card, card }
  const stack = chips.reduce((h, id) => h + size(g, byId.get(id)!, true).h, 0) + CHIP.gap * (chips.length - 1)
  return { w: card.w + CHIP.dock + CHIP.w, h: Math.max(card.h, stack), card }
}
export function clusters(g: Graph) {
  const docks = findDocks(g)
  const chips = new Map<string, string[]>()
  for (const n of g.nodes) {
    const d = docks.get(n.id)
    if (d) chips.set(d.parent, [...(chips.get(d.parent) ?? []), n.id])
  }
  const byId = new Map(g.nodes.map((n) => [n.id, n]))
  const boxes = new Map(
    g.nodes.filter((n) => !docks.has(n.id)).map((n) => [n.id, cluster(g, n, chips.get(n.id), byId)]),
  )
  return { docks, chips, boxes, byId }
}
const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1

/** True when a card (with its chips) covers another one at the stored positions. */
export function crowded(g: Graph) {
  const { boxes, byId } = clusters(g)
  const list = [...boxes].map(([id, b]) => ({ x: byId.get(id)!.x, y: byId.get(id)!.y, w: b.w, h: b.h }))
  if (list.length > 400) return false
  return list.some((a, i) => list.some((b, j) => j > i && overlap(a, b)))
}

/** Puts each chip beside its card and moves a card down until it no longer covers one placed before it. */
export function arrange(g: Graph): Arranged {
  const hit = cache.get(g)
  if (hit) return hit
  const { docks, chips, boxes, byId } = clusters(g)
  const at = new Map<string, { x: number; y: number }>()
  const order = g.nodes.filter((n) => boxes.has(n.id)).sort((a, b) => a.y - b.y || a.x - b.x)
  const placed: Box[] = []
  for (const n of order) {
    const b = { x: n.x, y: n.y, w: boxes.get(n.id)!.w, h: boxes.get(n.id)!.h }
    if (order.length <= 400)
      for (let moved = true, guard = 0; moved && guard < 400; guard++) {
        moved = false
        for (const p of placed)
          if (overlap(b, p)) {
            b.y = p.y + p.h + GAP
            moved = true
          }
      }
    placed.push(b)
    if (b.y !== n.y) at.set(n.id, { x: b.x, y: b.y })
    let y = b.y
    for (const id of chips.get(n.id) ?? []) {
      at.set(id, { x: b.x + width(n) + CHIP.dock, y })
      y += size(g, byId.get(id)!, true).h + CHIP.gap
    }
  }
  const moved = g.nodes.some((n) => {
    const p = at.get(n.id)
    return p && (p.x !== n.x || p.y !== n.y)
  })
  const graph = moved
    ? {
        ...g,
        nodes: g.nodes.map((n) => {
          const p = at.get(n.id)
          return p && (p.x !== n.x || p.y !== n.y) ? { ...n, ...p } : n
        }),
      }
    : g
  const result = { graph, docks, chips }
  cache.set(g, result)
  return result
}

/**
 * The stored route of a link if it still joins the two cards as drawn: the bottom centre of its source and the
 * top centre of its target. A card that only grew or shrank keeps its route when the route leaves or enters it
 * straight down. Otherwise there is no route and the link is drawn by the default path.
 */
export function routeOf(g: Graph, link: Link, from: Item, to: Item) {
  const r = link.route
  if (!r) return
  const points = r.points.map((p) => [p[0], p[1]] as [number, number])
  const start = [from.x + width(from) / 2, from.y + size(g, from, false).h],
    end = [to.x + width(to) / 2, to.y]
  const close = (a: number, b: number) => Math.abs(a - b) < 1
  const first = points[0],
    next = points[1],
    last = points[points.length - 1],
    before = points[points.length - 2]
  if (!close(first[0], start[0]) || !close(last[0], end[0])) return
  // The route keeps its own x, so its first and last runs stay exactly vertical.
  if (!close(first[1], start[1])) {
    if (!close(next[0], first[0]) || start[1] > next[1] - 8) return
    points[0] = [first[0], start[1]]
  }
  if (!close(last[1], end[1])) {
    if (!close(before[0], last[0]) || end[1] < before[1] + 8) return
    points[points.length - 1] = [last[0], end[1]]
  }
  return { points, label: r.label }
}

type Route = NonNullable<ReturnType<typeof routeOf>>
const routeCache = new WeakMap<Graph, { routes: Map<string, Route>; stale: string[] }>()
/**
 * Routes drawn for `g` (keyed by link id): stored routes that still join their cards as drawn, cross no other card
 * or chip, and whose label sits on no card. `stale` lists links whose stored route no longer qualifies.
 */
export function routes(g: Graph) {
  const hit = routeCache.get(g)
  if (hit) return hit
  const { graph, docks } = arrange(g)
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const boxes = graph.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y, ...size(graph, n, docks.has(n.id)) }))
  const found = new Map<string, Route>(),
    stale: string[] = []
  for (const e of graph.edges) {
    if (!e.route) continue
    const from = byId.get(e.from),
      to = byId.get(e.to)
    const r = from && to && !docks.has(e.from) && !docks.has(e.to) ? routeOf(graph, e, from, to) : undefined
    const crosses = (ax: number, ay: number, bx: number, by: number, ends: boolean) =>
      boxes.some(
        (b) =>
          (ends || (b.id !== e.from && b.id !== e.to)) &&
          Math.max(ax, bx) > b.x + 2 &&
          Math.min(ax, bx) < b.x + b.w - 2 &&
          Math.max(ay, by) > b.y + 2 &&
          Math.min(ay, by) < b.y + b.h - 2,
      )
    let ok =
      !!r &&
      r.points.every((p, i) => !i || !crosses(r.points[i - 1][0], r.points[i - 1][1], p[0], p[1], false))
    if (ok && r!.label) {
      const target = byId.get(e.to)!
      const { w, h } = labelSize(
        t(e.name),
        e.fields.some((f) => !displayFields(graph, target).includes(f)),
      )
      const [x, y] = r!.label
      ok = !crosses(x - w / 2, y - h / 2, x + w / 2, y + h / 2, true)
    }
    if (ok) found.set(e.id, r!)
    else stale.push(e.id)
  }
  const result = { routes: found, stale }
  routeCache.set(g, result)
  return result
}

/**
 * True when a card covers another, or a route of the last layout now runs across a card or under one with its
 * label, for instance after a card grew as fields arrived. Either is a reason to arrange the canvas again.
 */
export function tangled(g: Graph) {
  return crowded(g) || routes(g).stale.length > 0
}

/** Stores what is drawn: cards where they are shown, and no route that is no longer drawn. Used after a drag. */
export function settle(g: Graph): Graph {
  const { graph } = arrange(g)
  const { stale } = routes(g)
  if (graph === g && !stale.length) return g
  return {
    ...graph,
    edges: stale.length
      ? graph.edges.map((e) => {
          if (!stale.includes(e.id)) return e
          const { route: _, ...rest } = e
          return rest
        })
      : graph.edges,
  }
}
