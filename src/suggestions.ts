import type { Graph } from '../shared-code/model'
import { asset } from '../shared-code/catalog'
export function suggest(g: Graph) {
  const recent = g.log.at(-1)
  if (!recent) return
  const touched = g.edges.filter((e) => e.sources.includes(recent.id))
  const related = new Set(touched.flatMap((e) => [e.from, e.to]))
  const candidates = g.nodes.filter((n) => !n.locked && (n.sources.includes(recent.id) || related.has(n.id)))
  const context = [...g.nodes, ...g.edges]
    .map((n) => [n.name, n.detail, ...n.fields.flatMap((f) => [f.name, f.value])].join(' '))
    .join(' ')
  for (const n of candidates) {
    const icon = asset(n.name)
    let question = ''
    if (
      touched.some((e) => e.to === n.id && /delivery|توصيل|توريد/i.test(e.name)) &&
      !/confirm receipt|استلام/i.test(context)
    )
      question = 'Who confirms receipt, and what happens if quantities differ?'
    else if (n.kind === 'payment' && !/fail|refund|فشل|استرداد/i.test(context))
      question = 'What happens if the payment fails or is refunded?'
    else if (
      n.kind === 'decision' &&
      g.edges.filter((e) => e.from === n.id).length < 2 &&
      !/reject|رفض/i.test(context)
    )
      question = 'What happens on rejection?'
    else if (icon === 'Users' && !/permission|assign|صلاحيات|تعيين/i.test(context))
      question = 'Who can assign work and manage permissions for this team?'
    else if (
      (icon === 'CalendarDays' || /appointment|موعد/i.test(recent.text)) &&
      !/cancel|إلغاء/i.test(context)
    )
      question = 'How are cancellations and scheduling conflicts handled?'
    else if (icon === 'HeartPulse' && !/permissions|privacy|صلاحيات|خصوصية/i.test(context))
      question = 'Which roles can view or change these records?'
    else if (n.kind === 'automation' && !/retry|إعادة المحاولة/i.test(context))
      question = 'What triggers this action and how should failures be retried?'
    else if (n.kind === 'data' && !n.fields.length)
      question = 'Which fields are required and how are they validated?'
    if (question && !g.questions.some((q) => q.text.endsWith(question)))
      return { id: n.id, question, source: recent.id }
  }
}
