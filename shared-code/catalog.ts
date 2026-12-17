import type { Kind } from './model'
export const catalog: [Kind, string, RegExp][] = [
  [
    'person',
    'Users',
    /(?<!\p{L})(?:employees|workers|staff|teams?|crews?|groups?|(?:و?ال|و|لل)?(?:موظفون|موظفين|موظفات|فريق|فرق|طاقم|عمال|مجموعة))(?!\p{L})/iu,
  ],
  [
    'person',
    'UserRound',
    /(?<!\p{L})(?:employee|worker|user|(?:و?ال|و|لل)?(?:موظف|موظفة|مستخدم|عامل))(?!\p{L})/iu,
  ],
  [
    'person',
    'UserCheck',
    /(?<!\p{L})(?:managers?|admins?|supervisors?|(?:و?ال|و|لل)?(?:مدير|مشرف|مسؤول))(?!\p{L})/iu,
  ],
  [
    'person',
    'Stethoscope',
    /(?<!\p{L})(?:doctors?|physicians?|dentists?|(?:و?ال|و|لل)?(?:طبيب|أطباء|دكتور|طبيبة))(?!\p{L})/iu,
  ],
  [
    'person',
    'HeartPulse',
    /(?<!\p{L})(?:patients?|nurses?|(?:و?ال|و|لل)?(?:مريض|مرضى|ممرض|ممرضة))(?!\p{L})/iu,
  ],
  [
    'person',
    'GraduationCap',
    /(?<!\p{L})(?:students?|teachers?|professors?|(?:و?ال|و|لل)?(?:طالب|طلاب|معلم|مدرس|أستاذ))(?!\p{L})/iu,
  ],
  [
    'person',
    'Contact',
    /(?<!\p{L})(?:customers?|clients?|guests?|(?:و?ال|و|لل)?(?:عميل|عملاء|زبون|زبائن|ضيف))(?!\p{L})/iu,
  ],
  [
    'person',
    'HardHat',
    /(?<!\p{L})(?:engineers?|contractors?|technicians?|(?:و?ال|و|لل)?(?:مهندس|فني|مقاول))(?!\p{L})/iu,
  ],
  ['person', 'Truck', /(?<!\p{L})(?:drivers?|couriers?|(?:و?ال|و|لل)?(?:سائق|مندوب))(?!\p{L})/iu],
  [
    'person',
    'Handshake',
    /(?<!\p{L})(?:vendors?|suppliers?|partners?|(?:و?ال|و|لل)?(?:مورد|موردين|شريك))(?!\p{L})/iu,
  ],
  [
    'branch',
    'Hospital',
    /(?<!\p{L})(?:hospitals?|clinics?|healthcare|(?:و?ال|و|لل)?(?:مستشفى|مستشفيات|عيادة|عيادات))(?!\p{L})/iu,
  ],
  ['branch', 'Pill', /(?<!\p{L})(?:pharmacies|pharmacy|(?:و?ال|و|لل)?(?:صيدلية|صيدليات))(?!\p{L})/iu],
  [
    'branch',
    'School',
    /(?<!\p{L})(?:schools?|universities|university|colleges?|(?:و?ال|و|لل)?(?:مدرسة|مدارس|جامعة|كلية))(?!\p{L})/iu,
  ],
  ['branch', 'Hotel', /(?<!\p{L})(?:hotels?|resorts?|(?:و?ال|و|لل)?(?:فندق|فنادق|منتجع))(?!\p{L})/iu],
  ['branch', 'Utensils', /(?<!\p{L})(?:restaurants?|(?:و?ال|و|لل)?(?:مطعم|مطاعم))(?!\p{L})/iu],
  ['branch', 'Plane', /(?<!\p{L})(?:airports?|airlines?|(?:و?ال|و|لل)?(?:مطار|طيران))(?!\p{L})/iu],
  [
    'branch',
    'Building2',
    /(?<!\p{L})(?:offices?|companies|company|departments?|(?:و?ال|و|لل)?(?:مكتب|شركة|قسم|إدارة))(?!\p{L})/iu,
  ],
  [
    'branch',
    'House',
    /(?<!\p{L})(?:homes?|properties|property|apartments?|(?:و?ال|و|لل)?(?:منزل|شقة|عقار))(?!\p{L})/iu,
  ],
  ['branch', 'Dumbbell', /(?<!\p{L})(?:gyms?|fitness|(?:و?ال|و|لل)?(?:نادي|رياضة))(?!\p{L})/iu],
  ['branch', 'Tractor', /(?<!\p{L})(?:farms?|agriculture|(?:و?ال|و|لل)?(?:مزرعة|زراعة))(?!\p{L})/iu],
  [
    'branch',
    'Landmark',
    /(?<!\p{L})(?:banks?|government|municipality|(?:و?ال|و|لل)?(?:بنك|مصرف|حكومة|بلدية))(?!\p{L})/iu,
  ],
  [
    'warehouse',
    'Factory',
    /(?<!\p{L})(?:factories|factory|manufacturing|(?:و?ال|و|لل)?(?:مصنع|تصنيع))(?!\p{L})/iu,
  ],
  [
    'warehouse',
    'Warehouse',
    /(?<!\p{L})(?:warehouses?|depots?|(?:و?ال|و|لل)?(?:مستودعات|مستودع|مخزن))(?!\p{L})/iu,
  ],
  ['product', 'Car', /(?<!\p{L})(?:cars?|vehicles?|(?:و?ال|و|لل)?(?:سيارة|مركبة))(?!\p{L})/iu],
  ['product', 'Pill', /(?<!\p{L})(?:medications?|drugs?|medicines?|(?:و?ال|و|لل)?(?:دواء|أدوية))(?!\p{L})/iu],
  ['product', 'BookOpen', /(?<!\p{L})(?:books?|courses?|(?:و?ال|و|لل)?(?:كتاب|دورة|مقرر))(?!\p{L})/iu],
  [
    'product',
    'Package',
    /(?<!\p{L})(?:products?|items?|packages?|(?:و?ال|و|لل)?(?:منتج|منتجات|طرد))(?!\p{L})/iu,
  ],
  ['product', 'Ticket', /(?<!\p{L})(?:tickets?|(?:و?ال|و|لل)?(?:تذكرة|تذاكر))(?!\p{L})/iu],
  [
    'process',
    'CalendarDays',
    /(?<!\p{L})(?:bookings?|reservations?|schedules?|(?:و?ال|و|لل)?(?:حجز|حجوزات|جدول))(?!\p{L})/iu,
  ],
  [
    'process',
    'Truck',
    /(?<!\p{L})(?:deliveries|delivery|shipments?|transport|(?:و?ال|و|لل)?(?:توصيل|شحن|شحنة|نقل))(?!\p{L})/iu,
  ],
  ['process', 'Scale', /(?<!\p{L})(?:courts?|lawsuits?|legal|(?:و?ال|و|لل)?(?:محكمة|قضية))(?!\p{L})/iu],
  [
    'process',
    'ClipboardCheck',
    /(?<!\p{L})(?:inspections?|reviews?|audits?|(?:و?ال|و|لل)?(?:تدقيق|مراجعة|فحص))(?!\p{L})/iu,
  ],
  ['process', 'Megaphone', /(?<!\p{L})(?:marketing|campaigns?|(?:و?ال|و|لل)?(?:تسويق|حملة))(?!\p{L})/iu],
  [
    'process',
    'BriefcaseBusiness',
    /(?<!\p{L})(?:recruitment|hiring|payroll|(?:و?ال|و|لل)?(?:توظيف|رواتب))(?!\p{L})/iu,
  ],
  ['system', 'Smartphone', /(?<!\p{L})(?:mobile apps?|phones?|(?:و?ال|و|لل)?(?:جوال|هاتف))(?!\p{L})/iu],
  [
    'system',
    'Monitor',
    /(?<!\p{L})(?:apps?|platforms?|dashboards?|portals?|(?:و?ال|و|لل)?(?:تطبيق|منصة|بوابة))(?!\p{L})/iu,
  ],
  ['system', 'Globe', /(?<!\p{L})(?:websites?|sites?|(?:و?ال|و|لل)?(?:موقع))(?!\p{L})/iu],
  ['system', 'Server', /(?<!\p{L})(?:servers?|apis?|(?:و?ال|و|لل)?(?:خادم|خوادم))(?!\p{L})/iu],
  ['system', 'Cloud', /(?<!\p{L})(?:clouds?|(?:و?ال|و|لل)?(?:سحابة))(?!\p{L})/iu],
  ['system', 'Bot', /(?<!\p{L})(?:bots?|chatbots?|ai|(?:و?ال|و|لل)?(?:روبوت|ذكاء اصطناعي))(?!\p{L})/iu],
  [
    'system',
    'ShieldCheck',
    /(?<!\p{L})(?:security|authentication|login|(?:و?ال|و|لل)?(?:أمن|تسجيل الدخول))(?!\p{L})/iu,
  ],
  ['system', 'Wifi', /(?<!\p{L})(?:networks?|wifi|(?:و?ال|و|لل)?(?:شبكة))(?!\p{L})/iu],
  ['system', 'ScanLine', /(?<!\p{L})(?:scanners?|barcodes?|(?:و?ال|و|لل)?(?:ماسح|باركود))(?!\p{L})/iu],
  ['system', 'Cpu', /(?<!\p{L})(?:devices?|sensors?|machines?|(?:و?ال|و|لل)?(?:جهاز|أجهزة|حساس))(?!\p{L})/iu],
  [
    'data',
    'ReceiptText',
    /(?<!\p{L})(?:invoices?|receipts?|(?:و?ال|و|لل)?(?:فاتورة|فواتير|إيصال))(?!\p{L})/iu,
  ],
  ['data', 'ShoppingCart', /(?<!\p{L})(?:orders?|carts?|(?:و?ال|و|لل)?(?:طلب|طلبات|سلة))(?!\p{L})/iu],
  [
    'data',
    'FileText',
    /(?<!\p{L})(?:records?|documents?|files?|contracts?|forms?|(?:و?ال|و|لل)?(?:سجل|سجلات|ملف|عقد|نموذج))(?!\p{L})/iu,
  ],
  [
    'data',
    'ChartColumn',
    /(?<!\p{L})(?:reports?|analytics|(?:و?ال|و|لل)?(?:تقرير|تقارير|تحليلات))(?!\p{L})/iu,
  ],
  ['data', 'Database', /(?<!\p{L})(?:databases?|(?:و?ال|و|لل)?(?:قاعدة بيانات|بيانات))(?!\p{L})/iu],
  ['data', 'Boxes', /(?<!\p{L})(?:inventory|stock|(?:و?ال|و|لل)?(?:مخزون))(?!\p{L})/iu],
  [
    'payment',
    'Wallet',
    /(?<!\p{L})(?:salaries|salary|refunds?|wallets?|(?:و?ال|و|لل)?(?:راتب|استرداد|محفظة))(?!\p{L})/iu,
  ],
  ['payment', 'CreditCard', /(?<!\p{L})(?:payments?|checkout|(?:و?ال|و|لل)?(?:دفع|مدفوعات))(?!\p{L})/iu],
  [
    'automation',
    'Bell',
    /(?<!\p{L})(?:alerts?|notifications?|(?:و?ال|و|لل)?(?:تنبيه|إشعار|إشعارات))(?!\p{L})/iu,
  ],
  ['automation', 'Mail', /(?<!\p{L})(?:emails?|(?:و?ال|و|لل)?(?:بريد))(?!\p{L})/iu],
  [
    'automation',
    'MessageCircle',
    /(?<!\p{L})(?:messages?|sms|chats?|(?:و?ال|و|لل)?(?:رسالة|رسائل|محادثة))(?!\p{L})/iu,
  ],
  ['decision', 'BadgeCheck', /(?<!\p{L})(?:approvals?|approve|(?:و?ال|و|لل)?(?:موافقة|اعتماد))(?!\p{L})/iu],
]
export function asset(name: string) {
  return catalog.find(([, , pattern]) => pattern.test(name))?.[1]
}
