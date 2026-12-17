import { arrangeFan } from './viewport'
import { clusters, size, CHIP } from './dock'
import { labelSize } from './labels'
import { t } from './lang'
import { displayFields, width, type Graph } from '../shared-code/model'
import type { ElkNode, ElkExtendedEdge } from 'elkjs/lib/elk-api'

/** Layered top-to-bottom layout: links get their own lanes, and each label a place of its own. */
const options = {
  'elk.algorithm': 'layered',
  'elk.direction': 'DOWN',
  'elk.edgeRouting': 'ORTHOGONAL',
  'elk.layered.spacing.nodeNodeBetweenLayers': '34',
  'elk.layered.spacing.edgeNodeBetweenLayers': '20',
  'elk.layered.spacing.edgeEdgeBetweenLayers': '14',
  'elk.spacing.nodeNode': '64',
  'elk.spacing.edgeNode': '26',
  'elk.spacing.edgeEdge': '18',
  'elk.spacing.edgeLabel': '6',
  'elk.spacing.componentComponent': '110',
  'elk.edgeLabels.inline': 'true',
  'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
  'elk.layered.nodePlacement.bk.fixedAlignment': 'BALANCED',
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
  'elk.layered.thoroughness': '12',
}
const round = (v: number) => Math.round(v * 10) / 10

/** The layout request: every card with its chips as one box, linked from the centre of its bottom to the top. */
export function elkGraph(g: Graph) {
  const { docks, boxes, byId } = clusters(g)
  const hidden = (to: string, fields: Graph['edges'][number]['fields']) => {
    const shown = displayFields(g, byId.get(to)!)
    return fields.some((f) => !shown.includes(f))
  }
  const children: ElkNode[] = [...boxes].map(([id, b]) => ({
    id,
    width: b.w,
    height: b.h,
    layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
    ports: [
      {
        id: id + '|in',
        x: b.card.w / 2,
        y: 0,
        width: 0,
        height: 0,
        layoutOptions: { 'elk.port.side': 'NORTH' },
      },
      {
        id: id + '|out',
        x: b.card.w / 2,
        y: b.h,
        width: 0,
        height: 0,
        layoutOptions: { 'elk.port.side': 'SOUTH' },
      },
    ],
  }))
  const edges: ElkExtendedEdge[] = g.edges
    .filter((e) => !docks.has(e.from) && !docks.has(e.to))
    .map((e) => ({
      id: e.id,
      sources: [e.from + '|out'],
      targets: [e.to + '|in'],
      labels: [
        {
          id: e.id + '|label',
          text: e.name,
          ...(({ w, h }) => ({ width: w, height: h }))(labelSize(t(e.name), hidden(e.to, e.fields))),
          // Both are read from the label itself: centred on its link, and the link runs through it.
          layoutOptions: { 'elk.edgeLabels.placement': 'CENTER', 'elk.edgeLabels.inline': 'true' },
        },
      ],
    }))
  return { id: 'graph', layoutOptions: options, children, edges } satisfies ElkNode
}

/** Positions from the layout, chips beside their card, and the routes drawn for each link. */
export function applyLayout(g: Graph, tree: ElkNode): Graph {
  const { chips, boxes, byId } = clusters(g)
  const at = new Map<string, { x: number; y: number }>()
  for (const c of tree.children ?? []) {
    if (c.x === undefined || c.y === undefined) continue
    at.set(c.id, { x: round(c.x), y: round(c.y) })
    let y = round(c.y)
    for (const id of chips.get(c.id) ?? []) {
      at.set(id, { x: round(c.x + width(byId.get(c.id)!) + CHIP.dock), y })
      y += size(g, byId.get(id)!, true).h + CHIP.gap
    }
  }
  const routes = new Map<string, NonNullable<Graph['edges'][number]['route']>>()
  for (const e of (tree.edges ?? []) as ElkExtendedEdge[]) {
    const s = e.sections?.[0],
      link = g.edges.find((l) => l.id === e.id)
    if (!s || !link) continue
    const from = at.get(link.from),
      source = byId.get(link.from)!
    if (!from) continue
    const points = [s.startPoint, ...(s.bendPoints ?? []), s.endPoint].map((p) => [round(p.x), round(p.y)])
    // The box can be taller than the card when its chips reach lower: the link starts at the card itself.
    const card = size(g, source, false).h,
      box = boxes.get(link.from)!.h
    if (box > card) points[0] = [points[0][0], round(from.y + card)]
    // Ends exactly at the centres of the cards, and runs that are meant to be straight stay straight.
    const to = at.get(link.to)
    points[0][0] = round(from.x + width(source) / 2)
    if (to) points[points.length - 1][0] = round(to.x + width(byId.get(link.to)!) / 2)
    for (let i = 1; i < points.length; i++)
      for (const k of [0, 1])
        if (Math.abs(points[i][k] - points[i - 1][k]) < 1) points[i][k] = points[i - 1][k]
    const n = points.length
    if (n > 2 && Math.abs(points[n - 2][0] - points[n - 1][0]) < 1) points[n - 2][0] = points[n - 1][0]
    const label = e.labels?.[0]
    routes.set(e.id, {
      points: tidy(points as [number, number][]),
      label:
        label?.x !== undefined && label.y !== undefined
          ? [round(label.x + (label.width ?? 0) / 2), round(label.y + (label.height ?? 0) / 2)]
          : undefined,
    })
  }
  return {
    ...g,
    nodes: g.nodes.map((n) => ({ ...n, ...at.get(n.id) })),
    edges: g.edges.map((e) => {
      const route = routes.get(e.id)
      if (route) return { ...e, route }
      const { route: _, ...rest } = e
      return rest
    }),
  }
}
/** Drops repeated points and points in the middle of a straight run. */
function tidy(points: [number, number][]) {
  const out: [number, number][] = []
  for (const p of points) {
    const a = out[out.length - 1],
      b = out[out.length - 2]
    if (a && a[0] === p[0] && a[1] === p[1]) continue
    if (a && b && ((a[0] === b[0] && a[0] === p[0]) || (a[1] === b[1] && a[1] === p[1])))
      out[out.length - 1] = p
    else out.push(p)
  }
  return out
}

let elk: { layout: (g: ElkNode) => Promise<ElkNode> } | undefined
export async function layout(g: Graph): Promise<Graph> {
  const fan = arrangeFan(g)
  if (fan) return { ...fan, edges: fan.edges.map(({ route: _, ...e }) => e) }
  if (!elk) {
    const [{ default: ELK }, { default: workerUrl }] = await Promise.all([
      import('elkjs/lib/elk-api'),
      import('elkjs/lib/elk-worker.min.js?url'),
    ])
    elk = new ELK({ workerUrl })
  }
  return applyLayout(g, await elk.layout(elkGraph(g)))
}
