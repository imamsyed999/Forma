import { access, routesOf, type App, type Block, type Datum } from '../../shared-code/app'
import type { Project } from '../../shared-code/model'
import { t as translate } from '../lang'
/** Free text on one line: a line break in a description must not start a heading or a list item of the brief. */
const t = (s: string) => translate(s).replace(/\s*\n\s*/g, ' ')
import { blockNames, pageNames } from './icons'
import { chartNames, dataNames, flagLabels, itemWords, placeNames } from './inspector-labels'
/** Source references such as "[S3]" for a list of statement ids. */
type Cite = (ids: string[]) => string
type Flags = NonNullable<Datum['flags']>

// Markdown tables: one line per row, so cell text loses its line breaks and escapes the column separator.
const cell = (s: string) =>
  s
    .replace(/\s*\n\s*/g, ' ')
    .replace(/\|/g, '\\|')
    .trim()
const line = (cells: string[]) => '| ' + cells.map(cell).join(' | ') + ' |'
const table = (head: string[], rows: string[][]) =>
  [line(head), '|' + head.map(() => ' --- |').join(''), ...rows.map(line)].join('\n')
const tick = (on: boolean | undefined) => (on ? '✓' : '')
const join = (parts: (string | number | false | undefined)[], sep = ' · ') => parts.filter(Boolean).join(sep)

const pageName = (app: App, id?: string) => t(app.pages.find((p) => p.id === id)?.name ?? '')
const roleName = (app: App, id: string) => t(app.roles.find((r) => r.id === id)?.name ?? '')
const who = (app: App, roles: string[]) =>
  roles.length ? roles.map((r) => roleName(app, r)).join(', ') : t('Everyone')

/** The value and rule of an item, with the flags that are not given a column of their own. */
const notes = (d: Datum, shown: Flags) =>
  join(
    [
      d.value && (['status', 'select', 'tags'].includes(d.type) ? t('Options') + ': ' + d.value : t(d.value)),
      d.rule && t(d.rule),
      ...(d.flags ?? []).filter((f) => !shown.includes(f)).map((f) => t(flagLabels[f])),
    ],
    '; ',
  )
/** Tables, forms, details and lists set out their items as a table; other blocks list them (see block). */
function itemTable(b: Block) {
  if (!b.items.length) return ''
  const type = (d: Datum) => t(dataNames[d.type])
  if (b.type === 'form')
    return table(
      [t('Field'), t('Type'), t('Required'), t('Rules')],
      b.items.map((d) => [t(d.name), type(d), tick(d.flags?.includes('required')), notes(d, ['required'])]),
    )
  if (b.type === 'table' || b.type === 'list') {
    const name = b.type === 'table' ? t('Column') : t('Field')
    return table(
      [name, t('Type'), t('Options or rules'), t('Filter'), t('Sort'), t('Search')],
      b.items.map((d) => [
        t(d.name),
        type(d),
        notes(d, ['filter', 'sort', 'search']),
        tick(d.flags?.includes('filter')),
        tick(d.flags?.includes('sort')),
        tick(d.flags?.includes('search')),
      ]),
    )
  }
  if (b.type === 'details')
    return table(
      [t('Field'), t('Type'), t('Options or rules')],
      b.items.map((d) => [t(d.name), type(d), notes(d, [])]),
    )
  return ''
}
function block(app: App, b: Block) {
  const grid = itemTable(b)
  const title =
    '**' +
    t(b.title || blockNames[b.type]) +
    '** · ' +
    t(blockNames[b.type]) +
    (b.variant ? ' (' + t(chartNames[b.variant]) + ')' : '')
  const bullets = [
    !grid &&
      b.items.length &&
      '- ' +
        t(itemWords(b.type)[0]) +
        b.items.map((d) => '\n  - ' + join([t(d.name), t(dataNames[d.type]), notes(d, [])])).join(''),
    b.settings.length &&
      '- ' +
        t('Settings') +
        b.settings.map((s) => '\n  - ' + t(s.name) + (s.value.trim() ? ': ' + t(s.value) : '')).join(''),
    b.actions.length &&
      '- ' +
        t('Buttons') +
        b.actions
          .map(
            (a) =>
              '\n  - ' +
              t(a.name) +
              ' (' +
              t(placeNames[a.place]) +
              ')' +
              (a.to && pageName(app, a.to) ? ' → ' + pageName(app, a.to) : '') +
              (a.detail ? ' · ' + t(a.detail) : ''),
          )
          .join(''),
  ]
  return join([join([title, b.detail && t(b.detail)], '\n'), grid, join(bullets, '\n')], '\n\n')
}
/** The written specification of one page: what it shows, who opens it and where its buttons lead. */
export function pageSpec(app: App, id: string, cite: Cite = () => '') {
  const page = app.pages.find((p) => p.id === id)
  if (!page) return ''
  const from = routesOf(app)
    .filter((r) => r.to === page.id)
    .map((r) => pageName(app, r.from) + ' (' + r.actions.map((x) => t(x.action.name)).join(', ') + ')')
  // Without a description, the statements that asked for the page are cited with the facts.
  const facts = [
    !page.detail && cite(page.sources) && '- ' + t('Sources') + ': ' + cite(page.sources),
    '- ' + t('Who can open it') + ': ' + who(app, page.roles),
    '- ' + t(page.menu ? 'Shown in the menu' : 'Not in the menu'),
    from.length && '- ' + t('Opened from') + ': ' + from.join(', '),
    page.locked && '- ' + t('Locked against AI changes'),
  ]
  return join(
    [
      '#### ' + t(page.name) + ' (' + t(pageNames[page.type]) + ')',
      page.detail && join([t(page.detail), cite(page.sources)], ' '),
      join(facts, '\n'),
      ...(page.stub || !page.blocks.length
        ? [t('Not specified yet.')]
        : page.blocks.map((b) => block(app, b))),
    ],
    '\n\n',
  )
}
/** The "Application design" section of the requirements brief. */
export function appBrief(p: Project) {
  const g = p.graph
  const app = g.app ?? { roles: [], pages: [] }
  const cite: Cite = (ids) =>
    ids
      .map((id) => g.log.findIndex((s) => s.id === id) + 1)
      .filter(Boolean)
      .map((n) => '[S' + n + ']')
      .join(' ')
  const routes = routesOf(app)
  const roles = app.roles.map((r) => {
    const open = access(app, r.id).pages
    return (
      '- **' +
      t(r.name) +
      '**' +
      (r.detail ? ': ' + t(r.detail) : '') +
      (cite(r.sources) ? ' ' + cite(r.sources) : '') +
      (r.home ? '\n  - ' + t('Home page') + ': ' + pageName(app, r.home) : '') +
      '\n  - ' +
      t('Can open') +
      ': ' +
      (open.length ? open.map((x) => t(x.name)).join(', ') : t('No pages yet'))
    )
  })
  const nav = routes.flatMap((r) =>
    r.actions.map(({ action }) => [
      pageName(app, r.from),
      t(action.name) + ' (' + t(placeNames[action.place]) + ')',
      pageName(app, r.to),
    ]),
  )
  return join(
    [
      '## ' + t('Application design'),
      join([
        app.roles.length + ' ' + t('roles'),
        app.pages.length + ' ' + t('pages'),
        nav.length + ' ' + t('links between pages'),
      ]),
      '### ' + t('Roles'),
      roles.length ? roles.join('\n') : t('No roles described yet. Every page is open to everyone.'),
      ...(app.roles.length && app.pages.length
        ? [
            '### ' + t('Access'),
            table(
              [t('Page'), ...app.roles.map((r) => t(r.name))],
              app.pages.map((x) => [
                t(x.name),
                ...app.roles.map((r) => tick(!x.roles.length || x.roles.includes(r.id))),
              ]),
            ),
          ]
        : []),
      '### ' + t('Pages'),
      ...(app.pages.length ? app.pages.map((x) => pageSpec(app, x.id, cite)) : [t('None recorded.')]),
      '### ' + t('Navigation'),
      nav.length ? table([t('From'), t('Button'), t('To')], nav) : t('No buttons open other pages yet.'),
    ],
    '\n\n',
  )
}
