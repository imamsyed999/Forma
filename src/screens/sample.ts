import type { Datum } from '../../shared-code/app'
/**
 * Sample data for the click-through prototype. Every value is drawn from a generator seeded by a page or block
 * id, so a table shows the same rows on every render and after every edit that leaves its columns alone.
 */
export type Value = string | number | boolean | string[]
/** One record: values keyed by item name. */
export type Cells = Record<string, Value>
export type Row = { id: string; cells: Cells }
/** What a value depends on besides its item: the language, the page and block it is shown in, known options. */
export type Context = { ar: boolean; about: string; options?: Map<string, string> }

export const norm = (s: string) => s.toLowerCase().trim().replace(/\s+/g, ' ')
function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
/** A small seeded generator (mulberry32): the same seed gives the same sequence. */
export function random(seed: string) {
  let a = hash(seed)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export type Rand = ReturnType<typeof random>
const between = (r: Rand, min: number, max: number) => min + r() * (max - min)
const whole = (r: Rand, min: number, max: number) => Math.floor(between(r, min, max + 1))

// ---------------------------------------------------------------------------------------------------------------
// Vocabularies, in English and Arabic. Person names carry a Latin spelling for their e-mail addresses.
const first: [string, string, string][] = [
  ['Olivia', 'سارة', 'sara'],
  ['Liam', 'محمد', 'mohammed'],
  ['Emma', 'نورة', 'noura'],
  ['Noah', 'خالد', 'khalid'],
  ['Ava', 'ريم', 'reem'],
  ['Lucas', 'عبدالله', 'abdullah'],
  ['Sophia', 'لينا', 'lina'],
  ['Ethan', 'يوسف', 'yousef'],
  ['Mia', 'هند', 'hind'],
  ['James', 'عمر', 'omar'],
  ['Amelia', 'مريم', 'maryam'],
  ['Daniel', 'فيصل', 'faisal'],
  ['Harper', 'جود', 'joud'],
  ['Omar', 'سلمان', 'salman'],
  ['Layla', 'دانة', 'dana'],
  ['Mateo', 'تركي', 'turki'],
  ['Chloe', 'ليان', 'layan'],
  ['Henry', 'ماجد', 'majed'],
  ['Zoe', 'رهف', 'rahaf'],
  ['Samuel', 'أحمد', 'ahmed'],
]
const last: [string, string, string][] = [
  ['Carter', 'العتيبي', 'alotaibi'],
  ['Nguyen', 'القحطاني', 'alqahtani'],
  ['Patel', 'الشمري', 'alshammari'],
  ['Johnson', 'الحربي', 'alharbi'],
  ['Garcia', 'الزهراني', 'alzahrani'],
  ['Kim', 'الغامدي', 'alghamdi'],
  ['Rossi', 'الدوسري', 'aldosari'],
  ['Bennett', 'المطيري', 'almutairi'],
  ['Hughes', 'العنزي', 'alanazi'],
  ['Silva', 'السبيعي', 'alsubaie'],
  ['Murphy', 'الشهري', 'alshehri'],
  ['Chen', 'المالكي', 'almalki'],
]
const words = {
  place: [
    [
      'Downtown',
      'Riverside',
      'North Hills',
      'Harbor Point',
      'Old Town',
      'Airport Road',
      'Westgate',
      'Lakeside',
    ],
    ['وسط المدينة', 'حي النخيل', 'الروضة', 'العليا', 'الملقا', 'طريق المطار', 'الحمراء', 'الشاطئ'],
  ],
  product: [
    [
      'Classic Box',
      'Premium Pack',
      'Starter Kit',
      'Family Bundle',
      'Gift Set',
      'Mini Pack',
      'Deluxe Tray',
      'Daily Essentials',
      'Signature Blend',
      'Value Pack',
    ],
    [
      'العلبة الكلاسيكية',
      'الباقة المميزة',
      'طقم البداية',
      'باقة العائلة',
      'طقم الهدايا',
      'العبوة الصغيرة',
      'الصينية الفاخرة',
      'الأساسيات اليومية',
      'الخلطة الخاصة',
      'العبوة الاقتصادية',
    ],
  ],
  company: [
    [
      'Northwind Traders',
      'Bluebird Logistics',
      'Summit Foods',
      'Apex Supplies',
      'Greenleaf Co.',
      'Harbor & Sons',
      'Brightline Systems',
      'Cedar Partners',
    ],
    [
      'شركة الأفق',
      'مؤسسة النخبة',
      'مجموعة الرواد',
      'الوطنية للتوريد',
      'مؤسسة البيان',
      'شركة المدار',
      'مجموعة السلام',
      'شركة الريادة',
    ],
  ],
  title: [
    [
      'Quarterly review',
      'Restock shelves',
      'Update price list',
      'Client onboarding',
      'Safety inspection',
      'Website refresh',
      'Monthly report',
      'Vendor meeting',
      'Inventory count',
      'Team training',
    ],
    [
      'المراجعة الربعية',
      'إعادة تعبئة الرفوف',
      'تحديث قائمة الأسعار',
      'استقبال عميل جديد',
      'فحص السلامة',
      'تحديث الموقع',
      'التقرير الشهري',
      'اجتماع المورد',
      'جرد المخزون',
      'تدريب الفريق',
    ],
  ],
  job: [
    [
      'Shift Supervisor',
      'Sales Associate',
      'Accountant',
      'Store Manager',
      'Driver',
      'Coordinator',
      'Analyst',
    ],
    ['مشرف وردية', 'مندوب مبيعات', 'محاسب', 'مدير متجر', 'سائق', 'منسق', 'محلل'],
  ],
  category: [
    ['Operations', 'Sales', 'Finance', 'Support', 'Logistics', 'Marketing', 'Retail', 'Wholesale'],
    ['العمليات', 'المبيعات', 'المالية', 'الدعم', 'الخدمات اللوجستية', 'التسويق', 'التجزئة', 'الجملة'],
  ],
  note: [
    [
      'Delivered on time, no issues reported.',
      'Asked for a follow-up call next week.',
      'Waiting for the supplier to confirm the quantity.',
      'Checked and approved by the shift lead.',
      'Please handle with care.',
      'Moved to the morning slot on request.',
    ],
    [
      'تم التسليم في الوقت المحدد دون ملاحظات.',
      'طلب مكالمة متابعة الأسبوع القادم.',
      'بانتظار تأكيد المورد للكمية.',
      'تمت المراجعة والاعتماد من مشرف الوردية.',
      'يرجى التعامل بعناية.',
      'نُقل إلى الفترة الصباحية بناءً على الطلب.',
    ],
  ],
  address: [
    [
      '24 Market Street, Springfield',
      '118 Cedar Avenue, Riverside',
      '7 Harbor Road, Bayview',
      '310 Oak Lane, Fairview',
      '52 Hill Street, Westgate',
      '9 Station Square, Old Town',
    ],
    [
      'شارع الملك فهد، الرياض',
      'طريق الأمير سلطان، جدة',
      'شارع التحلية، الخبر',
      'طريق الملك عبدالعزيز، الدمام',
      'شارع العليا العام، الرياض',
      'حي الروضة، مكة المكرمة',
    ],
  ],
  country: [
    ['Canada', 'Germany', 'Japan', 'Brazil', 'Kenya', 'Spain', 'Australia'],
    ['السعودية', 'الإمارات', 'مصر', 'الأردن', 'الكويت', 'المغرب', 'عُمان'],
  ],
  word: [
    ['Standard', 'Premium', 'Basic', 'Express', 'Regular', 'Custom', 'Plus', 'Classic'],
    ['قياسي', 'مميز', 'أساسي', 'سريع', 'عادي', 'مخصص', 'بلس', 'كلاسيكي'],
  ],
  tag: [
    ['Urgent', 'VIP', 'New', 'Follow-up', 'Wholesale', 'Priority'],
    ['عاجل', 'مميز', 'جديد', 'متابعة', 'جملة', 'أولوية'],
  ],
  activity: [
    [
      'created this record',
      'changed the status',
      'added a comment',
      'uploaded a file',
      'assigned the task',
      'updated the details',
    ],
    ['أنشأ السجل', 'غيّر الحالة', 'أضاف تعليقًا', 'رفع ملفًا', 'أسند المهمة', 'حدّث التفاصيل'],
  ],
}
type Kind = keyof typeof words | 'person' | 'code'
export const vocabulary = (kind: keyof typeof words, ar: boolean) => words[kind][ar ? 1 : 0]

// What a text item holds, judged by its name. The first match wins, so "Product code" is a code.
const kinds: [Kind, RegExp][] = [
  ['code', /\b(id|code|ref|reference|no|sku|serial|tracking|invoice|plate|barcode)\b|#|رقم|رمز|كود|مرجع/],
  [
    'note',
    /\b(notes?|comments?|description|remarks?|message|summary|feedback|instructions|bio|about|reason)\b|ملاحظ|وصف|تعليق|سبب/,
  ],
  [
    'company',
    /\b(company|supplier|vendor|organi[sz]ation|brand|partner|carrier|manufacturer|employer|agency|bank|insurer)\b|شركة|مورد|مؤسسة|جهة/,
  ],
  [
    'product',
    /\b(products?|items?|articles?|sweets?|dish(es)?|menu|goods|materials?|ingredients?|services?|medicines?|drugs?|books?|parts?|equipment|assets?|devices?|packages?)\b|منتج|صنف|أصناف|خدمة|مادة/,
  ],
  ['country', /\b(country|nationality)\b|دولة|جنسية/],
  [
    'place',
    /\b(branch(es)?|stores?|locations?|sites?|warehouses?|region|area|office|clinic|hospital|room|zone|venue|destination|origin|city|town|depot|outlet|shop|ward)\b|فرع|موقع|مستودع|منطقة|مدينة|فروع/,
  ],
  ['job', /\b(job|position|occupation|designation|role)\b|وظيفة|منصب|دور/],
  [
    'title',
    /\b(title|subject|task|issue|ticket|project|event|course|topic|campaign|shift|session|meeting|activity|stage)\b|عنوان|مهمة|مشروع|حدث|موضوع/,
  ],
  [
    'category',
    /\b(category|categories|type|department|group|kind|team|tier|segment|specialty|speciality|level|channel|source|method|plan)\b|فئة|نوع|قسم|تصنيف/,
  ],
  [
    'person',
    /\b(customer|patient|client|employee|owner|assignee|assigned|driver|doctor|nurse|staff|manager|user|contact|author|student|teacher|member|requester|requested|sender|recipient|agent|guest|applicant|candidate|person|created by|approved by|technician|courier|seller|buyer|tenant|visitor|instructor|parent|lead|people)\b|عميل|مريض|موظف|طبيب|سائق|مدير|مستخدم|طالب|معلم|ممرض|مندوب/,
  ],
]
export function kindOf(name: string, about: string): Kind {
  const n = norm(name)
  // The head noun decides first: "Branch Manager" is a person, "Patient Room" a place. Arabic puts it first.
  const parts = n.split(' ')
  const head = /[\u0600-\u06ff]/.test(n) ? parts[0] : parts[parts.length - 1]
  for (const x of [head, n]) for (const [k, re] of kinds) if (re.test(x)) return k
  // A bare "Name" names whatever the block is about: a product, a branch, a supplier, or else a person.
  if (/^(full )?name$|^الاسم|^اسم/.test(n)) {
    const a = norm(about)
    for (const [k, re] of kinds)
      if (['product', 'place', 'company', 'title', 'category'].includes(k) && re.test(a)) return k
    return 'person'
  }
  return 'word'
}
export type Person = { name: string; email: string; initials: string }
function person(i: number, j: number, ar: boolean): Person {
  const f = first[i % first.length],
    l = last[j % last.length]
  const name = ar ? f[1] + ' ' + l[1] : f[0] + ' ' + l[0]
  const email = (ar ? f[2] + '.' + l[2] : f[0] + '.' + l[0]).toLowerCase() + '@example.com'
  const initials = ar ? f[1][0] + ' ' + l[1].replace(/^ال/, '')[0] : f[0][0] + l[0][0]
  return { name, email, initials }
}
/** A person from a seed, for the signed-in user and for avatars. */
export function somebody(seed: string, ar: boolean) {
  const r = random(seed)
  return person(whole(r, 0, 99), whole(r, 0, 99), ar)
}
/** Initials of a name: two letters, the Arabic article skipped. */
export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const letter = (s: string) => s.replace(/^ال/, '')[0] ?? ''
  return (letter(parts[0] ?? '') + (parts.length > 1 ? letter(parts[parts.length - 1]) : '')).toUpperCase()
}

// ---------------------------------------------------------------------------------------------------------------
// Options and units
const defaults = {
  priority: [
    ['Low', 'Medium', 'High'],
    ['منخفضة', 'متوسطة', 'عالية'],
  ],
  payment: [
    ['Paid', 'Pending', 'Overdue'],
    ['مدفوع', 'معلق', 'متأخر'],
  ],
  gender: [
    ['Male', 'Female'],
    ['ذكر', 'أنثى'],
  ],
  status: [
    ['Active', 'Pending', 'Closed'],
    ['نشط', 'معلق', 'مغلق'],
  ],
  lanes: [
    ['To do', 'In progress', 'Done'],
    ['قيد الانتظار', 'قيد التنفيذ', 'مكتمل'],
  ],
}
export const defaultLanes = (ar: boolean) => defaults.lanes[ar ? 1 : 0]
/** "Pending, Confirmed or Cancelled" as a list of options. */
export function split(value: string | undefined) {
  if (!value?.trim()) return []
  const parts = value.split(/\s*[,،|;/]\s*/).filter(Boolean)
  if (parts.length < 2) return []
  // The last option often comes with "and" or "or": "Low, Medium or High".
  const tail = parts
    .pop()!
    .split(/\s+(?:and|or|أو)\s+|^(?:and|or|أو|و)\s+/i)
    .filter(Boolean)
  return [...parts, ...tail].map((s) => s.trim()).filter(Boolean)
}
/** The options of a status, select or tags item: as stated, as stated elsewhere in the app, or a sensible set. */
export function optionsOf(d: Datum, c: Context) {
  const own = split(d.value)
  if (own.length) return own
  const known = split(c.options?.get(norm(d.name)))
  if (known.length) return known
  const n = norm(d.name),
    i = c.ar ? 1 : 0
  if (d.type === 'tags') return words.tag[i]
  if (d.type === 'user') return Array.from({ length: 5 }, (_, j) => person(j * 3, j * 5, c.ar).name)
  if (/priority|urgency|أولوية/.test(n)) return defaults.priority[i]
  if (/payment|paid|invoice|دفع|سداد/.test(n)) return defaults.payment[i]
  if (/gender|sex|الجنس/.test(n)) return defaults.gender[i]
  if (/\bunit\b|وحدة/.test(n)) return ['kg', 'L', c.ar ? 'قطعة' : 'pieces']
  if (d.type === 'select' || d.type === 'text') {
    const k = kindOf(d.name, c.about)
    if (k === 'person') return Array.from({ length: 5 }, (_, j) => person(j * 3, j * 5, c.ar).name)
    if (k !== 'code' && k !== 'note') return words[k][i].slice(0, 5)
  }
  return defaults.status[i]
}
/** A unit stated as the value of a number ("kg", "L", "pieces"), not a definition or an example. */
export function unitOf(d: Pick<Datum, 'type' | 'value'>) {
  const v = d.value?.trim()
  if (!v || d.type !== 'number' || v.length > 12 || /[\d,،]/.test(v) || v.split(/\s+/).length > 2) return
  return v
}
const symbols: Record<string, string> = {
  $: 'USD',
  '€': 'EUR',
  '£': 'GBP',
  '¥': 'JPY',
  'ر.س': 'SAR',
  ريال: 'SAR',
  درهم: 'AED',
}
/** The currency code of an amount: stated in the value ("SAR", "€") or the local default. */
export function currencyOf(d: Pick<Datum, 'value'> | undefined, ar: boolean) {
  const v = d?.value?.trim() ?? ''
  const code = v.match(/\b[A-Z]{3}\b/)?.[0] ?? Object.entries(symbols).find(([s]) => v.includes(s))?.[1]
  return code ?? (ar ? 'SAR' : 'USD')
}

// ---------------------------------------------------------------------------------------------------------------
// Formatting
const locale = (ar: boolean) => (ar ? 'ar-u-nu-latn' : 'en-US')
export function number(n: number, ar: boolean, digits = 0) {
  return new Intl.NumberFormat(locale(ar), { maximumFractionDigits: digits }).format(n)
}
export function money(n: number, code: string, ar: boolean, compact = false) {
  const opts: Intl.NumberFormatOptions = {
    style: 'currency',
    currency: code,
    maximumFractionDigits: compact || n >= 1000 ? 0 : 2,
    ...(compact && n >= 10000 ? { notation: 'compact' as const, maximumFractionDigits: 1 } : {}),
  }
  try {
    return new Intl.NumberFormat(locale(ar), opts).format(n)
  } catch {
    return number(n, ar, 2) + ' ' + code
  }
}
export function compact(n: number, ar: boolean) {
  return new Intl.NumberFormat(locale(ar), { notation: 'compact', maximumFractionDigits: 1 }).format(n)
}
const day = (iso: string) => new Date(iso.length <= 10 ? iso + 'T00:00' : iso)
export function date(iso: string, ar: boolean, opts: Intl.DateTimeFormatOptions = {}) {
  const d = day(iso)
  if (isNaN(+d)) return iso
  return new Intl.DateTimeFormat(locale(ar), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...opts,
  }).format(d)
}
export function time(hhmm: string, ar: boolean) {
  const d = new Date('2000-01-01T' + hhmm)
  if (isNaN(+d)) return hhmm
  return new Intl.DateTimeFormat(locale(ar), { hour: 'numeric', minute: '2-digit' }).format(d)
}
/** A value as text: what a cell shows when it is plain, and what search matches. */
export function format(d: Datum, v: Value | undefined, ar: boolean): string {
  if (v === undefined || v === '') return ''
  if (Array.isArray(v)) return v.join(', ')
  if (typeof v === 'boolean') return v ? '✓' : '—'
  switch (d.type) {
    case 'number': {
      const unit = unitOf(d)
      const year = /year|سنة|عام/.test(norm(d.name))
      return (year ? String(v) : number(+v, ar, 1)) + (unit ? ' ' + unit : '')
    }
    case 'currency':
      return money(+v, currencyOf(d, ar), ar)
    case 'percent':
      return number(+v, ar, 1) + '%'
    case 'rating':
      return number(+v, ar, 1) + ' / 5'
    case 'date':
      return date(String(v), ar)
    case 'time':
      return time(String(v), ar)
    case 'datetime': {
      const [a, b] = String(v).split('T')
      return date(a, ar) + ' · ' + time(b ?? '00:00', ar)
    }
    case 'password':
      return '••••••••'
  }
  return String(v)
}
export function compare(a: Value | undefined, b: Value | undefined) {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (typeof a === 'boolean' || typeof b === 'boolean') return Number(!!a) - Number(!!b)
  return String(a ?? '').localeCompare(String(b ?? ''), undefined, { numeric: true })
}

// ---------------------------------------------------------------------------------------------------------------
// Values
const iso = (d: Date) =>
  d.getFullYear() +
  '-' +
  String(d.getMonth() + 1).padStart(2, '0') +
  '-' +
  String(d.getDate()).padStart(2, '0')
/** A date `days` from today, as YYYY-MM-DD. */
/** Whether a sample date falls in a period the filter bar offers: Today, This week, This month or This year. */
export function inPeriod(v: unknown, period: string) {
  const s = String(v ?? '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const today = fromToday(0),
    monday = (new Date().getDay() + 6) % 7
  if (period === 'Today') return s === today
  if (period === 'This week') return s >= fromToday(-monday) && s <= fromToday(6 - monday)
  if (period === 'This month') return s.slice(0, 7) === today.slice(0, 7)
  if (period === 'This year') return s.slice(0, 4) === today.slice(0, 4)
  return true
}
export const periods = ['Today', 'This week', 'This month', 'This year']
export function fromToday(days: number) {
  const d = new Date()
  d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() + days)
  return iso(d)
}
const hhmm = (r: Rand) =>
  String(whole(r, 8, 17)).padStart(2, '0') + ':' + ['00', '15', '30', '45'][whole(r, 0, 3)]
/** The range of a plain number, judged by its name and unit. */
function range(d: Datum): [number, number, number] {
  const n = norm(d.name),
    unit = unitOf(d)?.toLowerCase()
  if (/year|سنة|عام/.test(n)) return [2016, 2026, 0]
  if (/\bage\b|عمر/.test(n)) return [18, 72, 0]
  if (/score|rate|ratio|نسبة|معدل/.test(n)) return [40, 99, 0]
  if (/floor|room|seat|bed|table|lane|طابق|غرفة|سرير/.test(n)) return [1, 40, 0]
  if (/duration|minutes|mins|hours|days|wait|مدة|دقائق|ساعات/.test(n)) return [5, 90, 0]
  if (unit === 'kg' || unit === 'l' || /weight|وزن/.test(n)) return [4, 120, 0]
  if (/qty|quantity|count|units|stock|items|pieces|الكمية|عدد|كمية|مخزون/.test(n)) return [5, 240, 0]
  return [3, 400, 0]
}
function amount(d: Datum): [number, number] {
  const n = norm(d.name)
  if (/price|cost|fee|rate|unit|سعر|تكلفة|رسوم/.test(n)) return [4, 480]
  if (/salary|wage|راتب|أجر/.test(n)) return [2800, 14000]
  return [120, 9800]
}
/** One sample value of an item. `who` is the person the record is about, so its name and e-mail agree. */
function value(d: Datum, r: Rand, i: number, c: Context, who: Person, offset: number): Value {
  const lang = c.ar ? 1 : 0
  const pick = (list: string[]) => list[(offset + i) % list.length]
  switch (d.type) {
    case 'text': {
      const k = kindOf(d.name, c.about)
      if (k === 'person') return who.name
      if (k === 'code') {
        const prefix = (d.name.match(/[A-Za-z]{3}/)?.[0] ?? 'REF').toUpperCase()
        return prefix + '-' + (1040 + offset * 13 + i * 7)
      }
      return pick(words[k][lang])
    }
    case 'longtext':
      return pick(words.note[lang])
    case 'number': {
      const [min, max] = range(d)
      return whole(r, min, max)
    }
    case 'currency': {
      const [min, max] = amount(d)
      return Math.round(between(r, min, max) * (max < 1000 ? 100 : 1)) / (max < 1000 ? 100 : 1)
    }
    case 'percent':
      return Math.round(between(r, 4, 98) * 10) / 10
    case 'date': {
      const n = norm(d.name)
      if (/birth|dob|ميلاد/.test(n))
        return iso(new Date(whole(r, 1962, 2004), whole(r, 0, 11), whole(r, 1, 28)))
      if (/due|deadline|expir|next|appointment|schedul|deliver|start|end|موعد|استحقاق|تسليم/.test(n))
        return fromToday(whole(r, -2, 21))
      return fromToday(-whole(r, 0, 40))
    }
    case 'time':
      return hhmm(r)
    case 'datetime':
      return fromToday(-whole(r, 0, 14)) + 'T' + hhmm(r)
    case 'email':
      return who.email
    case 'phone':
      return c.ar
        ? '+966 5' + whole(r, 0, 9) + ' ' + whole(r, 100, 999) + ' ' + whole(r, 1000, 9999)
        : '+1 (555) 0' + whole(r, 10, 99) + '-' + whole(r, 1000, 9999)
    case 'url':
      return (
        'https://' +
        pick(words.company[0])
          .toLowerCase()
          .replace(/[^a-z]+/g, '') +
        '.com'
      )
    case 'status':
    case 'select': {
      const options = optionsOf(d, c)
      return options[whole(r, 0, options.length - 1)]
    }
    case 'tags': {
      const options = optionsOf(d, c)
      const a = whole(r, 0, options.length - 1)
      return r() < 0.5 ? [options[a]] : [...new Set([options[a], options[(a + 2) % options.length]])]
    }
    case 'boolean':
      return r() < 0.65
    case 'image':
      return String(whole(r, 0, 359))
    case 'file':
      return (
        [
          'invoice-' + (1040 + i),
          'contract',
          'photo-' + (200 + i),
          'report-q' + (1 + (i % 4)),
          'scan-' + (30 + i),
        ][i % 5] + ['.pdf', '.docx', '.jpg', '.xlsx', '.png'][i % 5]
      )
    case 'user':
      return person(offset + i * 3 + 5, offset + i * 7 + 2, c.ar).name
    case 'address':
      return pick(words.address[lang])
    case 'rating':
      return whole(r, 2, 5)
    case 'password':
      return 'secret'
  }
}
/** `count` records for the items, seeded by `seed` (a block id). */
export function sampleRows(seed: string, items: Datum[], count: number, c: Context): Row[] {
  const r = random(seed + (c.ar ? ':ar' : ''))
  const offset = whole(r, 0, 9)
  return Array.from({ length: count }, (_, i) => {
    // The shift every 20 rows keeps names distinct across 240 rows rather than repeating after 60.
    const who = person(offset + i, offset * 3 + i * 5 + Math.floor(i / first.length), c.ar)
    const cells: Cells = {}
    for (const d of items) cells[d.name] = value(d, r, i, c, who, offset)
    return { id: seed + '-' + i, cells }
  })
}
/** One record, as a details page shows it. Values of the record it was opened from win. */
export function sampleRecord(seed: string, items: Datum[], c: Context, from?: Cells): Cells {
  const own = sampleRows(seed, items, 1, c)[0].cells
  if (!from) return own
  const given = new Map(Object.entries(from).map(([k, v]) => [norm(k), v]))
  return Object.fromEntries(items.map((d) => [d.name, given.get(norm(d.name)) ?? own[d.name]]))
}
/** Distinct names for chart categories, map pins and kanban cards about `name`. */
export function labels(name: string, n: number, c: Context, seed: string) {
  const k = kindOf(name, c.about)
  const r = random(seed)
  const offset = whole(r, 0, 9)
  if (k === 'person')
    return Array.from({ length: n }, (_, i) => person(offset + i, offset + i * 5, c.ar).name)
  const list = k === 'code' || k === 'note' ? words.title[c.ar ? 1 : 0] : words[k][c.ar ? 1 : 0]
  return Array.from({ length: Math.min(n, list.length) }, (_, i) => list[(offset + i) % list.length])
}
/** A plausible size for a measure called `name`: small for problems, larger for totals. */
export function magnitude(name: string, type: Datum['type']) {
  const n = norm(name)
  const bad =
    /low|late|overdue|pending|fail|error|cancel|complaint|issue|alert|reject|refund|churn|no-show|bounce|abandon|متأخر|معلق|منخفض|ملغ|شكاو/.test(
      n,
    )
  if (type === 'currency')
    return {
      min: /average|avg|per|متوسط/.test(n) ? 40 : 8000,
      max: /average|avg|per|متوسط/.test(n) ? 400 : 240000,
      bad,
    }
  if (type === 'percent') return { min: bad ? 2 : 55, max: bad ? 18 : 97, bad }
  if (bad) return { min: 2, max: 24, bad }
  if (/today|daily|اليوم|يومي/.test(n)) return { min: 12, max: 90, bad }
  return { min: 120, max: 4800, bad }
}
/** The value type a measure without items suggests by its name. */
export function measureType(name: string): Datum['type'] {
  const n = norm(name)
  if (
    /revenue|sales|income|cost|amount|spend|price|value|profit|budget|payments?|balance|إيراد|مبيعات|تكلفة|مبلغ|أرباح|دخل/.test(
      n,
    )
  )
    return 'currency'
  if (/rate|ratio|percent|percentage|%|conversion|occupancy|share|margin|utili[sz]ation|نسبة|معدل/.test(n))
    return 'percent'
  return 'number'
}
/** The sign of a currency, for the prefix of an amount field. */
export function symbolOf(code: string, ar: boolean) {
  try {
    const parts = new Intl.NumberFormat(locale(ar), { style: 'currency', currency: code }).formatToParts(0)
    return parts.find((p) => p.type === 'currency')?.value ?? code
  } catch {
    return code
  }
}
/** "Today, 9:42 AM", "Yesterday, 4:10 PM" or a short date, for activity feeds. */
export function when(daysAgo: number, hhmm: string, ar: boolean, today: string, yesterday: string) {
  const at = time(hhmm, ar)
  const comma = ar ? '، ' : ', '
  if (daysAgo === 0) return today + comma + at
  if (daysAgo === 1) return yesterday + comma + at
  return date(fromToday(-daysAgo), ar, { year: undefined }) + ' · ' + at
}
