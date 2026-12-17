import { z } from 'zod'
import { appSchema, appPatchSchema, mergeApp, exampleScreens, settleExample, type App } from './app.js'
export type { App } from './app.js'

export const kinds = [
  'branch',
  'kitchen',
  'warehouse',
  'person',
  'product',
  'process',
  'system',
  'data',
  'decision',
  'payment',
  'automation',
  'note',
] as const
export type Kind = (typeof kinds)[number]
const id = z.string().regex(/^[\w-]{1,100}$/)
const title = z.string().trim().min(1).max(160)
/** Maximum data fields stored on one card or connection. */
export const FIELD_LIMIT = 150
/** Field rows rendered on a card before the "+N more" row takes the last slot. */
export const VISIBLE_FIELDS = 6
export const fieldTypes = ['Text', 'Number', 'Date', 'Boolean', 'Reference'] as const
const fields = z
  .array(
    z.object({
      name: title,
      value: z.string().max(500),
      type: z.enum(fieldTypes).optional(),
      required: z.boolean().optional(),
      rule: z.string().max(500).optional(),
    }),
  )
  .max(FIELD_LIMIT)
const base = {
  id,
  name: title,
  fields,
  detail: z.string().max(2000),
  sources: z.array(id),
  locked: z.boolean().optional(),
}
const item = z.object({
  ...base,
  kind: z.enum(kinds),
  x: z.number().finite(),
  y: z.number().finite(),
  variant: z.number().int().min(0).max(9999),
  width: z.number().min(235).max(900).optional(),
  group: z.string().max(100).optional(),
  aliases: z.array(title).optional(),
})
const point = z.tuple([z.number().finite(), z.number().finite()])
const link = z.object({
  ...base,
  from: id,
  to: id,
  /** The path drawn by the last automatic layout, and where its label sits. Ignored once a card moves. */
  route: z.object({ points: z.array(point).min(2).max(200), label: point.optional() }).optional(),
})
const entry = z.object({
  id,
  text: z.string().max(8000),
  time: z.number(),
  mode: z.enum(['speech', 'typed', 'example', 'manual']),
  pending: z.boolean().optional(),
})
const issue = z.object({
  id,
  text: z.string().max(1000),
  source: id,
  subject: id.optional(),
  answer: z.string().max(2000).optional(),
})
export const graphSchema = z
  .object({
    nodes: z.array(item).max(1200),
    edges: z.array(link).max(3000),
    sketches: z
      .array(
        z
          .array(z.tuple([z.number().finite(), z.number().finite()]))
          .min(2)
          .max(2000),
      )
      .max(500)
      .optional(),
    log: z.array(entry),
    questions: z.array(issue),
    /** The screens of the application being designed: roles and pages. */
    app: appSchema.optional(),
  })
  .refine((g) => {
    const nodeIds = new Set(g.nodes.map((n) => n.id))
    return (
      new Set([...g.nodes, ...g.edges].map((n) => n.id)).size === g.nodes.length + g.edges.length &&
      g.edges.every((e) => nodeIds.has(e.from) && nodeIds.has(e.to) && e.from !== e.to)
    )
  }, 'Invalid graph references')
export const projectSchema = z.object({ name: title, graph: graphSchema })
/**
 * A change set produced by the language model or the local rules.
 * - nodes/edges: create, or update when `id` (or an exact name/alias) matches an existing item.
 *   Only listed fields change; `removeFields` deletes fields by name; `detail` replaces the caption.
 * - remove: ids (or exact card names) of cards/connections to delete. Applied last.
 * - answers: open question ids that the statement answered.
 */
export const patchSchema = z.object({
  nodes: z
    .array(
      z.object({
        id: id.optional(),
        name: title,
        kind: z.enum(kinds),
        detail: z.string().max(2000).optional(),
        fields: fields.optional(),
        removeFields: z.array(title).max(FIELD_LIMIT).optional(),
        group: z.string().trim().max(100).optional(),
      }),
    )
    .max(100)
    .default([]),
  edges: z
    .array(
      z.object({
        id: id.optional(),
        from: title,
        to: title,
        name: title,
        detail: z.string().max(2000).optional(),
        fields: fields.optional(),
        removeFields: z.array(title).max(FIELD_LIMIT).optional(),
      }),
    )
    .max(180)
    .default([]),
  remove: z.array(title).max(100).optional(),
  answers: z
    .array(z.object({ id, answer: z.string().trim().min(1).max(2000) }))
    .max(20)
    .optional(),
  questions: z.array(z.string().max(1000)).max(10).default([]),
  /** Changes to the application's screens (see shared-code/app.ts). */
  app: appPatchSchema.optional(),
})
export type Patch = z.infer<typeof patchSchema>
export type Item = z.infer<typeof item>
export type Link = z.infer<typeof link>
export type Entry = z.infer<typeof entry>
export type Graph = z.infer<typeof graphSchema>
export type Project = { id: string; name: string; rev: number; graph: Graph }
export type Settings = {
  engine: string
  base: string
  model: string
  speech: string
  url: string
  sttModel: string
  language: string
  labels: string
  vocabulary: string
  serverless?: boolean
  hasKey?: boolean
  hasSpeechKey?: boolean
  usesModelKey?: boolean
  /** The server supplies the model key (ANTHROPIC_API_KEY) for this configuration. */
  serverModel?: boolean
  /** The server supplies the speech key (SONIOX_API_KEY) for this configuration. */
  serverSpeech?: boolean
}
export const anthropicDefaults = {
  engine: 'Anthropic',
  base: 'https://api.anthropic.com/v1',
  model: 'claude-haiku-5-5',
}
export const openaiDefaults = { engine: 'OpenAI', base: 'https://api.openai.com/v1', model: 'gpt-4.1-mini' }
export const sonioxDefaults = {
  speech: 'Soniox',
  url: 'wss://stt-rt.soniox.com/transcribe-websocket',
  sttModel: 'stt-rt-v6',
}
export const openaiSpeechDefaults = {
  speech: 'OpenAI Realtime',
  url: 'wss://api.openai.com/v1/realtime?intent=transcription',
  sttModel: 'gpt-live-transcribe',
}
export const browserDefaults = { speech: 'Browser', url: '', sttModel: '' }
export const defaults: Settings = {
  ...anthropicDefaults,
  ...sonioxDefaults,
  language: '',
  labels: 'Match speaker',
  vocabulary: '',
}
export const empty = (): Graph => ({ nodes: [], edges: [], log: [], questions: [] })
export const uid = () => crypto.randomUUID() as string
export const norm = (s: string) => s.toLowerCase().trim().replace(/\s+/g, ' ')
export function displayFields(g: Graph, n: Item) {
  const incoming = g.edges.filter((e) => e.to === n.id && e.fields.length)
  return incoming.length === 1 ? [...n.fields, ...incoming[0].fields] : n.fields
}
/** Widest a card grows on its own so that names and values stay on one readable line. */
export const AUTO_WIDTH_LIMIT = 360
export const width = (n: Item) => n.width ?? autoWidth(n)
function autoWidth(n: Item) {
  const base = n.kind === 'kitchen' ? 288 : 248
  // Approximate text metrics of the card CSS (13px field rows, 17px title) to avoid ellipses on short data.
  const row = Math.max(0, ...n.fields.slice(0, VISIBLE_FIELDS).map((f) => f.name.length + f.value.length))
  const sprite = n.kind === 'kitchen' || n.kind === 'branch'
  const need = Math.max(n.fields.length ? 80 + row * 7.4 : 0, (sprite ? 116 : 96) + n.name.length * 9.2)
  return Math.round(Math.min(AUTO_WIDTH_LIMIT, Math.max(base, need)))
}
/** Rows shown on a card: up to VISIBLE_FIELDS, the last one becoming "+N more" when needed. */
export const visibleRows = (count: number) => Math.min(count, VISIBLE_FIELDS)
export function height(n: Item, count: number) {
  return (n.detail ? 100 : 84) + (count ? visibleRows(count) * 30 + 14 : 0) + (n.group ? 24 : 0)
}
export function merge(g: Graph, p: Patch, s: Entry): Graph {
  if (g.log.some((e) => e.id === s.id)) return g
  let nodes = g.nodes.slice(),
    edges = g.edges.slice()
  const questions = g.questions.slice()
  const ask = (text: string) => {
    if (!questions.some((q) => q.text === text && !q.answer))
      questions.push({ id: uid(), source: s.id, text })
  }
  // Resolve a reference by id first, then by exact name, then by a former name.
  const lookup = (key: string, skip?: Set<string>) =>
    nodes.find((n) => n.id === key) ??
    nodes.find((n) => !skip?.has(n.id) && norm(n.name) === norm(key)) ??
    nodes.find((n) => !skip?.has(n.id) && n.aliases?.some((a) => norm(a) === norm(key)))
  // Removals are resolved before anything changes and applied last. A card named like one that is being
  // removed ("replace Marina with a new Marina warehouse") is a new card, and links by name go to it.
  const removing = (p.remove ?? []).map((key) =>
    edges.some((x) => x.id === key) ? { edge: key } : { node: lookup(key)?.id },
  )
  const doomed = new Set(removing.flatMap((r) => (r.node ? [r.node] : [])))
  const find = (key: string) => lookup(key, doomed) ?? lookup(key)
  const defined = <T extends object>(o: T) =>
    Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T
  const combine = (
    old: Item | Link | undefined,
    newData: Patch['nodes'][number] | Patch['edges'][number],
  ) => {
    let f = old?.fields.slice() ?? []
    if (newData.removeFields?.length) {
      const drop = new Set(newData.removeFields.map(norm))
      f = f.filter((x) => !drop.has(norm(x.name)))
    }
    for (const x of newData.fields ?? []) {
      const i = f.findIndex((y) => norm(y.name) === norm(x.name))
      if (i < 0) f.push(defined(x))
      // A correction keeps the established field name, so values never split across spellings.
      else f[i] = { ...f[i], ...defined(x), name: f[i].name }
    }
    if (f.length > FIELD_LIMIT) {
      ask('Too many data fields for ' + newData.name + '. Move some details into separate cards.')
      f = f.slice(0, FIELD_LIMIT)
    }
    return {
      fields: f,
      detail: newData.detail ?? old?.detail ?? '',
      sources: [...new Set([...(old?.sources ?? []), s.id])],
      name: newData.name,
    }
  }
  for (const n of p.nodes) {
    const byId = n.id ? nodes.find((x) => x.id === n.id) : undefined
    const named = lookup(n.name, doomed)
    const old = byId ?? (named && !doomed.has(named.id) ? named : undefined)
    if (old?.locked) {
      ask('Review proposed changes to locked card ' + old.name)
      continue
    }
    if (old) {
      const renamed = norm(old.name) !== norm(n.name)
      const aliases = renamed
        ? [...new Set([...(old.aliases ?? []), old.name])].filter((a) => norm(a) !== norm(n.name)).slice(-20)
        : old.aliases
      const group = n.group === undefined ? old.group : n.group || undefined
      nodes[nodes.indexOf(old)] = defined({
        ...old,
        ...combine(old, n),
        // An explicit id means the model addressed this card on purpose, so a new kind is a requested change.
        kind: byId ? n.kind : old.kind,
        group,
        aliases: aliases?.length ? aliases : undefined,
      })
    } else {
      const variant = nodes.filter((x) => x.kind === n.kind).length + 1
      let x = 0,
        y = 0
      while (
        nodes.some(
          (m) =>
            Math.abs(m.x - x) < Math.max(330, width(m) + 30) &&
            Math.abs(m.y - y) < Math.max(270, height(m, displayFields({ ...g, edges }, m).length) + 40),
        )
      ) {
        x += 368
        if (x >= 1104) {
          x = 0
          y += 340
        }
      }
      nodes.push(
        defined({
          id: uid(),
          kind: n.kind,
          ...combine(undefined, n),
          variant,
          x,
          y,
          group: n.group || undefined,
        }),
      )
    }
  }
  for (const e of p.edges) {
    const byId = e.id ? edges.find((x) => x.id === e.id) : undefined
    const from = find(e.from) ?? (byId && nodes.find((n) => n.id === byId.from)),
      to = find(e.to) ?? (byId && nodes.find((n) => n.id === byId.to))
    if (!from || !to || from === to) {
      ask('Check the connection from ' + e.from + ' to ' + e.to)
      continue
    }
    const old =
      byId ?? edges.find((x) => x.from === from.id && x.to === to.id && norm(x.name) === norm(e.name))
    if (old?.locked || from.locked || to.locked) {
      ask('Review the locked connection between ' + from.name + ' and ' + to.name)
      continue
    }
    const edge = defined({ ...old, id: old?.id ?? uid(), from: from.id, to: to.id, ...combine(old, e) })
    if (old) edges[edges.indexOf(old)] = edge
    else edges.push(edge)
  }
  for (const a of p.answers ?? []) {
    const i = questions.findIndex((q) => q.id === a.id && !q.answer)
    if (i >= 0) questions[i] = { ...questions[i], answer: a.answer }
  }
  // Removals run last so that a statement that both edits and deletes an item ends with it deleted.
  for (const target of removing) {
    const edge = target.edge ? edges.find((x) => x.id === target.edge) : undefined
    if (edge) {
      if (edge.locked) ask('Review the request to remove the locked connection ' + edge.name)
      else edges = edges.filter((x) => x !== edge)
      continue
    }
    const node = target.node ? nodes.find((x) => x.id === target.node) : undefined
    if (!node) continue
    const attached = edges.filter((x) => x.from === node.id || x.to === node.id)
    if (node.locked || attached.some((x) => x.locked)) {
      ask('Review the request to remove locked card ' + node.name)
      continue
    }
    nodes = nodes.filter((x) => x !== node)
    edges = edges.filter((x) => !attached.includes(x))
  }
  // Screens come after the cards, so a "manage X" request can copy the fields of a card added by this statement.
  const app: App | undefined = p.app ? mergeApp(g.app, p.app, s.id, ask, nodes) : g.app
  p.questions.forEach(ask)
  return { ...g, nodes, edges, questions, log: [...g.log, s], ...(app ? { app } : {}) }
}
export const sampleProjectName = 'Bonze Cafe'
export const exampleLines = [
  'Bonze Cafe has three coffee shops in Dubai. Our branches are Downtown, Marina and Jumeirah.',
  'The Central Kitchen sends fresh supplies to each branch every morning at 7 AM.',
  'Each branch gets 10 kilograms of sweets and 20 liters of milk every day.',
  'Actually, the second branch receives only 5 kilograms of sweets.',
  'The branch manager must confirm receipt before inventory is updated.',
  ...exampleScreens.map((s) => s.line),
]
/** Walkthrough steps from this one on design the app's screens. */
export const firstScreenStep = exampleLines.length - exampleScreens.length + 1
export function sample(step = 3): Graph {
  let g = empty()
  for (let i = 0; i < step; i++) {
    const s: Entry = {
      text: exampleLines[i],
      time: Date.now() - (step - i) * 12000,
      id: 'speech' + i,
      mode: 'example',
    }
    const p: Patch = { nodes: [], edges: [], questions: [] }
    const branches = ['Downtown', 'Marina', 'Jumeirah']
    if (!i) p.nodes = branches.map((name) => ({ name, kind: 'branch' }))
    if (i === 1) p.nodes = [{ name: 'Central Kitchen', kind: 'kitchen', detail: 'Daily at 7:00 AM' }]
    if (i >= 1 && i <= 3)
      p.edges = branches.map((to, j) => ({
        from: 'Central Kitchen',
        to,
        name: 'Delivery',
        detail: 'Every morning at 7:00 AM',
        fields:
          i === 1
            ? []
            : [
                { name: 'Sweets', value: i === 3 && j === 1 ? '5 kg' : '10 kg' },
                { name: 'Milk', value: '20 L' },
              ],
      }))
    if (i === 4) {
      p.nodes = [
        { name: 'Branch Manager', kind: 'person' },
        { name: 'Confirm receipt', kind: 'decision', detail: 'Required before stock update' },
        { name: 'Inventory', kind: 'data' },
      ]
      p.edges = [
        ...branches.map((from) => ({ from, to: 'Branch Manager', name: 'Receives' })),
        { from: 'Branch Manager', to: 'Confirm receipt', name: 'Approves' },
        { from: 'Confirm receipt', to: 'Inventory', name: 'Updates' },
      ]
    }
    if (i >= firstScreenStep - 1) p.app = exampleScreens[i - firstScreenStep + 1].patch
    g = merge(g, p, s)
    if (g.app) g.app = settleExample(g.app)
    const ids = new Map(g.nodes.map((n, j) => [n.id, 'node' + j]))
    g.nodes = g.nodes.map((n, j) => ({
      ...n,
      id: ids.get(n.id)!,
      x: [0, 328, 656, 308, 0, 328, 656][j],
      y: j === 3 ? 0 : j < 3 ? 274 : 600,
    }))
    g.edges = g.edges.map((e, j) => ({ ...e, id: 'link' + j, from: ids.get(e.from)!, to: ids.get(e.to)! }))
  }
  return g
}
