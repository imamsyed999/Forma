import {
  Users,
  UserRound,
  UserCheck,
  Stethoscope,
  HeartPulse,
  GraduationCap,
  Contact,
  HardHat,
  Truck,
  Handshake,
  Hospital,
  Pill,
  School,
  Hotel,
  Utensils,
  Plane,
  Building2,
  House,
  Dumbbell,
  Tractor,
  Landmark,
  Factory,
  Warehouse,
  Car,
  BookOpen,
  Package,
  Ticket,
  CalendarDays,
  Scale,
  ClipboardCheck,
  Megaphone,
  BriefcaseBusiness,
  Smartphone,
  Monitor,
  Globe,
  Server,
  Cloud,
  Bot,
  ShieldCheck,
  Wifi,
  ScanLine,
  Cpu,
  ReceiptText,
  ShoppingCart,
  FileText,
  ChartColumn,
  Database,
  Boxes,
  Wallet,
  CreditCard,
  Bell,
  Mail,
  MessageCircle,
  BadgeCheck,
  Phone,
  MapPin,
  Banknote,
  Percent,
  Clock3,
  Hash,
  CircleCheck,
  CircleX,
  Croissant,
  Milk,
  Tag,
  type LucideIcon,
} from 'lucide-react'
import { asset } from '../shared-code/catalog'
const art: Record<string, LucideIcon> = {
  Users,
  UserRound,
  UserCheck,
  Stethoscope,
  HeartPulse,
  GraduationCap,
  Contact,
  HardHat,
  Truck,
  Handshake,
  Hospital,
  Pill,
  School,
  Hotel,
  Utensils,
  Plane,
  Building2,
  House,
  Dumbbell,
  Tractor,
  Landmark,
  Factory,
  Warehouse,
  Car,
  BookOpen,
  Package,
  Ticket,
  CalendarDays,
  Scale,
  ClipboardCheck,
  Megaphone,
  BriefcaseBusiness,
  Smartphone,
  Monitor,
  Globe,
  Server,
  Cloud,
  Bot,
  ShieldCheck,
  Wifi,
  ScanLine,
  Cpu,
  ReceiptText,
  ShoppingCart,
  FileText,
  ChartColumn,
  Database,
  Boxes,
  Wallet,
  CreditCard,
  Bell,
  Mail,
  MessageCircle,
  BadgeCheck,
}
export function artwork(name: string) {
  return art[asset(name) ?? '']
}

export type Tone = 'orange' | 'blue' | 'violet' | 'green'
type Look = [LucideIcon, Tone]
type Datum = { name: string; value: string; type?: string }
// Arabic words are matched as substrings because \b only knows ASCII letters.
const no = /^(no|false|n|off|disabled|لا|خطأ)$/i
const sure = {
  email: /[^\s@]+@[^\s@]+\.[a-z]{2,}/i,
  web: /\bhttps?:\/\/|\bwww\.|^[\w-]+(\.[\w-]+)*\.(com|net|org|io|ae|sa|co|app|dev|ai|me|info|uk|us|eg|qa|kw|om|bh)(\/\S*)?$/i,
  phone:
    /(?<![\w+])\+\d[\d\s().-]{6,}\d|^\(?0\d{1,3}\)?[\s.-]?\d{3}[\s.-]?\d{3,4}$|^\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}$/,
  percent: /\d\s?%|٪|\bpercent\b|بالمئة|بالمائة/i,
  money:
    /[$€£¥₹﷼]|\b(aed|sar|usd|eur|gbp|inr|egp|qar|kwd|omr|bhd|jod|dhs?|dirhams?|riyals?|dollars?|euros?|rupees?|dinars?)\b|درهم|دراهم|ريال|دولار|يورو|جنيه|دينار/i,
  yes: /^(yes|no|true|false|y|n|on|off|enabled|disabled|نعم|لا|صح|خطأ)$/i,
}
const named: [RegExp, LucideIcon, Tone][] = [
  [/\be-?mails?\b|\binbox\b|بريد|إيميل|ايميل/i, Mail, 'violet'],
  [
    /\b(phones?|telephone|tel|mobile|cell|fax|whatsapp|hotline|landline|contact (number|no))\b|هاتف|جوال|موبايل|فاكس|واتساب|تلفون|تليفون/i,
    Phone,
    'violet',
  ],
  [
    /\b(websites?|web ?site|web ?page|urls?|links?|homepage|domain|instagram|facebook|linkedin|tiktok|social media)\b|رابط|موقع إلكتروني|الموقع الإلكتروني|موقع الويب/i,
    Globe,
    'violet',
  ],
  [
    /\b(address(es)?|locations?|street|city|area|district|zip|postal|post ?code|country|region|neighbou?rhood|emirate|coordinates|gps|venue|map)\b|عنوان|مكان|شارع|مدينة|منطقة|موقع|(?<!\p{L})(ال)?حي(?!\p{L})/iu,
    MapPin,
    'violet',
  ],
  [
    /\b(prices?|pricing|costs?|fees?|salar(y|ies)|wages?|budgets?|rates?|revenue|payments?|deposits?|(?<!in )charges?|tariffs?|fares?|tax|vat|discounts?|income|profits?|spend(ing)?|refunds?|commission|rent|subscription|bills?|billing|balances?|outstanding|owed|amount due|due amount|total due|total (cost|price|amount))\b|سعر|أسعار|اسعار|تكلفة|تكاليف|رسوم|راتب|رواتب|ميزانية|أجر|مبلغ|ثمن|دفع|إيجار|ضريبة|خصم|عمولة/i,
    Banknote,
    'green',
  ],
  [/\b(percent(age)?|pct|ratio|occupancy|utili[sz]ation)\b|نسبة/i, Percent, 'violet'],
  [/sweets?|bread|pastr|cake|حلويات/i, Croissant, 'orange'],
  [/milk|liter|water|حليب/i, Milk, 'blue'],
  // "Patients per day" is a count, not a date.
  [/\b(per|a|each) (hour|day|week|month|year|shift|visit)\b|في اليوم|يومياً|يوميا/i, Hash, 'violet'],
  [
    /\b(times?|timing|hours?|hrs?|schedules?|opening|closing|open|shifts?|duration|minutes?|mins?|eta|slots?|arrival|departure|frequency|cut-?off|turnaround|wait(ing)?)\b|موعد(?!\s*النهائي)|مواعيد|ساعة|ساعات|وقت|أوقات|مدة|دوام|زمن/i,
    Clock3,
    'blue',
  ],
  [
    /\b(dates?|days?|deadlines?|due|expiry|expires|expiration|birthday|dob|holidays?|weekdays?|weekends?|week|month|year|season|monday|tuesday|wednesday|thursday|friday|saturday|sunday|calendar)\b|يوم|أيام|ايام|تاريخ|النهائي|عطلة|إجازة|أسبوع|شهر|سنة|الاثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|السبت|الأحد/i,
    CalendarDays,
    'blue',
  ],
  [
    /\b(count|quantity|qty|capacity|head ?count|spaces?|seats?|beds?|rooms?|units?|numbers?|num|total|max(imum)?|min(imum)?|limit|size|id|code|sku|serial|ref|reference|volume|stock|amount)\b|عدد|كمية|سعة|رقم|إجمالي|مجموع/i,
    Hash,
    'violet',
  ],
  [
    /^((full|first|last|contact|customer|client|patient|guest) )?names?$|\b(full name|first name|last name|surname|owners?|managers?|contacts?|persons?|responsible|assignee|assigned to|supervisor|director|coordinator|approver|(approved|signed|requested|reported) by|in charge|point of contact)\b|^(ال)?اسم$|الاسم الكامل|مالك|مدير|مسؤول|جهة الاتصال|شخص/i,
    UserRound,
    'violet',
  ],
]
const clock =
  /\b\d{1,2}(:\d{2})?\s?([ap]\.?m\.?)(?![a-z])|\b\d{1,2}:\d{2}\b|\b(hours?|hrs?|minutes?|mins?|seconds?|hourly|daily|weekly|monthly|morning|evening|noon|midnight|overnight)\b|صباح|مساء|ساعة|ساعات|دقيقة|دقائق|يومي|أسبوعي|شهري/i
const calendar =
  /\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/.]\d{1,2}[/.]\d{2,4}\b|\b(january|february|march|april|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\b|\bmay(?=\s+\d)|\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekdays?|weekends?|days?|weeks?|months?|years?|today|tomorrow|yesterday)\b|\b(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\b(?=\s*[-–—,/&]|\s+(to|through|till|until|and)\b)|يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر|الاثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|السبت|الأحد|يوم|أيام|أسبوع|شهر|سنة/i
const amount = /^[~≈<>]?\s?[+-]?\d[\d,.\s]*[km]?\+?(\s+\p{L}+){0,3}$/iu
// Account, invoice or order numbers often start with 0 and look like phone numbers.
const identifier =
  /\b(ids?|codes?|sku|serial|iban|ref|reference|account|invoice|order|policy|licen[cs]e|passport|tracking|booking|ticket|membership|claim|case|batch|lot)\b|رقم (الحساب|الفاتورة|الطلب|الهوية|المرجع)/i
function look({ name, value, type }: Datum): Look {
  const v = value.trim(),
    short = v.length <= 40
  // Unmistakable value formats win over the name: "Contact: +971 4 123 4567" is a phone.
  if (sure.email.test(v)) return [Mail, 'violet']
  if (sure.web.test(v)) return [Globe, 'violet']
  if (sure.yes.test(v)) return [no.test(v) ? CircleX : CircleCheck, 'violet']
  if (sure.percent.test(v)) return [Percent, 'violet']
  if (sure.money.test(v)) return [Banknote, 'green']
  if (sure.phone.test(v) && !identifier.test(name)) return [Phone, 'violet']
  for (const [pattern, icon, tone] of named) if (pattern.test(name)) return [icon, tone]
  if (type === 'Date') return [CalendarDays, 'blue']
  if (type === 'Boolean') return [CircleCheck, 'violet']
  // Free text such as notes mentions hours or days without being a time or date.
  if (short && clock.test(v)) return [Clock3, 'blue']
  if (short && calendar.test(v)) return [CalendarDays, 'blue']
  const icon = artwork(name)
  if (icon) return [icon, 'violet']
  if (type === 'Number' || (short && amount.test(v))) return [Hash, 'violet']
  return [Tag, 'violet']
}
const looks = new Map<string, Look>()
/** Icon and colour for a data field, chosen from its name, value and type. */
export function fieldArt(field: Datum): Look {
  const key = field.name + '\u0000' + field.value + '\u0000' + (field.type ?? '')
  let found = looks.get(key)
  if (!found) {
    if (looks.size > 4000) looks.clear()
    looks.set(key, (found = look(field)))
  }
  return found
}
