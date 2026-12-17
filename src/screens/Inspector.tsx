import { useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  CornerDownRight,
  Eye,
  Lock,
  MonitorPlay,
  MousePointerClick,
  Plus,
  Trash2,
  UsersRound,
} from 'lucide-react'
import {
  access,
  appIds,
  blockTypes,
  dropRole,
  editPage,
  emptyApp,
  locate,
  newBlock,
  pageTypes,
  routesOf,
  shortId,
  type App,
  type BlockType,
  type Page,
  type Role,
} from '../../shared-code/app'
import type { Graph } from '../../shared-code/model'
import { t } from '../lang'
import { blockIcons, blockNames, pageIcons, pageNames } from './icons'
import { placeNames } from './inspector-labels'
import { Editable, Switch, Tool, move } from './inspector-parts'
import { BlockView, described, fresh } from './inspector-block'
import { pageSpec } from './spec'
import './inspector.css'
type Edit = (fn: (g: Graph) => Graph) => void
const draft = (p: { sources: string[] }) => (p.sources.includes('partial') ? ' insDraft' : '')

/** The side panel for a page or one of its blocks: `id` is a page id or a block id. */
export function PageInspector(props: {
  g: Graph
  id: string
  change: Edit
  readOnly: boolean
  inspect: (id: string) => void
  preview: (pageId: string) => void
  notify: (s: string) => void
  remove: () => void
}) {
  const spot = locate(props.g.app, props.id)
  if (!spot) return null
  return spot.block ? (
    <BlockView key={spot.block.id} {...props} page={spot.page} block={spot.block} />
  ) : (
    <PageView {...props} page={spot.page} />
  )
}

function PageView({
  g,
  page,
  change,
  readOnly,
  inspect,
  preview,
  notify,
  remove,
}: {
  g: Graph
  page: Page
  change: Edit
  readOnly: boolean
  inspect: (id: string) => void
  preview: (pageId: string) => void
  notify: (s: string) => void
  remove: () => void
}) {
  const app = g.app ?? emptyApp()
  const [adding, setAdding] = useState(false)
  // Content edits make a placeholder page a described one; access, menu and lock changes do not.
  const edit = (fn: (p: Page) => Page, content = true) =>
    change((g) => ({
      ...g,
      app: editPage(g.app ?? emptyApp(), page.id, (p) => (content ? described(fn(p)) : fn(p))),
    }))
  const Icon = pageIcons[page.type]
  const pageOf = (id?: string) => app.pages.find((p) => p.id === id)
  const from = routesOf(app).filter((r) => r.to === page.id)
  const buttons = page.blocks.flatMap((b) => b.actions.map((a) => ({ b, a })))
  function add(type: BlockType) {
    let id = ''
    change((g) => {
      const block = newBlock(g.app ?? emptyApp(), type, t(blockNames[type]))
      id = block.id
      return {
        ...g,
        app: editPage(g.app ?? emptyApp(), page.id, (p) => described({ ...p, blocks: [...p.blocks, block] })),
      }
    })
    if (id) {
      fresh.block = id
      inspect(id)
    }
  }
  function copy() {
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(pageSpec(app, page.id)))
      .then(
        () => notify('Copied'),
        () => notify('Copying failed.'),
      )
  }
  return (
    <div className="insp stack">
      <div className={'insHead' + draft(page)}>
        <div className="insArt">
          <Icon size={20} />
        </div>
        <div>
          <small>
            {t(pageNames[page.type])}
            {page.stub && ' · ' + t('Not specified yet')}
          </small>
          <h2 dir="auto">{t(page.name)}</h2>
        </div>
        {page.locked && <Lock size={16} className="insLocked" aria-label={t('Locked')} />}
      </div>
      <div className="insPair">
        <button className="btn" onClick={() => preview(page.id)}>
          <MonitorPlay size={16} />
          {t('Preview')}
        </button>
        <button className="btn" onClick={copy}>
          <Copy size={15} />
          {t('Copy spec')}
        </button>
      </div>
      <label>
        {t('Name')}
        <Editable
          required
          value={t(page.name)}
          disabled={readOnly}
          update={(name) => edit((p) => ({ ...p, name }))}
        />
      </label>
      <label>
        {t('Page type')}
        <select
          value={page.type}
          disabled={readOnly}
          onChange={(e) => edit((p) => ({ ...p, type: e.target.value as Page['type'] }))}
        >
          {pageTypes.map((k) => (
            <option key={k} value={k}>
              {t(pageNames[k])}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t('Description')}
        <Editable
          area
          max={2000}
          value={t(page.detail)}
          disabled={readOnly}
          placeholder={t('What this page is for')}
          update={(detail) => edit((p) => ({ ...p, detail }))}
        />
      </label>
      <section className="insSection">
        <h3>{t('Who can open it')}</h3>
        <div className="insOpts">
          <button
            type="button"
            className={'insOpt' + (page.roles.length ? '' : ' on')}
            aria-pressed={!page.roles.length}
            disabled={readOnly}
            onClick={() => edit((p) => ({ ...p, roles: [] }), false)}
          >
            {!page.roles.length && <Check size={12} />}
            {t('Everyone')}
          </button>
          {app.roles.map((r) => {
            const on = page.roles.includes(r.id)
            return (
              <button
                key={r.id}
                type="button"
                className={'insOpt' + (on ? ' on' : '')}
                aria-pressed={on}
                // Taking away the last role would open the page to everyone; the Everyone chip does that.
                disabled={readOnly || (on && page.roles.length === 1)}
                title={on && page.roles.length === 1 ? t('Choose Everyone to open the page to all roles') : undefined}
                onClick={() =>
                  edit(
                    (p) => ({
                      ...p,
                      roles: on
                        ? p.roles.filter((x) => x !== r.id)
                        : app.roles.map((x) => x.id).filter((x) => x === r.id || p.roles.includes(x)),
                    }),
                    false,
                  )
                }
              >
                {on && <Check size={12} />}
                <span dir="auto">{t(r.name)}</span>
              </button>
            )
          })}
        </div>
        {!app.roles.length && <small>{t('Roles appear when you say who uses the app.')}</small>}
      </section>
      <div className="insSwitches">
        <Switch
          label={t('Show in menu')}
          on={page.menu}
          disabled={readOnly}
          set={(menu) => edit((p) => ({ ...p, menu }), false)}
        />
        <Switch
          label={t('Locked')}
          hint={t('The AI leaves a locked page unchanged.')}
          on={!!page.locked}
          disabled={readOnly}
          set={(locked) => edit(({ locked: _, ...p }) => (locked ? { ...p, locked } : p), false)}
        />
      </div>
      <section className="insSection">
        <h3>
          {t('Blocks')}
          <span className="insCount">{page.blocks.length}</span>
        </h3>
        {page.blocks.length > 0 && (
          <div className="insList">
            {page.blocks.map((b, i) => {
              const I = blockIcons[b.type]
              return (
                <div className="insRow" key={b.id}>
                  <button className="insMain" onClick={() => inspect(b.id)}>
                    <span className="insGlyph">
                      <I size={15} />
                    </span>
                    <span className="insText">
                      <b dir="auto">{t(b.title || blockNames[b.type])}</b>
                      <small>
                        {t(blockNames[b.type])}
                        {b.items.length > 0 && ' · ' + b.items.length}
                      </small>
                    </span>
                  </button>
                  {!readOnly && (
                    <span className="insTools">
                      <Tool
                        title={t('Move up')}
                        disabled={!i}
                        onClick={() => edit((p) => ({ ...p, blocks: move(p.blocks, i, -1) }))}
                      >
                        <ArrowUp size={14} />
                      </Tool>
                      <Tool
                        title={t('Move down')}
                        disabled={i === page.blocks.length - 1}
                        onClick={() => edit((p) => ({ ...p, blocks: move(p.blocks, i, 1) }))}
                      >
                        <ArrowDown size={14} />
                      </Tool>
                      <Tool
                        title={t('Delete block')}
                        className="insDanger"
                        onClick={() =>
                          page.locked
                            ? notify('Unlock this page before deleting it.')
                            : edit((p) => ({ ...p, blocks: p.blocks.filter((x) => x.id !== b.id) }))
                        }
                      >
                        <Trash2 size={14} />
                      </Tool>
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        )}
        {!page.blocks.length && (
          <p className="insEmpty">{t(page.stub ? 'Not specified yet.' : 'No blocks yet.')}</p>
        )}
        {!readOnly && page.blocks.length < 40 && (
          <>
            <button className="btn insAdd" aria-expanded={adding} onClick={() => setAdding(!adding)}>
              <Plus size={15} />
              {t('Add block')}
            </button>
            {adding && (
              <div className="insGrid">
                {blockTypes.map((k) => {
                  const I = blockIcons[k]
                  return (
                    <button key={k} type="button" onClick={() => add(k)}>
                      <I size={16} />
                      {t(blockNames[k])}
                    </button>
                  )
                })}
              </div>
            )}
          </>
        )}
      </section>
      {buttons.length > 0 && (
        <section className="insSection">
          <h3>{t('Buttons on this page')}</h3>
          <div className="insList">
            {buttons.map(({ b, a }, i) => {
              const target = pageOf(a.to)
              return (
                <div className="insRow" key={i}>
                  <button className="insMain" onClick={() => inspect(b.id)}>
                    <span className="insGlyph">
                      <MousePointerClick size={15} />
                    </span>
                    <span className="insText">
                      <b dir="auto">{t(a.name)}</b>
                      <small dir="auto">
                        {t(placeNames[a.place])} · {t(b.title || blockNames[b.type])}
                      </small>
                    </span>
                  </button>
                  {target && (
                    <button className="insLink" title={t('Open page')} onClick={() => inspect(target.id)}>
                      <CornerDownRight size={14} className="insFlip" />
                      <span dir="auto">{t(target.name)}</span>
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      )}
      {from.length > 0 && (
        <section className="insSection">
          <h3>{t('Opened from')}</h3>
          <div className="insList">
            {from.map((r) => {
              const p = pageOf(r.from)!
              const I = pageIcons[p.type]
              return (
                <div className="insRow" key={r.id}>
                  <button className={'insMain' + draft(p)} onClick={() => inspect(p.id)}>
                    <span className="insGlyph">
                      <I size={15} />
                    </span>
                    <span className="insText">
                      <b dir="auto">{t(p.name)}</b>
                      <small dir="auto">{r.actions.map((x) => t(x.action.name)).join(', ')}</small>
                    </span>
                    <ChevronRight size={15} className="insFlip insEnd" />
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      )}
      {g.log
        .filter((s) => page.sources.includes(s.id))
        .map((s) => (
          <blockquote key={s.id} dir="auto">
            {s.mode === 'example' ? t(s.text) : s.text}
          </blockquote>
        ))}
      {!readOnly && (
        <button className="btn danger" onClick={remove}>
          <Trash2 size={16} />
          {t('Delete page')}
        </button>
      )}
    </div>
  )
}

// Roles get a steady colour by their place in the list, the same in the cards and in the access table.
const tones = [
  ['#efeaff', '#5a3cd0'],
  ['#e2f5ef', '#13775f'],
  ['#fff0db', '#9a5a06'],
  ['#e5efff', '#2a5ec2'],
  ['#fde7ee', '#ae365f'],
  ['#edf0f5', '#465166'],
]
function Avatar({ name, i }: { name: string; i: number }) {
  const [bg, fg] = tones[i % tones.length]
  const words = name.trim().split(/\s+/)
  // Arabic letters join, so one letter reads better than two.
  const letters = /[؀-ۿ]/.test(name)
    ? words[0].slice(0, 1)
    : words
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
        .toUpperCase()
  return (
    <span className="insAvatar" style={{ background: bg, color: fg }} aria-hidden>
      {letters}
    </span>
  )
}

/** Roles, what each of them may open, and the page by role access table. */
export function RolesPanel({
  g,
  change,
  readOnly,
  role,
  setRole,
  inspect,
}: {
  g: Graph
  change: Edit
  readOnly: boolean
  role: string
  setRole: (id: string) => void
  inspect: (id: string) => void
}) {
  const app = g.app ?? emptyApp()
  const [added, setAdded] = useState('')
  const editApp = (fn: (a: App) => App) => change((g) => ({ ...g, app: fn(g.app ?? emptyApp()) }))
  const editRole = (id: string, fn: (r: Role) => Role) =>
    editApp((a) => ({ ...a, roles: a.roles.map((r) => (r.id === id ? fn(r) : r)) }))
  function addRole() {
    let id = ''
    editApp((a) => {
      id = shortId('r', appIds(a))
      let n = a.roles.length + 1
      while (a.roles.some((r) => r.name === t('Role') + ' ' + n)) n++
      return { ...a, roles: [...a.roles, { id, name: t('Role') + ' ' + n, detail: '', sources: [] }] }
    })
    setAdded(id)
  }
  /** A tick gives or takes away one role's access. Pages open to everyone list every role first. */
  function toggle(page: Page, id: string) {
    editApp((a) =>
      editPage(a, page.id, (p) => {
        const ids = a.roles.map((r) => r.id)
        const had = p.roles.length ? p.roles : ids
        const next = had.includes(id) ? had.filter((x) => x !== id) : [...had, id]
        return next.length ? { ...p, roles: ids.filter((x) => next.includes(x)) } : p
      }),
    )
  }
  return (
    <div className="insp stack">
      {!app.roles.length ? (
        <div className="insIntro">
          <span className="insArt">
            <UsersRound size={20} />
          </span>
          <p>
            {t(
              'Roles appear when you say who uses the app, for example “Nurses can see the appointments page”.',
            )}
          </p>
        </div>
      ) : (
        <p className="insHint">
          {t('Each role sees only the pages it may open. View the canvas as a role to dim the others.')}
        </p>
      )}
      {app.roles.map((r, i) => {
        const open = access(app, r.id)
        const viewing = role === r.id
        return (
          <div className={'insRole' + (viewing ? ' on' : '') + draft(r)} key={r.id}>
            <div className="insLine">
              <Avatar name={t(r.name)} i={i} />
              <Editable
                required
                value={t(r.name)}
                label={t('Role name')}
                disabled={readOnly}
                autoFocus={added === r.id}
                update={(name) => editRole(r.id, (x) => ({ ...x, name }))}
              />
              <button
                type="button"
                className={'insView' + (viewing ? ' on' : '')}
                aria-pressed={viewing}
                title={t('Dim the pages this role cannot open')}
                onClick={() => setRole(viewing ? '' : r.id)}
              >
                <Eye size={14} />
                {viewing ? t('Viewing') : t('View as')}
              </button>
              {!readOnly && (
                <Tool
                  title={t('Delete role')}
                  className="insDanger"
                  onClick={() => {
                    // Pages only this role may open would be open to everyone: say so before deleting.
                    const opened = app.pages.filter((p) => p.roles.length === 1 && p.roles[0] === r.id)
                    if (
                      opened.length &&
                      !confirm(
                        t('These pages will be open to everyone:') +
                          ' ' +
                          opened.map((p) => t(p.name)).join(', ') +
                          '. ' +
                          t('Delete the role?'),
                      )
                    )
                      return
                    editApp((a) => dropRole(a, r.id))
                    if (viewing) setRole('')
                  }}
                >
                  <Trash2 size={14} />
                </Tool>
              )}
            </div>
            <Editable
              area
              max={2000}
              value={t(r.detail)}
              label={t('Description')}
              placeholder={t('What this role does')}
              disabled={readOnly}
              update={(detail) => editRole(r.id, (x) => ({ ...x, detail }))}
            />
            <label className="insInline">
              {t('Home page')}
              <select
                value={r.home ?? ''}
                disabled={readOnly}
                onChange={(e) =>
                  editRole(r.id, ({ home: _, ...x }) => (e.target.value ? { ...x, home: e.target.value } : x))
                }
              >
                <option value="">{t('None')}</option>
                {app.pages
                  .filter((p) => p.id === r.home || open.pages.includes(p))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {t(p.name)}
                    </option>
                  ))}
              </select>
            </label>
            {viewing ? (
              <div className="insList">
                {open.pages.map((p) => {
                  const I = pageIcons[p.type]
                  return (
                    <div className="insRow" key={p.id}>
                      <button className={'insMain' + draft(p)} onClick={() => inspect(p.id)}>
                        <span className="insGlyph">
                          <I size={15} />
                        </span>
                        <span className="insText">
                          <b dir="auto">{t(p.name)}</b>
                          <small>
                            {t(pageNames[p.type])}
                            {p.id === r.home && ' · ' + t('Home page')}
                            {p.menu && ' · ' + t('In the menu')}
                          </small>
                        </span>
                        <ChevronRight size={15} className="insFlip insEnd" />
                      </button>
                    </div>
                  )
                })}
                {!open.pages.length && <p className="insEmpty">{t('No pages yet')}</p>}
              </div>
            ) : (
              <small className="insMeta">
                {t('Pages')}: {open.pages.length} · {t('In the menu')}: {open.menu.length}
              </small>
            )}
          </div>
        )
      })}
      {!readOnly && app.roles.length < 60 && (
        <button className="btn insAdd" onClick={addRole}>
          <Plus size={15} />
          {t('Add role')}
        </button>
      )}
      {app.roles.length > 0 && app.pages.length > 0 && (
        <section className="insSection">
          <h3>{t('Access')}</h3>
          <div className="insMatrix">
            <table>
              <thead>
                <tr>
                  <th>{t('Page')}</th>
                  {app.roles.map((r, i) => (
                    <th key={r.id} title={t(r.name)}>
                      <Avatar name={t(r.name)} i={i} />
                      <span dir="auto">{t(r.name)}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {app.pages.map((p) => {
                  const all = !p.roles.length
                  return (
                    <tr key={p.id} className={draft(p)}>
                      <th scope="row">
                        <button className="insLink" onClick={() => inspect(p.id)}>
                          <span dir="auto">{t(p.name)}</span>
                        </button>
                      </th>
                      {app.roles.map((r) => {
                        const on = all || p.roles.includes(r.id)
                        // Empty means everyone, so the last role cannot be taken away here.
                        const last = on && (all ? app.roles.length : p.roles.length) === 1
                        return (
                          <td key={r.id}>
                            <button
                              type="button"
                              className={'insTick' + (on ? ' on' : '') + (all ? ' all' : '')}
                              aria-pressed={on}
                              aria-label={t(p.name) + ' · ' + t(r.name)}
                              title={last ? t('Give another role access first.') : undefined}
                              disabled={readOnly || last}
                              onClick={() => toggle(p, r.id)}
                            >
                              {on && <Check size={14} />}
                            </button>
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <small className="insMeta">
            {t('Click a cell to give or take away access. Light ticks mark pages open to everyone.')}
          </small>
        </section>
      )}
    </div>
  )
}
