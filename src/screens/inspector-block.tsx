import { useEffect, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, CornerDownRight, Plus, Trash2, X } from 'lucide-react'
import {
  addPage,
  blockTypes,
  chartTypes,
  dataTypes,
  dropBlock,
  editPage,
  emptyApp,
  flagNames,
  guessType,
  has,
  places,
  sizes,
  type Action,
  type Block,
  type Datum,
  type Page,
} from '../../shared-code/app'
import type { Graph } from '../../shared-code/model'
import { t } from '../lang'
import { blockIcons, blockNames, pageIcons } from './icons'
import {
  chartNames,
  commonSettings,
  dataNames,
  flagLabels,
  flagsFor,
  itemWords,
  placeNames,
  sizeNames,
} from './inspector-labels'
import { Editable, Rail, Tool, move } from './inspector-parts'
type Edit = (fn: (g: Graph) => Graph) => void
const NEW = '\u0000new'
/** A page that has been given content is no longer a placeholder. */
export function described(p: Page): Page {
  if (!p.stub) return p
  const { stub: _, ...rest } = p
  return rest
}
/** Drops empty optional text, so that cleared values leave no trace in the saved project. */
/** Drops optional keys left empty. A block's title is required, even when it is empty. */
function tidy<T extends object>(o: T): T {
  return Object.fromEntries(
    Object.entries(o).filter(([k, v]) => k === 'title' || (v !== undefined && v !== '')),
  ) as T
}
/** The block that was just added: its title gets the focus once, so it can be named straight away. */
export const fresh = { block: '' }

export function BlockView({
  g,
  page,
  block,
  change,
  readOnly,
  inspect,
  notify,
}: {
  g: Graph
  page: Page
  block: Block
  change: Edit
  readOnly: boolean
  inspect: (id: string) => void
  notify: (s: string) => void
}) {
  const app = g.app ?? emptyApp()
  const [focus, setFocus] = useState(() => (fresh.block === block.id ? 'title' : ''))
  useEffect(() => {
    fresh.block = ''
  }, [])
  const edit = (fn: (b: Block) => Block) =>
    change((g) => ({
      ...g,
      app: editPage(g.app ?? emptyApp(), block.id, (p) =>
        described({ ...p, blocks: p.blocks.map((b) => (b.id === block.id ? fn(b) : b)) }),
      ),
    }))
  const editItem = (i: number, changes: Partial<Datum>) =>
    edit((b) => ({
      ...b,
      items: b.items.map((d, j) => {
        if (j !== i) return d
        const next = tidy({ ...d, ...changes })
        if (!next.flags?.length) delete next.flags
        return next
      }),
    }))
  const editAction = (i: number, changes: Partial<Action>) =>
    edit((b) => ({ ...b, actions: b.actions.map((a, j) => (j === i ? tidy({ ...a, ...changes }) : a)) }))
  const unique = (list: { name: string }[], word: string) => {
    let n = list.length + 1
    while (list.some((x) => x.name === t(word) + ' ' + n)) n++
    return t(word) + ' ' + n
  }
  const [heading, addLabel, noun] = itemWords(block.type)
  const flags = flagsFor(block.type)
  const Icon = blockIcons[block.type],
    PageIcon = pageIcons[page.type]
  const showItems = block.items.length > 0 || !['text', 'actions'].includes(block.type)
  /** Points a button at a new page named after it; whoever sees the button may open the page. */
  function linkNew(i: number, a: Action) {
    if ((g.app?.pages.length ?? 0) >= 300) {
      notify('Too many pages. Remove unused pages first.')
      return
    }
    change((g) => {
      const made = addPage(g.app ?? emptyApp(), guessType(a.name), a.name)
      const target = { ...made.page, roles: page.roles }
      return {
        ...g,
        app: editPage(
          { ...made.app, pages: made.app.pages.map((p) => (p.id === target.id ? target : p)) },
          block.id,
          (p) =>
            described({
              ...p,
              blocks: p.blocks.map((b) =>
                b.id === block.id
                  ? { ...b, actions: b.actions.map((x, j) => (j === i ? { ...x, to: target.id } : x)) }
                  : b,
              ),
            }),
        ),
      }
    })
  }
  function removeBlock() {
    if (page.locked) return notify('Unlock this page before deleting it.')
    change((g) => ({ ...g, app: dropBlock(g.app ?? emptyApp(), block.id) }))
    inspect(page.id)
  }
  return (
    <div className="insp stack">
      <button className="insCrumb" onClick={() => inspect(page.id)}>
        <ChevronLeft size={15} className="insFlip" />
        <PageIcon size={14} />
        <span dir="auto">{t(page.name)}</span>
      </button>
      <div className="insHead">
        <div className="insArt">
          <Icon size={20} />
        </div>
        <div>
          <small>
            {t(blockNames[block.type])}
            {block.variant && ' · ' + t(chartNames[block.variant])}
          </small>
          <h2 dir="auto">{t(block.title || blockNames[block.type])}</h2>
        </div>
      </div>
      <label>
        {t('Title')}
        <Editable
          value={t(block.title)}
          disabled={readOnly}
          autoFocus={focus === 'title'}
          update={(title) => edit((b) => ({ ...b, title }))}
        />
      </label>
      <div className="insPair">
        <label>
          {t('Block type')}
          <select
            value={block.type}
            disabled={readOnly}
            onChange={(e) => {
              const type = e.target.value as Block['type']
              edit(({ variant, ...b }) =>
                type === 'chart' ? { ...b, type, variant: variant ?? 'bar' } : { ...b, type },
              )
            }}
          >
            {blockTypes.map((k) => (
              <option key={k} value={k}>
                {t(blockNames[k])}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('Width')}
          <select
            value={block.size ?? ''}
            disabled={readOnly}
            onChange={(e) =>
              edit((b) => tidy({ ...b, size: (e.target.value || undefined) as Block['size'] }))
            }
          >
            <option value="">{t('Automatic')}</option>
            {sizes.map((k) => (
              <option key={k} value={k}>
                {t(sizeNames[k])}
              </option>
            ))}
          </select>
        </label>
      </div>
      {block.type === 'chart' && (
        <label>
          {t('Chart type')}
          <select
            value={block.variant ?? 'bar'}
            disabled={readOnly}
            onChange={(e) => edit((b) => ({ ...b, variant: e.target.value as Block['variant'] }))}
          >
            {chartTypes.map((k) => (
              <option key={k} value={k}>
                {t(chartNames[k])}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        {t('Description')}
        <Editable
          area
          max={500}
          value={t(block.detail ?? '')}
          disabled={readOnly}
          placeholder={t('What it shows and why')}
          update={(detail) => edit((b) => tidy({ ...b, detail }))}
        />
      </label>
      {showItems && (
        <section className="insSection">
          <h3>
            {t(heading)}
            <span className="insCount">{block.items.length}</span>
          </h3>
          {block.items.map((d, i) => {
            const shown = [...flags, ...(d.flags ?? []).filter((f) => !flags.includes(f))]
            const options = ['status', 'select', 'tags'].includes(d.type)
            const value = (
              <Editable
                max={500}
                value={t(d.value ?? '')}
                label={options ? t('Options') : t('Sample or unit')}
                placeholder={options ? t('Options, separated by commas') : t('Sample or unit')}
                disabled={readOnly}
                update={(value) => editItem(i, { value })}
              />
            )
            const rule = (
              <Editable
                max={500}
                value={d.rule ?? ''}
                label={t('Rule')}
                placeholder={t('Rule or default')}
                disabled={readOnly}
                update={(rule) => editItem(i, { rule })}
              />
            )
            return (
              <div className="insItem" key={i}>
                <div className="insFields">
                  <div className="insLine">
                    <Editable
                      required
                      value={t(d.name)}
                      label={t('Name')}
                      disabled={readOnly}
                      autoFocus={focus === 'item' + i}
                      update={(name) => editItem(i, { name })}
                    />
                    <select
                      aria-label={t('Data type')}
                      value={d.type}
                      disabled={readOnly}
                      onChange={(e) => editItem(i, { type: e.target.value as Datum['type'] })}
                    >
                      {dataTypes.map((k) => (
                        <option key={k} value={k}>
                          {t(dataNames[k])}
                        </option>
                      ))}
                    </select>
                  </div>
                  {/* Options of a status or choice are often long, so they get a line of their own. */}
                  {options ? (
                    <>
                      <div className="insLine">{value}</div>
                      <div className="insLine">{rule}</div>
                    </>
                  ) : (
                    <div className="insLine">
                      {value}
                      {rule}
                    </div>
                  )}
                  {shown.length > 0 && (
                    <div className="insOpts">
                      {shown.map((f) => {
                        const on = !!d.flags?.includes(f)
                        return (
                          <button
                            key={f}
                            type="button"
                            className={'insOpt' + (on ? ' on' : '')}
                            aria-pressed={on}
                            disabled={readOnly}
                            onClick={() =>
                              editItem(i, {
                                flags: flagNames.filter((x) => (x === f ? !on : d.flags?.includes(x))),
                              })
                            }
                          >
                            {on && <Check size={12} />}
                            {t(flagLabels[f])}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
                {!readOnly && (
                  <Rail
                    i={i}
                    count={block.items.length}
                    shift={(by) => edit((b) => ({ ...b, items: move(b.items, i, by) }))}
                    remove={() => edit((b) => ({ ...b, items: b.items.filter((_, j) => j !== i) }))}
                  />
                )}
              </div>
            )
          })}
          {!readOnly && block.items.length < 80 && (
            <button
              className="btn insAdd"
              onClick={() => {
                setFocus('item' + block.items.length)
                edit((b) => ({ ...b, items: [...b.items, { name: unique(b.items, noun), type: 'text' }] }))
              }}
            >
              <Plus size={15} />
              {t(addLabel)}
            </button>
          )}
        </section>
      )}
      <section className="insSection">
        <h3>
          {t('Settings')}
          <span className="insCount">{block.settings.length}</span>
        </h3>
        {block.settings.map((s, i) => (
          <div className="insLine insSetting" key={i}>
            <Editable
              required
              value={t(s.name)}
              label={t('Setting')}
              disabled={readOnly}
              autoFocus={focus === 'setting' + i}
              update={(name) =>
                edit((b) => ({ ...b, settings: b.settings.map((x, j) => (j === i ? { ...x, name } : x)) }))
              }
            />
            <Editable
              max={500}
              value={t(s.value)}
              label={t('Value')}
              placeholder={t('On')}
              disabled={readOnly}
              update={(value) =>
                edit((b) => ({ ...b, settings: b.settings.map((x, j) => (j === i ? { ...x, value } : x)) }))
              }
            />
            {!readOnly && (
              <Tool
                title={t('Remove')}
                className="insDanger"
                onClick={() => edit((b) => ({ ...b, settings: b.settings.filter((_, j) => j !== i) }))}
              >
                <X size={15} />
              </Tool>
            )}
          </div>
        ))}
        {!readOnly && block.settings.length < 40 && (
          <div className="insOpts">
            {commonSettings
              .filter((name) => !has(block, name))
              .map((name) => (
                <button
                  key={name}
                  type="button"
                  className="insOpt insNew"
                  onClick={() => edit((b) => ({ ...b, settings: [...b.settings, { name, value: '' }] }))}
                >
                  <Plus size={12} />
                  {t(name)}
                </button>
              ))}
            <button
              type="button"
              className="insOpt insNew"
              onClick={() => {
                setFocus('setting' + block.settings.length)
                edit((b) => ({
                  ...b,
                  settings: [...b.settings, { name: unique(b.settings, 'Setting'), value: '' }],
                }))
              }}
            >
              <Plus size={12} />
              {t('Other')}
            </button>
          </div>
        )}
      </section>
      <section className="insSection">
        <h3>
          {t('Buttons')}
          <span className="insCount">{block.actions.length}</span>
        </h3>
        {block.actions.map((a, i) => {
          const target = app.pages.find((p) => p.id === a.to)
          return (
            <div className="insItem" key={i}>
              <div className="insFields">
                <div className="insLine">
                  <Editable
                    required
                    value={t(a.name)}
                    label={t('Button')}
                    disabled={readOnly}
                    autoFocus={focus === 'action' + i}
                    update={(name) => editAction(i, { name })}
                  />
                  <select
                    aria-label={t('Where it sits')}
                    value={a.place}
                    disabled={readOnly}
                    onChange={(e) => editAction(i, { place: e.target.value as Action['place'] })}
                  >
                    {places.map((k) => (
                      <option key={k} value={k}>
                        {t(placeNames[k])}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="insLine insTarget">
                  <CornerDownRight size={15} className="insFlip" />
                  <select
                    aria-label={t('Opens')}
                    value={target ? target.id : ''}
                    disabled={readOnly}
                    onChange={(e) =>
                      e.target.value === NEW
                        ? linkNew(i, a)
                        : editAction(i, { to: e.target.value || undefined })
                    }
                  >
                    <option value="">{t('Opens no page')}</option>
                    {app.pages
                      .filter((p) => p.id !== page.id)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {t(p.name)}
                        </option>
                      ))}
                    {app.pages.length < 300 && <option value={NEW}>{t('New page…')}</option>}
                  </select>
                  {target && (
                    <Tool title={t('Open page')} onClick={() => inspect(target.id)}>
                      <ChevronRight size={16} className="insFlip" />
                    </Tool>
                  )}
                </div>
                <div className="insLine">
                  <Editable
                    max={500}
                    value={t(a.detail ?? '')}
                    label={t('What happens')}
                    placeholder={t('What happens (optional)')}
                    disabled={readOnly}
                    update={(detail) => editAction(i, { detail })}
                  />
                </div>
              </div>
              {!readOnly && (
                <Rail
                  i={i}
                  count={block.actions.length}
                  shift={(by) => edit((b) => ({ ...b, actions: move(b.actions, i, by) }))}
                  remove={() => edit((b) => ({ ...b, actions: b.actions.filter((_, j) => j !== i) }))}
                />
              )}
            </div>
          )
        })}
        {!readOnly && block.actions.length < 40 && (
          <button
            className="btn insAdd"
            onClick={() => {
              setFocus('action' + block.actions.length)
              edit((b) => ({
                ...b,
                actions: [
                  ...b.actions,
                  { name: unique(b.actions, 'Button'), place: b.type === 'form' ? 'footer' : 'toolbar' },
                ],
              }))
            }}
          >
            <Plus size={15} />
            {t('Add button')}
          </button>
        )}
      </section>
      {!readOnly && (
        <button className="btn danger" onClick={removeBlock}>
          <Trash2 size={16} />
          {t('Delete block')}
        </button>
      )}
    </div>
  )
}
