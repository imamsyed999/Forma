import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef } from 'react'
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  BaseEdge,
  EdgeLabelRenderer,
  Handle,
  MiniMap,
  Position,
  useInternalNode,
  useNodesState,
  useStore,
  type Edge,
  type EdgeProps,
  type InternalNode,
  type Node,
  type NodeProps,
} from '@xyflow/react'
import { CornerDownLeft, Eye, X } from 'lucide-react'
import { access, appIds, emptyApp, pageSize, routesOf, type Page } from '../../shared-code/app'
import type { Graph } from '../../shared-code/model'
import { useCanvas } from '../Canvas'
import { t, useArabic } from '../lang'
import { Wireframe } from './Wireframe'
import { detour, ENTRY, exit, head, labelOf, laneUnder, rounded, route, trim, type Box } from './board-route'
import './board.css'

type PageData = {
  page: Page
  roles: string[]
  homes: string[]
  everyone: boolean
  /** Hidden from the role the canvas is viewed as. */
  dim: boolean
  draft: boolean
}
type P = Node<PageData, 'page'>
type NavData = {
  /** Buttons and rows that open the target page, and those of the target that come back. */
  names: string[]
  back: string[]
  /** The block holding the first button, selected when the label is clicked. */
  block: string
  /** Heights on the source and target pages where the arrow leaves and arrives. */
  sy: number
  ty: number
  /** For arrows back to a page further left: the lowest edge of the pages in their way. */
  lane: number
  /** A clear run between the pages in the way, kept while both pages are where it was found. */
  via?: { x: number; y: number }
  at: [number, number, number, number]
  /** Many arrows: only those of the page in hand stand out. */
  quiet: boolean
  draft: boolean
  dim: boolean
}
type E = Edge<NavData, 'nav'>

/** Selection from inside pages and labels; it never changes, so pages do not redraw for it. */
const Pick = createContext<(id: string) => void>(() => {})
/** The page each block belongs to, for arrows to light up when a block is selected. */
const Owner = createContext(new Map<string, string>())

const PageNode = memo(({ data }: NodeProps<P>) => {
  const { page } = data
  const pick = useContext(Pick)
  const exporting = useCanvas((s) => s.exporting)
  const compact = useStore((s) => s.transform[2] < 0.46) && !exporting
  const active = useCanvas((s) => s.focus === page.id)
  // Only the page holding the selected block re-renders when the selection moves between blocks.
  const block = useCanvas((s) => (s.focus && page.blocks.some((b) => b.id === s.focus) ? s.focus : ''))
  const { w, h } = pageSize(page)
  return (
    <div
      className={
        'pg' +
        (page.type === 'modal' ? ' dialog' : '') +
        (page.stub ? ' stub' : '') +
        (data.draft ? ' draft' : '') +
        (active ? ' on' : '') +
        (data.dim ? ' dim' : '') +
        (compact ? ' far' : '')
      }
      style={{ width: w, height: h }}
    >
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <Wireframe
        page={page}
        roles={data.roles}
        homes={data.homes}
        everyone={data.everyone}
        compact={compact}
        focus={block}
        pick={pick}
      />
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  )
})

/** 1 when the arrow touches the page or block under the pointer or in focus, -1 when another one is, else 0. */
function useLight(id: string, from: string, to: string, owner: Map<string, string>) {
  return useCanvas((s) => {
    const on = [s.hover, s.focus].filter(Boolean).map((v) => owner.get(v) ?? v)
    if (!on.length) return 0
    return on.some((v) => v === id || v === from || v === to) ? 1 : -1
  })
}
const box = (n: InternalNode<P>): Box => ({
  x: n.internals.positionAbsolute.x,
  y: n.internals.positionAbsolute.y,
  w: n.measured.width ?? n.width ?? 0,
  h: n.measured.height ?? n.height ?? 0,
})
const reversed = <T,>(list: T[]) => list.slice().reverse()

/** A navigation arrow, drawn from the live page boxes so it follows a page while it is dragged. */
const NavEdge = memo(({ id, source, target, data }: EdgeProps<E>) => {
  useArabic()
  const pick = useContext(Pick),
    owner = useContext(Owner)
  const compact = useStore((s) => s.transform[2] < 0.46)
  const exporting = useCanvas((s) => s.exporting)
  const light = useLight(id, source, target, owner)
  const s = useInternalNode<P>(source),
    d = useInternalNode<P>(target)
  if (!s || !d || !data) return null
  const from = box(s),
    to = box(d)
  const still = [from.x, from.y, to.x, to.y].every((v, i) => Math.abs(v - data.at[i]) < 1)
  const path = route(from, to, data.sy, data.ty, data.lane, still ? data.via : undefined)
  const both = data.back.length > 0
  const lit = light === 1
  const faint = !lit && (light === -1 || data.quiet)
  const small = compact && !exporting
  // Arrows that return to a page further left are lighter, so the forward flow reads first.
  const color = lit ? '#6945ee' : faint ? '#c3c5d4' : path.back ? '#c4baf3' : '#a593ef'
  const line = both ? reversed(trim(reversed(trim(path.points, 6)), 6)) : trim(path.points, 6)
  const opacity = data.dim ? 0.22 : faint ? 0.75 : 1
  const forward = data.names.map(t).join(', '),
    back = data.back.map(t).join(', ')
  return (
    <>
      <BaseEdge
        id={id}
        path={rounded(line)}
        interactionWidth={16}
        style={{
          stroke: color,
          strokeWidth: (lit ? 2.4 : 1.8) * (small ? 2.2 : 1),
          opacity,
          strokeDasharray: path.back || data.draft ? '7 5' : undefined,
        }}
      />
      <path d={head(path.points, small ? 13 : 8)} fill={color} opacity={opacity} pointerEvents="none" />
      {both && (
        <path
          d={head(reversed(path.points), small ? 13 : 8)}
          fill={color}
          opacity={opacity}
          pointerEvents="none"
        />
      )}
      {!small && (
        <EdgeLabelRenderer>
          <button
            className={
              'navLabel nodrag nopan' +
              (lit ? ' lit' : '') +
              (faint ? ' faint' : '') +
              (data.dim ? ' dim' : '')
            }
            style={{
              transform:
                'translate(' +
                (path.start ? '0' : '-50%') +
                ',-50%) translate(' +
                path.label[0] +
                'px,' +
                path.label[1] +
                'px)',
            }}
            title={forward + (back ? '\n↩ ' + back : '')}
            onClick={() => pick(data.block)}
            onMouseEnter={() => useCanvas.setState({ hover: id })}
            onMouseLeave={() => useCanvas.setState({ hover: '' })}
          >
            <span dir="auto">{forward}</span>
            {both && (
              <small>
                <CornerDownLeft size={10} className="flip" />
                <span dir="auto">{back}</span>
              </small>
            )}
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  )
})
const nodeTypes = { page: PageNode },
  edgeTypes = { nav: NavEdge }
const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i])

/** The screens canvas: every page as a wireframe at its place, with arrows for the buttons that open pages. */
export function ScreensBoard({
  g,
  onEdit,
  inspect,
  readOnly,
  role,
  setRole,
  preview,
}: {
  g: Graph
  onEdit: (fn: (g: Graph) => Graph) => void
  inspect: (id: string) => void
  readOnly: boolean
  role: string
  setRole: (id: string) => void
  preview: (pageId: string) => void
}) {
  useArabic()
  // Each field on its own, so the pointer moving between pages does not redraw the board.
  const map = useCanvas((s) => s.map),
    tool = useCanvas((s) => s.tool),
    moving = useCanvas((s) => s.moving),
    exporting = useCanvas((s) => s.exporting)
  const app = useMemo(() => g.app ?? emptyApp(), [g.app])
  const viewing = app.roles.find((r) => r.id === role)
  // Pages the role in view may open; the others are dimmed.
  const visible = useMemo(
    () => (viewing ? new Set(access(app, viewing.id).pages.map((p) => p.id)) : undefined),
    [app, viewing],
  )
  const owner = useMemo(
    () => new Map(app.pages.flatMap((p) => p.blocks.map((b) => [b.id, p.id] as const))),
    [app],
  )
  const inspecting = useRef(inspect)
  inspecting.current = inspect
  const pick = useCallback((id: string) => {
    if (useCanvas.getState().tool === 'select') inspecting.current(id)
  }, [])
  // A page, block or arrow that is gone can no longer be under the pointer or in focus.
  const known = useRef(new Set<string>())
  useEffect(() => {
    const ids = appIds(app)
    for (const r of routesOf(app)) ids.add(r.id)
    const { hover, focus } = useCanvas.getState()
    if (hover && known.current.has(hover) && !ids.has(hover)) useCanvas.setState({ hover: '' })
    if (focus && known.current.has(focus) && !ids.has(focus)) useCanvas.setState({ focus: '' })
    known.current = ids
  }, [app])

  // Node objects are kept while their page and what is drawn of it stay the same, so only changed pages redraw.
  const cache = useRef(new Map<string, P>())
  const cards = useMemo(() => {
    const names = new Map(app.roles.map((r) => [r.id, r.name]))
    const next = new Map<string, P>()
    const list = app.pages.map((page): P => {
      const data: PageData = {
        page,
        roles: page.roles.flatMap((id) => names.get(id) ?? []),
        homes: app.roles.filter((r) => r.home === page.id).map((r) => r.name),
        everyone: !page.roles.length && app.roles.length > 0,
        dim: !!visible && !visible.has(page.id),
        draft: page.sources.includes('partial'),
      }
      const draggable = !readOnly && !page.locked && tool === 'select'
      const old = cache.current.get(page.id)
      const kept =
        old &&
        old.data.page === page &&
        old.draggable === draggable &&
        old.data.dim === data.dim &&
        old.data.everyone === data.everyone &&
        sameList(old.data.roles, data.roles) &&
        sameList(old.data.homes, data.homes)
      const { w, h } = pageSize(page)
      const node: P = kept
        ? old
        : {
            id: page.id,
            type: 'page',
            position: { x: page.x, y: page.y },
            width: w,
            height: h,
            draggable,
            data,
          }
      next.set(page.id, node)
      return node
    })
    cache.current = next
    return list
  }, [app, visible, readOnly, tool])
  const [nodes, setNodes, onNodesChange] = useNodesState<P>(cards)
  useEffect(
    () =>
      setNodes((ns) => {
        const selected = new Set(ns.filter((n) => n.selected).map((n) => n.id))
        return cards.map((n) => (selected.has(n.id) ? { ...n, selected: true } : n))
      }),
    [cards],
  )

  const edges = useMemo(() => {
    const routes = routesOf(app)
    const pages = new Map(app.pages.map((p) => [p.id, p]))
    const boxes = new Map(app.pages.map((p): [string, Box] => [p.id, { x: p.x, y: p.y, ...pageSize(p) }]))
    const all = [...boxes.values()]
    const pairs = new Map(routes.map((r) => [r.from + '>' + r.to, r]))
    const done = new Set<string>()
    const quiet = routes.length > 8
    const out: E[] = []
    for (const r of routes) {
      if (done.has(r.id)) continue
      let main = r,
        back = pairs.get(r.to + '>' + r.from)
      if (back) {
        // Buttons both ways between two pages make one arrow with two heads, drawn rightwards or else downwards.
        const a = boxes.get(r.from)!,
          b = boxes.get(r.to)!
        if (!(b.x > a.x + 1 || (Math.abs(b.x - a.x) <= 1 && b.y >= a.y))) [main, back] = [back, main]
        done.add(back.id)
      }
      done.add(main.id)
      const from = boxes.get(main.from)!,
        to = boxes.get(main.to)!,
        block = main.actions[0].block,
        sy = exit(pages.get(main.from)!, block)
      out.push({
        id: main.id,
        source: main.from,
        target: main.to,
        type: 'nav',
        data: {
          names: labelOf(main),
          back: labelOf(back),
          block,
          sy,
          ty: ENTRY,
          lane: to.x + to.w < from.x - 36 ? laneUnder(from, to, all) : 0,
          via: detour(from, to, sy, ENTRY, all),
          at: [from.x, from.y, to.x, to.y],
          quiet,
          draft: pages.get(main.from)!.sources.includes('partial'),
          dim: !!visible && !(visible.has(main.from) && visible.has(main.to)),
        },
      })
    }
    return out
  }, [app, visible])

  return (
    <div
      className={'board screensBoard ' + (moving ? 'moving ' : '') + (exporting ? 'exporting ' : '') + tool}
    >
      <Pick.Provider value={pick}>
        <Owner.Provider value={owner}>
          <ReactFlow<P, E>
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={onNodesChange}
            onNodeClick={(_, n) => pick(n.id)}
            onNodeDoubleClick={(_, n) => preview(n.id)}
            onEdgeClick={(_, e) => e.data && pick(e.data.block)}
            onPaneClick={() => inspect('')}
            onNodeDragStop={(_, _n, list) => {
              if (readOnly) return
              // Positions are stored once the drag ends, not on every frame.
              const moved = new Map(
                list.map((n) => [n.id, { x: Math.round(n.position.x), y: Math.round(n.position.y) }]),
              )
              onEdit((graph) =>
                graph.app
                  ? {
                      ...graph,
                      app: {
                        ...graph.app,
                        pages: graph.app.pages.map((p) => {
                          const at = moved.get(p.id)
                          return at && !p.locked && (at.x !== p.x || at.y !== p.y) ? { ...p, ...at } : p
                        }),
                      },
                    }
                  : graph,
              )
            }}
            onNodeMouseEnter={(_, n) => useCanvas.setState({ hover: n.id })}
            onNodeMouseLeave={() => useCanvas.setState({ hover: '' })}
            onEdgeMouseEnter={(_, e) => useCanvas.setState({ hover: e.id })}
            onEdgeMouseLeave={() => useCanvas.setState({ hover: '' })}
            nodesConnectable={false}
            zoomOnDoubleClick={false}
            deleteKeyCode={null}
            minZoom={0.12}
            maxZoom={2.5}
            proOptions={{ hideAttribution: true }}
            onlyRenderVisibleElements={!exporting && app.pages.length > 40}
          >
            <Background variant={BackgroundVariant.Dots} gap={22} size={1.24} color="#d5d6e3" />
            {map && (
              <MiniMap
                zoomable
                pannable
                position="bottom-right"
                nodeColor={(n) => ((n.data as PageData).dim ? '#eceef3' : '#d9d2fb')}
                nodeBorderRadius={6}
                maskColor="#ededf69c"
              />
            )}
          </ReactFlow>
        </Owner.Provider>
      </Pick.Provider>
      {viewing && !exporting && (
        <div className="asRole" role="status">
          <Eye size={15} />
          <span>
            {t('Viewing as')} <b dir="auto">{t(viewing.name)}</b>
          </span>
          <button
            aria-label={t('Stop viewing as this role')}
            title={t('Stop viewing as this role')}
            onClick={() => setRole('')}
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  )
}
