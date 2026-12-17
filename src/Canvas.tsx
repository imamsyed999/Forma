import { Sketch } from './Sketch'
import { suggest } from './suggestions'
import { t, useArabic } from './lang'
import { artwork, fieldArt } from './artwork'
import { Lightbulb, X } from 'lucide-react'
import { Fragment, memo, useMemo, useState, useCallback, useEffect, useRef } from 'react'
import {
  ReactFlow,
  Position,
  Handle,
  Background,
  BackgroundVariant,
  useStore,
  EdgeLabelRenderer,
  BaseEdge,
  MiniMap,
  useUpdateNodeInternals,
  NodeResizeControl,
  useNodesState,
  useInternalNode,
  getSmoothStepPath,
  type EdgeProps,
  type Node,
  type NodeProps,
  type Edge,
  type Connection,
} from '@xyflow/react'
import { motion } from 'motion/react'
import {
  Ellipsis,
  Factory,
  Store,
  Truck,
  Clock3,
  Package,
  Users,
  Workflow,
  Monitor,
  Database,
  Diamond,
  DollarSign,
  Zap,
  StickyNote,
  Warehouse,
  LockKeyhole,
  ArrowDown,
  MoveDiagonal2,
  Layers3,
  ArrowRight,
  ArrowLeft,
} from 'lucide-react'
import {
  displayFields,
  visibleRows,
  width,
  type Item,
  type Graph,
  type Link,
  type Kind,
  uid,
} from '../shared-code/model'
import { create } from 'zustand'
import { portrait, scene, cardHeight, docking } from './viewport'
import { spreadLabels, labelSize } from './labels'
import { CHIP, chipHeight, chipRows, routes as routed, settle } from './dock'
import { tones, toneStyle, lighten } from './tones'
import '@xyflow/react/dist/style.css'
export const icons = {
  branch: Store,
  kitchen: Factory,
  person: Users,
  process: Workflow,
  product: Package,
  system: Monitor,
  data: Database,
  decision: Diamond,
  payment: DollarSign,
  automation: Zap,
  note: StickyNote,
  warehouse: Warehouse,
}
export const names: Record<Kind, string> = {
  branch: 'Branch',
  kitchen: 'Production',
  person: 'Person',
  process: 'Process',
  product: 'Product',
  system: 'System',
  data: 'Data',
  decision: 'Decision',
  payment: 'Payment',
  automation: 'Automation',
  note: 'Note',
  warehouse: 'Warehouse',
}
export type Tool = 'select' | 'pan' | 'connect' | 'group' | 'sketch'
export const useCanvas = create<{
  tool: Tool
  map: boolean
  focus: string
  /** The card or link under the pointer; its links are highlighted. */
  hover: string
  exporting: boolean
  moving: boolean
  anim: boolean
  set: (s: Partial<ReturnType<typeof state>>) => void
}>((set) => ({ ...state(), set }))
function state() {
  return {
    tool: 'select' as Tool,
    map: false,
    focus: '',
    hover: '',
    exporting: false,
    moving: false,
    anim: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  }
}
export type N = Node<
  {
    hint?: string
    act: (accept: boolean) => void
    n: Item
    phone: boolean
    source: boolean
    fields: Item['fields']
    draft: boolean
    rename: (id: string, name: string) => void
    readonly: boolean
    detail: (id: string) => void
  },
  'entity'
>
/** A card linked to one other card only, drawn as a chip docked beside that card. */
type C = Node<
  {
    n: Item
    fields: Item['fields']
    /** The links to the card it is docked to. */
    links: Link[]
    /** How many details of those links the receiving card does not list. */
    hidden: number
    parent: string
    draft: boolean
    readonly: boolean
    rename: (id: string, name: string) => void
    detail: (id: string) => void
  },
  'chip'
>
/** The short connector between a card and one of its chips. */
type T = Edge<{ link: Link; parent: Item; chip: Item }, 'tether'>
type E = Edge<
  {
    link: Link
    /** The path from the last automatic layout, while both cards are where it left them. */
    route?: { points: [number, number][]; label?: [number, number] }
    /** Colour of the source card. */
    tone: string
    /** Many links: only highlighted ones animate. */
    quiet: boolean
    /** Data fields of this link that the recipient card does not list. */
    hidden: number
    first: boolean
    sourceItem: Item
    targetItem: Item
    phone: boolean
    draft: boolean
    /** Moves the label along its route, clear of other labels. */
    shift?: { dx: number; dy: number }
    detail: (id: string) => void
  },
  'flow'
>
export function Art({ n }: { n: Item }) {
  const icon = artwork(n.name)
  const I = icon ?? icons[n.kind]
  if (
    !icon &&
    (n.kind === 'kitchen' ||
      (n.kind === 'branch' && /Downtown|Marina|Jumeirah|coffee|café|مقهى/i.test(n.name)))
  )
    return (
      <div
        className={'sprite s' + (n.kind === 'branch' ? 1 + ((n.variant - 1) % 3) : 0)}
        role="img"
        aria-label={t(names[n.kind])}
      />
    )
  return (
    <div className={'art ' + n.kind}>
      <I size={29} />
    </div>
  )
}
const datum = (f: Item['fields'][number]) => t(f.name) + ' ' + (t(f.value) || '—')
function Field({ field }: { field: Item['fields'][number] }) {
  const [I, tone] = fieldArt(field)
  const name = t(field.name),
    value = t(field.value) || '—'
  return (
    <div
      className="field"
      title={[name, value, field.rule && t(field.rule), field.required && t('Required')]
        .filter(Boolean)
        .join(' · ')}
    >
      <I size={18} className={tone} />
      <span dir="auto">{name}</span>
      {field.required && <i className="req" />}
      <b key={field.value} dir="auto">
        {value}
      </b>
    </div>
  )
}
const Entity = memo(({ data, selected }: NodeProps<N>) => {
  useArabic()
  const { n, fields, draft, readonly, rename, detail } = data
  const [edit, editName] = useState(false)
  const I = icons[n.kind],
    branch = n.kind === 'branch',
    kitchen = n.kind === 'kitchen'
  const rows = visibleRows(fields.length),
    shown = fields.length > rows ? rows - 1 : rows
  const select = useCanvas((s) => s.focus === n.id)
  const anim = useCanvas((s) => s.anim)
  const connect = useCanvas((s) => s.tool === 'connect')
  return (
    <motion.div
      initial={anim ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.24 }}
      style={toneStyle(n.kind)}
      className={
        'entity ' +
        n.kind +
        ' v' +
        (((n.variant - 1) % 3) + 1) +
        (data.phone ? ' phone' : '') +
        (draft ? ' draft' : '') +
        (select || selected ? ' active' : '')
      }
    >
      <Handle
        type="target"
        position={data.phone && branch ? Position.Left : Position.Top}
        className={connect ? 'show' : ''}
        isConnectable={!readonly && !n.locked}
      />
      {data.hint && (
        <div className="idea nodrag nopan" onClick={(e) => e.stopPropagation()}>
          <button aria-label={t('Suggestion')} onClick={(e) => e.currentTarget.focus()}>
            <Lightbulb size={16} />
          </button>
          <div className="ideaBody">
            <strong>{t(n.name)}</strong>
            <p>{t(data.hint)}</p>
            {!draft && (
              <div className="row">
                <button onClick={() => data.act(true)}>{t('Add to brief')}</button>
                <button aria-label={t('Dismiss')} onClick={() => data.act(false)}>
                  <X size={16} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      {n.group && (
        <div className="groupTitle">
          <Layers3 size={13} />
          {n.group}
        </div>
      )}
      <div className="nodeText">
        <Art n={n} />
        <div className="meta">
          <div className="tag">
            {!branch && <I size={13} strokeWidth={2.1} />}
            {t(names[n.kind])}
            {branch ? ' ' + String(n.variant).padStart(2, '0') : ''}
          </div>
          {edit ? (
            <input
              autoFocus
              defaultValue={t(n.name)}
              maxLength={160}
              className="nodrag nameEdit"
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
                if (e.key === 'Escape') editName(false)
              }}
              onBlur={(e) => {
                editName(false)
                if (e.target.value.trim() && e.target.value.trim() !== t(n.name))
                  rename(n.id, e.target.value.trim())
              }}
            />
          ) : (
            <h2
              title={t(n.name)}
              dir="auto"
              onDoubleClick={(e) => {
                e.stopPropagation()
                if (!readonly && !n.locked) editName(true)
              }}
            >
              {t(n.name)}
            </h2>
          )}
          {n.detail && (
            <div className="desc" title={t(n.detail)}>
              {kitchen && <Clock3 size={15} />}
              <span dir="auto">{t(n.detail)}</span>
            </div>
          )}
        </div>
      </div>
      <button
        className="more nodrag"
        aria-label={t('Details for') + ' ' + t(n.name)}
        onClick={(e) => {
          e.stopPropagation()
          detail(n.id)
        }}
      >
        {n.locked ? <LockKeyhole size={14} /> : <Ellipsis size={19} />}
      </button>
      {fields.length > 0 && (
        <div className="fields">
          {fields.slice(0, shown).map((field, i) => (
            <Field key={i} field={field} />
          ))}
          {shown < fields.length && (
            <button
              className="extra nodrag"
              onClick={(e) => {
                e.stopPropagation()
                detail(n.id)
              }}
            >
              <i>+{fields.length - shown}</i>
              <span>{t('More fields')}</span>
            </button>
          )}
        </div>
      )}
      {selected && !readonly && !data.phone && !n.locked && (
        <NodeResizeControl
          minWidth={235}
          maxWidth={900}
          resizeDirection="horizontal"
          style={{ background: 'transparent', border: 'none' }}
        >
          <MoveDiagonal2 size={16} className="resizer" />
        </NodeResizeControl>
      )}
      <Handle
        type="source"
        position={Position.Bottom}
        className={connect || data.source ? 'show' : ''}
        isConnectable={!readonly && !n.locked}
      />
    </motion.div>
  )
})
/** 1 when a link touches the card or link under the pointer or in focus, -1 when another one is, else 0. */
function useLight(id: string, from: string, to: string) {
  return useCanvas((s) => {
    const on = [s.hover, s.focus].filter(Boolean)
    if (!on.length) return 0
    return on.some((v) => v === id || v === from || v === to) ? 1 : -1
  })
}
/** An SVG path through right-angled `points`, with rounded corners. */
function rounded(points: [number, number][], radius = 16) {
  // Sub-pixel differences are rounding, not turns.
  const sign = (v: number) => (Math.abs(v) < 0.5 ? 0 : Math.sign(v))
  let d = 'M' + points[0][0] + ',' + points[0][1]
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i - 1],
      [x, y] = points[i],
      [nx, ny] = points[i + 1]
    const r = Math.min(radius, Math.hypot(x - px, y - py) / 2, Math.hypot(nx - x, ny - y) / 2)
    d +=
      ' L' +
      (x - sign(x - px) * r) +
      ',' +
      (y - sign(y - py) * r) +
      ' Q' +
      x +
      ',' +
      y +
      ' ' +
      (x + sign(nx - x) * r) +
      ',' +
      (y + sign(ny - y) * r)
  }
  const [lx, ly] = points[points.length - 1]
  return d + ' L' + lx + ',' + ly
}
/** The middle of the longest run of a path. */
function middle(points: [number, number][]) {
  let best = [points[0][0], points[0][1]],
    length = -1
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1],
      [bx, by] = points[i]
    const l = Math.abs(bx - ax) + Math.abs(by - ay)
    if (l > length) {
      length = l
      best = [(ax + bx) / 2, (ay + by) / 2]
    }
  }
  return best
}
const Chip = memo(({ data, selected }: NodeProps<C>) => {
  useArabic()
  const { n, fields, links, hidden, draft, readonly, rename, detail } = data
  const [edit, editName] = useState(false)
  const I = icons[n.kind]
  const rows = chipRows(fields.length),
    shown = fields.length > rows ? rows - 1 : rows
  const select = useCanvas((s) => s.focus === n.id)
  const anim = useCanvas((s) => s.anim)
  const connect = useCanvas((s) => s.tool === 'connect')
  return (
    <motion.div
      initial={anim ? { opacity: 0, x: -10 } : false}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.24 }}
      style={toneStyle(n.kind)}
      className={'chip ' + n.kind + (draft ? ' draft' : '') + (select || selected ? ' active' : '')}
    >
      <Handle
        type="target"
        position={Position.Left}
        className={connect ? 'show' : ''}
        isConnectable={!readonly && !n.locked}
      />
      <div className="chipHead">
        <div className="chipArt" title={t(names[n.kind])}>
          <I size={16} strokeWidth={2.1} />
        </div>
        <div className="chipMeta">
          {edit ? (
            <input
              autoFocus
              defaultValue={t(n.name)}
              maxLength={160}
              className="nodrag nameEdit"
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
                if (e.key === 'Escape') editName(false)
              }}
              onBlur={(e) => {
                editName(false)
                if (e.target.value.trim() && e.target.value.trim() !== t(n.name))
                  rename(n.id, e.target.value.trim())
              }}
            />
          ) : (
            <h3
              title={t(n.name) + (n.detail ? '\n' + t(n.detail) : '')}
              dir="auto"
              onDoubleClick={(e) => {
                e.stopPropagation()
                if (!readonly && !n.locked) editName(true)
              }}
            >
              {t(n.name)}
            </h3>
          )}
          <button
            className="chipLink nodrag"
            title={links.map((l) => t(l.name)).join(' · ')}
            onClick={(e) => {
              e.stopPropagation()
              if (links[0]) detail(links[0].id)
            }}
          >
            {/* From the chip's side: an arrow left points at the card it is docked to. */}
            {links.map((l, i) => (
              <Fragment key={l.id}>
                {i > 0 && <span aria-hidden="true">·</span>}
                {l.from === n.id ? <ArrowLeft size={12} /> : <ArrowRight size={12} />}
                <span dir="auto">{t(l.name)}</span>
              </Fragment>
            ))}
            {hidden > 0 && <em aria-hidden="true">{hidden}</em>}
          </button>
        </div>
        <button
          className="more nodrag"
          aria-label={t('Details for') + ' ' + t(n.name)}
          onClick={(e) => {
            e.stopPropagation()
            detail(n.id)
          }}
        >
          {n.locked ? <LockKeyhole size={13} /> : <Ellipsis size={17} />}
        </button>
      </div>
      {fields.length > 0 && (
        <div className="chipFields">
          {fields.slice(0, shown).map((f, i) => (
            <div key={i} className="chipField" title={datum(f)}>
              <span dir="auto">{t(f.name)}</span>
              <b key={f.value} dir="auto">
                {t(f.value) || '—'}
              </b>
            </div>
          ))}
          {shown < fields.length && (
            <button
              className="chipField extra nodrag"
              onClick={(e) => {
                e.stopPropagation()
                detail(n.id)
              }}
            >
              <span>
                +{fields.length - shown} {t('More fields')}
              </span>
            </button>
          )}
        </div>
      )}
      <Handle
        type="source"
        position={Position.Right}
        className={connect ? 'show' : ''}
        isConnectable={!readonly && !n.locked}
      />
    </motion.div>
  )
})
const Tether = memo(({ id, data, selected }: EdgeProps<T>) => {
  const { link, parent, chip } = data!
  const light = useLight(id, link.from, link.to)
  const active = useCanvas((s) => s.focus === id)
  const lit = light === 1 || selected || active
  // Live boxes of the card and the chip, so the connector follows while the card is dragged.
  const p = useInternalNode(parent.id),
    c = useInternalNode(chip.id)
  const right = (p?.internals.positionAbsolute.x ?? parent.x) + (p?.measured.width ?? width(parent)),
    start = (p?.internals.positionAbsolute.y ?? parent.y) + 27,
    end = (c?.internals.positionAbsolute.y ?? chip.y) + 27,
    left = c?.internals.positionAbsolute.x ?? chip.x,
    spine = right + 14,
    dir = Math.sign(end - start),
    r = Math.min(10, Math.abs(end - start) / 2)
  const path =
    Math.abs(end - start) < 1
      ? 'M' + right + ',' + end + ' H' + left
      : [
          'M',
          right,
          start,
          'H',
          spine - r,
          'Q',
          spine,
          start,
          spine,
          start + dir * r,
          'V',
          end - dir * r,
          'Q',
          spine,
          end,
          spine + r,
          end,
          'H',
          left,
        ].join(' ')
  const tone = tones[chip.kind].tone
  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        interactionWidth={14}
        style={{
          stroke: lit ? tone : lighten(tone, 0.45),
          strokeWidth: lit ? 2.4 : 1.7,
          opacity: light === -1 && !lit ? 0.35 : 1,
          strokeDasharray: link.sources.includes('partial') ? '5 4' : undefined,
        }}
      />
      <circle cx={right} cy={start} r={3} fill={lit ? tone : lighten(tone, 0.45)} pointerEvents="none" />
    </>
  )
})
const Flow = memo(
  ({
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    data,
    selected,
  }: EdgeProps<E>) => {
    useArabic()
    const tiny = useStore((state) => state.transform[2] < 0.4)
    const link = data!.link
    const light = useLight(id, link.from, link.to)
    const active = useCanvas((s) => s.focus === id),
      lit = active || selected || light === 1,
      anim =
        useCanvas((s) => s.anim && !s.exporting) && (!tiny || active || selected) && (!data!.quiet || lit)
    const [route, labelX, labelY] = getSmoothStepPath({
      sourceX,
      sourceY,
      targetX,
      targetY: targetY - 5,
      sourcePosition,
      targetPosition,
      borderRadius: 36,
      offset: 28,
      centerY: (sourceY + targetY) / 2,
    })
    const phone = data!.phone
    // The stored route is used while both cards are where it ends; while one is dragged the default path follows.
    const stored = phone ? undefined : data!.route
    const tip = stored?.points[stored.points.length - 1]
    const routed =
      stored &&
      tip &&
      Math.abs(sourceX - stored.points[0][0]) < 1.5 &&
      Math.abs(sourceY - stored.points[0][1]) < 12 &&
      Math.abs(targetX - tip[0]) < 1.5 &&
      Math.abs(targetY - tip[1]) < 12
        ? stored
        : undefined
    const horizontal =
      !routed &&
      !phone &&
      !!data &&
      data.sourceItem.y === data.targetItem.y &&
      Math.abs(sourceX - targetX) > width(data.sourceItem) / 2 + width(data.targetItem) / 2 + 30
    const dir = sourceX < targetX ? 1 : -1
    const left = sourceX + (width(data!.sourceItem) / 2) * dir
    const right = targetX - (width(data!.targetItem) / 2) * dir
    // A routed link ends at the top centre of its card; the line stops under the arrow's tip.
    const end = routed ? routed.points[routed.points.length - 1] : [targetX, targetY]
    const mid = routed ? middle(routed.points) : [0, 0]
    const x = routed
      ? (routed.label?.[0] ?? mid[0])
      : horizontal
        ? (left + right) / 2
        : labelX + (data?.shift?.dx ?? 0)
    const y = routed
      ? (routed.label?.[1] ?? mid[1])
      : horizontal
        ? targetY + 46
        : labelY + (data?.shift?.dy ?? 0)
    const path = routed
      ? rounded([...routed.points.slice(0, -1), [end[0], end[1] - 5]])
      : horizontal
        ? 'M' + left + ',' + y + ' H' + (right - 9 * dir)
        : phone
          ? 'M169,' +
            sourceY +
            ' V164 Q169,184 149,184 H22 Q2,184 2,204 V' +
            (targetY - 16) +
            ' Q2,' +
            targetY +
            ' 18,' +
            targetY +
            ' H29'
          : route
    const delivery = /delivery|sends|suppl|ship|transfer|نقل|توصيل|توريد/i.test(link.name)
    const title =
      [t(link.name), ...link.fields.map(datum)].join(' · ') + (link.detail ? '\n' + t(link.detail) : '')
    return (
      <>
        <BaseEdge
          path={path}
          id={id}
          interactionWidth={22}
          style={{
            stroke: lit ? data!.tone : lighten(data!.tone, 0.3),
            strokeWidth: lit ? 3 : 2.1,
            opacity: light === -1 && !lit ? 0.22 : 1,
            strokeDasharray: data?.draft ? '7 5' : undefined,
          }}
        />
        {horizontal && <circle cx={left} cy={y} r="4" fill="white" stroke={data!.tone} strokeWidth="2" />}
        {anim && (
          <path
            d={path}
            fill="none"
            stroke={data!.tone}
            strokeWidth="3"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray="9 91"
            pointerEvents="none"
          >
            <animate attributeName="stroke-dashoffset" from="9" to="-91" dur="3s" repeatCount="indefinite" />
          </path>
        )}
        {anim && (
          <g pointerEvents="none">
            {delivery && link.fields.length > 0 && !phone ? (
              <g>
                <rect x="-11" y="-11" width="22" height="22" rx="6" fill="#fff" stroke="#dcd3ff" />
                <path
                  d="M-7-4 0-8 7-4V4L0 8-7 4Z"
                  fill="#efa54f"
                  stroke="#bb7727"
                  strokeWidth=".7"
                  strokeLinejoin="round"
                />
                <path d="M-7-4 0-8 7-4 0 0Z" fill="#ffcf89" />
                <path d="M0 0 7-4V4L0 8Z" fill="#d68632" />
                <path d="M-4-6 3  -2V2" fill="none" stroke="#fff2c2" strokeWidth="2" />
              </g>
            ) : (
              <circle r="4.1" fill={data!.tone} stroke="white" />
            )}
            <animateMotion
              dur={'3s'}
              begin={'0s'}
              repeatCount="indefinite"
              path={path}
              keyPoints="0;1;1"
              keyTimes="0;0.97;1"
              calcMode="linear"
            />
            <animate
              attributeName="opacity"
              values="0;1;1;0;0"
              keyTimes="0;.04;.92;.97;1"
              dur={'3s'}
              begin={'0s'}
              repeatCount="indefinite"
            />
          </g>
        )}
        <path
          d={
            horizontal
              ? 'M' + (right - dir * 12) + ' ' + (y - 5) + ' l' + dir * 7 + ' 5 ' + -dir * 7 + ' 5Z'
              : phone
                ? 'M23 ' + (targetY - 5) + ' l7 5 -7 5Z'
                : 'M' + (end[0] - 5) + ' ' + (end[1] - 7) + ' l5 7 5 -7Z'
          }
          fill={lit ? data!.tone : lighten(data!.tone, 0.3)}
          stroke={lit ? data!.tone : lighten(data!.tone, 0.3)}
          opacity={light === -1 && !lit ? 0.22 : 1}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <EdgeLabelRenderer>
          {(!phone || data!.first) && (
            <button
              style={{
                ...toneStyle(data!.sourceItem.kind),
                transform:
                  'translate(-50%,-50%) translate(' +
                  (phone ? 100 : x) +
                  'px,' +
                  (phone ? 184 : horizontal ? y - 24 : y) +
                  'px)',
              }}
              className={
                'edgeLabel nodrag nopan ' + (active ? 'active' : '') + (light === -1 && !lit ? ' dim' : '')
              }
              title={title}
              onClick={() => data!.detail(id)}
            >
              {horizontal ? null : delivery ? <Truck size={16} /> : <ArrowDown size={15} />}
              <span dir="auto">{t(link.name)}</span>
              {data!.hidden > 0 && <em aria-hidden="true">{data!.hidden}</em>}
            </button>
          )}
        </EdgeLabelRenderer>
      </>
    )
  },
)
const nodeTypes = { entity: Entity, chip: Chip },
  edgeTypes = { flow: Flow, tether: Tether }
export function Board({
  g,
  onEdit,
  inspect,
  readOnly,
  selectGroup,
}: {
  g: Graph
  onEdit: (fn: (graph: Graph) => Graph) => void
  inspect: (id: string) => void
  readOnly: boolean
  selectGroup: (ids: string[]) => void
}) {
  const { map, tool, moving, exporting } = useCanvas()
  const compact = useStore((state) => state.transform[2] < 0.46)
  const rename = useCallback(
    (id: string, name: string) =>
      onEdit((g) => ({ ...g, nodes: g.nodes.map((n) => (n.id === id ? { ...n, name, locked: true } : n)) })),
    [onEdit],
  )
  const updateNodes = useUpdateNodeInternals()
  const [viewport, setViewport] = useState(innerWidth)
  useEffect(() => {
    const resized = () => setViewport(innerWidth)
    window.addEventListener('resize', resized)
    return () => window.removeEventListener('resize', resized)
  }, [])
  const phone = portrait(g)
  useEffect(() => {
    updateNodes(g.nodes.map((n) => n.id))
  }, [phone])
  const [dismissed, dismiss] = useState('')
  const hint = useMemo(() => (readOnly || exporting ? undefined : suggest(g)), [g, readOnly, exporting])
  // Fields each card lists, including those it shows on behalf of a single incoming link.
  const listed = useMemo(() => new Map(g.nodes.map((n) => [n.id, displayFields(g, n)])), [g])
  const outgoing = useMemo(() => {
    const positions = new Map(g.nodes.map((n) => [n.id, n.y]))
    return new Set(g.edges.filter((e) => positions.get(e.from) !== positions.get(e.to)).map((e) => e.from))
  }, [g])
  // Cards as drawn: chips docked beside their card, no card over another.
  // scene() and docking() also depend on the window width, through the phone layout.
  const drawn = useMemo(() => scene(g), [g, phone])
  const { docks, chips } = useMemo(() => docking(g), [g, phone])
  // A card or link that is gone can no longer be under the pointer or in focus.
  useEffect(() => {
    const { hover, focus } = useCanvas.getState()
    const present = (id: string) => g.nodes.some((n) => n.id === id) || g.edges.some((e) => e.id === id)
    if (hover && !present(hover)) useCanvas.setState({ hover: '' })
    if (focus && !present(focus)) useCanvas.setState({ focus: '' })
  }, [g])
  const cards = useMemo(
    () =>
      drawn.nodes.map((n): N | C => {
        const fields = listed.get(n.id) ?? displayFields(g, n)
        const dock = docks.get(n.id)
        if (dock)
          return {
            id: n.id,
            position: { x: n.x, y: n.y },
            type: 'chip' as const,
            width: CHIP.w,
            height: chipHeight(fields.length),
            draggable: false,
            data: {
              n,
              fields,
              links: dock.links,
              hidden: dock.links.reduce(
                (sum, l) => sum + l.fields.filter((f) => !(listed.get(l.to) ?? []).includes(f)).length,
                0,
              ),
              parent: dock.parent,
              draft: n.sources.includes('partial'),
              readonly: readOnly,
              rename,
              detail: inspect,
            },
          }
        return {
          id: n.id,
          position: { x: n.x, y: n.y },
          type: 'entity' as const,
          width: width(n),
          height: cardHeight(n, fields.length, phone),
          draggable: !phone && !readOnly && !n.locked && tool === 'select',
          data: {
            n,
            phone,
            hint: hint?.id === n.id && dismissed !== hint.source ? hint.question : undefined,
            act: (yes: boolean) => {
              if (!hint || readOnly) return
              dismiss(hint.source)
              if (yes)
                onEdit((graph) => ({
                  ...graph,
                  questions: [
                    ...graph.questions,
                    { id: uid(), source: hint.source, text: hint.question, subject: n.id },
                  ],
                }))
            },
            source: outgoing.has(n.id),
            fields,
            readonly: readOnly,
            rename,
            draft: n.sources.includes('partial'),
            detail: inspect,
          },
        }
      }),
    [g, drawn, docks, listed, hint, dismissed, onEdit, readOnly, rename, inspect, tool, phone, viewport],
  )
  const [nodes, setNodes, onNodesChange] = useNodesState<N | C>(cards)
  const ids = useRef<string[]>([])
  useEffect(
    () => setNodes((ns) => cards.map((n) => ({ ...n, selected: ns.find((a) => a.id === n.id)?.selected }))),
    [cards],
  )
  const edges: (E | T)[] = useMemo(() => {
    const items = new Map(drawn.nodes.map((n) => [n.id, n]))
    const quiet = g.edges.length > 8
    // A link between a chip and its card is the short connector beside the card.
    const tetherOf = (link: Link) => {
      const d = docks.get(link.from) ?? docks.get(link.to)
      return d && (d.parent === link.from || d.parent === link.to) ? d : undefined
    }
    // Routes of the last layout that still fit the cards as drawn (see dock.ts).
    const routes = phone ? new Map<string, never>() : routed(g).routes
    const hiddenCount = (link: Link) => {
      const shown = listed.get(link.to) ?? []
      return link.fields.filter((f) => !shown.includes(f)).length
    }
    // Where each label would sit, from the card geometry React Flow is given.
    const shifts = phone
      ? new Map<string, { dx: number; dy: number }>()
      : spreadLabels(
          g.edges.flatMap((link) => {
            const a = items.get(link.from),
              b = items.get(link.to)
            if (!a || !b || routes.has(link.id) || tetherOf(link)) return []
            const ha = cardHeight(a, (listed.get(a.id) ?? []).length, phone)
            // Labels of side-by-side links are drawn above a straight line instead; they never share a run.
            const sx = a.x + width(a) / 2,
              tx = b.x + width(b) / 2
            if (a.y === b.y && Math.abs(sx - tx) > width(a) / 2 + width(b) / 2 + 30) return []
            return [
              {
                id: link.id,
                sx,
                sy: a.y + ha,
                tx,
                ty: b.y,
                ...labelSize(t(link.name), hiddenCount(link) > 0),
              },
            ]
          }),
          [
            ...drawn.nodes.map((n) => {
              const count = (listed.get(n.id) ?? []).length
              const w = docks.has(n.id) ? CHIP.w : width(n),
                h = docks.has(n.id) ? chipHeight(count) : cardHeight(n, count, phone)
              return { x: n.x + w / 2, y: n.y + h / 2, w, h }
            }),
            // Labels the layout placed stay where they are.
            ...[...routes].flatMap(([id, r]) => {
              const link = g.edges.find((e) => e.id === id)!
              const at = r.label ?? middle(r.points)
              return [{ x: at[0], y: at[1], ...labelSize(t(link.name), hiddenCount(link) > 0) }]
            }),
          ],
        )
    return g.edges
      .map((link, i): E | T => {
        const d = tetherOf(link)
        if (d) {
          const parent = items.get(d.parent)!,
            chip = items.get(d.parent === link.from ? link.to : link.from)!
          return {
            id: link.id,
            source: parent.id,
            target: chip.id,
            type: 'tether' as const,
            data: { link, parent, chip },
          }
        }
        return {
          id: link.id,
          source: link.from,
          target: link.to,
          type: 'flow' as const,
          data: {
            link,
            route: routes.get(link.id),
            tone: tones[items.get(link.from)!.kind].tone,
            quiet,
            hidden: hiddenCount(link),
            shift: shifts.get(link.id),
            sourceItem: items.get(link.from)!,
            targetItem: items.get(link.to)!,
            first: i === 0,
            phone,
            draft: link.sources.includes('partial'),
            detail: inspect,
          },
        }
      })
      .sort((a, b) => spread(b) - spread(a))
    // Long links first, so shorter ones are drawn over them; connectors last.
    function spread(e: E | T) {
      if (e.type === 'tether') return -1
      const d = (e as E).data!
      return Math.abs(d.sourceItem.x - d.targetItem.x)
    }
  }, [g, drawn, docks, listed, inspect, phone])
  function connect(c: Connection) {
    if (
      !c.source ||
      !c.target ||
      c.source === c.target ||
      readOnly ||
      g.nodes.some((n) => (n.id === c.source || n.id === c.target) && n.locked)
    )
      return
    const id = uid()
    onEdit((g) => ({
      ...g,
      edges: [
        ...g.edges,
        { id, from: c.source, to: c.target, name: t('Connects'), detail: '', sources: [], fields: [] },
      ],
    }))
    inspect(id)
  }
  return (
    <div
      className={
        'board ' + (compact && !exporting && !phone ? 'compact ' : '') + (moving ? 'moving ' : '') + tool
      }
    >
      <ReactFlow<N | C, E | T>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={(changes) => {
          // Chips move with their card while it is dragged.
          const follow = changes.flatMap((c) => {
            if (c.type !== 'position' || !c.position) return []
            const from = cards.find((n) => n.id === c.id)
            if (!from) return []
            const dx = c.position.x - from.position.x,
              dy = c.position.y - from.position.y
            return (chips.get(c.id) ?? []).flatMap((id: string) => {
              const chip = cards.find((n) => n.id === id)
              return chip && !changes.some((o) => 'id' in o && o.id === id)
                ? [{ ...c, id, position: { x: chip.position.x + dx, y: chip.position.y + dy } }]
                : []
            })
          })
          onNodesChange(follow.length ? [...changes, ...follow] : changes)
          const end = changes.find((c) => c.type === 'dimensions' && c.resizing === false)
          if (end?.type === 'dimensions' && !readOnly) {
            const w = end.dimensions?.width ?? nodes.find((n) => n.id === end.id)?.width
            if (w)
              onEdit((g) => ({ ...g, nodes: g.nodes.map((n) => (n.id === end.id ? { ...n, width: w } : n)) }))
          }
        }}
        onConnect={connect}
        onNodeClick={(_, n) => {
          if (tool === 'select') inspect(n.id)
        }}
        onEdgeClick={(_, e) => inspect(e.id)}
        onPaneClick={() => inspect('')}
        onNodeDragStop={(_, n, list) => {
          const delta = { x: n.position.x - n.data.n.x, y: n.position.y - n.data.n.y }
          // Chips are placed beside their card when drawn; their stored place follows the card too.
          const moved = new Map(
            list.map((i) => {
              const from = cards.find((c) => c.id === i.id)
              return [
                i.id,
                from ? { x: i.position.x - from.position.x, y: i.position.y - from.position.y } : delta,
              ]
            }),
          )
          // What is drawn is stored: no card left on another, and no route kept that no longer fits.
          onEdit((g) =>
            settle({
              ...g,
              nodes: g.nodes.map((m) => {
                const change = list.find((i) => i.id === m.id),
                  parent = docks.get(m.id)?.parent,
                  shift = parent ? moved.get(parent) : undefined
                return change
                  ? { ...m, ...change.position }
                  : shift
                    ? { ...m, x: m.x + shift.x, y: m.y + shift.y }
                    : !m.locked && n.data.n.group && m.group === n.data.n.group
                      ? { ...m, x: m.x + delta.x, y: m.y + delta.y }
                      : m
              }),
            }),
          )
        }}
        onNodeMouseEnter={(_, n) => useCanvas.setState({ hover: n.id })}
        onNodeMouseLeave={() => useCanvas.setState({ hover: '' })}
        onEdgeMouseEnter={(_, e) => useCanvas.setState({ hover: e.id })}
        onEdgeMouseLeave={() => useCanvas.setState({ hover: '' })}
        onSelectionChange={useCallback(({ nodes }: { nodes: (N | C)[] }) => {
          ids.current = nodes.map((n) => n.id)
        }, [])}
        onSelectionEnd={() => setTimeout(() => selectGroup(ids.current), 0)}
        panOnDrag={tool === 'group' ? false : true}
        selectionOnDrag={tool === 'group'}
        nodesConnectable={!readOnly}
        zoomOnDoubleClick={false}
        deleteKeyCode={null}
        minZoom={0.12}
        maxZoom={2.5}
        proOptions={{ hideAttribution: true }}
        onlyRenderVisibleElements={!exporting && g.nodes.length > 80}
      >
        <Sketch
          lines={g.sketches}
          active={tool === 'sketch' && !readOnly}
          commit={(line) => onEdit((graph) => ({ ...graph, sketches: [...(graph.sketches ?? []), line] }))}
        />
        <Background variant={BackgroundVariant.Dots} gap={22} size={1.24} color="#d5d6e3" />
        {map && (
          <MiniMap
            zoomable
            pannable
            position="bottom-right"
            nodeColor={(n) => lighten(tones[(n.data as { n: Item }).n.kind].tone, 0.25)}
            maskColor="#ededf69c"
          />
        )}
      </ReactFlow>
    </div>
  )
}
