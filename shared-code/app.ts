import { z } from 'zod'
/**
 * The application being designed: roles (kinds of users) and the pages each of them sees, made of blocks
 * (KPI cards, charts, tables, forms…). Buttons and clickable rows are actions; an action with `to` opens another
 * page, and the arrows between pages are drawn from these actions, so a button and its arrow always agree.
 */
export const pageTypes = [
  'dashboard',
  'list',
  'detail',
  'form',
  'modal',
  'wizard',
  'board',
  'calendar',
  'report',
  'settings',
  'auth',
  'landing',
  'custom',
] as const
export const blockTypes = [
  'kpi',
  'chart',
  'table',
  'list',
  'form',
  'details',
  'actions',
  'filters',
  'tabs',
  'text',
  'calendar',
  'kanban',
  'timeline',
  'map',
  'media',
] as const
export const chartTypes = ['bar', 'line', 'area', 'pie', 'donut', 'funnel', 'stacked'] as const
export const dataTypes = [
  'text',
  'longtext',
  'number',
  'currency',
  'percent',
  'date',
  'time',
  'datetime',
  'email',
  'phone',
  'url',
  'status',
  'select',
  'boolean',
  'image',
  'file',
  'user',
  'address',
  'rating',
  'tags',
  'password',
] as const
/** Stored flags of a column, field or measure. */
export const flagNames = ['required', 'readonly', 'unique', 'filter', 'sort', 'search', 'dimension', 'hidden'] as const
/** Flags the model may send: the stored ones plus the words that undo them. */
export const flagChanges = [...flagNames, 'optional', 'editable', 'nofilter', 'nosort', 'nosearch', 'visible'] as const
const undo: Record<string, Flag> = {
  optional: 'required',
  editable: 'readonly',
  nofilter: 'filter',
  nosort: 'sort',
  nosearch: 'search',
  visible: 'hidden',
}
/**
 * Where an action sits: a button in the block header (toolbar), a button on every row or item (row), a click on the
 * row or card itself (open), a click on one named column, KPI or lane (item, the action name is the item name), a
 * button for selected rows (bulk), or the submit area of a form (footer).
 */
export const places = ['toolbar', 'row', 'open', 'item', 'bulk', 'footer'] as const
export const sizes = ['full', 'two-thirds', 'half', 'third', 'quarter'] as const
export type PageType = (typeof pageTypes)[number]
export type BlockType = (typeof blockTypes)[number]
export type ChartType = (typeof chartTypes)[number]
export type DataType = (typeof dataTypes)[number]
export type Flag = (typeof flagNames)[number]
export type FlagChange = (typeof flagChanges)[number]
export type Place = (typeof places)[number]
export type Size = (typeof sizes)[number]

const id = z.string().regex(/^[\w-]{1,100}$/)
const label = z.string().trim().min(1).max(160)
const datum = z.object({
  name: label,
  type: z.enum(dataTypes),
  /** Options of a select or status, the definition of a KPI, a sample or format, as stated. */
  value: z.string().max(500).optional(),
  /** Validation, condition or default, as stated. */
  rule: z.string().max(500).optional(),
  flags: z.array(z.enum(flagNames)).max(flagNames.length).optional(),
})
/** A behaviour of a block, such as Search, Filters, Sort, Pagination or Date range. An empty value means "on". */
const setting = z.object({ name: label, value: z.string().max(500) })
const action = z.object({
  name: label,
  place: z.enum(places),
  to: id.optional(),
  /** Condition, confirmation, status change or message, as stated. */
  detail: z.string().max(500).optional(),
})
const block = z.object({
  id,
  type: z.enum(blockTypes),
  variant: z.enum(chartTypes).optional(),
  title: z.string().trim().max(160),
  detail: z.string().max(500).optional(),
  size: z.enum(sizes).optional(),
  items: z.array(datum).max(80),
  settings: z.array(setting).max(40),
  actions: z.array(action).max(40),
})
const page = z.object({
  id,
  name: label,
  type: z.enum(pageTypes),
  /** Role ids that may open the page; empty means every role. */
  roles: z.array(id).max(60),
  /** Listed in the sidebar of the roles that may open it. */
  menu: z.boolean(),
  detail: z.string().max(2000),
  blocks: z.array(block).max(40),
  x: z.number().finite(),
  y: z.number().finite(),
  sources: z.array(id),
  aliases: z.array(label).max(20).optional(),
  locked: z.boolean().optional(),
  /** Created only as the target of a button; nothing was said about its content yet. */
  stub: z.boolean().optional(),
})
const role = z.object({
  id,
  name: label,
  detail: z.string().max(2000),
  /** The page this role lands on after signing in. */
  home: id.optional(),
  sources: z.array(id),
  aliases: z.array(label).max(20).optional(),
})
export const appSchema = z
  .object({ roles: z.array(role).max(60), pages: z.array(page).max(300) })
  .refine((a) => {
    const ids = [...a.roles.map((r) => r.id), ...a.pages.flatMap((p) => [p.id, ...p.blocks.map((b) => b.id)])]
    return new Set(ids).size === ids.length
  }, 'Duplicate screen ids')
export type Datum = z.infer<typeof datum>
export type Setting = z.infer<typeof setting>
export type Action = z.infer<typeof action>
export type Block = z.infer<typeof block>
export type Page = z.infer<typeof page>
export type Role = z.infer<typeof role>
export type App = z.infer<typeof appSchema>

/** A change to an item: on an existing item, a missing value keeps it. */
const datumPatch = z.object({
  name: label,
  type: z.enum(dataTypes).optional(),
  value: z.string().max(500).optional(),
  rule: z.string().max(500).optional(),
  flags: z.array(z.enum(flagChanges)).max(flagChanges.length).optional(),
  /** Moves the item after the named one; "" puts it first. */
  after: z.string().max(160).optional(),
  /** Renames the item that has this name to `name`, keeping its place and details. */
  from: z.string().max(160).optional(),
})
const blockPatch = z.object({
  ref: z.string().max(160).optional(),
  type: z.enum(blockTypes),
  variant: z.enum(chartTypes).optional(),
  title: z.string().trim().max(160).default(''),
  detail: z.string().max(500).optional(),
  size: z.enum(sizes).optional(),
  items: z.array(datumPatch).max(80).default([]),
  settings: z.array(setting).max(40).default([]),
  actions: z
    .array(
      z.object({
        name: label,
        place: z.enum(places),
        /** Page id or name. */
        to: z.string().max(160).optional(),
        detail: z.string().max(500).optional(),
        /** Relabels the button that has this label, keeping its place and target. */
        from: z.string().max(160).optional(),
      }),
    )
    .max(40)
    .default([]),
  /** Names of items, settings or actions to delete. */
  drop: z.array(z.string().max(160)).max(80).default([]),
  /** Items or buttons renamed: they keep their place and details. */
  renames: z
    .array(z.object({ from: z.string().max(160), to: label }))
    .max(40)
    .default([]),
})
/**
 * A change set for the application design.
 * - roles, pages: create, or update when `ref` (or an exact name or former name) matches.
 * - crud: "manage X" requests, expanded into a list, a details page and a form linked to each other.
 * - remove: ids or exact names of pages and roles to delete. Applied last.
 */
export const appPatchSchema = z.object({
  roles: z
    .array(
      z.object({
        ref: z.string().max(160).optional(),
        name: label,
        detail: z.string().max(2000).optional(),
        /** Page id or name. */
        home: z.string().max(160).optional(),
      }),
    )
    .max(30)
    .default([]),
  crud: z
    .array(
      z.object({
        entity: label,
        plural: z.string().trim().max(160).optional(),
        /** Id or name of the operations card whose fields become the columns. */
        card: z.string().max(160).optional(),
        roles: z.array(label).max(30).default([]),
        fields: z.array(datumPatch).max(60).default([]),
      }),
    )
    .max(10)
    .default([]),
  pages: z
    .array(
      z.object({
        ref: z.string().max(160).optional(),
        name: label,
        type: z.enum(pageTypes),
        /** Roles given access. "everyone" opens the page to every role. */
        roles: z.array(label).max(30).default([]),
        dropRoles: z.array(label).max(30).default([]),
        menu: z.enum(['show', 'hide']).optional(),
        detail: z.string().max(2000).optional(),
        /** Blocks (ids or titles) in their new order. */
        order: z.array(z.string().max(160)).max(40).default([]),
        /** Blocks (ids or titles) to delete. */
        drop: z.array(z.string().max(160)).max(40).default([]),
        blocks: z.array(blockPatch).max(40).default([]),
      }),
    )
    .max(40)
    .default([]),
  remove: z.array(z.string().max(160)).max(60).default([]),
})
export type AppPatch = z.infer<typeof appPatchSchema>
export type PagePatch = AppPatch['pages'][number]
export type BlockPatch = PagePatch['blocks'][number]
export type DatumPatch = BlockPatch['items'][number]

export const emptyApp = (): App => ({ roles: [], pages: [] })
const norm = (s: string) => s.toLowerCase().trim().replace(/\s+/g, ' ')
/** Short ids keep the model's context small: p_ pages, b_ blocks, r_ roles. */
export function shortId(prefix: 'p' | 'b' | 'r', taken: Set<string>) {
  for (;;) {
    const bytes = crypto.getRandomValues(new Uint8Array(6))
    const id = prefix + '_' + [...bytes].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('')
    if (!taken.has(id)) {
      taken.add(id)
      return id
    }
  }
}
export function appIds(app: App) {
  return new Set([...app.roles.map((r) => r.id), ...app.pages.flatMap((p) => [p.id, ...p.blocks.map((b) => b.id)])])
}

// ---------------------------------------------------------------------------------------------------------------
// Geometry of a page on the canvas. The wireframe sets every block box to these sizes, so layout and drawing agree.
export const PAGE = { w: 480, modal: 380, chrome: 30, head: 50, pad: 12, gap: 8, empty: 86 }
const spans: Record<Size, number> = { full: 12, 'two-thirds': 8, half: 6, third: 4, quarter: 3 }
/** Columns of the 12-column grid a block spans. */
export function spanOf(b: Pick<Block, 'type' | 'size' | 'items'>) {
  if (b.size) return spans[b.size]
  if (b.type === 'kpi') return b.items.length > 1 ? 12 : 3
  if (b.type === 'chart' || b.type === 'map' || b.type === 'media') return 6
  return 12
}
/** Rows a block shows on the canvas before "+N more". */
export const LIMITS = { columns: 6, rows: 3, fields: 6, details: 8, tiles: 8, lanes: 5, tabs: 6, buttons: 4 }
export const has = (b: Pick<Block, 'settings'>, name: string) =>
  b.settings.find((s) => norm(s.name) === norm(name))
const TITLE = 22
export function blockHeight(b: Block, span: number) {
  const titled = b.title ? TITLE : 0
  const n = b.items.length
  switch (b.type) {
    case 'kpi': {
      if (n <= 1) return 66
      const perRow = Math.max(1, Math.floor(span / 3))
      const rows = Math.ceil(Math.min(n, LIMITS.tiles) / perRow)
      return titled + rows * 58 + (rows - 1) * 6 + 12
    }
    case 'chart':
      return titled + 126
    case 'table': {
      const tools = toolbar(b) ? 28 : 0
      const footer = has(b, 'pagination') || b.actions.some((a) => a.place === 'bulk') ? 24 : 0
      return titled + tools + 24 + LIMITS.rows * 22 + footer + 14
    }
    case 'list':
      return titled + (toolbar(b) ? 28 : 0) + LIMITS.rows * 30 + (has(b, 'pagination') ? 24 : 0) + 12
    case 'form': {
      const cols = span >= 8 ? 2 : 1
      const shown = Math.min(n, LIMITS.fields)
      const rows = Math.max(1, Math.ceil(shown / cols))
      const footer = b.actions.some((a) => a.place === 'footer') ? 34 : 0
      return titled + rows * 44 + footer + 14
    }
    case 'details': {
      const cols = span >= 8 ? 2 : 1
      const rows = Math.max(1, Math.ceil(Math.min(n, LIMITS.details) / cols))
      return titled + rows * 32 + (b.actions.length ? 32 : 0) + 12
    }
    case 'actions':
    case 'filters':
      return 44
    case 'tabs':
      return 40
    case 'text':
      return titled + 40
    case 'calendar':
      return titled + 112
    case 'kanban':
      return titled + 108
    case 'timeline':
      return titled + LIMITS.rows * 26 + 12
    case 'map':
      return titled + 110
    case 'media':
      return titled + 96
  }
}
/** A table or list shows a toolbar when it has search, filters, export or header buttons. */
export function toolbar(b: Block) {
  return (
    !!has(b, 'search') ||
    !!has(b, 'filters') ||
    b.items.some((i) => i.flags?.includes('filter')) ||
    b.actions.some((a) => a.place === 'toolbar')
  )
}
export type Placed = { block: Block; span: number; col: number; y: number; h: number }
/** Blocks packed into rows of the 12-column grid, with their heights in canvas pixels. */
export function pageLayout(p: Page) {
  const w = p.type === 'modal' ? PAGE.modal : PAGE.w
  const placed: Placed[] = []
  let col = 0,
    y = 0,
    rowH = 0
  for (const block of p.blocks) {
    const span = p.type === 'modal' ? 12 : spanOf(block)
    if (col + span > 12) {
      y += rowH + PAGE.gap
      col = 0
      rowH = 0
    }
    const h = blockHeight(block, span)
    placed.push({ block, span, col, y, h })
    rowH = Math.max(rowH, h)
    col += span
  }
  const body = p.blocks.length ? y + rowH : PAGE.empty
  return { w, h: PAGE.chrome + PAGE.head + PAGE.pad * 2 + body, placed }
}
export const pageSize = (p: Page) => {
  const { w, h } = pageLayout(p)
  return { w, h }
}

// ---------------------------------------------------------------------------------------------------------------
// Merging a change set
const arabic = (s: string) => /[؀-ۿ]/.test(s)
const words = {
  en: {
    new: (e: string) => 'New ' + e.toLowerCase(),
    view: 'View',
    edit: 'Edit',
    delete: 'Delete',
    save: 'Save',
    cancel: 'Cancel',
    details: (e: string) => e + ' details',
    form: (e: string) => e + ' form',
    plural: (e: string) => (/[^aeiou]y$/i.test(e) ? e.slice(0, -1) + 'ies' : /(s|x|ch|sh)$/i.test(e) ? e + 'es' : e + 's'),
  },
  ar: {
    new: (e: string) => 'إضافة ' + e,
    view: 'عرض',
    edit: 'تعديل',
    delete: 'حذف',
    save: 'حفظ',
    cancel: 'إلغاء',
    details: (e: string) => 'تفاصيل ' + e,
    form: (e: string) => 'نموذج ' + e,
    plural: (e: string) => e,
  },
}
/** Default sidebar membership of a page type. */
export const inMenu = (type: PageType) =>
  ['dashboard', 'list', 'board', 'calendar', 'report', 'settings', 'landing'].includes(type)
/** The page type a button label suggests for the page it opens. */
export function guessType(name: string): PageType {
  const s = norm(name)
  if (/dashboard|overview|لوحة/.test(s)) return 'dashboard'
  if (/\b(log ?in|sign ?in|sign ?up|register|password)\b|تسجيل/.test(s)) return 'auth'
  if (/\b(new|add|create|edit|update|form|book|request|apply)\b|إضافة|تعديل|نموذج/.test(s)) return 'form'
  // "View all" and "See all" open the whole list, not one record.
  if (/\b(view|see|show) all\b/.test(s)) return 'list'
  if (/\b(view|details?|profile|open)\b|تفاصيل|عرض/.test(s)) return 'detail'
  if (/\b(settings?|preferences|configuration)\b|إعدادات/.test(s)) return 'settings'
  if (/\b(reports?|analytics|statistics)\b|تقارير|تقرير/.test(s)) return 'report'
  if (/\b(calendar|schedule)\b|تقويم|جدول/.test(s)) return 'calendar'
  if (/\b(board|kanban|pipeline)\b/.test(s)) return 'board'
  if (/\b(confirm|dialog|popup|modal)\b/.test(s)) return 'modal'
  if (/\b(list|all|history|log|inbox|notifications?)\b|قائمة/.test(s)) return 'list'
  // "Patients", "Orders": a plural name is a list of records.
  if (/[a-z]{3}s( page| screen)?$/.test(s) && !/ss( page| screen)?$/.test(s)) return 'list'
  return 'custom'
}
/** Names that mean the same page: "Patients page", "the patients screen", "Patient". */
function loose(s: string) {
  return norm(s)
    .replace(/^the /, '')
    .replace(/\s+(page|screen|view|صفحة|شاشة)$/u, '')
    .replace(/^(page|screen|صفحة|شاشة)\s+/u, '')
    .replace(/(ies)$/, 'y')
    .replace(/s$/, '')
}
type Ask = (text: string) => void
type Card = { id: string; name: string; aliases?: string[]; fields: { name: string; type?: string }[] }
const fieldType: Record<string, DataType> = {
  Text: 'text',
  Number: 'number',
  Date: 'date',
  Boolean: 'boolean',
  Reference: 'select',
}
function applyFlags(old: Flag[] | undefined, change: FlagChange[] | undefined) {
  const out = new Set(old ?? [])
  for (const f of change ?? []) {
    if (f in undo) out.delete(undo[f])
    else out.add(f as Flag)
  }
  return out.size ? flagNames.filter((f) => out.has(f)) : undefined
}
const clean = <T extends object>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as T
/** Renames the entries whose current name a patch gives in `from`, before anything else is matched by name. */
function rename<T extends { name: string }>(list: T[], next: { name: string; from?: string }[]) {
  const out = list.slice()
  for (const d of next) {
    if (!d.from?.trim() || norm(d.from) === norm(d.name)) continue
    const i = out.findIndex((x) => norm(x.name) === norm(d.from!))
    if (i >= 0 && !out.some((x) => norm(x.name) === norm(d.name))) out[i] = { ...out[i], name: d.name.trim() }
  }
  return out
}
function mergeItems(old: Datum[], next: DatumPatch[], drop: string[]) {
  const dropped = new Set(drop.map(norm))
  // A renamed item keeps its place, options, rule and flags; a dropped one is gone and a new one starts afresh.
  let list = rename(old, next).filter((x) => !dropped.has(norm(x.name)))
  for (const d of next) {
    const i = list.findIndex((x) => norm(x.name) === norm(d.name))
    if (i < 0) {
      list.push(clean({ name: d.name, type: d.type ?? 'text', value: d.value, rule: d.rule, flags: applyFlags([], d.flags) }))
      continue
    }
    const x = list[i]
    // "text" is the model's default guess; it never overrides a type that was given on purpose.
    const type = d.type && !(d.type === 'text' && x.type !== 'text') ? d.type : x.type
    list[i] = clean({
      name: x.name,
      type,
      value: d.value?.trim() ? d.value : x.value,
      rule: d.rule?.trim() ? d.rule : x.rule,
      flags: applyFlags(x.flags, d.flags),
    })
  }
  for (const d of next) {
    if (d.after === undefined) continue
    const i = list.findIndex((x) => norm(x.name) === norm(d.name))
    const anchor = d.after.trim() ? list.findIndex((x) => norm(x.name) === norm(d.after!)) : -1
    // An item placed after one that does not exist, or after itself, stays where it is.
    if (i < 0 || anchor === i || (d.after.trim() && anchor < 0)) continue
    const [item] = list.splice(i, 1)
    list.splice(anchor > i ? anchor : anchor + 1, 0, item)
  }
  return list.slice(0, 80)
}
function mergeSettings(old: Setting[], next: Setting[], drop: string[]) {
  const dropped = new Set(drop.map(norm))
  const list = old.filter((s) => !dropped.has(norm(s.name)))
  for (const s of next) {
    const i = list.findIndex((x) => norm(x.name) === norm(s.name))
    if (i < 0) list.push({ name: s.name, value: s.value })
    else list[i] = { name: list[i].name, value: s.value }
  }
  return list.slice(0, 40)
}

/** Applies an application change set. `nodes` are the operations cards after this statement's card changes. */
export function mergeApp(
  current: App | undefined,
  patch: AppPatch,
  source: string,
  ask: Ask,
  nodes: Card[] = [],
): App {
  const app: App = structuredClone(current ?? emptyApp())
  const taken = appIds(app)
  const touched = new Set<{ sources: string[] }>()
  const touch = (x: { sources: string[] }) => touched.add(x)
  // Loose matching ("the patients screen" for Patients) is only for pages a button points at: a new page called
  // "Patient" next to an existing "Patients" list is a different page.
  /** `from`: the page holding the button. A close name ("patient" for Patients) never means that page itself. */
  const lookupPage = (key: string | undefined, skip?: Set<string>, fuzzy = false, from?: Page) => {
    if (!key?.trim()) return
    const k = norm(key)
    const live = app.pages.filter((p) => !skip?.has(p.id))
    return (
      app.pages.find((p) => p.id === key.trim()) ??
      live.find((p) => norm(p.name) === k) ??
      live.find((p) => p.aliases?.some((a) => norm(a) === k)) ??
      (fuzzy ? live.find((p) => p !== from && loose(p.name) === loose(key)) : undefined)
    )
  }
  const lookupRole = (key: string | undefined, skip?: Set<string>) => {
    if (!key?.trim()) return
    const k = norm(key)
    const live = app.roles.filter((r) => !skip?.has(r.id))
    return (
      app.roles.find((r) => r.id === key.trim()) ??
      live.find((r) => norm(r.name) === k) ??
      live.find((r) => r.aliases?.some((a) => norm(a) === k)) ??
      live.find((r) => loose(r.name) === loose(key))
    )
  }
  // Removals are resolved first and applied last, so "replace Reports with a new Reports page" makes a new page.
  const doomedPages = new Set<string>(),
    doomedRoles = new Set<string>()
  for (const key of patch.remove) {
    const p = lookupPage(key)
    if (p) doomedPages.add(p.id)
    else {
      const r = lookupRole(key)
      if (r) doomedRoles.add(r.id)
    }
  }
  const role = (name: string) => {
    const old = lookupRole(name, doomedRoles)
    if (old) return old
    // The schema allows 60 roles; a design that breaks it could no longer be saved.
    if (app.roles.length >= 60) {
      ask('Too many roles to add ' + name.trim() + '. Remove unused roles first.')
      return
    }
    const r: Role = { id: shortId('r', taken), name: name.trim().slice(0, 160), detail: '', sources: [source] }
    app.roles.push(r)
    return r
  }
  const homes: [Role, string][] = []
  for (const r of patch.roles) {
    const byRef = r.ref ? lookupRole(r.ref) : undefined
    const target = byRef ?? role(r.name)
    if (!target) continue
    // A former or close name finds the role without renaming it; a rename comes with the role's id.
    if (byRef && norm(byRef.name) !== norm(r.name)) {
      byRef.aliases = [...new Set([...(byRef.aliases ?? []), byRef.name])]
        .filter((a) => norm(a) !== norm(r.name))
        .slice(-20)
      byRef.name = r.name
    }
    if (r.detail?.trim()) target.detail = r.detail.trim()
    if (r.home?.trim()) homes.push([target, r.home])
    touch(target)
  }
  // Pages that buttons point to; resolved once every page of this change set exists.
  const links: { action: Action; key: string; label: string; page: Page }[] = []
  const place = () => {
    // New pages start to the right of the others, the first one at 0; automatic layout arranges them afterwards.
    const right = Math.max(-140, ...app.pages.map((p) => p.x + pageSize(p).w))
    return { x: right + 140, y: 0 }
  }
  // Pages this change set creates, and those it opens to everyone in so many words.
  const created = new Set<string>(),
    everyone = new Set<string>()
  const newPage = (name: string, type: PageType, stub = false): Page => {
    const p: Page = {
      id: shortId('p', taken),
      name: name.trim().slice(0, 160),
      type,
      roles: [],
      menu: inMenu(type),
      detail: '',
      blocks: [],
      ...place(),
      sources: [source],
      ...(stub ? { stub: true } : {}),
    }
    app.pages.push(p)
    created.add(p.id)
    return p
  }
  const applyBlock = (page: Page, b: BlockPatch) => {
    const byRef = b.ref ? page.blocks.find((x) => x.id === b.ref?.trim()) : undefined
    // Without an id, a block is the one with the same title and type; an id lets the type change.
    const titled = b.title.trim()
      ? page.blocks.find((x) => norm(x.title) === norm(b.title) && x.type === b.type)
      : undefined
    const old = byRef ?? titled
    // The schema allows 40 blocks per page; a design that breaks it could no longer be saved.
    if (!old && page.blocks.length >= 40) {
      ask('Too many blocks on ' + page.name + '. Split it into more pages.')
      return
    }
    const next: Block = old
      ? { ...old }
      : { id: shortId('b', taken), type: b.type, title: '', items: [], settings: [], actions: [] }
    next.type = b.type
    if (b.type !== 'chart') delete next.variant
    if (b.variant && next.type === 'chart') next.variant = b.variant
    if (next.type === 'chart' && !next.variant) next.variant = 'bar'
    if (b.title.trim()) next.title = b.title.trim()
    if (b.detail?.trim()) next.detail = b.detail.trim()
    if (b.size) next.size = b.size
    const renamed = b.renames.map((r) => ({ name: r.to, from: r.from }))
    next.items = mergeItems(rename(next.items, renamed), b.items, b.drop)
    next.settings = mergeSettings(next.settings, b.settings, b.drop)
    const dropped = new Set(b.drop.map(norm))
    // As with items, a relabelled button keeps its place and the page it opens.
    const actions = rename(rename(next.actions, renamed), b.actions).filter((a) => !dropped.has(norm(a.name)))
    for (const a of b.actions) {
      const i = actions.findIndex((x) => norm(x.name) === norm(a.name))
      const prev = i >= 0 ? actions[i] : undefined
      const merged: Action = clean({
        ...prev,
        from: undefined,
        name: prev ? prev.name : a.name,
        place: a.place,
        detail: a.detail?.trim() ? a.detail.trim() : prev?.detail,
      })
      if (prev) {
        actions[i] = merged
        // A button mentioned twice in one change set keeps the page its first mention opens.
        for (const l of links) if (l.action === prev) l.action = merged
      } else actions.push(merged)
      if (a.to?.trim()) links.push({ action: merged, key: a.to, label: a.name, page })
    }
    next.actions = actions.slice(0, 40)
    if (old) page.blocks[page.blocks.indexOf(old)] = next
    else page.blocks.push(next)
  }
  const applyPage = (p: PagePatch) => {
    if (!p.name.trim() && !(p.ref?.trim() && lookupPage(p.ref))) return
    const byRef = p.ref ? lookupPage(p.ref) : undefined
    const named = lookupPage(p.name, doomedPages)
    const old = byRef ?? (named && !doomedPages.has(named.id) ? named : undefined)
    if (old?.locked) {
      ask('Review proposed changes to locked page ' + old.name)
      return
    }
    if (!old && app.pages.length >= 300) {
      ask('Too many pages to add ' + p.name + '. Remove unused pages first.')
      return
    }
    const page = old ?? newPage(p.name, p.type)
    if (old) {
      // A former name finds the page without renaming it back; a rename comes with the page's id.
      if (byRef && norm(old.name) !== norm(p.name)) {
        old.aliases = [...new Set([...(old.aliases ?? []), old.name])].filter((a) => norm(a) !== norm(p.name)).slice(-20)
        old.name = p.name.trim()
      }
      // As with cards, an explicit id means the type change was requested. A stub takes the type it is given, and
      // its sidebar entry follows unless it was set by hand.
      if (byRef || old.stub) {
        if (old.stub && old.menu === inMenu(old.type)) old.menu = inMenu(p.type)
        old.type = p.type
      }
    }
    if (p.blocks.length || p.detail?.trim()) delete page.stub
    if (p.detail?.trim()) page.detail = p.detail.trim()
    if (p.menu) page.menu = p.menu === 'show'
    if (p.roles.some((r) => /^(everyone|all|any|anyone|public|الجميع)$/i.test(r.trim()))) {
      page.roles = []
      everyone.add(page.id)
    } else
      for (const r of p.roles) {
        const id = role(r)?.id
        if (id && !page.roles.includes(id)) page.roles.push(id)
      }
    const dropRoles = new Set(p.dropRoles.map((r) => lookupRole(r)?.id).filter(Boolean))
    // "Everyone except drivers": a page open to all becomes open to every other role.
    if (dropRoles.size && !page.roles.length) {
      page.roles = app.roles.map((r) => r.id)
      everyone.delete(page.id)
    }
    const had = page.roles.length
    page.roles = page.roles.filter((r) => !dropRoles.has(r))
    // No roles means everyone: taking away the last one opens the page to all, so check that this is meant.
    if (had && !page.roles.length) ask('Who should be able to open ' + page.name + ' now? It is open to everyone.')
    // Blocks to delete, by id; a title only when one block on the page has it.
    const doomedBlocks = new Set<string>()
    for (const key of p.drop) {
      const byId = page.blocks.find((b) => b.id === key.trim())
      const titled = page.blocks.filter((b) => norm(b.title) === norm(key))
      if (byId) doomedBlocks.add(byId.id)
      else if (titled.length === 1) doomedBlocks.add(titled[0].id)
      else if (titled.length > 1) ask('Which ' + key.trim() + ' block should be removed from ' + page.name + '?')
    }
    page.blocks = page.blocks.filter((b) => !doomedBlocks.has(b.id))
    for (const b of p.blocks) applyBlock(page, b)
    if (p.order.length) {
      // The named blocks swap into each other's places; the rest stay where they are.
      const find = (key: string) =>
        page.blocks.find((b) => b.id === key.trim()) ?? page.blocks.find((b) => norm(b.title) === norm(key))
      const ordered = [...new Set(p.order.map(find).filter((b): b is Block => !!b))]
      const slots = ordered.map((b) => page.blocks.indexOf(b)).sort((a, b) => a - b)
      slots.forEach((slot, i) => (page.blocks[slot] = ordered[i]))
    }
    touch(page)
    return page
  }
  // "Manage X": a list, a details page and a form that link to each other.
  for (const c of patch.crud) {
    const ar = arabic(c.entity)
    const w = ar ? words.ar : words.en
    const entity = c.entity.trim()
    const plural = c.plural?.trim() || w.plural(entity)
    const card =
      nodes.find((n) => n.id === c.card?.trim()) ??
      (c.card?.trim() ? nodes.find((n) => norm(n.name) === norm(c.card!)) : undefined) ??
      nodes.find((n) => norm(n.name) === norm(entity) || norm(n.name) === norm(plural))
    // Asked again ("cashiers also manage products"), the pages keep the columns they have.
    const known = !!lookupPage(plural, doomedPages)
    const fields: DatumPatch[] = c.fields.length
      ? c.fields
      : card?.fields.length
        ? card.fields.slice(0, 20).map((f) => ({ name: f.name, type: fieldType[f.type ?? ''] ?? 'text' }))
        : known
          ? []
          : [{ name: ar ? 'الاسم' : 'Name', type: 'text' }]
    if (!c.fields.length && !card?.fields.length && !known)
      ask('Which details should the ' + plural + ' pages show?')
    const listName = plural,
      detailName = w.details(entity),
      formName = w.form(entity)
    const base = { roles: c.roles, dropRoles: [], order: [], drop: [] }
    const block = (type: BlockType, title: string, actions: BlockPatch['actions']): BlockPatch => ({
      type,
      title,
      items: fields,
      settings: [],
      actions,
      drop: [],
      renames: [],
    })
    for (const p of [
      {
        ...base,
        name: listName,
        type: 'list' as const,
        blocks: [
          block('table', plural, [
            { name: w.new(entity), place: 'toolbar', to: formName },
            { name: w.view, place: 'row', to: detailName },
            { name: w.edit, place: 'row', to: formName },
            { name: w.delete, place: 'row' },
          ]),
        ],
      },
      {
        ...base,
        name: detailName,
        type: 'detail' as const,
        blocks: [
          block('details', entity, [
            { name: w.edit, place: 'toolbar', to: formName },
            { name: w.delete, place: 'toolbar' },
          ]),
        ],
      },
      {
        ...base,
        name: formName,
        type: 'form' as const,
        blocks: [
          block('form', entity, [
            { name: w.save, place: 'footer', to: listName },
            { name: w.cancel, place: 'footer', to: listName },
          ]),
        ],
      },
    ])
      applyPage(p)
  }
  for (const p of patch.pages) applyPage(p)
  // Buttons and homes point at pages by id; a page that does not exist yet is created as a placeholder.
  const resolve = (key: string, label: string, from?: Page) => {
    const found = lookupPage(key, doomedPages, true, from)
    if (found) return found
    // An unknown id (a page deleted meanwhile, or an invented one) is no name for a new page.
    if (app.pages.length >= 300 || /^[pbr]_\w+$/.test(key.trim())) return
    // "the orders page" names a page called Orders.
    const name = key.trim().replace(/^the\s+/i, '').replace(/\s+(page|screen)$/i, '') || key.trim()
    const stub = newPage(name.replace(/^./u, (c) => c.toUpperCase()), guessType(key + ' ' + label), true)
    touch(stub)
    return stub
  }
  for (const { action, key, label, page } of links) {
    const target = resolve(key, label, page)
    if (target) action.to = target.id
  }
  // A new page nobody gave access to takes it from the pages that open it: the manager's dashboard opens the
  // manager's delivery details. An opener that everyone can see leaves it open to everyone. Twice, for chains.
  for (let pass = 0; pass < 2; pass++)
    for (const page of app.pages) {
      if (!created.has(page.id) || page.roles.length || everyone.has(page.id)) continue
      const openers = app.pages.filter(
        (o) => o !== page && o.blocks.some((b) => b.actions.some((a) => a.to === page.id)),
      )
      if (openers.length && openers.every((o) => o.roles.length))
        page.roles = [...new Set(openers.flatMap((o) => o.roles))]
    }
  for (const [r, key] of homes) {
    const target = resolve(key, '')
    if (target) r.home = target.id
  }
  // Removals run last: buttons that opened a removed page no longer open anything.
  for (const p of app.pages)
    if (p.locked && doomedPages.has(p.id)) {
      ask('Review the request to remove locked page ' + p.name)
      doomedPages.delete(p.id)
    }
  app.pages = app.pages.filter((p) => !doomedPages.has(p.id))
  app.roles = app.roles.filter((r) => !doomedRoles.has(r.id))
  for (const p of app.pages) {
    const had = p.roles.length
    p.roles = p.roles.filter((r) => !doomedRoles.has(r))
    if (had && !p.roles.length) ask('Who should be able to open ' + p.name + ' now? It is open to everyone.')
    for (const b of p.blocks)
      for (const a of b.actions) if (a.to && doomedPages.has(a.to)) delete a.to
  }
  for (const r of app.roles) if (r.home && doomedPages.has(r.home)) delete r.home
  for (const x of touched) if (!x.sources.includes(source)) x.sources = [...x.sources, source]
  return app
}

// ---------------------------------------------------------------------------------------------------------------
/** A navigation step between two pages: every button or clickable row of `from` that opens `to`. */
export type Route = { id: string; from: string; to: string; actions: { block: string; action: Action }[] }
/** One route per ordered pair of pages. */
export function routesOf(app: App) {
  const ids = new Set(app.pages.map((p) => p.id))
  const out = new Map<string, Route>()
  for (const p of app.pages)
    for (const b of p.blocks)
      for (const a of b.actions) {
        if (!a.to || !ids.has(a.to) || a.to === p.id) continue
        const key = p.id + '>' + a.to
        const r = out.get(key) ?? { id: 'nav-' + p.id + '-' + a.to, from: p.id, to: a.to, actions: [] }
        r.actions.push({ block: b.id, action: a })
        out.set(key, r)
      }
  return [...out.values()]
}
/** Pages a role may open, and those in its sidebar, in page order. */
export function access(app: App, roleId: string) {
  const pages = app.pages.filter((p) => !p.roles.length || p.roles.includes(roleId))
  return { pages, menu: pages.filter((p) => p.menu) }
}
/** The page and block holding `id`, which may be a page id or a block id. */
export function locate(app: App | undefined, id: string) {
  if (!app || !id) return
  for (const page of app.pages) {
    if (page.id === id) return { page, block: undefined }
    const block = page.blocks.find((b) => b.id === id)
    if (block) return { page, block }
  }
}
export function appBounds(app: App) {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const p of app.pages) {
    const { w, h } = pageSize(p)
    left = Math.min(left, p.x)
    top = Math.min(top, p.y)
    right = Math.max(right, p.x + w)
    bottom = Math.max(bottom, p.y + h)
  }
  return { left, top, right, bottom }
}

// ---------------------------------------------------------------------------------------------------------------
/** The Bonze Cafe walkthrough continues into the app: three statements and the screens they produce. */
export const exampleScreens: { line: string; patch: AppPatch }[] = [
  {
    line: "The branch manager needs a dashboard with today's deliveries, pending confirmations and low stock as cards, a bar chart of sweets delivered per branch this week, and a table of today's deliveries with branch, items, quantity and status that can be filtered by branch.",
    patch: appPatchSchema.parse({
      roles: [{ name: 'Branch Manager', detail: 'Confirms deliveries and watches stock', home: 'Dashboard' }],
      pages: [
        {
          name: 'Dashboard',
          type: 'dashboard',
          roles: ['Branch Manager'],
          detail: "Today's deliveries and stock at a glance",
          blocks: [
            { type: 'kpi', title: "Today's Deliveries" },
            { type: 'kpi', title: 'Pending Confirmations' },
            { type: 'kpi', title: 'Low Stock' },
            {
              type: 'chart',
              variant: 'bar',
              title: 'Sweets Delivered per Branch',
              size: 'full',
              items: [
                { name: 'Sweets', type: 'number', value: 'kg' },
                { name: 'Branch', type: 'text', flags: ['dimension'] },
              ],
              settings: [{ name: 'Date range', value: 'This week' }],
            },
            {
              type: 'table',
              title: "Today's Deliveries",
              items: [
                { name: 'Branch', type: 'text', flags: ['filter'] },
                { name: 'Items', type: 'text' },
                { name: 'Quantity', type: 'number' },
                { name: 'Status', type: 'status', value: 'On the way, Delivered, Confirmed' },
              ],
            },
          ],
        },
      ],
    }),
  },
  {
    line: 'Clicking a delivery opens its details page with a Confirm receipt button that updates the inventory and goes back to the dashboard.',
    patch: appPatchSchema.parse({
      pages: [
        {
          name: 'Dashboard',
          type: 'dashboard',
          blocks: [
            {
              type: 'table',
              title: "Today's Deliveries",
              actions: [{ name: 'Open delivery', place: 'open', to: 'Delivery Details' }],
            },
          ],
        },
        {
          name: 'Delivery Details',
          type: 'detail',
          roles: ['Branch Manager'],
          detail: 'One delivery and its confirmation',
          blocks: [
            {
              type: 'details',
              title: 'Delivery',
              items: [
                { name: 'Branch', type: 'text' },
                { name: 'Sweets', type: 'number', value: 'kg' },
                { name: 'Milk', type: 'number', value: 'L' },
                { name: 'Status', type: 'status' },
              ],
              actions: [
                {
                  name: 'Confirm receipt',
                  place: 'toolbar',
                  to: 'Dashboard',
                  detail: 'Updates the inventory',
                },
              ],
            },
          ],
        },
      ],
    }),
  },
  {
    line: 'Kitchen staff manage the products with name, unit and daily quantity.',
    patch: appPatchSchema.parse({
      roles: [{ name: 'Kitchen Staff', detail: 'Maintains the product list', home: 'Products' }],
      crud: [
        {
          entity: 'Product',
          roles: ['Kitchen Staff'],
          fields: [
            { name: 'Name', type: 'text', flags: ['required'] },
            { name: 'Unit', type: 'select', value: 'kg, L, pieces' },
            { name: 'Daily Quantity', type: 'number' },
          ],
        },
      ],
    }),
  },
]
/** Gives the walkthrough's screens fixed ids and places, so that its steps do not redraw each other. */
export function settleExample(app: App): App {
  const ids = new Map<string, string>()
  app.roles.forEach((r, i) => ids.set(r.id, 'r_demo' + i))
  app.pages.forEach((p, i) => {
    ids.set(p.id, 'p_demo' + i)
    p.blocks.forEach((b, j) => ids.set(b.id, 'b_demo' + i + '_' + j))
  })
  const at: Record<string, [number, number]> = {
    Dashboard: [0, 0],
    'Delivery Details': [PAGE.w + 160, 0],
    Products: [0, 720],
    'Product details': [PAGE.w + 160, 600],
    'Product form': [PAGE.w + 160, 860],
  }
  const id = (x: string) => ids.get(x) ?? x
  return {
    roles: app.roles.map((r) => ({ ...r, id: id(r.id), ...(r.home ? { home: id(r.home) } : {}) })),
    pages: app.pages.map((p, i) => ({
      ...p,
      id: id(p.id),
      roles: p.roles.map(id),
      x: at[p.name]?.[0] ?? i * (PAGE.w + 160),
      y: at[p.name]?.[1] ?? 0,
      blocks: p.blocks.map((b) => ({
        ...b,
        id: id(b.id),
        actions: b.actions.map((a) => (a.to ? { ...a, to: id(a.to) } : a)),
      })),
    })),
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Manual edits
/** Removes a page; buttons that opened it no longer open anything and roles that landed on it have no home. */
export function dropPage(app: App, id: string): App {
  return {
    roles: app.roles.map((r) => {
      if (r.home !== id) return r
      const { home: _, ...rest } = r
      return rest
    }),
    pages: app.pages
      .filter((p) => p.id !== id)
      .map((p) => ({
        ...p,
        blocks: p.blocks.map((b) => ({
          ...b,
          actions: b.actions.map((a) => {
            if (a.to !== id) return a
            const { to: _, ...rest } = a
            return rest
          }),
        })),
      })),
  }
}
/** Removes a role and the access it gave. */
export function dropRole(app: App, id: string): App {
  return {
    roles: app.roles.filter((r) => r.id !== id),
    pages: app.pages.map((p) => (p.roles.includes(id) ? { ...p, roles: p.roles.filter((r) => r !== id) } : p)),
  }
}
export function dropBlock(app: App, id: string): App {
  return {
    ...app,
    pages: app.pages.map((p) =>
      p.blocks.some((b) => b.id === id) ? { ...p, blocks: p.blocks.filter((b) => b.id !== id) } : p,
    ),
  }
}
/** Changes one page (found by page or block id) with `fn`. */
export function editPage(app: App, id: string, fn: (p: Page) => Page): App {
  return {
    ...app,
    pages: app.pages.map((p) => (p.id === id || p.blocks.some((b) => b.id === id) ? fn(p) : p)),
  }
}
/** A new empty page of a type, named after the type and placed right of the others. */
export function addPage(app: App, type: PageType, name: string): { app: App; page: Page } {
  const taken = appIds(app)
  const right = Math.max(-140, ...app.pages.map((p) => p.x + pageSize(p).w))
  let title = name,
    n = 1
  while (app.pages.some((p) => norm(p.name) === norm(title))) title = name + ' ' + ++n
  const page: Page = {
    id: shortId('p', taken),
    name: title,
    type,
    roles: [],
    menu: inMenu(type),
    detail: '',
    blocks: [],
    x: right + 140,
    y: 0,
    sources: [],
  }
  return { app: { ...app, pages: [...app.pages, page] }, page }
}
/** A new block for the inspector's "Add block". */
export function newBlock(app: App, type: BlockType, title: string): Block {
  return {
    id: shortId('b', appIds(app)),
    type,
    ...(type === 'chart' ? { variant: 'bar' as const } : {}),
    title,
    items: [],
    settings: [],
    actions: [],
  }
}
/**
 * Maps the ids of `next` that are not in `base` through `stable`, everywhere they are referenced. Live previews
 * merge each interim reading afresh; this keeps a page drawn while the person speaks from being redrawn.
 */
export function steadyIds(base: App | undefined, next: App, stable: (key: string, id: string) => string): App {
  const known = base ? appIds(base) : new Set<string>()
  const map = new Map<string, string>()
  for (const r of next.roles) if (!known.has(r.id)) map.set(r.id, stable('r' + norm(r.name), r.id))
  for (const p of next.pages) {
    const pageKey = 'p' + norm(p.name)
    if (!known.has(p.id)) map.set(p.id, stable(pageKey, p.id))
    p.blocks.forEach((b, i) => {
      if (!known.has(b.id)) map.set(b.id, stable(pageKey + '|' + b.type + '|' + i, b.id))
    })
  }
  if (!map.size) return next
  const id = (x: string) => map.get(x) ?? x
  return {
    roles: next.roles.map((r) => ({ ...r, id: id(r.id), ...(r.home ? { home: id(r.home) } : {}) })),
    pages: next.pages.map((p) => ({
      ...p,
      id: id(p.id),
      roles: p.roles.map(id),
      blocks: p.blocks.map((b) => ({
        ...b,
        id: id(b.id),
        actions: b.actions.map((a) => (a.to ? { ...a, to: id(a.to) } : a)),
      })),
    })),
  }
}
