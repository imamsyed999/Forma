import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  Archive,
  Check,
  Copy,
  Download,
  Eye,
  FileText,
  Filter,
  Image as ImageIcon,
  Minus,
  Paperclip,
  Pencil,
  Phone,
  Plus,
  Printer,
  RotateCw,
  Send,
  Star,
  Trash2,
  Upload,
  UserPlus,
  X,
  type LucideIcon,
} from 'lucide-react'
import { has, type Action, type Block, type Datum, type Page } from '../../shared-code/app'
import { t } from '../lang'
import { format, initials, norm, type Cells, type Context, type Value } from './sample'

/** What every block of the prototype needs from the page around it. */
export type Env = {
  ar: boolean
  /** The sample context of the page; blocks add their own title to it. */
  sample: Context
  /** Runs a button, row click or link, optionally carrying the record it was clicked on. */
  run: (a: Action, record?: Cells) => void
  note: (text: string) => void
  /** The record the page was opened with, by clicking a row on the page before. */
  record?: Cells
  /** The page was opened to edit that record: its forms start filled in. */
  edit: boolean
  /** Values of the page's filter bar, keyed by normalised item name. */
  filters: Record<string, string>
  setFilter: (name: string, value: string) => void
  target: (id?: string) => Page | undefined
}
export const EnvContext = createContext<Env | null>(null)
export function useEnv() {
  const env = useContext(EnvContext)
  if (!env) throw new Error('Prototype block outside the preview')
  return env
}
/** The sample context of a block: names in its title steer what "Name" means (a product, a branch…). */
export const about = (env: Env, b: Block): Context => ({
  ...env.sample,
  about: b.title + ' ' + env.sample.about,
})

/** Size of an element, kept current as it resizes; the charts draw in real pixels so their text stays legible. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setSize({ w: el.clientWidth, h: el.clientHeight })
    const observer = new ResizeObserver(([e]) =>
      setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }),
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, size.w, size.h] as const
}

// ---------------------------------------------------------------------------------------------------------------
// Buttons
const verbs: [RegExp, LucideIcon][] = [
  [/^(view|open|details?|show|see)\b|عرض|فتح|تفاصيل/, Eye],
  [/edit|update|change|modify|rename|تعديل|تغيير/, Pencil],
  [/delete|remove|trash|حذف|إزالة/, Trash2],
  [/export|download|تصدير|تنزيل/, Download],
  [/print|طباعة/, Printer],
  [/^(new|add|create|\+)|إضافة|جديد|إنشاء/, Plus],
  [/approve|confirm|accept|complete|mark|verify|اعتماد|تأكيد|قبول|إكمال/, Check],
  [/reject|decline|cancel|رفض|إلغاء/, X],
  [/share|send|email|notify|remind|إرسال|مشاركة|تذكير/, Send],
  [/import|upload|attach|استيراد|رفع|إرفاق/, Upload],
  [/refresh|reload|sync|مزامنة/, RotateCw],
  [/call|phone|اتصال/, Phone],
  [/filter|تصفية/, Filter],
  [/assign|invite|إسناد|دعوة/, UserPlus],
  [/duplicate|copy|clone|نسخ/, Copy],
  [/archive|أرشفة/, Archive],
  [/report|invoice|receipt|تقرير|فاتورة|إيصال/, FileText],
]
export const verbIcon = (name: string) => verbs.find(([re]) => re.test(norm(name)))?.[1]
const quiet = /cancel|back|close|discard|reset|skip|later|إلغاء|رجوع|إغلاق|تخطي/
const danger = /delete|remove|حذف|إزالة/
const main =
  /new|add|create|save|submit|confirm|approve|book|send|sign|pay|finish|continue|next|apply|إضافة|حفظ|تأكيد|إرسال|اعتماد|دخول|تسجيل/
/** The look of each button in a group: one primary, quiet ones for cancelling, red for deleting. */
export function looks(actions: Action[]) {
  const n = (a: Action) => norm(a.name)
  const lead =
    actions.find((a) => main.test(n(a)) && !quiet.test(n(a)) && !danger.test(n(a))) ??
    actions.find((a) => !quiet.test(n(a)) && !danger.test(n(a)))
  return (a: Action) => (a === lead ? 'pvPrimary' : danger.test(n(a)) ? 'pvDanger' : 'pvSecondary')
}
/** A button of the designed app. Its label is the model's or the person's own words. */
export function Act({
  a,
  look = 'pvSecondary',
  record,
  icon = true,
  compact,
}: {
  a: Action
  look?: string
  record?: Cells
  icon?: boolean
  compact?: boolean
}) {
  const env = useEnv()
  const Icon = icon ? verbIcon(a.name) : undefined
  const name = t(a.name)
  return (
    <button
      type="button"
      className={(compact ? 'pvIconBtn ' : 'pvBtn ') + look}
      title={compact ? name : a.detail ? t(a.detail) : undefined}
      aria-label={compact ? name : undefined}
      onClick={(e) => {
        e.stopPropagation()
        env.run(a, record)
      }}
    >
      {Icon && <Icon size={compact ? 15 : 15} />}
      {!compact && <span>{name}</span>}
    </button>
  )
}
export function Buttons({ actions, record }: { actions: Action[]; record?: Cells }) {
  const look = looks(actions)
  return (
    <>
      {actions.map((a, i) => (
        <Act key={a.name + i} a={a} look={look(a)} record={record} />
      ))}
    </>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Cells
const tones = ['blue', 'amber', 'green', 'gray', 'violet', 'rose'] as const
/** Badge colour of a status: by its meaning when the words say it, else by its place in the options. */
export function tone(option: string, index: number) {
  const s = norm(option)
  if (/inactive|disabled|archiv|closed|on hold|draft|غير نشط|مغلق|مؤرشف|مسودة/.test(s)) return 'gray'
  if (
    /cancel|reject|fail|overdue|unpaid|block|late|out of stock|urgent|lost|declin|expired|absent|error|critical|\bnot\b|ملغ|مرفوض|فشل|متأخر|عاجل|نفد/.test(
      s,
    )
  )
    return 'rose'
  if (
    /pending|wait|progress|on the way|process|review|partial|low|transit|shipped|preparing|due|معلق|قيد|بانتظار|جار|في الطريق/.test(
      s,
    )
  )
    return 'amber'
  if (
    /deliver|confirm|complete|done|paid|active|approv|success|resolved|accept|available|in stock|publish|won|ready|verified|present|مكتمل|تم|مؤكد|مدفوع|نشط|مقبول|متاح|جاهز|مستلم/.test(
      s,
    )
  )
    return 'green'
  if (/new|open|assigned|scheduled|planned|sent|جديد|مفتوح|مجدول/.test(s)) return 'blue'
  return tones[index % tones.length]
}
export function Badge({ text, index = 0 }: { text: string; index?: number }) {
  return <span className={'pvBadge ' + tone(text, index)}>{t(text)}</span>
}
const hues = [262, 200, 160, 28, 330, 220, 120, 8]
const hueOf = (s: string) => hues[[...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % hues.length]
export function Avatar({ name, size = 26 }: { name: string; size?: number }) {
  const h = hueOf(name)
  return (
    <span
      className="pvAvatar"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.4,
        background: `hsl(${h} 70% 93%)`,
        color: `hsl(${h} 45% 38%)`,
      }}
      aria-hidden
    >
      {initials(name)}
    </span>
  )
}
export function Thumb({ seed, size = 34 }: { seed: string; size?: number }) {
  const h = Number(seed) || hueOf(seed)
  return (
    <span
      className="pvThumb"
      style={{
        width: size,
        height: size,
        background: `linear-gradient(135deg, hsl(${h} 60% 86%), hsl(${(h + 40) % 360} 55% 72%))`,
      }}
      aria-hidden
    >
      <ImageIcon size={size * 0.42} />
    </span>
  )
}
export function Stars({ value, onPick }: { value: number; onPick?: (n: number) => void }) {
  return (
    <span className="pvStars" role={onPick ? 'radiogroup' : 'img'} aria-label={value + ' / 5'}>
      {[1, 2, 3, 4, 5].map((n) =>
        onPick ? (
          <button type="button" key={n} aria-label={String(n)} onClick={() => onPick(n)}>
            <Star size={18} className={n <= value ? 'on' : ''} />
          </button>
        ) : (
          <Star key={n} size={14} className={n <= value ? 'on' : ''} />
        ),
      )}
    </span>
  )
}
/** Status options of an item, for badge colours that stay the same in every table and lane. */
export const optionIndex = (options: string[], v: string) =>
  Math.max(
    0,
    options.findIndex((o) => norm(o) === norm(v)),
  )
/** A value shown the way a real app would: badges, avatars, stars, links, thumbnails. */
export function Cell({
  d,
  v,
  options = [],
  person = false,
}: {
  d: Datum
  v: Value | undefined
  options?: string[]
  person?: boolean
}) {
  const env = useEnv()
  if (v === undefined || v === '') return <span className="pvNone">—</span>
  const text = format(d, v, env.ar)
  switch (d.type) {
    case 'status':
      return <Badge text={String(v)} index={optionIndex(options, String(v))} />
    case 'select':
      return <span className="pvChip">{t(String(v))}</span>
    case 'boolean':
      return v ? (
        <span className="pvBool yes">
          <Check size={13} />
          {t('Yes')}
        </span>
      ) : (
        <span className="pvBool">
          <Minus size={13} />
          {t('No')}
        </span>
      )
    case 'rating':
      return <Stars value={Number(v)} />
    case 'user':
      return (
        <span className="pvWho">
          <Avatar name={String(v)} size={24} />
          <span>{String(v)}</span>
        </span>
      )
    case 'tags':
      return (
        <span className="pvTags">
          {(Array.isArray(v) ? v : [String(v)]).map((x) => (
            <span className="pvChip" key={x}>
              {t(x)}
            </span>
          ))}
        </span>
      )
    case 'email':
    case 'url':
      return (
        <span className="pvLink" dir="ltr">
          {text.replace(/^https?:\/\//, '')}
        </span>
      )
    case 'phone':
      return (
        <span className="pvNum" dir="ltr">
          {text}
        </span>
      )
    case 'image':
      return <Thumb seed={String(v)} />
    case 'file':
      return (
        <span className="pvFile">
          <Paperclip size={13} />
          <span dir="ltr">{text}</span>
        </span>
      )
    case 'number':
    case 'currency':
    case 'percent':
      return <span className="pvNum">{text}</span>
    case 'longtext':
      return <span className="pvClamp">{text}</span>
  }
  if (person)
    return (
      <span className="pvWho">
        <Avatar name={text} size={24} />
        <span>{text}</span>
      </span>
    )
  return <>{t(text)}</>
}
export const numeric = (d: Datum) => ['number', 'currency', 'percent'].includes(d.type)

// ---------------------------------------------------------------------------------------------------------------
// The card around a block
const ranges = ['Today', 'This week', 'This month', 'This quarter', 'This year']
/** Header controls named by settings: a date range select, a refresh button, an export button. */
export function Controls({ b, range, setRange }: { b: Block; range: string; setRange: (s: string) => void }) {
  const env = useEnv()
  const stated = has(b, 'date range')?.value.trim()
  const options = stated && !ranges.some((r) => norm(r) === norm(stated)) ? [stated, ...ranges] : ranges
  return (
    <>
      {has(b, 'date range') && (
        <select
          className="pvSelect"
          value={range}
          aria-label={t('Date range')}
          onChange={(e) => setRange(e.target.value)}
        >
          {options.map((o) => (
            <option key={o} value={o}>
              {t(o)}
            </option>
          ))}
        </select>
      )}
      {has(b, 'refresh') && (
        <button
          type="button"
          className="pvIconBtn pvSecondary"
          title={t('Refresh')}
          aria-label={t('Refresh')}
          onClick={() => env.note(t('Refresh'))}
        >
          <RotateCw size={15} />
        </button>
      )}
      {has(b, 'export') && (
        <button type="button" className="pvBtn pvSecondary" onClick={() => env.note(t('Export'))}>
          <Download size={15} />
          <span>{t('Export')}</span>
        </button>
      )}
    </>
  )
}
/** The default date range of a block: the stated one, or this month. */
export function startRange(b: Block) {
  const stated = has(b, 'date range')?.value.trim()
  return stated ? (ranges.find((r) => norm(r) === norm(stated)) ?? stated) : 'This month'
}
/**
 * A block's card: its title, definition and header controls. The date range lives here; blocks that draw numbers
 * receive it, so changing the range redraws them.
 */
export function Frame({
  b,
  className = '',
  tools,
  children,
  bare,
}: {
  b: Block
  className?: string
  tools?: ReactNode
  children: ReactNode | ((range: string) => ReactNode)
  bare?: boolean
}) {
  const [range, setRange] = useState(() => startRange(b))
  const controls = <Controls b={b} range={range} setRange={setRange} />
  const head = b.title || b.detail || tools || has(b, 'date range') || has(b, 'refresh') || has(b, 'export')
  return (
    <section className={'pvCard ' + className + (bare ? ' bare' : '')}>
      {head && (
        <div className="pvCardHead">
          <div className="pvCardTitle">
            {b.title && <h3>{t(b.title)}</h3>}
            {b.detail && <p>{t(b.detail)}</p>}
          </div>
          <div className="pvCardTools">
            {controls}
            {tools}
          </div>
        </div>
      )}
      {typeof children === 'function' ? children(range) : children}
    </section>
  )
}
/** Comparison period of a trend for a date range. */
export function versus(range: string) {
  const r = norm(range)
  if (/today|day|يوم/.test(r)) return t('vs yesterday')
  if (/week|أسبوع/.test(r)) return t('vs last week')
  if (/quarter|ربع/.test(r)) return t('vs last quarter')
  if (/year|سنة|عام/.test(r)) return t('vs last year')
  return t('vs last month')
}
