import { PAGE, pageSize, routesOf, type Page } from '../../shared-code/app'
import type { Graph } from '../../shared-code/model'
import type { ElkNode, ElkExtendedEdge } from 'elkjs/lib/elk-api'

/** Space between the columns of pages, and between pages in a column or a row. */
const LAYER = 140,
  GAP = 80
/**
 * Pages flow left to right along their buttons. Cycles are broken where the fewest arrows have to turn back (a
 * landing page comes before sign in even when described later); the order pages were described in breaks ties.
 */
const options = {
  'elk.algorithm': 'layered',
  'elk.direction': 'RIGHT',
  'elk.edgeRouting': 'ORTHOGONAL',
  'elk.layered.spacing.nodeNodeBetweenLayers': String(LAYER),
  'elk.spacing.nodeNode': String(GAP),
  'elk.spacing.componentComponent': String(LAYER),
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
  'elk.layered.cycleBreaking.strategy': 'GREEDY_MODEL_ORDER',
  'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
  'elk.layered.nodePlacement.bk.fixedAlignment': 'BALANCED',
}
type Box = { x: number; y: number; w: number; h: number }

/** Pages that move: every page that is not locked, split into those linked by a button and the others. */
function parts(g: Graph) {
  const pages = (g.app?.pages ?? []).filter((p) => !p.locked)
  const ids = new Set(pages.map((p) => p.id))
  const routes = routesOf(g.app ?? { roles: [], pages: [] }).filter((r) => ids.has(r.from) && ids.has(r.to))
  const linked = new Set(routes.flatMap((r) => [r.from, r.to]))
  return {
    pages,
    routes,
    connected: pages.filter((p) => linked.has(p.id)),
    loose: pages.filter((p) => !linked.has(p.id)),
  }
}

/** The layout request: the linked pages at their drawn sizes, one edge per pair of pages a button joins. */
export function screensGraph(g: Graph): ElkNode {
  const { connected, routes } = parts(g)
  const children: ElkNode[] = connected.map((p) => ({ id: p.id, ...size(p) }))
  const edges: ElkExtendedEdge[] = routes.map((r) => ({ id: r.id, sources: [r.from], targets: [r.to] }))
  return { id: 'screens', layoutOptions: options, children, edges }
}
const size = (p: Page) => {
  const { w, h } = pageSize(p)
  return { width: w, height: h }
}

/** Places the pages: the linked ones as laid out, the others in rows below them, locked pages where they are. */
export function applyScreens(g: Graph, tree: ElkNode): Graph {
  const app = g.app
  if (!app?.pages.length) return g
  const { pages, connected, loose } = parts(g)
  if (!pages.length) return g
  // The arrangement starts where the moving pages started, so the canvas does not jump.
  const origin = { x: Math.min(...pages.map((p) => p.x)), y: Math.min(...pages.map((p) => p.y)) }
  const at = new Map<string, Box>()
  const placed = (tree.children ?? []).filter((c) => c.x !== undefined && c.y !== undefined)
  if (placed.length === connected.length && placed.length) {
    const left = Math.min(...placed.map((c) => c.x!)),
      top = Math.min(...placed.map((c) => c.y!))
    for (const c of placed)
      at.set(c.id, { x: origin.x + c.x! - left, y: origin.y + c.y! - top, w: c.width ?? 0, h: c.height ?? 0 })
  } else grid(connected, origin, at)
  const boxes = [...at.values()]
  const right = boxes.length ? Math.max(...boxes.map((b) => b.x + b.w)) : origin.x
  const bottom = boxes.length ? Math.max(...boxes.map((b) => b.y + b.h)) : origin.y
  // Pages no button leads to or from: rows below, about as wide as the linked pages or a landscape block.
  const perRow = Math.max(4, Math.ceil(Math.sqrt(loose.length * 1.6)))
  const width = Math.max(right - origin.x, perRow * (PAGE.w + GAP) - GAP)
  let x = origin.x,
    y = boxes.length ? bottom + LAYER : origin.y,
    row = 0
  for (const p of loose) {
    const { w, h } = pageSize(p)
    if (x > origin.x && x + w > origin.x + width) {
      x = origin.x
      y += row + GAP
      row = 0
    }
    at.set(p.id, { x, y, w, h })
    x += w + GAP
    row = Math.max(row, h)
  }
  // Locked pages keep their place; the others go below them when they would cover one.
  const locked = app.pages.filter((p) => p.locked).map((p) => ({ x: p.x, y: p.y, ...pageSize(p) }))
  const covers = (a: Box, b: { x: number; y: number; w: number; h: number }) =>
    a.x < b.x + b.w + 40 && b.x < a.x + a.w + 40 && a.y < b.y + b.h + 40 && b.y < a.y + a.h + 40
  const moved = [...at.values()]
  if (locked.length && moved.some((a) => locked.some((b) => covers(a, b)))) {
    const shift = Math.max(...locked.map((b) => b.y + b.h)) + LAYER - Math.min(...moved.map((a) => a.y))
    for (const a of moved) a.y += shift
  }
  return {
    ...g,
    app: {
      ...app,
      pages: app.pages.map((p) => {
        const b = at.get(p.id)
        if (!b) return p
        const x = Math.round(b.x),
          y = Math.round(b.y)
        return x === p.x && y === p.y ? p : { ...p, x, y }
      }),
    },
  }
}
/** Rows of pages in their order, used when the layout engine is unavailable. */
function grid(pages: Page[], origin: { x: number; y: number }, at: Map<string, Box>) {
  let y = origin.y
  for (let i = 0; i < pages.length; i += 4) {
    const row = pages.slice(i, i + 4).map(pageSize)
    row.forEach((s, j) => at.set(pages[i + j].id, { x: origin.x + j * (PAGE.w + LAYER), y, ...s }))
    y += Math.max(...row.map((s) => s.h)) + GAP
  }
}

let elk: { layout: (g: ElkNode) => Promise<ElkNode> } | undefined
/** Arranges the pages left to right along their buttons. Only page positions change; it never throws. */
export async function layoutScreens(g: Graph): Promise<Graph> {
  if (!g.app?.pages.length) return g
  const tree = screensGraph(g)
  try {
    if (!tree.children?.length) return applyScreens(g, tree)
    if (!elk) {
      const [{ default: ELK }, { default: workerUrl }] = await Promise.all([
        import('elkjs/lib/elk-api'),
        import('elkjs/lib/elk-worker.min.js?url'),
      ])
      elk = new ELK({ workerUrl })
    }
    return applyScreens(g, await elk.layout(tree))
  } catch {
    // Without the engine (no worker, or a failed load) the linked pages are set out in rows instead.
    try {
      return applyScreens(g, { id: 'screens' })
    } catch {
      return g
    }
  }
}
