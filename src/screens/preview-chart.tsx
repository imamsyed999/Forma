import { useMemo } from 'react'
import { has, type Block, type Datum } from '../../shared-code/app'
import { t } from '../lang'
import { Frame, about, useEnv, useWidth } from './preview-parts'
import {
  compact,
  currencyOf,
  date,
  fromToday,
  labels,
  measureType,
  money,
  norm,
  number,
  optionsOf,
  random,
  split,
  symbolOf,
  time,
  unitOf,
  type Context,
} from './sample'

/** Categorical colours in a fixed order, led by the app's purple; checked for colour-blind separation. */
export const palette = ['#6945ee', '#f47230', '#00b894', '#f2a600', '#257de0', '#ee7fac']
const numericTypes = ['number', 'currency', 'percent']
type Series = { name: string; values: number[] }
type Data = { cats: string[]; series: Series[]; measure: Datum; dim?: Datum }

const timely = (d?: Datum) =>
  !d ||
  ['date', 'datetime', 'time'].includes(d.type) ||
  /\b(day|date|week|month|year|time|hour|period)s?\b|يوم|تاريخ|أسبوع|شهر|سنة|وقت/.test(norm(d.name))
/** Labels along a time axis for a date range: hours of today, days of a week, weeks or months. */
function timeline(range: string, n: number, ar: boolean) {
  const r = norm(range)
  if (/today|اليوم/.test(r))
    return [8, 10, 12, 14, 16, 18].map((h) => time(String(h).padStart(2, '0') + ':00', ar))
  const short = { year: undefined, day: undefined, month: undefined }
  if (/week|أسبوع/.test(r))
    return Array.from({ length: 7 }, (_, i) => date(fromToday(i - 6), ar, { ...short, weekday: 'short' }))
  if (/year|سنة|عام/.test(r))
    // Calendar months back from this one: steps of 30 days would repeat a month and skip another.
    return Array.from({ length: 12 }, (_, i) => {
      const d = new Date()
      d.setDate(1)
      d.setMonth(d.getMonth() - (11 - i))
      const m = String(d.getMonth() + 1).padStart(2, '0')
      return date(d.getFullYear() + '-' + m + '-01', ar, { ...short, month: 'short' })
    })
  const step = /quarter|ربع/.test(r) ? 14 : 5
  return Array.from({ length: n }, (_, i) => date(fromToday(-step * (n - 1 - i)), ar, { year: undefined }))
}
const stages = [
  ['Leads', 'Qualified', 'Proposal', 'Negotiation', 'Won'],
  ['عملاء محتملون', 'مؤهلون', 'عرض سعر', 'تفاوض', 'صفقات مكتملة'],
]
/** Where each value of a measure usually falls, so axes read like real figures. */
function spread(m: Datum): [number, number] {
  if (m.type === 'currency') return [800, 9000]
  if (m.type === 'percent') return [20, 95]
  return unitOf(m) ? [20, 160] : [10, 120]
}
function chartData(b: Block, range: string, c: Context): Data {
  const variant = b.variant ?? 'bar'
  const round = variant === 'pie' || variant === 'donut'
  const dim =
    b.items.find((d) => d.flags?.includes('dimension')) ?? b.items.find((d) => !numericTypes.includes(d.type))
  const measures: Datum[] = b.items.filter((d) => d !== dim && numericTypes.includes(d.type))
  if (!measures.length) measures.push({ name: b.title || t('Value'), type: measureType(b.title) })
  const r = random(b.id + '|' + range + (c.ar ? ':ar' : ''))
  const n = round || variant === 'funnel' ? 5 : variant === 'line' || variant === 'area' ? 8 : 6
  const options = dim && ['status', 'select'].includes(dim.type) ? optionsOf(dim, c) : []
  const cats = options.length
    ? options
    : variant === 'funnel' && (!dim || timely(dim))
      ? stages[c.ar ? 1 : 0]
      : timely(dim) && !round
        ? timeline(range, n, c.ar)
        : labels(dim?.name ?? b.title, n, c, b.id)
  // A breakdown ("Group by Status") or a stacked bar of one measure splits it into groups.
  const group = has(b, 'group by')?.value.trim()
  const groupItem = b.items.find(
    (d) =>
      (group && norm(d.name) === norm(group)) ||
      (!group && d !== dim && ['status', 'select'].includes(d.type)),
  )
  const groups =
    measures.length === 1 && !round && variant !== 'funnel' && (group || variant === 'stacked')
      ? groupItem
        ? optionsOf(groupItem, c)
        : group
          ? split(group).length
            ? split(group)
            : labels(group, 3, c, b.id + 'g')
          : []
      : []
  const names = (groups.length ? groups : measures.map((m) => m.name)).slice(0, palette.length)
  const [min, max] = spread(measures[0])
  const series = names.map((name, k) => {
    const share = groups.length ? 1 / (k + 1.4) : 1
    let v = between(r, min, max)
    const values = cats.map((_, i) => {
      if (variant === 'funnel') return Math.round((v = i ? v * between(r, 0.5, 0.82) : between(r, 900, 2400)))
      if (round) return Math.round(between(r, 12, 60))
      // Along time a value wanders from the one before; across categories each stands alone.
      v = timely(dim)
        ? Math.min(max * 1.3, Math.max(min * 0.6, v * (1 + between(r, -0.18, 0.22))))
        : between(r, min, max)
      return Math.round(v * share * 100) / 100
    })
    return { name, values }
  })
  return { cats, series, measure: measures[0], dim }
}
const between = (r: () => number, a: number, b: number) => a + r() * (b - a)
/** A round step for an axis of `max` with about `ticks` divisions. */
function nice(max: number, ticks = 4) {
  const raw = max / ticks || 1
  const e = Math.pow(10, Math.floor(Math.log10(raw)))
  const f = raw / e
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e
}

export function ChartBlock({ b }: { b: Block }) {
  return (
    <Frame b={b} className="pvChartCard">
      {(range) => <Chart b={b} range={range} />}
    </Frame>
  )
}
function Chart({ b, range }: { b: Block; range: string }) {
  const env = useEnv()
  const c = about(env, b)
  const data = useMemo(() => chartData(b, range, c), [b, range, env.ar, c.about])
  const [ref, width] = useWidth<HTMLDivElement>()
  const variant = b.variant ?? 'bar'
  const m = data.measure
  const unit = unitOf(m)
  const code = currencyOf(m, env.ar)
  // Arabic currency text runs right to left and scrambles inside the left-to-right axis, so there the ticks are
  // bare numbers and the axis title names the currency.
  const bare = m.type === 'currency' && env.ar
  const short = (v: number) =>
    m.type === 'currency' && !bare
      ? money(v, code, env.ar, true)
      : m.type === 'percent'
        ? number(v, env.ar) + '%'
        : compact(v, env.ar)
  const full = (v: number) =>
    m.type === 'currency'
      ? money(v, code, env.ar)
      : m.type === 'percent'
        ? number(v, env.ar, 1) + '%'
        : number(v, env.ar, 1) + (unit ? ' ' + unit : '')
  const legend = data.series.length > 1 && variant !== 'pie' && variant !== 'donut' && variant !== 'funnel'
  return (
    <div className="pvChart" ref={ref}>
      {width > 0 &&
        (variant === 'pie' || variant === 'donut' ? (
          <Round data={data} donut={variant === 'donut'} width={width} full={full} />
        ) : variant === 'funnel' ? (
          <Funnel data={data} width={width} full={full} />
        ) : (
          <Axes
            data={data}
            variant={variant}
            width={width}
            short={short}
            full={full}
            unit={bare ? symbolOf(code, true) : unit}
            uid={b.id}
          />
        ))}
      {legend && (
        <div className="pvLegend">
          {data.series.map((s, i) => (
            <span key={s.name}>
              <i style={{ background: palette[i] }} />
              {t(s.name)}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
const H = 210
/** Bar, stacked bar, line and area charts: one value axis, category labels, axis titles. */
function Axes({
  data,
  variant,
  width,
  short,
  full,
  unit,
  uid,
}: {
  data: Data
  variant: string
  width: number
  short: (v: number) => string
  full: (v: number) => string
  unit?: string
  uid: string
}) {
  const { cats, series } = data
  const stacked = variant === 'stacked'
  const top = Math.max(
    ...cats.map((_, i) =>
      stacked ? series.reduce((s, x) => s + x.values[i], 0) : Math.max(...series.map((x) => x.values[i])),
    ),
  )
  const step = nice(top * 1.08)
  const ticks = Array.from({ length: Math.ceil((top * 1.08) / step) + 1 }, (_, i) => i * step)
  const max = ticks[ticks.length - 1] || 1
  const left = Math.max(...ticks.map((v) => short(v).length)) * 6.6 + 12
  const band0 = Math.max(60, width - left - 6) / cats.length
  // Inter at 11px averages under 6px a character. Names too wide for their bar break onto two lines when both
  // halves fit ("Ethan / Bennett"); otherwise only every second or third label shows.
  const fits = (s: string) => s.length * 5.8 + 6 <= band0
  const halves = (s: string) => {
    const words = s.split(' ')
    if (words.length < 2) return [s]
    let cut = 1
    for (let k = 1; k < words.length; k++)
      if (
        Math.abs(words.slice(0, k).join(' ').length - s.length / 2) <
        Math.abs(words.slice(0, cut).join(' ').length - s.length / 2)
      )
        cut = k
    return [words.slice(0, cut).join(' '), words.slice(cut).join(' ')]
  }
  const twoLines = !cats.every(fits) && cats.every((c) => fits(c) || halves(c).every(fits))
  const titleH = 18,
    labelH = twoLines ? 32 : 20,
    dimH = data.dim ? 16 : 0
  const plot = {
    x: left,
    y: titleH + 6,
    w: Math.max(60, width - left - 6),
    h: H - titleH - 6 - labelH - dimH,
  }
  const y = (v: number) => plot.y + plot.h - (v / max) * plot.h
  const band = plot.w / cats.length
  const longest = Math.max(...cats.map((s) => s.length))
  const every = twoLines ? 1 : Math.max(1, Math.ceil((Math.min(longest, 14) * 5.8 + 6) / band))
  const fit = (s: string) => {
    const room = Math.floor((band * every - 4) / 5.8)
    return s.length > room ? s.slice(0, Math.max(3, room - 1)) + '…' : s
  }
  const yTitle = t(data.measure.name) + (unit ? ' (' + unit + ')' : '')
  const center = (i: number) => plot.x + band * i + band / 2
  return (
    <svg width={width} height={H} direction="ltr" className="pvSvg" role="img" aria-label={yTitle}>
      <text x={0} y={12} className="pvAxisTitle">
        {yTitle}
      </text>
      {ticks.map((v) => (
        <g key={v}>
          <line
            x1={plot.x}
            x2={plot.x + plot.w}
            y1={y(v)}
            y2={y(v)}
            className={v ? 'pvGridline' : 'pvBase'}
          />
          <text x={plot.x - 8} y={y(v) + 4} textAnchor="end" className="pvTick">
            {short(v)}
          </text>
        </g>
      ))}
      {cats.map((c, i) =>
        i % every ? null : (
          <text key={i} x={center(i)} y={plot.y + plot.h + 15} textAnchor="middle" className="pvTick">
            <title>{c}</title>
            {twoLines && !fits(c)
              ? halves(c).map((part, k) => (
                  <tspan key={k} x={center(i)} dy={k ? 12 : 0}>
                    {part}
                  </tspan>
                ))
              : fit(c)}
          </text>
        ),
      )}
      {data.dim && (
        <text x={plot.x + plot.w / 2} y={H - 2} textAnchor="middle" className="pvAxisTitle">
          {t(data.dim.name)}
        </text>
      )}
      {variant === 'line' || variant === 'area'
        ? series.map((s, k) => {
            const pts = s.values.map((v, i) => [center(i), y(v)] as const)
            const line = pts
              .map(([px, py], i) => (i ? 'L' : 'M') + px.toFixed(1) + ' ' + py.toFixed(1))
              .join(' ')
            const id = 'pvFill' + uid + k
            return (
              <g key={s.name}>
                {variant === 'area' && (
                  <>
                    <defs>
                      <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0" stopColor={palette[k]} stopOpacity={0.24} />
                        <stop offset="1" stopColor={palette[k]} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <path
                      d={line + ` L${pts[pts.length - 1][0]} ${y(0)} L${pts[0][0]} ${y(0)} Z`}
                      fill={`url(#${id})`}
                    />
                  </>
                )}
                <path d={line} fill="none" stroke={palette[k]} strokeWidth={2} strokeLinejoin="round" />
                {pts.map(([px, py], i) => (
                  <circle
                    key={i}
                    cx={px}
                    cy={py}
                    r={3.5}
                    fill={palette[k]}
                    stroke="white"
                    strokeWidth={2}
                    className="pvMark"
                  >
                    <title>{cats[i] + ' · ' + t(s.name) + ': ' + full(s.values[i])}</title>
                  </circle>
                ))}
              </g>
            )
          })
        : cats.map((c, i) => {
            const group = Math.min(band * 0.66, stacked ? 34 : 30 * series.length)
            const w = stacked ? group : Math.max(3, group / series.length - (series.length > 1 ? 2 : 0))
            let base = y(0)
            return (
              <g key={i}>
                {series.map((s, k) => {
                  const v = s.values[i]
                  const x = stacked ? center(i) - w / 2 : center(i) - group / 2 + k * (group / series.length)
                  const top = stacked ? base - (y(0) - y(v)) : y(v)
                  const bottom = stacked ? base - (k ? 2 : 0) : y(0)
                  if (stacked) base = top
                  const rounded = !stacked || k === series.length - 1
                  return (
                    <path
                      key={k}
                      d={bar(x, top, w, bottom - top, rounded ? 4 : 0)}
                      fill={palette[k]}
                      className="pvMark"
                    >
                      <title>{c + ' · ' + t(s.name) + ': ' + full(v)}</title>
                    </path>
                  )
                })}
              </g>
            )
          })}
    </svg>
  )
}
/** A bar anchored to its baseline, with rounded top corners. */
function bar(x: number, y: number, w: number, h: number, r: number) {
  if (h <= 0) return ''
  r = Math.min(r, w / 2, h)
  return `M${x} ${y + h} V${y + r} Q${x} ${y} ${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h} Z`
}
function Round({
  data,
  donut,
  width,
  full,
}: {
  data: Data
  donut: boolean
  width: number
  full: (v: number) => string
}) {
  const env = useEnv()
  const values = data.series[0].values
  const total = values.reduce((a, b) => a + b, 0)
  const size = Math.min(180, Math.max(120, width * 0.42))
  const R = size / 2 - 2,
    inner = donut ? R * 0.62 : 0
  let angle = -Math.PI / 2
  const arcs = values.map((v) => {
    const a0 = angle,
      a1 = angle + (v / total) * Math.PI * 2
    angle = a1
    return slice(size / 2, size / 2, R, inner, a0, a1)
  })
  return (
    <div className={'pvRound' + (width < 360 ? ' narrow' : '')}>
      <svg width={size} height={size} role="img" aria-label={t(data.measure.name)}>
        {arcs.map((d, i) => (
          <path
            key={i}
            d={d}
            fill={palette[i % palette.length]}
            stroke="white"
            strokeWidth={2}
            className="pvMark"
          >
            <title>{data.cats[i] + ': ' + full(values[i])}</title>
          </path>
        ))}
        {donut && (
          <>
            <text x={size / 2} y={size / 2 - 2} textAnchor="middle" className="pvDonutValue">
              {number(total, env.ar)}
            </text>
            <text x={size / 2} y={size / 2 + 16} textAnchor="middle" className="pvTick">
              {t('Total')}
            </text>
          </>
        )}
      </svg>
      <ul className="pvLegendList">
        {data.cats.map((c, i) => (
          <li key={c}>
            <i style={{ background: palette[i % palette.length] }} />
            <span>{t(c)}</span>
            <b>{number((values[i] / total) * 100, env.ar)}%</b>
          </li>
        ))}
      </ul>
    </div>
  )
}
function slice(cx: number, cy: number, r: number, inner: number, a0: number, a1: number) {
  const p = (rad: number, a: number) =>
    (cx + rad * Math.cos(a)).toFixed(2) + ' ' + (cy + rad * Math.sin(a)).toFixed(2)
  const large = a1 - a0 > Math.PI ? 1 : 0
  if (!inner) return `M${cx} ${cy} L${p(r, a0)} A${r} ${r} 0 ${large} 1 ${p(r, a1)} Z`
  return `M${p(r, a0)} A${r} ${r} 0 ${large} 1 ${p(r, a1)} L${p(inner, a1)} A${inner} ${inner} 0 ${large} 0 ${p(inner, a0)} Z`
}
/** Stages as centred bars that narrow with each step, with the share kept from the stage before. */
function Funnel({ data, width, full }: { data: Data; width: number; full: (v: number) => string }) {
  const env = useEnv()
  const values = data.series[0].values
  const labelW = Math.min(150, width * 0.3)
  const rowH = 30,
    gap = 6
  const w = width - labelW - 104
  const height = data.cats.length * (rowH + gap)
  const ramp = ['#5b37e0', '#6945ee', '#7f60f1', '#9479f4', '#a893f6']
  return (
    <svg
      width={width}
      height={height}
      direction="ltr"
      className="pvSvg"
      role="img"
      aria-label={t(data.measure.name)}
    >
      {data.cats.map((c, i) => {
        const bw = Math.max(18, (values[i] / values[0]) * w)
        const y = i * (rowH + gap)
        const x = labelW + (w - bw) / 2
        const name = t(c)
        const room = Math.floor(labelW / 6.6)
        return (
          <g key={c}>
            <text x={0} y={y + rowH / 2 + 4} className="pvTick strong">
              {name.length > room ? name.slice(0, room - 1) + '…' : name}
            </text>
            <rect
              x={x}
              y={y}
              width={bw}
              height={rowH}
              rx={5}
              fill={ramp[Math.min(i, ramp.length - 1)]}
              className="pvMark"
            >
              <title>{c + ': ' + full(values[i])}</title>
            </rect>
            <text x={width} y={y + rowH / 2 + 4} textAnchor="end" className="pvTick strong">
              {number(values[i], env.ar)}
              {i > 0 && (
                <tspan className="pvTick">
                  {'  ' + number((values[i] / values[i - 1]) * 100, env.ar) + '%'}
                </tspan>
              )}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
