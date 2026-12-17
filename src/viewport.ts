import { type Graph, type Item, height, width, displayFields } from '../shared-code/model'
import { arrange, fan, size, routes } from './dock'
import { labelSize } from './labels'
import { t } from './lang'
export { fan }
export function arrangeFan(g: Graph) {
  const shape = fan(g)
  if (!shape || g.nodes.some((n) => n.locked || n.group) || shape.children.length > 5) return
  let offset = 0
  const rowY = height(shape.source, displayFields(g, shape.source).length) + 174
  const nodes = shape.children.map((n) => {
    const next = { ...n, x: offset, y: rowY }
    offset += width(n) + 80
    return next
  })
  const root = { ...shape.source, x: (offset - 80 - width(shape.source)) / 2, y: 0 }
  return { ...g, nodes: g.nodes.map((n) => nodes.find((x) => x.id === n.id) ?? root) }
}
export function portrait(g: Graph) {
  if (innerWidth >= 680 || g.nodes.length > 6 || g.nodes.length < 3) return false
  const shape = fan(g)
  return (
    !!shape &&
    shape.source.kind === 'kitchen' &&
    shape.children.every((n) => n.kind === 'branch' && !n.detail) &&
    g.edges.every((e) => e.fields.length <= 2) &&
    g.nodes.every((n) => !n.fields.length && !n.width && !n.group)
  )
}
/** The graph as drawn: the phone column, or chips docked beside their cards with no card covering another. */
export function scene(g: Graph) {
  if (!portrait(g)) return arrange(g).graph
  let row = 0
  return {
    ...g,
    nodes: g.nodes.map((n) => ({
      ...n,
      width: 338,
      x: n.kind === 'kitchen' ? 0 : 36,
      y: n.kind === 'kitchen' ? 0 : 220 + 165 * row++,
    })),
  }
}
/** Chips of each card as drawn; none on the phone column. */
export function docking(g: Graph): Pick<ReturnType<typeof arrange>, 'docks' | 'chips'> {
  return portrait(g) ? { docks: new Map(), chips: new Map() } : arrange(g)
}
export function cardHeight(n: Item, count: number, phone: boolean) {
  return phone && n.kind === 'branch' ? 134 : height(n, count)
}

export function bounds(graph: Graph) {
  const g = scene(graph),
    phone = portrait(graph),
    { docks } = docking(graph)
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  const include = (x: number, y: number) => {
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x)
    bottom = Math.max(bottom, y)
  }
  for (const n of g.nodes) {
    const chip = docks.has(n.id)
    include(n.x, n.y)
    include(
      n.x + (chip ? size(g, n, true).w : width(n)),
      n.y + (chip ? size(g, n, true).h : cardHeight(n, displayFields(g, n).length, phone)),
    )
  }
  // Links of the last layout can run outside the cards, with their labels beside them.
  if (!phone)
    for (const [id, r] of routes(graph).routes) {
      for (const [x, y] of r.points) include(x, y)
      const link = g.edges.find((e) => e.id === id)
      if (r.label && link) {
        const { w, h } = labelSize(t(link.name), true)
        include(r.label[0] - w / 2, r.label[1] - h / 2)
        include(r.label[0] + w / 2, r.label[1] + h / 2)
      }
    }
  for (const line of g.sketches ?? []) for (const [x, y] of line) include(x, y)
  return { left, top, right, bottom }
}
