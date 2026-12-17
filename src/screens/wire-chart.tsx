import { MoveRight } from 'lucide-react'
import type { Block } from '../../shared-code/app'
import { t } from '../lang'

/** A stable number in [0, 1) for a key, so placeholder bars and values do not change between renders. */
export function vary(key: string, i = 0) {
  let h = 2166136261
  for (const c of key + ':' + i) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return ((h >>> 0) % 1000) / 1000
}
/** Series colours: the accent first, then lighter tints of it. */
const tones = ['#7b5cf2', '#b3a3f7', '#ddd5fc']
const slices = ['#7b5cf2', '#a08cf5', '#c6b9f9', '#e6e0fc']
const gridLine = { stroke: '#eef0f4', strokeWidth: 1, vectorEffect: 'non-scaling-stroke' } as const
const axisLine = { stroke: '#cfd2dc', strokeWidth: 1, vectorEffect: 'non-scaling-stroke' } as const

/** Bars, lines and areas share one plot: a few grid lines and values that only suggest a shape. */
function Plot({ b, w }: { b: Block; w: number }) {
  const variant = b.variant ?? 'bar'
  const measures = Math.max(1, b.items.filter((d) => !d.flags?.includes('dimension')).length)
  const n = w < 260 ? 5 : 8
  const value = (s: number, i: number) => 0.28 + vary(b.id + s, i) * 0.62
  // Strokes are attributes, not CSS: the PNG and SVG exports keep only what is on the element.
  const grid = [15, 32, 49].map((y) => <line key={y} x1="0" x2="120" y1={y} y2={y} {...gridLine} />)
  if (variant === 'line' || variant === 'area') {
    const series = Math.min(measures, 2)
    return (
      <svg className="wfPlot" viewBox="0 0 120 60" preserveAspectRatio="none" aria-hidden="true">
        {grid}
        {Array.from({ length: series }, (_, s) => {
          const pts = Array.from({ length: n }, (_, i) => [
            4 + (i * 112) / (n - 1),
            58 - value(s, i) * 50 * (s ? 0.65 : 1),
          ])
          const line = pts.map((p) => p.join(',')).join(' ')
          return (
            <g key={s}>
              {variant === 'area' && (
                <polygon points={'4,58 ' + line + ' 116,58'} fill={tones[s]} opacity={s ? 0.5 : 0.28} />
              )}
              <polyline
                points={line}
                fill="none"
                stroke={tones[s]}
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          )
        })}
        <line x1="0" x2="120" y1="58.5" y2="58.5" {...axisLine} />
      </svg>
    )
  }
  // Bars: grouped side by side for several measures, or stacked.
  const stacked = variant === 'stacked'
  const group = stacked ? 1 : Math.min(measures, 2)
  const layers = stacked ? Math.max(2, Math.min(measures, 3)) : 1
  const slot = 120 / n,
    bar = (slot * 0.62) / group
  return (
    <svg className="wfPlot" viewBox="0 0 120 60" preserveAspectRatio="none" aria-hidden="true">
      {grid}
      {Array.from({ length: n }, (_, i) =>
        Array.from({ length: group }, (_, s) => {
          let top = 58
          return Array.from({ length: layers }, (_, l) => {
            const h = (value(s + l, i) * 50) / (stacked ? layers * 0.8 : 1)
            top -= h
            return (
              <rect
                key={s + '-' + l}
                x={i * slot + slot * 0.19 + s * bar}
                y={top}
                width={bar - (group > 1 ? 0.6 : 0)}
                height={h}
                rx="1"
                fill={tones[stacked ? l : s]}
              />
            )
          })
        }),
      )}
      <line x1="0" x2="120" y1="58.5" y2="58.5" {...axisLine} />
    </svg>
  )
}
function Round({ b, donut }: { b: Block; donut: boolean }) {
  const parts = [0, 1, 2, 3].map((i) => 0.4 + vary(b.id, i))
  const total = parts.reduce((a, b) => a + b, 0)
  let angle = -Math.PI / 2
  const arcs = parts.map((p, i) => {
    const a = (p / total) * Math.PI * 2
    const [x1, y1] = [Math.cos(angle) * 28, Math.sin(angle) * 28]
    angle += a
    const [x2, y2] = [Math.cos(angle) * 28, Math.sin(angle) * 28]
    return (
      <path key={i} d={`M0 0L${x1} ${y1}A28 28 0 ${a > Math.PI ? 1 : 0} 1 ${x2} ${y2}Z`} fill={slices[i]} />
    )
  })
  return (
    <svg className="wfRound" viewBox="-30 -30 60 60" aria-hidden="true">
      {arcs}
      {donut && <circle r="15" fill="#fff" />}
    </svg>
  )
}
function Funnel() {
  return (
    <svg className="wfPlot" viewBox="0 0 120 60" preserveAspectRatio="none" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => {
        const top = 58 - i * 12,
          bottom = top - 10,
          y = i * 15 + 1
        return (
          <polygon
            key={i}
            points={`${60 - top},${y} ${60 + top},${y} ${60 + bottom},${y + 13} ${60 - bottom},${y + 13}`}
            fill={slices[i]}
          />
        )
      })}
    </svg>
  )
}
/** A chart of its variant, with the measures as its legend and the dimension as its axis. */
export function Chart({ b, w }: { b: Block; w: number }) {
  const dimension = b.items.find((d) => d.flags?.includes('dimension'))
  const measures = b.items.filter((d) => d !== dimension)
  const variant = b.variant ?? 'bar'
  const round = variant === 'pie' || variant === 'donut'
  const group = b.settings.find((s) => /^group by$/i.test(s.name.trim()))?.value
  const axis = dimension?.name ?? group
  // A third of the page has room for one measure in the legend.
  const fit = w < 190 ? 1 : w < 300 ? 2 : 3
  return (
    <div className="wfChart">
      <div className={'wfChartArea' + (round ? ' round' : '')}>
        {round ? (
          <Round b={b} donut={variant === 'donut'} />
        ) : variant === 'funnel' ? (
          <Funnel />
        ) : (
          <Plot b={b} w={w} />
        )}
        {round && (
          <span className="wfSlices">
            {axis && (
              <b dir="auto" title={t(axis)}>
                {t(axis)}
              </b>
            )}
            {[0, 1, 2].map((i) => (
              <span key={i}>
                <i style={{ background: slices[i] }} />
                <em className="sk" style={{ width: 30 + vary(b.id, i + 3) * 40 + '%' }} />
              </span>
            ))}
          </span>
        )}
      </div>
      <div className="wfLegend">
        {measures.slice(0, fit).map((d, i) => (
          <span key={i} title={d.value ? t(d.name) + ' · ' + t(d.value) : t(d.name)}>
            <i style={{ background: variant === 'pie' || variant === 'donut' ? slices[0] : tones[i] }} />
            <span dir="auto">
              {t(d.name)}
              {d.value && d.value.length <= 6 ? ' (' + t(d.value) + ')' : ''}
            </span>
          </span>
        ))}
        {measures.length > fit && (
          <span
            className="wfMore"
            title={measures
              .slice(fit)
              .map((d) => t(d.name))
              .join(', ')}
          >
            +{measures.length - fit}
          </span>
        )}
        <span className="wfGrow" />
        {axis && !round && (
          <span className="wfAxis" title={t(axis)}>
            <span dir="auto">{t(axis)}</span>
            <MoveRight size={10} className="flip" />
          </span>
        )}
      </div>
    </div>
  )
}
