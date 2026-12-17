import { useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { has, type Action, type Block, type Datum } from '../../shared-code/app'
import { t } from '../lang'
import {
  Act,
  Avatar,
  Buttons,
  Cell,
  Frame,
  Thumb,
  about,
  looks,
  numeric,
  useEnv,
  verbIcon,
} from './preview-parts'
import {
  compare,
  format,
  inPeriod,
  norm,
  number,
  optionsOf,
  periods,
  sampleRows,
  split,
  kindOf,
  type Row,
} from './sample'

type Paging = { on: boolean; size: number; total: number; infinite: boolean }
/** "50 per page" gives pages of 50; "Infinite scroll" a Load more button; no setting a short sample. */
function paging(b: Block, fallback: number): Paging {
  const s = has(b, 'pagination')
  if (!s) return { on: false, size: fallback, total: fallback, infinite: false }
  const v = norm(s.value)
  const size = Math.min(100, Math.max(3, parseInt(v.match(/\d+/)?.[0] ?? '') || 10))
  return {
    on: true,
    size,
    total: Math.min(400, size * 4 + 7),
    infinite: /infinite|scroll|load more|تمرير/.test(v),
  }
}
const textual = (d: Datum) =>
  ['text', 'longtext', 'email', 'phone', 'user', 'address', 'url', 'select', 'status'].includes(d.type)
const has_ = (d: Datum, f: string) => !!d.flags?.includes(f as never)
/** Words that put a default order newest or largest first. */
const descending = /desc|newest|latest|recent|highest|largest|most|z-a|تنازلي|الأحدث|الأعلى|الأكثر/

/** The rows of a table or list after its search, filter chips, the page's filter bar, sorting and paging. */
function useRecords(b: Block, fallback: number) {
  const env = useEnv()
  const c = about(env, b)
  const page = paging(b, fallback)
  const all = useMemo(
    () => sampleRows(b.id, b.items, page.total, c),
    [b.id, b.items, page.total, env.ar, c.about],
  )
  const cols = b.items.filter((d) => !has_(d, 'hidden'))
  const searchSetting = has(b, 'search')
  const searchable = !!searchSetting || cols.some((d) => has_(d, 'search'))
  const named = split(searchSetting?.value).concat(searchSetting?.value ? [searchSetting.value] : [])
  const searchCols = cols.some((d) => has_(d, 'search'))
    ? cols.filter((d) => has_(d, 'search'))
    : cols.filter((d) => named.some((n) => norm(n) === norm(d.name))).length
      ? cols.filter((d) => named.some((n) => norm(n) === norm(d.name)))
      : cols.filter(textual)
  const filterCols = cols.filter((d) => has_(d, 'filter'))
  const sortAll = !!has(b, 'sort') && !cols.some((d) => has_(d, 'sort'))
  const sortable = (d: Datum) => has_(d, 'sort') || sortAll
  const [sort, setSort] = useState(() => {
    const v = has(b, 'sort')?.value ?? ''
    const col = cols.find((d) => norm(v).includes(norm(d.name)))
    return col ? { col: col.name, dir: descending.test(norm(v)) ? -1 : 1 } : null
  })
  const [query, setQuery] = useState('')
  const [chips, setChips] = useState<Record<string, string>>({})
  const [pageNo, setPageNo] = useState(0)
  const [loaded, setLoaded] = useState(1)
  const [checked, setChecked] = useState<Set<string>>(new Set())
  /** `exact`: a value picked from a list (the table's chips); otherwise words typed in the page's filter bar. */
  const matches = (d: Datum, v: Row['cells'][string], want: string, exact: boolean) => {
    if (['date', 'datetime'].includes(d.type) && periods.includes(want)) return inPeriod(v, want)
    if (d.type === 'boolean') return (want === 'Yes') === !!v
    if (Array.isArray(v)) return v.some((x) => norm(x) === norm(want))
    if (['status', 'select'].includes(d.type)) return norm(String(v)) === norm(want)
    const shown = norm(d.type === 'user' ? String(v) : format(d, v, env.ar))
    return exact ? shown === norm(want) : shown.includes(norm(want))
  }
  const rows = useMemo(() => {
    const q = norm(query)
    const out = all.filter((row) => {
      if (q && !searchCols.some((d) => norm(format(d, row.cells[d.name], env.ar)).includes(q))) return false
      for (const [name, want] of Object.entries(chips)) {
        const d = cols.find((x) => x.name === name)
        if (d && want && !matches(d, row.cells[name], want, true)) return false
      }
      // The page's filter bar narrows every table that has a column of the same name.
      for (const [key, want] of Object.entries(env.filters)) {
        const d = cols.find((x) => norm(x.name) === key)
        if (d && want && !matches(d, row.cells[d.name], want, false)) return false
      }
      return true
    })
    if (sort) out.sort((x, y) => compare(x.cells[sort.col], y.cells[sort.col]) * sort.dir)
    return out
  }, [all, query, chips, env.filters, sort, env.ar])
  const pages = Math.max(1, Math.ceil(rows.length / page.size))
  const current = Math.min(pageNo, pages - 1)
  const shown = !page.on
    ? rows
    : page.infinite
      ? rows.slice(0, page.size * loaded)
      : rows.slice(current * page.size, (current + 1) * page.size)
  return {
    b,
    all,
    rows,
    shown,
    cols,
    page,
    pages,
    current,
    setPage: setPageNo,
    loadMore: () => setLoaded(loaded + 1),
    searchable,
    query,
    search: (s: string) => {
      setQuery(s)
      setPageNo(0)
    },
    filterCols,
    chips,
    chip: (name: string, v: string) => {
      setChips({ ...chips, [name]: v })
      setPageNo(0)
    },
    sortable,
    sort,
    toggleSort: (col: string) =>
      setSort(sort?.col === col ? (sort.dir === 1 ? { col, dir: -1 } : null) : { col, dir: 1 }),
    setSort,
    checked,
    setChecked,
  }
}
type Records = ReturnType<typeof useRecords>

function Toolbar({ rec, bulk, sortPicker }: { rec: Records; bulk: Action[]; sortPicker?: boolean }) {
  const env = useEnv()
  const c = about(env, rec.b)
  const filters = has(rec.b, 'filters')
  const extra = split(filters?.value).length
    ? split(filters?.value)
    : filters?.value.trim()
      ? [filters.value.trim()]
      : []
  const sortCols = rec.cols.filter(rec.sortable)
  if (rec.checked.size)
    return (
      <div className="pvToolbar pvBulk">
        <b>
          {number(rec.checked.size, env.ar)} {t('selected')}
        </b>
        {bulk.map((a) => (
          <Act key={a.name} a={a} look={looks(bulk)(a)} record={undefined} />
        ))}
        <span className="pvGrow" />
        <button type="button" className="pvBtn pvGhost" onClick={() => rec.setChecked(new Set())}>
          <X size={15} />
          <span>{t('Clear')}</span>
        </button>
      </div>
    )
  if (!rec.searchable && !rec.filterCols.length && !filters && !(sortPicker && sortCols.length)) return null
  return (
    <div className="pvToolbar">
      {rec.searchable && (
        <label className="pvSearch">
          <Search size={15} />
          <input
            type="search"
            value={rec.query}
            placeholder={t('Search…')}
            aria-label={t('Search')}
            onChange={(e) => rec.search(e.target.value)}
          />
        </label>
      )}
      {rec.filterCols.map((d) => {
        const options =
          d.type === 'boolean'
            ? ['Yes', 'No']
            : ['status', 'select', 'tags'].includes(d.type)
              ? optionsOf(d, c)
              : [
                  ...new Set(
                    rec.all.map((r) =>
                      d.type === 'user' ? String(r.cells[d.name]) : format(d, r.cells[d.name], env.ar),
                    ),
                  ),
                ]
                  .filter(Boolean)
                  .sort()
                  .slice(0, 14)
        const v = rec.chips[d.name] ?? ''
        return (
          <select
            key={d.name}
            className={'pvChipSelect' + (v ? ' on' : '')}
            value={v}
            aria-label={t(d.name)}
            onChange={(e) => rec.chip(d.name, e.target.value)}
          >
            <option value="">{t(d.name) + ': ' + t('All')}</option>
            {options.map((o) => (
              <option key={o} value={o}>
                {t(d.name) + ': ' + t(o)}
              </option>
            ))}
          </select>
        )
      })}
      {filters &&
        (extra.length ? extra : ['Filters']).map((name) => (
          <button key={name} type="button" className="pvChipBtn" onClick={() => env.note(t(name))}>
            <SlidersHorizontal size={14} />
            <span>{t(name)}</span>
          </button>
        ))}
      {sortPicker && sortCols.length > 0 && (
        <select
          className="pvChipSelect"
          aria-label={t('Sort by')}
          value={rec.sort ? rec.sort.col + '|' + rec.sort.dir : ''}
          onChange={(e) => {
            const [col, dir] = e.target.value.split('|')
            rec.setSort(col ? { col, dir: Number(dir) } : null)
          }}
        >
          <option value="">{t('Sort by')}</option>
          {sortCols.flatMap((d) => [
            <option key={d.name + '1'} value={d.name + '|1'}>
              {t(d.name) + ' ↑'}
            </option>,
            <option key={d.name + '-1'} value={d.name + '|-1'}>
              {t(d.name) + ' ↓'}
            </option>,
          ])}
        </select>
      )}
    </div>
  )
}
/** Page numbers around the current one, with gaps: 1 … 4 5 6 … 12. */
function pageList(pages: number, current: number) {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i)
  const near = [0, current - 1, current, current + 1, pages - 1].filter((i) => i >= 0 && i < pages)
  const out: (number | null)[] = []
  for (const i of [...new Set(near)].sort((a, b) => a - b)) {
    if (out.length && (out[out.length - 1] as number) < i - 1) out.push(null)
    out.push(i)
  }
  return out
}
function Pager({ rec }: { rec: Records }) {
  const env = useEnv()
  const { page, rows, shown, pages, current } = rec
  if (!page.on) return null
  if (page.infinite)
    return shown.length < rows.length ? (
      <div className="pvPager center">
        <button type="button" className="pvBtn pvSecondary" onClick={rec.loadMore}>
          {t('Load more')}
        </button>
      </div>
    ) : null
  const from = rows.length ? current * page.size + 1 : 0
  return (
    <div className="pvPager">
      <span className="pvMuted">
        {t('Showing')} {number(from, env.ar)}–{number(from + shown.length - (rows.length ? 1 : 0), env.ar)}{' '}
        {t('of')} {number(rows.length, env.ar)} · {number(page.size, env.ar)} {t('per page')}
      </span>
      <nav className="pvPages" aria-label={t('Pages')}>
        <button
          type="button"
          className="pvPageBtn"
          disabled={!current}
          aria-label={t('Previous page')}
          onClick={() => rec.setPage(current - 1)}
        >
          <ChevronLeft size={16} className="pvFlip" />
        </button>
        {pageList(pages, current).map((i, k) =>
          i === null ? (
            <span key={'gap' + k} className="pvGap">
              …
            </span>
          ) : (
            <button
              type="button"
              key={i}
              className={'pvPageBtn' + (i === current ? ' on' : '')}
              aria-current={i === current ? 'page' : undefined}
              onClick={() => rec.setPage(i)}
            >
              {number(i + 1, env.ar)}
            </button>
          ),
        )}
        <button
          type="button"
          className="pvPageBtn"
          disabled={current >= pages - 1}
          aria-label={t('Next page')}
          onClick={() => rec.setPage(current + 1)}
        >
          <ChevronRight size={16} className="pvFlip" />
        </button>
      </nav>
    </div>
  )
}
/** Buttons on a row: icons for the usual verbs, the rest behind a menu when there are many. */
function RowButtons({ actions, row }: { actions: Action[]; row: Row }) {
  const [open, setOpen] = useState(false)
  const shown = actions.length > 3 ? actions.slice(0, 2) : actions
  const rest = actions.slice(shown.length)
  return (
    <div className="pvRowBtns">
      {shown.map((a) => (
        <Act
          key={a.name}
          a={a}
          record={row.cells}
          compact={!!verbIcon(a.name)}
          look={/delete|remove|حذف/i.test(a.name) ? 'pvDanger' : 'pvGhost'}
        />
      ))}
      {rest.length > 0 && (
        <span className="pvMenuWrap">
          <button
            type="button"
            className="pvIconBtn pvGhost"
            aria-label={t('More')}
            aria-expanded={open}
            onClick={(e) => {
              e.stopPropagation()
              setOpen(!open)
            }}
          >
            <Ellipsis size={16} />
          </button>
          {open && (
            <span className="pvMenu" onMouseLeave={() => setOpen(false)}>
              {rest.map((a) => (
                <Act key={a.name} a={a} record={row.cells} look="pvGhost" />
              ))}
            </span>
          )}
        </span>
      )}
    </div>
  )
}
const emptyText = (b: Block) => has(b, 'empty state')?.value.trim() || 'No matching records'
/** A column a person-shaped text holds, shown with an avatar. */
const personal = (d: Datum, c: { about: string }) => d.type === 'text' && kindOf(d.name, c.about) === 'person'

export function TableBlock({ b, fallback = 6 }: { b: Block; fallback?: number }) {
  const env = useEnv()
  const c = about(env, b)
  const rec = useRecords(b, fallback)
  const open = b.actions.find((a) => a.place === 'open')
  const rowActs = b.actions.filter((a) => a.place === 'row')
  const bulk = b.actions.filter((a) => a.place === 'bulk')
  const tools = b.actions.filter((a) => a.place === 'toolbar' || a.place === 'footer')
  const itemAct = (d: Datum) => b.actions.find((a) => a.place === 'item' && norm(a.name) === norm(d.name))
  const options = useMemo(
    () => Object.fromEntries(rec.cols.map((d) => [d.name, optionsOf(d, c)])),
    [rec.cols, env.ar],
  )
  const allChecked = rec.shown.length > 0 && rec.shown.every((r) => rec.checked.has(r.id))
  const check = (ids: string[], on: boolean) => {
    const next = new Set(rec.checked)
    for (const id of ids) on ? next.add(id) : next.delete(id)
    rec.setChecked(next)
  }
  if (!rec.cols.length)
    return (
      <Frame b={b} tools={<Buttons actions={tools} />}>
        <p className="pvEmptyNote">{t('No columns yet')}</p>
      </Frame>
    )
  return (
    <Frame b={b} className="pvTableCard" tools={<Buttons actions={tools} />}>
      <Toolbar rec={rec} bulk={bulk} />
      <div className="pvTableWrap">
        <table className="pvTable">
          <thead>
            <tr>
              {bulk.length > 0 && (
                <th className="pvCheck">
                  <input
                    type="checkbox"
                    aria-label={t('Select all')}
                    checked={allChecked}
                    onChange={(e) =>
                      check(
                        rec.shown.map((r) => r.id),
                        e.target.checked,
                      )
                    }
                  />
                </th>
              )}
              {rec.cols.map((d) => {
                const on = rec.sort?.col === d.name ? rec.sort.dir : 0
                const Arrow = on === 1 ? ArrowUp : on === -1 ? ArrowDown : ArrowUpDown
                return (
                  <th
                    key={d.name}
                    className={numeric(d) ? 'end' : ''}
                    aria-sort={on === 1 ? 'ascending' : on === -1 ? 'descending' : undefined}
                  >
                    {rec.sortable(d) ? (
                      <button
                        type="button"
                        className={'pvSort' + (on ? ' on' : '')}
                        onClick={() => rec.toggleSort(d.name)}
                      >
                        {t(d.name)}
                        <Arrow size={13} />
                      </button>
                    ) : (
                      t(d.name)
                    )}
                  </th>
                )
              })}
              {rowActs.length > 0 && (
                <th className="pvActsCol">
                  <span className="pvHidden">{t('Actions')}</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rec.shown.map((row) => (
              <tr
                key={row.id}
                className={(open ? 'click' : '') + (rec.checked.has(row.id) ? ' picked' : '')}
                onClick={open ? () => env.run(open, row.cells) : undefined}
              >
                {bulk.length > 0 && (
                  <td className="pvCheck" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={t('Select row')}
                      checked={rec.checked.has(row.id)}
                      onChange={(e) => check([row.id], e.target.checked)}
                    />
                  </td>
                )}
                {rec.cols.map((d) => {
                  const a = itemAct(d)
                  const cell = (
                    <Cell d={d} v={row.cells[d.name]} options={options[d.name]} person={personal(d, c)} />
                  )
                  return (
                    <td key={d.name} className={numeric(d) ? 'end' : ''}>
                      {a ? (
                        <button
                          type="button"
                          className="pvCellLink"
                          onClick={(e) => {
                            e.stopPropagation()
                            env.run(a, row.cells)
                          }}
                        >
                          {cell}
                        </button>
                      ) : (
                        cell
                      )}
                    </td>
                  )
                })}
                {rowActs.length > 0 && (
                  <td className="pvActsCol" onClick={(e) => e.stopPropagation()}>
                    <RowButtons actions={rowActs} row={row} />
                  </td>
                )}
              </tr>
            ))}
            {!rec.shown.length && (
              <tr>
                <td className="pvEmptyRow" colSpan={rec.cols.length + 2}>
                  {t(emptyText(b))}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager rec={rec} />
    </Frame>
  )
}

export function ListBlock({ b, fallback = 5 }: { b: Block; fallback?: number }) {
  const env = useEnv()
  const c = about(env, b)
  const rec = useRecords(b, fallback)
  const open = b.actions.find((a) => a.place === 'open')
  const rowActs = b.actions.filter((a) => a.place === 'row')
  const bulk = b.actions.filter((a) => a.place === 'bulk')
  const tools = b.actions.filter((a) => a.place === 'toolbar' || a.place === 'footer')
  const cols = rec.cols
  const image = cols.find((d) => d.type === 'image')
  const end = cols.filter((d) => d.type === 'status' || numeric(d) || d.type === 'rating').slice(0, 2)
  const textCols = cols.filter((d) => d !== image && !end.includes(d))
  const [primary, ...secondary] = textCols
  const face = primary && (primary.type === 'user' || personal(primary, c))
  const options = useMemo(
    () => Object.fromEntries(cols.map((d) => [d.name, optionsOf(d, c)])),
    [cols, env.ar],
  )
  return (
    <Frame b={b} tools={<Buttons actions={tools} />}>
      <Toolbar rec={rec} bulk={bulk} sortPicker />
      <ul className="pvList">
        {rec.shown.map((row) => (
          <li
            key={row.id}
            className={open ? 'click' : ''}
            onClick={open ? () => env.run(open, row.cells) : undefined}
          >
            {bulk.length > 0 && (
              <input
                type="checkbox"
                aria-label={t('Select row')}
                checked={rec.checked.has(row.id)}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => {
                  const next = new Set(rec.checked)
                  e.target.checked ? next.add(row.id) : next.delete(row.id)
                  rec.setChecked(next)
                }}
              />
            )}
            {image ? (
              <Thumb seed={String(row.cells[image.name])} size={40} />
            ) : face ? (
              <Avatar name={String(row.cells[primary.name])} size={36} />
            ) : null}
            <div className="pvListMain">
              <b>{primary ? format(primary, row.cells[primary.name], env.ar) : t(b.title)}</b>
              {secondary.length > 0 && (
                <span>
                  {secondary
                    .slice(0, 3)
                    .map((d) => t(format(d, row.cells[d.name], env.ar)))
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              )}
            </div>
            <div className="pvListEnd">
              {end.map((d) => (
                <Cell key={d.name} d={d} v={row.cells[d.name]} options={options[d.name]} />
              ))}
            </div>
            {rowActs.length > 0 && (
              <span onClick={(e) => e.stopPropagation()}>
                <RowButtons actions={rowActs} row={row} />
              </span>
            )}
          </li>
        ))}
        {!rec.shown.length && <li className="pvEmptyRow">{t(emptyText(b))}</li>}
      </ul>
      <Pager rec={rec} />
    </Frame>
  )
}
