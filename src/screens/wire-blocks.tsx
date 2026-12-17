import type { ReactNode } from 'react'
import {
  ArrowDown,
  ArrowRight,
  ArrowUpDown,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Ellipsis,
  Eye,
  Filter,
  Image,
  MapPin,
  Pencil,
  Printer,
  Search,
  Send,
  Star,
  Trash2,
  Upload,
  Check,
  X,
  UserPlus,
  type LucideIcon,
} from 'lucide-react'
import { has, LIMITS, toolbar, type Action, type Block, type Datum, type Page } from '../../shared-code/app'
import { t } from '../lang'
import { dataIcons } from './icons'
import { Chart, vary } from './wire-chart'

const flagged = (d: Datum, f: NonNullable<Datum['flags']>[number]) => !!d.flags?.includes(f)
/** Options of a status or select item ("Pending, Confirmed"). */
export const options = (d: Datum | undefined) =>
  d && (d.type === 'status' || d.type === 'select') && d.value
    ? d.value
        .split(/\s*[,،;|]\s*/)
        .map((s) => s.trim())
        .filter(Boolean)
    : []
const names = (list: { name: string }[]) => list.map((x) => t(x.name)).join(', ')

/** Grey placeholder text. */
const Bar = ({ w, tone }: { w: number; tone?: 'dark' | 'soft' }) => (
  <i className={'sk' + (tone ? ' ' + tone : '')} style={{ width: Math.round(w) + '%' }} />
)
const More = ({ n, label }: { n: number; label?: string }) =>
  n > 0 ? (
    <span className="wbMore" title={label}>
      +{n}
    </span>
  ) : null
function Title({ b, children }: { b: Block; children?: ReactNode }) {
  if (!b.title) return null
  return (
    <div className="wbTitle">
      <span dir="auto">{t(b.title)}</span>
      {children}
    </div>
  )
}
/** A button; one that opens another page carries an arrow, where the page's navigation arrow starts. */
export function Btn({ a, primary }: { a: Action; primary?: boolean }) {
  return (
    <span
      className={'wbBtn' + (primary ? ' fill' : '') + (a.to ? ' nav' : '')}
      title={t(a.name) + (a.detail ? ' · ' + t(a.detail) : '')}
    >
      <span dir="auto">{t(a.name)}</span>
      {a.to && <ArrowRight size={10} strokeWidth={2.4} className="go flip" />}
    </span>
  )
}
/** Buttons in their stated order; the one that creates something, or else the first, is the filled one. */
function Buttons({
  list,
  max = LIMITS.buttons,
  primary = true,
}: {
  list: Action[]
  max?: number
  primary?: boolean
}) {
  const create = list.find((a) => /^(new|add|create)\b|^(إضافة|جديد)/i.test(a.name.trim()))
  const main = primary ? (create ?? list[0]) : undefined
  let shown = list.length > max ? list.slice(0, max - 1) : list
  if (main && !shown.includes(main)) shown = [...shown.slice(0, -1), main]
  return (
    <span className="wbBtns">
      {shown.map((a, i) => (
        <Btn key={i} a={a} primary={a === main} />
      ))}
      <More n={list.length - shown.length} label={names(list.slice(shown.length))} />
    </span>
  )
}
const rowIcon = (name: string): LucideIcon => {
  const s = name.toLowerCase()
  if (/view|open|detail|show|عرض|فتح|تفاصيل/.test(s)) return Eye
  if (/edit|update|change|تعديل|تحديث/.test(s)) return Pencil
  if (/delete|remove|cancel|حذف|إزالة|إلغاء/.test(s)) return Trash2
  if (/approve|confirm|accept|complete|موافقة|تأكيد|قبول/.test(s)) return Check
  if (/reject|decline|رفض/.test(s)) return X
  if (/download|export|تنزيل|تصدير/.test(s)) return Download
  if (/print|طباعة/.test(s)) return Printer
  if (/assign|invite|تعيين|دعوة/.test(s)) return UserPlus
  if (/copy|duplicate|نسخ/.test(s)) return Copy
  if (/send|email|notify|إرسال/.test(s)) return Send
  return Ellipsis
}
/** Buttons on each row, as icons; those that open a page are drawn in the accent colour. */
function RowActions({ list }: { list: Action[] }) {
  const shown = list.slice(0, 3)
  return (
    <span className="wfRowActs" title={names(list)}>
      {shown.map((a, i) => {
        const I = rowIcon(a.name)
        return <I key={i} size={11} className={a.to ? 'go' : ''} />
      })}
    </span>
  )
}
/** A sample cell of a column: status options, toggles, avatars or a grey bar. */
function Cell({ d, row, seed }: { d: Datum | undefined; row: number; seed: string }) {
  const o = options(d)
  if (o.length)
    return (
      <span className={'wfPill p' + (row % 3)} dir="auto">
        {t(o[row % o.length])}
      </span>
    )
  const w = 38 + vary(seed, row) * 48
  switch (d?.type) {
    case 'boolean':
      return <span className={'wfCheck' + (row % 2 ? '' : ' on')} />
    case 'image':
      return <span className="wfThumb" />
    case 'user':
      return (
        <span className="wfUser">
          <i />
          <Bar w={w} />
        </span>
      )
    case 'rating':
      return <span className="wfStars">{'★★★★★'.slice(0, 3 + (row % 3))}</span>
    case 'number':
    case 'currency':
    case 'percent':
      return (
        <span className="wfNum">
          <Bar w={w * 0.7} />
        </span>
      )
    default:
      return <Bar w={w} />
  }
}
function SearchBox({ b }: { b: Block }) {
  const fields = b.items.filter((d) => flagged(d, 'search'))
  const setting = has(b, 'search')?.value
  const what = setting ? t(setting) : fields.length ? names(fields) : ''
  return (
    <span className="wfSearch" title={what}>
      <Search size={10} />
      <span dir="auto">{t('Search') + (what ? ' ' + what : '…')}</span>
    </span>
  )
}
/** The bar above a table or a list: search, filters, sort and the header buttons. */
function Toolbar({ b }: { b: Block }) {
  if (!toolbar(b)) return null
  const filters = b.items.filter((d) => flagged(d, 'filter'))
  const sort = has(b, 'sort')
  const extra = has(b, 'filters')?.value
  return (
    <div className="wfTools">
      {(has(b, 'search') || b.items.some((d) => flagged(d, 'search'))) && <SearchBox b={b} />}
      {(has(b, 'filters') || filters.length > 0) && (
        <span className="wfTool" title={[names(filters), extra && t(extra)].filter(Boolean).join(', ')}>
          <Filter size={10} />
          {t('Filters')}
          {filters.length + (extra ? extra.split(',').length : 0) > 0 && (
            <em>{filters.length + (extra ? extra.split(',').length : 0)}</em>
          )}
        </span>
      )}
      {sort && (
        <span className="wfTool" title={sort.value ? t(sort.value) : t('Sort')}>
          <ArrowUpDown size={10} />
          {t('Sort')}
        </span>
      )}
      <span className="wfGrow" />
      <Buttons list={b.actions.filter((a) => a.place === 'toolbar')} max={2} />
    </div>
  )
}
function Pager({ b }: { b: Block }) {
  const pag = has(b, 'pagination')
  if (!pag) return null
  const scroll = /scroll|load more|تمرير/i.test(pag.value)
  return (
    <span className="wfPager">
      {pag.value && <span dir="auto">{t(pag.value)}</span>}
      {!scroll && (
        <span className="wfPages">
          <ChevronLeft size={10} className="flip" />
          <b>1</b>
          <i>2</i>
          <i>3</i>
          <ChevronRight size={10} className="flip" />
        </span>
      )}
    </span>
  )
}
const sortedBy = (b: Block, d: Datum) => {
  const v = has(b, 'sort')?.value.toLowerCase()
  return !!v && v.split(',')[0].trim() === d.name.toLowerCase()
}

function Table({ b, w }: { b: Block; w: number }) {
  const cols = b.items.filter((d) => !flagged(d, 'hidden'))
  const rowActs = b.actions.filter((a) => a.place === 'row')
  const open = b.actions.find((a) => a.place === 'open')
  const bulk = b.actions.filter((a) => a.place === 'bulk')
  const items = b.actions.filter((a) => a.place === 'item')
  const actW = rowActs.length ? Math.min(3, rowActs.length) * 15 + 4 : open ? 14 : 0
  // As many columns as stay legible at this width, up to the canvas limit.
  const fit = Math.max(
    1,
    Math.min(LIMITS.columns, Math.floor((w - 18 - actW - (bulk.length ? 16 : 0) - 22) / 52)),
  )
  const shown: (Datum | undefined)[] = cols.length ? cols.slice(0, fit) : [undefined, undefined, undefined]
  const more = cols.length - Math.min(cols.length, fit)
  const template = [
    bulk.length ? '12px' : '',
    'repeat(' + shown.length + ', minmax(0, 1fr))',
    more ? '22px' : '',
    actW ? actW + 'px' : '',
  ]
    .filter(Boolean)
    .join(' ')
  const footer = has(b, 'pagination') || bulk.length > 0
  return (
    <>
      <Title b={b} />
      <Toolbar b={b} />
      <div className="wfRow wfHeader" style={{ gridTemplateColumns: template }}>
        {bulk.length > 0 && <span className="wfCheck" />}
        {shown.map((d, i) => {
          const go = d && items.find((a) => a.name.toLowerCase() === d.name.toLowerCase())
          return d ? (
            <span
              key={i}
              className={'wfTh' + (go?.to ? ' go' : '')}
              title={t(d.name) + (d.rule ? ' · ' + t(d.rule) : '')}
            >
              <span dir="auto">{t(d.name)}</span>
              {flagged(d, 'filter') && <Filter size={9} className="glyph" />}
              {sortedBy(b, d) ? (
                <ArrowDown size={9} className="glyph go" />
              ) : (
                flagged(d, 'sort') && <ArrowUpDown size={9} className="glyph" />
              )}
              {go?.to && <ArrowRight size={9} className="glyph go flip" />}
            </span>
          ) : (
            <Bar key={i} w={50} tone="dark" />
          )
        })}
        {more > 0 && <More n={more} label={names(cols.slice(fit))} />}
        {actW > 0 && <span />}
      </div>
      {[0, 1, 2].map((row) => (
        <div key={row} className="wfRow" style={{ gridTemplateColumns: template }}>
          {bulk.length > 0 && <span className="wfCheck" />}
          {shown.map((d, i) => (
            <Cell key={i} d={d} row={row} seed={b.id + i} />
          ))}
          {more > 0 && <span />}
          {rowActs.length > 0 ? (
            <RowActions list={rowActs} />
          ) : (
            open && <ChevronRight size={11} className="go flip" />
          )}
        </div>
      ))}
      {footer && (
        <div className="wfFoot">
          {bulk.length > 0 && <Buttons list={bulk} max={2} primary={false} />}
          <span className="wfGrow" />
          <Pager b={b} />
        </div>
      )}
    </>
  )
}

function List({ b }: { b: Block }) {
  const shown = b.items.filter((d) => !flagged(d, 'hidden'))
  const rowActs = b.actions.filter((a) => a.place === 'row')
  const open = b.actions.find((a) => a.place === 'open')
  const status = shown.find((d) => options(d).length)
  const lines = shown.filter((d) => d !== status)
  const avatar = shown.some((d) => d.type === 'image' || d.type === 'user')
  return (
    <>
      <Title b={b} />
      <Toolbar b={b} />
      {[0, 1, 2].map((row) => (
        <div key={row} className="wfItem">
          <i className={'wfAvatar' + (avatar ? ' round' : '')} />
          <span className="wfLines">
            {/* The first row names what each row shows; the others are placeholders. */}
            {row === 0 && lines.length ? (
              <>
                <b dir="auto">{t(lines[0].name)}</b>
                {lines.length > 1 && <small dir="auto">{names(lines.slice(1, 4))}</small>}
              </>
            ) : (
              <>
                <Bar w={40 + vary(b.id, row) * 30} tone="dark" />
                <Bar w={55 + vary(b.id, row + 5) * 30} tone="soft" />
              </>
            )}
          </span>
          {status && <Cell d={status} row={row} seed={b.id} />}
          {rowActs.length > 0 ? (
            <RowActions list={rowActs} />
          ) : (
            open && <ChevronRight size={11} className="go flip" />
          )}
        </div>
      ))}
      {has(b, 'pagination') && (
        <div className="wfFoot">
          <span className="wfGrow" />
          <Pager b={b} />
        </div>
      )}
    </>
  )
}

/** An input drawn by its data type, with the stated options or sample as its placeholder. */
function Input({ d }: { d: Datum }) {
  const o = options(d)
  const sample = !o.length && d.value && d.value.length < 40 ? t(d.value) : ''
  const I = dataIcons[d.type]
  const cls = 'wfInput' + (flagged(d, 'readonly') ? ' readonly' : '')
  switch (d.type) {
    case 'boolean':
      return (
        <span className="wfSwitch">
          <i />
        </span>
      )
    case 'select':
    case 'status':
      return (
        <span className={cls}>
          <span dir="auto" className="ph">
            {o[0] ? t(o[0]) : ''}
          </span>
          <ChevronDown size={11} />
        </span>
      )
    case 'date':
    case 'datetime':
    case 'time':
      return (
        <span className={cls}>
          <span dir="auto" className="ph">
            {sample}
          </span>
          {d.type === 'time' ? <Clock size={11} /> : <Calendar size={11} />}
        </span>
      )
    case 'image':
    case 'file':
      return (
        <span className={cls + ' drop'}>
          <Upload size={11} />
          <span>{t('Upload')}</span>
        </span>
      )
    case 'rating':
      return (
        <span className="wfStars big">
          {[0, 1, 2, 3, 4].map((i) => (
            <Star key={i} size={12} />
          ))}
        </span>
      )
    case 'password':
      return (
        <span className={cls}>
          <span className="ph">••••••••</span>
        </span>
      )
    case 'tags':
      return (
        <span className={cls}>
          <span className="wfTag" />
          <span className="wfTag short" />
        </span>
      )
    case 'text':
    case 'longtext':
      return (
        <span className={cls + (d.type === 'longtext' ? ' area' : '')}>
          <span dir="auto" className="ph">
            {sample}
          </span>
        </span>
      )
    default:
      return (
        <span className={cls}>
          <I size={11} className="lead" />
          <span dir="auto" className="ph">
            {sample}
          </span>
        </span>
      )
  }
}
function Form({ b, span }: { b: Block; span: number }) {
  const cols = span >= 8 ? 2 : 1
  const fields = b.items.filter((d) => !flagged(d, 'hidden'))
  const shown = fields.length > LIMITS.fields ? fields.slice(0, LIMITS.fields - 1) : fields
  const footer = b.actions.filter((a) => a.place === 'footer')
  return (
    <>
      <Title b={b} />
      <div className="wfFields" style={{ gridTemplateColumns: 'repeat(' + cols + ', minmax(0, 1fr))' }}>
        {shown.map((d, i) => (
          <label key={i} className="wfField" title={d.rule ? t(d.rule) : undefined}>
            <span className="wfLabel">
              <span dir="auto">{t(d.name)}</span>
              {flagged(d, 'required') && <b>*</b>}
            </span>
            <Input d={d} />
          </label>
        ))}
        {!fields.length && (
          <label className="wfField">
            <span className="wfLabel">
              <Bar w={30} tone="dark" />
            </span>
            <span className="wfInput" />
          </label>
        )}
        {shown.length < fields.length && (
          <span className="wfField wfMoreFields" title={names(fields.slice(shown.length))}>
            +{fields.length - shown.length} {t('More fields')}
          </span>
        )}
      </div>
      {footer.length > 0 && (
        <div className="wfFormFoot">
          <Buttons list={footer} />
        </div>
      )}
    </>
  )
}

function Details({ b, span }: { b: Block; span: number }) {
  const cols = span >= 8 ? 2 : 1
  const fields = b.items.filter((d) => !flagged(d, 'hidden'))
  const shown = fields.length > LIMITS.details ? fields.slice(0, LIMITS.details - 1) : fields
  return (
    <>
      <Title b={b} />
      <div className="wfPairs" style={{ gridTemplateColumns: 'repeat(' + cols + ', minmax(0, 1fr))' }}>
        {shown.map((d, i) => {
          const o = options(d)
          const unit = d.value && d.value.length <= 6 && ['number', 'currency', 'percent'].includes(d.type)
          return (
            <div key={i} className="wfPair">
              <span dir="auto">{t(d.name)}</span>
              {o.length ? (
                <Cell d={d} row={0} seed={b.id} />
              ) : unit ? (
                <span className="wfValue">
                  <Bar w={28} tone="dark" />
                  <small dir="auto">{t(d.value!)}</small>
                </span>
              ) : d.value && d.value.length < 40 && d.type !== 'longtext' ? (
                <b dir="auto">{t(d.value)}</b>
              ) : (
                <Bar w={45 + vary(b.id, i) * 40} tone="dark" />
              )}
            </div>
          )
        })}
        {!fields.length && (
          <div className="wfPair">
            <Bar w={30} />
            <Bar w={60} tone="dark" />
          </div>
        )}
        {shown.length < fields.length && (
          <div className="wfPair wfMoreFields" title={names(fields.slice(shown.length))}>
            +{fields.length - shown.length} {t('More fields')}
          </div>
        )}
      </div>
      {b.actions.length > 0 && (
        <div className="wfFormFoot">
          <Buttons list={b.actions} />
        </div>
      )}
    </>
  )
}

/** A placeholder figure for a KPI, in the format of its measure. */
function figure(b: Block, d: Datum | undefined, i: number) {
  const n = vary(b.id, i)
  const unit = d?.value && d.value.length <= 4 && !/\s/.test(d.value) ? ' ' + d.value : ''
  if (d?.type === 'currency') return '$' + (10 + Math.round(n * 89)) + '.' + Math.round(n * 9) + 'k'
  if (d?.type === 'percent') return 40 + Math.round(n * 58) + '%'
  return Math.round(12 + n * 1480).toLocaleString('en') + unit
}
function Trend({ seed }: { seed: string }) {
  const pts = [0, 1, 2, 3, 4, 5].map((i) => [i * 6, 12 - vary(seed, i) * 7 - i * 0.8])
  return (
    <svg className="wfTrend" width="32" height="14" viewBox="0 0 32 14" aria-hidden="true">
      <polyline
        points={pts.map((p) => p.join(',')).join(' ')}
        fill="none"
        stroke="#a593ef"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
function Kpi({ b, span }: { b: Block; span: number }) {
  const go = b.actions.find((a) => a.to)
  if (b.items.length <= 1) {
    const d = b.items[0]
    return (
      <div className="wfKpi single" title={b.detail ? t(b.detail) : undefined}>
        <span className="wfKpiName">
          <span dir="auto">{t(b.title || d?.name || 'KPI')}</span>
          {go && <ArrowRight size={10} className="go flip" />}
        </span>
        <span className="wfKpiValue">
          <b>{figure(b, d, 0)}</b>
          <Trend seed={b.id} />
        </span>
      </div>
    )
  }
  const perRow = Math.max(1, Math.floor(span / 3))
  const tiles = b.items.length > LIMITS.tiles ? b.items.slice(0, LIMITS.tiles - 1) : b.items
  return (
    <>
      <Title b={b} />
      <div className="wfTiles" style={{ gridTemplateColumns: 'repeat(' + perRow + ', minmax(0, 1fr))' }}>
        {tiles.map((d, i) => {
          const opens = b.actions.find(
            (a) => a.place === 'item' && a.name.toLowerCase() === d.name.toLowerCase(),
          )
          return (
            <div key={i} className="wfKpi" title={d.value ? t(d.value) : undefined}>
              <span className="wfKpiName">
                <span dir="auto">{t(d.name)}</span>
                {opens?.to && <ArrowRight size={10} className="go flip" />}
              </span>
              <span className="wfKpiValue">
                <b>{figure(b, d, i)}</b>
                <Trend seed={b.id + i} />
              </span>
            </div>
          )
        })}
        {tiles.length < b.items.length && (
          <div className="wfKpi wfMoreFields" title={names(b.items.slice(tiles.length))}>
            +{b.items.length - tiles.length}
          </div>
        )}
      </div>
    </>
  )
}

function Chips({ b, max }: { b: Block; max: number }) {
  const range = has(b, 'date range')
  const filters = b.items
  const shown = filters.slice(0, Math.max(0, max - (range ? 1 : 0)))
  return (
    <span className="wfChips">
      {has(b, 'search') && <SearchBox b={b} />}
      {range && (
        <span className="wfChip">
          <Calendar size={10} />
          <span dir="auto">{range.value ? t(range.value) : t('Date range')}</span>
        </span>
      )}
      {shown.map((d, i) => (
        <span key={i} className="wfChip" title={options(d).map(t).join(', ') || undefined}>
          <span dir="auto">{t(d.name)}</span>
          <ChevronDown size={10} />
        </span>
      ))}
      <More n={filters.length - shown.length} label={names(filters.slice(shown.length))} />
      {!filters.length && !range && !has(b, 'search') && (
        <>
          <span className="wfChip blank" />
          <span className="wfChip blank" />
        </>
      )}
    </span>
  )
}
function Tabs({ b, page }: { b: Block; page: Page }) {
  // Tab names are the block's items, or else the tabs other blocks of the page say they belong to.
  const fromBlocks = [
    ...new Set(
      page.blocks.flatMap((x) =>
        x.settings.filter((s) => /^tab$/i.test(s.name.trim()) && s.value).map((s) => s.value),
      ),
    ),
  ]
  const tabs = b.items.length ? b.items.map((d) => d.name) : fromBlocks
  const shown = tabs.length > LIMITS.tabs ? tabs.slice(0, LIMITS.tabs - 1) : tabs
  return (
    <div className="wfTabs">
      {shown.map((name, i) => (
        <span key={i} className={i ? '' : 'on'} dir="auto">
          {t(name)}
        </span>
      ))}
      <More n={tabs.length - shown.length} label={tabs.slice(shown.length).map(t).join(', ')} />
      {!tabs.length &&
        [0, 1, 2].map((i) => (
          <span key={i} className={i ? '' : 'on'}>
            <Bar w={100} tone={i ? undefined : 'dark'} />
          </span>
        ))}
    </div>
  )
}
function Month({ b }: { b: Block }) {
  const view = has(b, 'view')?.value
  const days = Array.from({ length: 35 }, (_, i) => i)
  const events = new Set([3, 8, 9, 15, 22, 26, 31].filter((d, i) => vary(b.id, i) > 0.25 || i === 0))
  return (
    <>
      <Title b={b} />
      <div className="wfCalHead">
        <ChevronLeft size={10} className="flip" />
        <Bar w={22} tone="dark" />
        <ChevronRight size={10} className="flip" />
        <span className="wfGrow" />
        {view && (
          <span className="wfChip" dir="auto">
            {t(view)}
          </span>
        )}
      </div>
      <div className="wfCal">
        {days.map((d) => (
          <span key={d} className={d === 15 ? 'today' : ''}>
            {events.has(d) && <i className="wfEvent" />}
          </span>
        ))}
      </div>
    </>
  )
}
function Kanban({ b }: { b: Block }) {
  const status = b.items.find((d) => options(d).length)
  const lanes = status ? options(status) : b.items.map((d) => d.name)
  const shown = lanes.length > LIMITS.lanes ? lanes.slice(0, LIMITS.lanes - 1) : lanes
  const blank = !lanes.length
  // Fields the person listed for the cards are written on the first card of each lane.
  const fields = (b.settings.find((s) => s.name.trim().toLowerCase() === 'card fields')?.value ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
  return (
    <>
      <Title b={b} />
      <div className="wfLanes">
        {(blank ? ['', '', ''] : shown).map((name, i) => (
          <div key={i} className="wfLane">
            <span className="wfLaneHead">
              {blank ? <Bar w={60} tone="dark" /> : <span dir="auto">{t(name)}</span>}
              <em>{1 + Math.round(vary(b.id, i) * 8)}</em>
            </span>
            {[0, 1].slice(0, i % 3 === 2 ? 1 : 2).map((c) => (
              <span key={c} className="wfCard">
                {c === 0 && fields.length ? (
                  <>
                    <b dir="auto">{t(fields[0])}</b>
                    {fields.length > 1 && <small dir="auto">{fields.slice(1, 3).map(t).join(' · ')}</small>}
                  </>
                ) : (
                  <>
                    <Bar w={70 - c * 15} tone="dark" />
                    <Bar w={45} />
                  </>
                )}
              </span>
            ))}
          </div>
        ))}
        {shown.length < lanes.length && (
          <div className="wfLane wfMoreFields" title={lanes.slice(shown.length).map(t).join(', ')}>
            +{lanes.length - shown.length}
          </div>
        )}
      </div>
    </>
  )
}
function Timeline({ b }: { b: Block }) {
  return (
    <>
      <Title b={b} />
      {[0, 1, 2].map((i) => (
        <div key={i} className="wfEntry">
          <i />
          <span className="wfLines">
            {b.items[i] ? (
              <b dir="auto">{t(b.items[i].name)}</b>
            ) : (
              <Bar w={50 + vary(b.id, i) * 35} tone="dark" />
            )}
            <Bar w={22} />
          </span>
        </div>
      ))}
    </>
  )
}
function MapBlock({ b }: { b: Block }) {
  return (
    <>
      <Title b={b} />
      <div className="wfMap">
        <svg viewBox="0 0 200 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <g fill="none" stroke="#fff" strokeWidth="5">
            <path d="M-5 70 C40 60 70 80 110 62 S170 30 205 38" />
            <path d="M60 -5 C66 30 52 60 70 105" />
            <path strokeWidth="2.5" d="M-5 28 C50 34 120 18 205 22" />
            <path strokeWidth="2.5" d="M140 -5 C130 40 150 70 138 105" />
          </g>
        </svg>
        <MapPin size={20} className="pin" fill="#e9e3fd" />
      </div>
    </>
  )
}
function Media({ b }: { b: Block }) {
  const many = b.items.length > 1
  return (
    <>
      <Title b={b} />
      <div className={'wfMedia' + (many ? ' many' : '')}>
        {(many ? [0, 1, 2] : [0]).map((i) => (
          <span key={i}>
            <Image size={many ? 14 : 20} />
          </span>
        ))}
      </div>
    </>
  )
}
function Text({ b }: { b: Block }) {
  return (
    <>
      {b.title && (
        <div className="wbTitle heading">
          <span dir="auto">{t(b.title)}</span>
        </div>
      )}
      <div className="wfText">
        {b.detail ? (
          <span dir="auto">{t(b.detail)}</span>
        ) : (
          <>
            <Bar w={92} />
            <Bar w={64} />
          </>
        )}
      </div>
    </>
  )
}

/** The inside of one block, drawn to fill exactly the box the page geometry gives it. */
export function BlockBody({ b, span, w, page }: { b: Block; span: number; w: number; page: Page }) {
  switch (b.type) {
    case 'kpi':
      return <Kpi b={b} span={span} />
    case 'chart':
      return (
        <>
          <Title b={b}>
            {has(b, 'date range')?.value && (
              <span className="wfChip small" dir="auto">
                {t(has(b, 'date range')!.value)}
              </span>
            )}
          </Title>
          <Chart b={b} w={w} />
        </>
      )
    case 'table':
      return <Table b={b} w={w} />
    case 'list':
      return <List b={b} />
    case 'form':
      return <Form b={b} span={span} />
    case 'details':
      return <Details b={b} span={span} />
    case 'actions':
      return (
        <div className="wfBar">
          {b.title && (
            <span className="wfBarName" dir="auto">
              {t(b.title)}
            </span>
          )}
          <span className="wfGrow" />
          {b.actions.length ? (
            <Buttons list={b.actions} />
          ) : (
            <span className="wbBtns">
              <span className="wbBtn fill blank" />
              <span className="wbBtn blank" />
            </span>
          )}
        </div>
      )
    case 'filters':
      return (
        <div className="wfBar">
          <Chips b={b} max={Math.max(1, Math.floor((w - 20) / 86))} />
        </div>
      )
    case 'tabs':
      return <Tabs b={b} page={page} />
    case 'text':
      return <Text b={b} />
    case 'calendar':
      return <Month b={b} />
    case 'kanban':
      return <Kanban b={b} />
    case 'timeline':
      return <Timeline b={b} />
    case 'map':
      return <MapBlock b={b} />
    case 'media':
      return <Media b={b} />
  }
}
