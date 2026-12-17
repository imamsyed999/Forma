import { catalog } from './catalog'
import { type Graph, type Patch, type Kind, norm } from './model'
import { guessType } from './app'
const groups: [Kind, RegExp][] = [
  ['branch', /\b(?:branches|branch|coffee shops?|stores?|caf[eé]s?|shops?)\b|فرع|فروع/iu],
  ['kitchen', /\b(?:central )?kitchens?\b|مطبخ/iu],
  ['warehouse', /\b(?:warehouse|depot|factory|distribution cent(?:er|re))s?\b|مستودع/iu],
  [
    'person',
    /\b(?:branch manager|manager|customers?|users?|drivers?|employees?|staff|patients?|doctors?|admin|suppliers?|vendors?|students?|teachers?)\b|مدير/iu,
  ],
  ['decision', /\b(?:confirm receipt|approval|approve|approval step|verify|reject)\b|موافقة/iu],
  ['data', /\b(?:inventory|database|records?|stock|orders?|invoices?)\b|مخزون/iu],
  ['system', /\b(?:POS|ERP|CRM|website|application|app|platform|dashboard|portal)\b/iu],
  ['payment', /\b(?:payment|refund|bank|checkout)s?\b/iu],
  ['automation', /\b(?:notifications?|alerts?|emails?|SMS)\b/iu],
]
const concepts: [Kind, RegExp][] = [
  ...groups.slice(1),
  ...catalog.map(([kind, , pattern]): [Kind, RegExp] => [kind, pattern]),
]
const words: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  twenty: 20,
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
}
const cap = (s: string) => s.replace(/^./u, (c) => c.toUpperCase())
export function local(g: Graph, source: string, partial = false): Patch {
  const ar = /[\u0600-\u06ff]/.test(source)
  const text = source
    .trim()
    .replace(/[\u064b-\u065f]/g, '')
    .replace(/ثلاث(?:ة)? (?=فروع)/g, '3 ')
    .replace(/[٠-٩]/g, (n) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(n)))
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|twenty)\b/gi, (w) => String(words[norm(w)]))
  const p: Patch = { nodes: [], edges: [], questions: [] }
  const pair = text.split(/\s+(?:->|→|connects to|يتصل ب)\s+/i)
  if (pair.length === 2 && pair.every((x) => x.trim())) {
    const [from, to] = pair.map((x) => cap(x.trim().slice(0, 100)))
    for (const name of [from, to])
      if (!g.nodes.some((n) => norm(n.name) === norm(name)))
        p.nodes.push({ name, kind: concepts.find(([, r]) => r.test(name))?.[0] ?? 'process' })
    p.edges.push({ from, to, name: ar ? 'يرتبط بـ' : 'Connects' })
    return p
  }
  // Without a model, "we need a patients page" or "the orders page shows…" adds a page of the type its name
  // suggests. Only a request for a page counts: "on the POS screen" or "the doctor pages the nurse" are operations.
  const word = "[\\p{L}\\d'&/-]+"
  const pageName = `((?:${word}\\s+){0,2}?${word})`
  let screen =
    text.match(
      new RegExp(
        `\\b(?:add|need|needs|want|wants|create|build|make|design|include)\\b(?:\\s+\\S+){0,3}?\\s+(?:a|an|the|our|one)\\s+(?:new\\s+)?${pageName}\\s+(?:page|screen)s?\\b`,
        'iu',
      ),
    ) ??
    text.match(
      new RegExp(
        `^\\s*(?:the|a|an|our)\\s+${pageName}\\s+(?:page|screen)\\s+(?:shows?|lists?|displays?|has|contains?|should|must|will)\\b`,
        'iu',
      ),
    ) ??
    text.match(
      /(?:أريد|نريد|نحتاج|يحتاج|تحتاج|أضف|أضيفوا|أنشئ|إضافة|إنشاء)\s+(?:\S+\s+){0,2}?(?:صفحة|شاشة)\s+(?:ل|لـ)?([\p{L}\d]+(?:\s+[\p{L}\d]+)?)/u,
    )
  // A name made of small words ("on the") is not a page.
  if (
    screen &&
    /^(?:on|in|at|to|from|of|for|with|by|and|or|is|are|this|that|it)$/i.test(screen[1].trim().split(/\s+/)[0])
  )
    screen = null
  if (screen?.[1]?.trim() && !partial) {
    const name = cap(screen[1].trim())
    p.app = {
      roles: [],
      crud: [],
      remove: [],
      pages: [
        { name, type: guessType(name + ' page'), roles: [], dropRoles: [], order: [], drop: [], blocks: [] },
      ],
    }
    return p
  }
  const named = g.nodes.filter((n) => norm(text).includes(norm(n.name)))
  const branches = g.nodes.filter((n) => n.kind === 'branch')
  const add = (name: string, kind: Kind) => {
    const old = g.nodes.find((n) => norm(n.name) === norm(name))
    if (!old && !p.nodes.some((x) => x.name === name)) p.nodes.push({ name, kind })
    return old?.name ?? name
  }
  const refs: { name: string; pos: number; kind: Kind }[] = named.map((n) => ({
    name: n.name,
    kind: n.kind,
    pos: norm(text).indexOf(norm(n.name)),
  }))
  const ordinal = text.match(
    /\b(first|second|third|fourth|fifth)\s+(?:coffee shop|branch)|branch\s*#?\s*(\d+)|الفرع الثاني/i,
  )
  const which = ordinal ? words[norm(ordinal[1] ?? '')] || Number(ordinal[2] ?? 2) : 0
  const creating = /\b(add|new|create|another|open)\b/i.test(text)
  const bmatch = text.match(groups[0][1])
  let targets = named.filter((n) => n.kind === 'branch').map((n) => n.name)
  if (which && branches[which - 1]) targets = [branches[which - 1].name]
  if (bmatch && !targets.length) {
    const count = Math.min(
      24,
      +(text.match(/(\d+)\s*(?:new )?(?:branches|branch|coffee shops?|stores?|shops?|فروع)/i)?.[1] || 1),
    )
    const labels =
      text
        .match(/(?:called|named|branches are|branches:|locations:)\s+([^.!?]+)/i)?.[1]
        .split(/,|\band\b/i)
        .map((s) => s.trim())
        .filter(Boolean) ?? []
    if (branches.length && !creating && !labels.length) targets = branches.map((x) => x.name)
    else
      for (let i = 0; i < Math.max(count, labels.length); i++)
        targets.push(
          add((labels[i] ?? (ar ? 'فرع ' : 'Branch ') + (branches.length + i + 1)).slice(0, 120), 'branch'),
        )
  }
  if (bmatch)
    for (const name of targets)
      if (!refs.some((r) => r.name === name)) refs.push({ name, pos: bmatch.index!, kind: 'branch' })
  for (const [kind, re] of concepts) {
    for (const m of text.matchAll(new RegExp(re.source, 'giu'))) {
      if (
        refs.some(
          (r) =>
            (r.pos === m.index && !(r.kind === 'branch' && /branch manager/i.test(m[0]))) ||
            (r.pos < m.index &&
              text.slice(r.pos, r.pos + r.name.length).toLowerCase() === norm(r.name) &&
              r.pos + r.name.length >= m.index + m[0].length),
        )
      )
        continue
      const found = g.nodes.filter((n) => n.kind === kind)
      const prev =
        found.find((n) => norm(n.name).includes(norm(m[0].replace(/s$/, '')))) ??
        (['kitchen', 'warehouse'].includes(kind) && found.length === 1 && !creating ? found[0] : undefined)
      const label = cap(m[0].replace(/^وال/, 'ال'))
        .replace(/central kitchen/i, 'Central Kitchen')
        .replace(/branch manager/i, 'Branch Manager')
      const name = prev?.name ?? add(label, kind)
      if (!refs.some((r) => r.name === name)) refs.push({ name, pos: m.index, kind })
      const count = text.slice(0, m.index).match(/(\d+)\s*$/)?.[1]
      if (count && kind === 'person') {
        const item: Patch['nodes'][number] = p.nodes.find((n) => n.name === name) ?? { name, kind }
        item.fields = [{ name: ar ? 'العدد' : 'Count', value: count }]
        if (!p.nodes.includes(item)) p.nodes.push(item)
      }
    }
  }
  const nums = [
    ...text.matchAll(
      /(\d+(?:\.\d+)?)\s*(kilograms?|kilos?|kgs?|grams?|lit(?:er|re)s?|ml|l|g|units?|pcs|boxes|pieces|كيلو(?:غرام)?|كجم|لتر)(?!\p{L})/giu,
    ),
  ]
  const fields = nums.map((m, i) => {
    const unit = m[2]
      .toLowerCase()
      .replace(/^(?:k.*|كيلو.*|كجم)$/, 'kg')
      .replace(/^(?:l.*|لتر)$/, 'L')
      .replace(/grams?$/, 'g')
    const phrase = text
      .slice(m.index + m[0].length, nums[i + 1]?.index)
      .replace(/^\s*(?:of\s+|من\s+)?/i, '')
      .split(/\b(?:and|to|from|every|each|daily|per|at|for|but|instead)\b|[,!.?]/i)[0]
      .trim()
    const prev = text
      .slice(nums[i - 1] ? nums[i - 1].index + nums[i - 1][0].length : 0, m.index)
      .match(/(milk|sweets?|flour|coffee|sugar|water|bread|cakes?|حليب|حلويات)\s*(?:to|is|:)?\s*$/i)
    let name = cap((phrase || prev?.[1] || (ar ? 'الكمية' : 'Quantity')).slice(0, 80))
    const english = (
      { حلويات: 'Sweets', الحلويات: 'Sweets', حليب: 'Milk', الحليب: 'Milk' } as Record<string, string>
    )[name]
    if (english && g.edges.some((e) => e.fields.some((f) => f.name === english))) name = english
    return { name, value: m[1] + ' ' + unit }
  })
  if (refs.length === 1) {
    for (const [, name, value] of text.matchAll(/([\p{L}_]+)\s*[:=]\s*([^,،;؛\n]+)/gu))
      fields.push({ name: name.slice(0, 160), value: value.trim().slice(0, 500) })
    const node = p.nodes.find((n) => n.name === refs[0].name)
    if (node && fields.length) node.fields = [...(node.fields ?? []), ...fields]
  }
  const origin = refs.find((r) => ['kitchen', 'warehouse'].includes(r.kind))?.name
  const dispatch =
    /send|deliver|suppl|ship|transfer|receiv|mov(?:e|ing)|distribut|goes|ترسل|يرسل|توريد/i.test(text)
  if (!targets.length && (dispatch || fields.length) && branches.length && (!refs.length || origin))
    targets = branches.map((b) => b.name)
  if (targets.length && (dispatch || fields.length || /sweets|milk/.test(text))) {
    if (targets.length > 1 && fields.length && /in total|total of|split|between|across/i.test(text)) {
      p.questions.push('How should the total be divided between branches?')
      return p
    }
    for (const to of targets) {
      const target = g.nodes.find((n) => n.name === to)
      const existing = g.edges.filter(
        (e) => e.to === target?.id && (!origin || e.from === g.nodes.find((n) => n.name === origin)?.id),
      )
      const old = existing.length === 1 ? existing[0] : undefined
      const from = origin || g.nodes.find((n) => n.id === old?.from)?.name
      if (from && from !== to) {
        const reverse = /from (?:the )?branches?.*to (?:the )?(?:central )?(?:kitchen|warehouse)/i.test(text)
        p.edges.push({
          from: reverse ? to : from,
          to: reverse ? from : to,
          name: old?.name ?? (ar ? 'توصيل' : 'Delivery'),
          fields,
          detail: /every morning|daily/i.test(text) ? text.slice(0, 500) : undefined,
        })
      } else if (fields.length && target) p.nodes.push({ name: to, kind: 'branch', fields })
    }
  }
  if (!p.edges.length && refs.length > 1) {
    refs.sort((a, b) => a.pos - b.pos)
    if (/from\s/i.test(text) && /to\s/i.test(text) && refs[0].pos > text.search(/\bto\b/i)) refs.reverse()
    for (let i = 1; i < refs.length; i++) {
      const a = refs[i - 1],
        b = refs[i]
      if (a.kind === 'branch' && b.kind === 'branch' && targets.includes(a.name) && targets.includes(b.name))
        continue
      if (a.kind === 'branch' && b.kind === 'person' && /branch manager/i.test(b.name)) {
        for (const from of targets) p.edges.push({ from, to: b.name, name: 'Receives' })
        continue
      }
      const name =
        a.kind === 'decision'
          ? 'Updates'
          : b.kind === 'decision'
            ? 'Approves'
            : dispatch
              ? 'Delivery'
              : /notif/i.test(text)
                ? 'Notifies'
                : 'Connects'
      const between = text.slice(a.pos + a.name.length, b.pos).trim()
      if (/^(?:and|or|و|,|،)?$/i.test(between) && !dispatch && a.kind === 'person' && b.kind === 'person')
        continue
      const action = between.match(
        /\b(requests?|books?|registers?|creates?|submits?|assigns?|pays?|sends?|manages?|reviews?|updates?)\b|يحجز|يرسل|يطلب|يدفع|يسجل|يدير|يراجع|يحدث/i,
      )?.[0]
      p.edges.push({
        from: a.name,
        to: b.name,
        name: action ? cap(action) : name,
        detail: text.slice(0, 500),
        fields,
      })
    }
  }
  if (!p.nodes.length && !p.edges.length && !p.questions.length && !partial) {
    if (refs.length === 1 && fields.length) p.nodes.push({ ...refs[0], fields })
    else if (!refs.length) {
      const pair = text.split(/\s+(?:->|→|connects to|sends to)\s+/i)
      if (pair.length === 2 && pair.every((x) => x.trim()))
        p.edges.push({
          from: add(cap(pair[0].slice(0, 100)), 'process'),
          to: add(cap(pair[1].slice(0, 100)), 'process'),
          name: 'Connects',
        })
      else
        p.nodes.push({
          name: cap(text.replace(/^(?:add|create) (?:a |an )?/i, '').slice(0, 70) || 'Note'),
          kind: 'note',
          detail: text.slice(0, 1800),
        })
    } else p.questions.push('Which change should be applied to ' + refs.map((n) => n.name).join(', ') + '?')
  }
  if (ar)
    for (const e of p.edges)
      e.name =
        (
          { Connects: 'يرتبط بـ', Updates: 'يحدّث', Approves: 'يعتمد', Notifies: 'يُشعر' } as Record<
            string,
            string
          >
        )[e.name] ?? e.name
  return p
}
