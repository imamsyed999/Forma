import { useId, useMemo, useState } from 'react'
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  FileText,
  Image as ImageIcon,
  Minus,
  Package,
  Percent,
  Play,
  Plus,
  RotateCcw,
  Search,
  TriangleAlert,
  Truck,
  Upload,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { type Action, type Block, type Datum } from '../../shared-code/app'
import { t } from '../lang'
import { ChartBlock } from './preview-chart'
import {
  Avatar,
  Buttons,
  Cell,
  Controls,
  Frame,
  Stars,
  about,
  looks,
  startRange,
  tone,
  useEnv,
  useWidth,
  versus,
} from './preview-parts'
import { ListBlock, TableBlock } from './preview-table'
import {
  currencyOf,
  date,
  defaultLanes,
  format,
  fromToday,
  kindOf,
  labels,
  magnitude,
  measureType,
  money,
  norm,
  number,
  optionsOf,
  random,
  sampleRecord,
  sampleRows,
  somebody,
  split,
  symbolOf,
  time,
  unitOf,
  vocabulary,
  when,
  type Cells,
} from './sample'

const hidden = (d: Datum) => !!d.flags?.includes('hidden')
const flagged = (d: Datum, f: 'required' | 'readonly' | 'unique') => !!d.flags?.includes(f)

// ---------------------------------------------------------------------------------------------------------------
// KPI cards
const kpiIcons: [RegExp, LucideIcon][] = [
  [/low|alert|warning|issue|risk|منخفض|تنبيه/, TriangleAlert],
  [/pending|wait|late|overdue|time|معلق|متأخر|انتظار/, Clock3],
  [/deliver|shipment|shipping|dispatch|توصيل|شحن|تسليم/, Truck],
  [/stock|inventory|product|item|مخزون|منتج/, Package],
  [/customer|patient|user|member|client|staff|employee|people|visitor|عميل|مريض|مستخدم|موظف|زائر/, Users],
  [/order|booking|appointment|request|ticket|طلب|حجز|موعد/, ClipboardList],
]
function kpiIcon(name: string, type: Datum['type']) {
  if (type === 'currency') return Wallet
  if (type === 'percent') return Percent
  return kpiIcons.find(([re]) => re.test(norm(name)))?.[1] ?? Activity
}
function Spark({ values, good }: { values: number[]; good: boolean }) {
  const w = 72,
    h = 28
  const lo = Math.min(...values),
    hi = Math.max(...values)
  const pts = values.map((v, i) => [
    (i / (values.length - 1)) * w,
    h - 3 - ((v - lo) / (hi - lo || 1)) * (h - 6),
  ])
  const d = pts.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)).join(' ')
  return (
    <svg width={w} height={h} className={'pvSpark ' + (good ? 'good' : 'bad')} aria-hidden direction="ltr">
      <path d={d} fill="none" strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}
function Tile({
  d,
  label,
  seed,
  range,
  hint,
  act,
  controls,
}: {
  d: Datum
  label: string
  seed: string
  range: string
  hint?: string
  act?: Action
  controls?: React.ReactNode
}) {
  const env = useEnv()
  const r = random(seed + '|' + range + '|' + d.name)
  const m = magnitude(label, d.type)
  const v = m.min + r() * (m.max - m.min)
  const unit = unitOf(d)
  const text =
    d.type === 'currency'
      ? money(v, currencyOf(d, env.ar), env.ar, true)
      : d.type === 'percent'
        ? number(v, env.ar, 1) + '%'
        : number(Math.round(v), env.ar) + (unit ? ' ' + unit : '')
  const delta = 0.8 + r() * 13
  const up = r() < 0.66
  // A rise in late deliveries or low stock is bad news, so the trend colour follows the meaning, not the arrow.
  const good = up !== m.bad
  let walk = 50
  const spark = Array.from({ length: 12 }, () => (walk += (r() - (up ? 0.38 : 0.62)) * 14))
  const Icon = kpiIcon(label, d.type)
  const body = (
    <>
      <div className="pvKpiHead">
        <span>{t(label)}</span>
        {controls}
        <i className="pvKpiIcon">
          <Icon size={16} />
        </i>
      </div>
      <div className="pvKpiRow">
        <b className="pvKpiValue">{text}</b>
        <Spark values={spark} good={good} />
      </div>
      <div className="pvKpiFoot">
        <span className={'pvTrend ' + (good ? 'good' : 'bad')}>
          {up ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
          {number(delta, env.ar, 1)}%
        </span>
        <span>{versus(range)}</span>
      </div>
      {hint && <p className="pvHint">{t(hint)}</p>}
    </>
  )
  return act ? (
    <div
      className="pvTile click"
      role="button"
      tabIndex={0}
      onClick={() => env.run(act)}
      onKeyDown={(e) => e.key === 'Enter' && env.run(act)}
    >
      {body}
    </div>
  ) : (
    <div className="pvTile">{body}</div>
  )
}
/** A value of a KPI that is a definition ("Sum of paid invoices") rather than a unit or currency. */
const definition = (d: Datum) => (d.value && !unitOf(d) && d.type !== 'currency' ? d.value : undefined)
export function KpiBlock({ b }: { b: Block }) {
  const [range, setRange] = useState(() => startRange(b))
  const tiles: Datum[] = b.items.length ? b.items : [{ name: b.title || 'Value', type: measureType(b.title) }]
  const act = (name: string) =>
    b.actions.find((a) => a.place === 'item' && norm(a.name) === norm(name)) ??
    b.actions.find((a) => a.place === 'open')
  const tools = b.actions.filter((a) => a.place === 'toolbar')
  if (tiles.length === 1) {
    const d = tiles[0]
    const label = b.title || d.name
    return (
      <section className="pvCard pvKpiCard">
        <Tile
          d={d}
          label={label}
          seed={b.id}
          range={range}
          hint={b.detail ?? definition(d)}
          act={act(label)}
          controls={<Controls b={b} range={range} setRange={setRange} />}
        />
        {tools.length > 0 && (
          <div className="pvKpiTools">
            <Buttons actions={tools} />
          </div>
        )}
      </section>
    )
  }
  return (
    <Frame b={b} tools={<Buttons actions={tools} />}>
      {(range) => (
        <div className="pvTiles">
          {tiles.map((d) => (
            <Tile
              key={d.name}
              d={d}
              label={d.name}
              seed={b.id}
              range={range}
              hint={definition(d)}
              act={act(d.name)}
            />
          ))}
        </div>
      )}
    </Frame>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Forms and details
const wideTypes = ['longtext', 'address', 'tags', 'image', 'file']
function Field({
  d,
  value,
  sample,
  options,
}: {
  d: Datum
  value?: Cells[string]
  sample: Cells[string]
  options: string[]
}) {
  const env = useEnv()
  const id = useId()
  const readOnly = flagged(d, 'readonly')
  const shown = readOnly ? (value ?? sample) : value
  const placeholder = format(d, sample, env.ar)
  const text = shown === undefined ? undefined : String(shown)
  const common = { id, readOnly, required: flagged(d, 'required'), 'aria-required': flagged(d, 'required') }
  const [stars, setStars] = useState(Number(shown) || 0)
  const [tags, setTags] = useState<string[]>(Array.isArray(shown) ? shown : [])
  const choices = text && !options.some((o) => norm(o) === norm(text)) ? [text, ...options] : options
  let input: React.ReactNode
  switch (d.type) {
    case 'longtext':
    case 'address':
      input = (
        <textarea
          {...common}
          rows={d.type === 'address' ? 2 : 3}
          defaultValue={text}
          placeholder={placeholder}
        />
      )
      break
    case 'number':
    case 'percent':
    case 'currency': {
      const unit = d.type === 'percent' ? '%' : d.type === 'number' ? unitOf(d) : undefined
      const sign = d.type === 'currency' ? symbolOf(currencyOf(d, env.ar), env.ar) : undefined
      input = (
        <div className="pvAffix">
          {sign && <span>{sign}</span>}
          <input
            {...common}
            type="number"
            step={d.type === 'number' ? 1 : 0.01}
            defaultValue={text}
            placeholder={String(sample)}
            dir="ltr"
          />
          {unit && <span>{unit}</span>}
        </div>
      )
      break
    }
    case 'date':
    case 'time':
    case 'datetime':
      input = (
        <input
          {...common}
          type={d.type === 'datetime' ? 'datetime-local' : d.type}
          defaultValue={text ?? ''}
        />
      )
      break
    case 'status':
    case 'select':
    case 'user':
      input = (
        <select {...common} disabled={readOnly} defaultValue={text ?? ''}>
          <option value="" disabled>
            {t('Select…')}
          </option>
          {choices.map((o) => (
            <option key={o} value={o}>
              {t(o)}
            </option>
          ))}
        </select>
      )
      break
    case 'boolean':
      return (
        <div className="pvField pvToggleField">
          <label className="pvSwitch" htmlFor={id}>
            <input id={id} type="checkbox" defaultChecked={!!shown} disabled={readOnly} />
            <i aria-hidden />
            <span>{t(d.name)}</span>
          </label>
          {d.rule && <span className="pvHelp">{t(d.rule)}</span>}
        </div>
      )
    case 'rating':
      input = <Stars value={stars} onPick={readOnly ? undefined : setStars} />
      break
    case 'tags':
      input = (
        <div className="pvTagPick">
          {options.map((o) => {
            const on = tags.includes(o)
            return (
              <button
                type="button"
                key={o}
                className={'pvChip' + (on ? ' on' : '')}
                aria-pressed={on}
                onClick={() => setTags(on ? tags.filter((x) => x !== o) : [...tags, o])}
              >
                {on ? null : <Plus size={12} />}
                {t(o)}
              </button>
            )
          })}
        </div>
      )
      break
    case 'image':
    case 'file':
      input = (
        <button type="button" className="pvDrop" onClick={() => env.note(t('Upload'))}>
          {d.type === 'image' ? <ImageIcon size={20} /> : <Upload size={20} />}
          <b>{t('Click to upload')}</b>
          <span>{t('or drag and drop')}</span>
        </button>
      )
      break
    default:
      input = (
        <input
          {...common}
          type={
            d.type === 'email'
              ? 'email'
              : d.type === 'phone'
                ? 'tel'
                : d.type === 'url'
                  ? 'url'
                  : d.type === 'password'
                    ? 'password'
                    : 'text'
          }
          dir={['email', 'phone', 'url'].includes(d.type) ? 'ltr' : undefined}
          defaultValue={d.type === 'password' ? undefined : text}
          placeholder={d.type === 'password' ? '••••••••' : placeholder}
        />
      )
  }
  return (
    <div className={'pvField' + (wideTypes.includes(d.type) ? ' wide' : '') + (readOnly ? ' readonly' : '')}>
      <label htmlFor={id}>
        {t(d.name)}
        {flagged(d, 'required') && (
          <span className="pvReq" title={t('Required')}>
            *
          </span>
        )}
      </label>
      {input}
      {(d.rule || flagged(d, 'unique')) && (
        <span className="pvHelp">{d.rule ? t(d.rule) : t('Must be unique')}</span>
      )}
    </div>
  )
}
/** Footer buttons with the primary one last, where the eye ends: "Cancel  Save". */
function Footer({ actions, record }: { actions: Action[]; record?: Cells }) {
  const look = looks(actions)
  const ordered = [
    ...actions.filter((a) => look(a) !== 'pvPrimary'),
    ...actions.filter((a) => look(a) === 'pvPrimary'),
  ]
  return (
    <div className="pvFormFoot">
      <Buttons actions={ordered} record={record} />
    </div>
  )
}
export function FormBlock({ b, span, footer = true }: { b: Block; span: number; footer?: boolean }) {
  const env = useEnv()
  const c = about(env, b)
  const fields = b.items.filter((d) => !hidden(d))
  // A form opened by "Edit" holds the whole record; one opened by another button on a record ("Book appointment")
  // carries over only the fields it shares with it, and one opened by "New" starts empty.
  const values = useMemo(() => {
    if (!env.record) return {}
    if (env.edit) return sampleRecord(b.id, b.items, c, env.record)
    const given = new Map(Object.entries(env.record).map(([k, v]) => [norm(k), v]))
    return Object.fromEntries(
      b.items.flatMap((d) => (given.has(norm(d.name)) ? [[d.name, given.get(norm(d.name))!]] : [])),
    )
  }, [b, env.record, env.edit, env.ar])
  const samples = useMemo(() => sampleRows(b.id + 'eg', b.items, 1, c)[0].cells, [b, env.ar])
  const foot = b.actions.filter((a) => a.place !== 'toolbar')
  const tools = b.actions.filter((a) => a.place === 'toolbar')
  const two = span >= 8 && fields.length > 3
  return (
    <Frame b={b} tools={<Buttons actions={tools} />}>
      <form
        className={'pvForm' + (two ? ' two' : '')}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          const main = foot.find((a) => looks(foot)(a) === 'pvPrimary')
          if (main) env.run(main)
        }}
      >
        {fields.map((d) => (
          <Field
            key={d.name}
            d={d}
            value={values[d.name]}
            sample={samples[d.name]}
            options={optionsOf(d, c)}
          />
        ))}
        {!fields.length && <p className="pvEmptyNote">{t('No fields yet')}</p>}
        {footer && foot.length > 0 && <Footer actions={foot} record={env.record} />}
      </form>
    </Frame>
  )
}
export function DetailsBlock({ b, span }: { b: Block; span: number }) {
  const env = useEnv()
  const c = about(env, b)
  const record = useMemo(() => sampleRecord(b.id, b.items, c, env.record), [b, env.record, env.ar])
  const fields = b.items.filter((d) => !hidden(d))
  const tools = b.actions.filter((a) => a.place === 'toolbar')
  const foot = b.actions.filter((a) => a.place !== 'toolbar')
  return (
    <Frame b={b} tools={<Buttons actions={tools} record={record} />}>
      <dl className={'pvDl' + (span >= 8 && fields.length > 3 ? ' two' : '')}>
        {fields.map((d) => (
          <div key={d.name}>
            <dt>{t(d.name)}</dt>
            <dd>
              <Cell
                d={d}
                v={record[d.name]}
                options={optionsOf(d, c)}
                person={d.type === 'text' && kindOf(d.name, c.about) === 'person'}
              />
            </dd>
          </div>
        ))}
      </dl>
      {!fields.length && <p className="pvEmptyNote">{t('No fields yet')}</p>}
      {foot.length > 0 && <Footer actions={foot} record={record} />}
    </Frame>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Boards, calendars and feeds
export function KanbanBlock({ b }: { b: Block }) {
  const env = useEnv()
  const c = about(env, b)
  // Lanes are the options of the status the cards move through, else the items named as lanes.
  const status =
    b.items.find((d) => ['status', 'select'].includes(d.type) && split(d.value).length) ??
    b.items.find((d) => d.type === 'status')
  const lanes = status
    ? optionsOf(status, c)
    : b.items.length
      ? b.items.map((d) => d.name)
      : defaultLanes(env.ar)
  // The fields on each card: the items besides the lanes, else those the "Card fields" setting names.
  const named = (b.settings.find((x) => norm(x.name) === 'card fields')?.value ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
    .map((name): Datum => ({ name, type: 'text' }))
  const others = status ? b.items.filter((d) => d !== status && !hidden(d)) : []
  const fields = others.length ? others : named
  const lead = fields.find((d) => ['text', 'user'].includes(d.type))
  const rest = fields.filter((d) => d !== lead).slice(0, 2)
  const titles = labels(b.title || 'task', 10, c, b.id)
  const rows = useMemo(() => sampleRows(b.id, fields, lanes.length * 3, c), [b, env.ar, lanes.length])
  const open = b.actions.find((a) => a.place === 'open')
  const tools = b.actions.filter((a) => a.place === 'toolbar')
  let k = 0
  return (
    <Frame b={b} tools={<Buttons actions={tools} />}>
      <div className="pvLanes">
        {lanes.map((lane, i) => {
          const count = 1 + Math.floor(random(b.id + lane)() * 3)
          const cards = rows.slice(k, (k += count))
          const laneAct = b.actions.find((a) => a.place === 'item' && norm(a.name) === norm(lane))
          return (
            <div className="pvLane" key={lane}>
              <div
                className={'pvLaneHead' + (laneAct ? ' click' : '')}
                onClick={laneAct ? () => env.run(laneAct) : undefined}
              >
                <i className={'pvDot ' + tone(lane, i)} />
                <b>{t(lane)}</b>
                <span className="pvCount">{number(cards.length, env.ar)}</span>
              </div>
              {cards.map((row, j) => {
                const cells = status ? { ...row.cells, [status.name]: lane } : row.cells
                const who = somebody(row.id, env.ar)
                return (
                  <div
                    key={row.id}
                    className={'pvKCard' + (open ? ' click' : '')}
                    onClick={open ? () => env.run(open, cells) : undefined}
                  >
                    <b>
                      {lead
                        ? format(lead, row.cells[lead.name], env.ar)
                        : titles[(i * 3 + j) % titles.length]}
                    </b>
                    {rest.map((d) => (
                      <span key={d.name} className="pvKMeta">
                        <Cell d={d} v={row.cells[d.name]} options={optionsOf(d, c)} />
                      </span>
                    ))}
                    <span className="pvKFoot">
                      <Avatar name={who.name} size={22} />
                      <span>{date(fromToday(i * 2 + j - 1), env.ar, { year: undefined })}</span>
                    </span>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
    </Frame>
  )
}
export function CalendarBlock({ b }: { b: Block }) {
  const env = useEnv()
  const c = about(env, b)
  const [shift, setShift] = useState(0)
  const today = new Date()
  const first = new Date(today.getFullYear(), today.getMonth() + shift, 1)
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const lead = b.items.find((d) => d.type === 'text')
  const status = b.items.find((d) => d.type === 'status')
  const open = b.actions.find((a) => a.place === 'open')
  const tools = b.actions.filter((a) => a.place === 'toolbar')
  const events = useMemo(() => {
    const r = random(b.id + shift)
    const rows = sampleRows(b.id + shift, b.items, 10, c)
    const titles = labels(b.title || 'event', 10, c, b.id + shift)
    return rows.map((row, i) => ({
      row,
      day: 1 + Math.floor(r() * days),
      at: String(8 + Math.floor(r() * 9)).padStart(2, '0') + ':' + (r() < 0.5 ? '00' : '30'),
      title: lead ? String(row.cells[lead.name]) : titles[i % titles.length],
      tone: status ? tone(String(row.cells[status.name]), i) : ['violet', 'blue', 'green', 'amber'][i % 4],
    }))
  }, [b, shift, env.ar, days])
  const offset = first.getDay()
  const cells = Math.ceil((offset + days) / 7) * 7
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    date('2023-01-0' + (i + 1), env.ar, {
      weekday: 'short',
      day: undefined,
      month: undefined,
      year: undefined,
    }),
  )
  const isToday = (n: number) => !shift && n === today.getDate()
  return (
    <Frame
      b={b}
      tools={
        <>
          <span className="pvMonth">
            {date(first.getFullYear() + '-' + String(first.getMonth() + 1).padStart(2, '0') + '-01', env.ar, {
              day: undefined,
              month: 'long',
            })}
          </span>
          <button
            type="button"
            className="pvIconBtn pvSecondary"
            aria-label={t('Previous month')}
            onClick={() => setShift(shift - 1)}
          >
            <ChevronLeft size={16} className="pvFlip" />
          </button>
          <button type="button" className="pvBtn pvSecondary" onClick={() => setShift(0)}>
            {t('Today')}
          </button>
          <button
            type="button"
            className="pvIconBtn pvSecondary"
            aria-label={t('Next month')}
            onClick={() => setShift(shift + 1)}
          >
            <ChevronRight size={16} className="pvFlip" />
          </button>
          <Buttons actions={tools} />
        </>
      }
    >
      <div className="pvCal">
        {weekdays.map((w) => (
          <span key={w} className="pvWeekday">
            {w}
          </span>
        ))}
        {Array.from({ length: cells }, (_, i) => {
          const n = i - offset + 1
          if (n < 1 || n > days) return <span key={i} className="pvDay out" />
          const list = events.filter((e) => e.day === n).sort((x, y) => x.at.localeCompare(y.at))
          return (
            <div key={i} className={'pvDay' + (isToday(n) ? ' today' : '')}>
              <span className="pvDayNo">{number(n, env.ar)}</span>
              {list.slice(0, 2).map((e) => (
                <button
                  type="button"
                  key={e.row.id}
                  className={'pvEvent ' + e.tone}
                  title={time(e.at, env.ar) + ' · ' + t(e.title)}
                  onClick={() => (open ? env.run(open, e.row.cells) : env.note(t(e.title)))}
                >
                  <span className="pvEventTime">{time(e.at, env.ar)}</span>
                  <span>{t(e.title)}</span>
                </button>
              ))}
              {list.length > 2 && (
                <span className="pvMoreEvents">
                  +{number(list.length - 2, env.ar)} {t('more')}
                </span>
              )}
            </div>
          )
        })}
      </div>
    </Frame>
  )
}
export function TimelineBlock({ b }: { b: Block }) {
  const env = useEnv()
  const c = about(env, b)
  const fields = b.items.filter((d) => !hidden(d) && !['date', 'datetime', 'time'].includes(d.type))
  const rows = useMemo(() => sampleRows(b.id, fields, 5, c), [b, env.ar])
  const phrases = vocabulary('activity', env.ar)
  const open = b.actions.find((a) => a.place === 'open')
  const tools = b.actions.filter((a) => a.place === 'toolbar')
  const r = random(b.id)
  return (
    <Frame b={b} tools={<Buttons actions={tools} />}>
      <ol className="pvFeed">
        {rows.map((row, i) => {
          const who = somebody(row.id, env.ar)
          // Two entries a day, the newest first: afternoon, then morning.
          const hour = (i % 2 ? 8 : 13) + Math.floor(r() * 4)
          const at = String(hour).padStart(2, '0') + ':' + String(Math.floor(r() * 6) * 10).padStart(2, '0')
          return (
            <li
              key={row.id}
              className={open ? 'click' : ''}
              onClick={open ? () => env.run(open, row.cells) : undefined}
            >
              <Avatar name={who.name} size={30} />
              <div>
                <div className="pvFeedLine">
                  <p>
                    <b>{who.name}</b> {phrases[(i * 2 + Math.floor(r() * 3)) % phrases.length]}
                  </p>
                  <span className="pvMuted">
                    {when(Math.floor(i / 2), at, env.ar, t('Today'), t('Yesterday'))}
                  </span>
                </div>
                {fields.length > 0 && (
                  <div className="pvFeedCells">
                    {fields.slice(0, 3).map((d) => (
                      <Cell key={d.name} d={d} v={row.cells[d.name]} options={optionsOf(d, c)} />
                    ))}
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </Frame>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Maps, media and text
export function MapBlock({ b }: { b: Block }) {
  const env = useEnv()
  const c = about(env, b)
  const [ref, width, height] = useWidth<HTMLDivElement>()
  const [zoom, setZoom] = useState(1)
  const place = b.items.find((d) => ['address', 'text'].includes(d.type))
  const names = labels(place?.name ?? 'location', 5, c, b.id)
  const open = b.actions.find((a) => a.place === 'open')
  const tools = b.actions.filter((a) => a.place === 'toolbar')
  const H = Math.max(250, height)
  const r = random(b.id)
  // Pins sit in fixed slots around the map, nudged a little, so their labels never pile up.
  const slots = [
    [0.2, 0.3],
    [0.52, 0.22],
    [0.8, 0.38],
    [0.34, 0.66],
    [0.68, 0.74],
  ]
  const pins = names.map((name, i) => ({
    name,
    x: slots[i % slots.length][0] + (r() - 0.5) * 0.08,
    y: slots[i % slots.length][1] + (r() - 0.5) * 0.08,
  }))
  const w = width || 400
  return (
    <Frame b={b} tools={<Buttons actions={tools} />}>
      <div className="pvMap" ref={ref}>
        <svg width={w} height={H} direction="ltr" aria-label={t('Map')} role="img">
          <rect width={w} height={H} fill="#eef0f5" />
          <g transform={`translate(${(w * (1 - zoom)) / 2} ${(H * (1 - zoom)) / 2}) scale(${zoom})`}>
            <path
              d={`M0 ${H * 0.72} C ${w * 0.25} ${H * 0.62}, ${w * 0.4} ${H * 0.92}, ${w * 0.7} ${H * 0.8} S ${w} ${H * 0.7}, ${w} ${H * 0.75} V ${H} H 0 Z`}
              fill="#dbe7f6"
            />
            <rect x={w * 0.08} y={H * 0.1} width={w * 0.2} height={H * 0.22} rx={10} fill="#e1efe2" />
            <rect x={w * 0.62} y={H * 0.18} width={w * 0.16} height={H * 0.2} rx={10} fill="#e1efe2" />
            {[0.28, 0.52].map((f) => (
              <line key={'h' + f} x1={0} x2={w} y1={H * f} y2={H * f} className="pvRoad" />
            ))}
            {[0.22, 0.48, 0.81].map((f) => (
              <line key={'v' + f} y1={0} y2={H} x1={w * f} x2={w * f} className="pvRoad" />
            ))}
            <line x1={0} y1={H * 0.95} x2={w * 0.9} y2={0} className="pvRoad main" />
          </g>
          {pins.map((p) => {
            const x = w / 2 + (p.x * w - w / 2) * zoom,
              y = H / 2 + (p.y * H - H / 2) * zoom
            return (
              <g
                key={p.name}
                transform={`translate(${x} ${y})`}
                className="pvPin"
                onClick={() =>
                  open ? env.run(open, place ? { [place.name]: p.name } : undefined) : env.note(t(p.name))
                }
              >
                <title>{t(p.name)}</title>
                <path d="M0 0 C -9 -11 -11 -15 -11 -20 A 11 11 0 1 1 11 -20 C 11 -15 9 -11 0 0 Z" />
                <circle cy={-20} r={4} fill="white" />
                <text y={14} textAnchor="middle">
                  {t(p.name)}
                </text>
              </g>
            )
          })}
        </svg>
        <div className="pvZoom">
          <button type="button" aria-label={t('Zoom in')} onClick={() => setZoom(Math.min(1.6, zoom + 0.2))}>
            <Plus size={15} />
          </button>
          <button type="button" aria-label={t('Zoom out')} onClick={() => setZoom(Math.max(0.8, zoom - 0.2))}>
            <Minus size={15} />
          </button>
        </div>
      </div>
    </Frame>
  )
}
export function MediaBlock({ b }: { b: Block }) {
  const env = useEnv()
  const tools = b.actions.filter((a) => a.place === 'toolbar')
  const open = b.actions.find((a) => a.place === 'open')
  const items: Datum[] = b.items.length
    ? b.items.filter((d) => !hidden(d))
    : [1, 2, 3].map(() => ({ name: '', type: 'image' }))
  return (
    <Frame b={b} tools={<Buttons actions={tools} />}>
      <div className="pvMedia">
        {items.map((d, i) => {
          const video = /video|clip|فيديو/.test(norm(d.name))
          const file = d.type === 'file'
          const h = (Number(random(b.id + i)() * 360) | 0) % 360
          return (
            <button
              type="button"
              key={d.name + i}
              className={'pvMediaTile' + (file ? ' file' : '')}
              style={
                file
                  ? undefined
                  : {
                      background: `linear-gradient(135deg, hsl(${h} 55% 88%), hsl(${(h + 50) % 360} 50% 74%))`,
                    }
              }
              onClick={() => (open ? env.run(open) : env.note(t(d.name || 'Media')))}
            >
              {file ? <FileText size={22} /> : video ? <Play size={26} /> : <ImageIcon size={24} />}
              {d.name && <span className="pvCaption">{t(d.name)}</span>}
            </button>
          )
        })}
      </div>
    </Frame>
  )
}
export function TextBlock({ b }: { b: Block }) {
  const env = useEnv()
  return (
    <section className="pvText">
      {b.title && <h2>{t(b.title)}</h2>}
      {b.detail ? (
        <p>{t(b.detail)}</p>
      ) : b.items.length ? (
        <ul>
          {b.items.map((d) => (
            <li key={d.name}>{t(d.name)}</li>
          ))}
        </ul>
      ) : (
        <div className="pvSkeleton" aria-hidden>
          <i />
          <i />
          <i />
        </div>
      )}
      {b.actions.length > 0 && (
        <div className="pvTextActs">
          <Buttons actions={b.actions} record={env.record} />
        </div>
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Bars: buttons, filters and tabs
export function ActionsBlock({ b }: { b: Block }) {
  const env = useEnv()
  return (
    <div className={'pvBar' + (b.title ? '' : ' bare')}>
      {b.title && <span className="pvBarTitle">{t(b.title)}</span>}
      <span className="pvGrow" />
      {b.actions.length ? (
        <Buttons actions={b.actions} record={env.record} />
      ) : (
        <span className="pvMuted">{t('No buttons yet')}</span>
      )}
    </div>
  )
}
const ranges = ['Any date', 'Today', 'This week', 'This month', 'This year']
export function FiltersBlock({ b }: { b: Block }) {
  const env = useEnv()
  const c = about(env, b)
  const any = b.items.some((d) => env.filters[norm(d.name)])
  return (
    <div className="pvBar pvFilters">
      {b.items
        .filter((d) => !hidden(d))
        .map((d) => {
          const key = norm(d.name)
          const v = env.filters[key] ?? ''
          const set = (x: string) => env.setFilter(key, x)
          // Lists of choices for dates, yes/no and options; anything else is searched by the words typed.
          if (!['date', 'datetime', 'boolean', 'status', 'select', 'tags'].includes(d.type))
            return (
              <label key={d.name} className="pvSearch">
                <Search size={15} />
                <input
                  type="search"
                  value={v}
                  placeholder={t(d.name)}
                  aria-label={t(d.name)}
                  onChange={(e) => set(e.target.value)}
                />
              </label>
            )
          const options = ['date', 'datetime'].includes(d.type)
            ? ranges.slice(1)
            : d.type === 'boolean'
              ? ['Yes', 'No']
              : optionsOf(d, c)
          return (
            <select
              key={d.name}
              className={'pvChipSelect' + (v ? ' on' : '')}
              value={v}
              aria-label={t(d.name)}
              onChange={(e) => set(e.target.value)}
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
      {!b.items.length && <span className="pvMuted">{t('No filters yet')}</span>}
      <span className="pvGrow" />
      {any && (
        <button
          type="button"
          className="pvBtn pvGhost"
          onClick={() => b.items.forEach((d) => env.setFilter(norm(d.name), ''))}
        >
          <RotateCcw size={14} />
          <span>{t('Reset')}</span>
        </button>
      )}
      <Buttons actions={b.actions} />
    </div>
  )
}
/** Tabs switch the blocks that name them in a "Tab" setting; the page holds which one is open. */
export function TabBar({
  names,
  active,
  pick,
}: {
  names: string[]
  active: string
  pick: (s: string) => void
}) {
  return (
    <div className="pvTabs" role="tablist">
      {names.map((n) => (
        <button
          type="button"
          role="tab"
          key={n}
          aria-selected={norm(n) === norm(active)}
          className={norm(n) === norm(active) ? 'on' : ''}
          onClick={() => pick(n)}
        >
          {t(n)}
        </button>
      ))}
    </div>
  )
}

/** One block of a page, drawn by type. `span` is its width in grid columns. */
export function BlockView({
  b,
  span,
  list,
  footer,
}: {
  b: Block
  span: number
  list?: boolean
  footer?: boolean
}) {
  switch (b.type) {
    case 'kpi':
      return <KpiBlock b={b} />
    case 'chart':
      return <ChartBlock b={b} />
    case 'table':
      return <TableBlock b={b} fallback={list ? 8 : 6} />
    case 'list':
      return <ListBlock b={b} fallback={list ? 7 : 5} />
    case 'form':
      return <FormBlock b={b} span={span} footer={footer} />
    case 'details':
      return <DetailsBlock b={b} span={span} />
    case 'kanban':
      return <KanbanBlock b={b} />
    case 'calendar':
      return <CalendarBlock b={b} />
    case 'timeline':
      return <TimelineBlock b={b} />
    case 'map':
      return <MapBlock b={b} />
    case 'media':
      return <MediaBlock b={b} />
    case 'text':
      return <TextBlock b={b} />
    case 'actions':
      return <ActionsBlock b={b} />
    case 'filters':
      return <FiltersBlock b={b} />
    case 'tabs':
      return null
  }
}
