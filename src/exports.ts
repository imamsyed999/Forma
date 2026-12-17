import { bounds } from './viewport'
import { appBounds, emptyApp } from '../shared-code/app'
import { appBrief } from './screens/spec'
import { t } from './lang'
import { type Project, type Item } from '../shared-code/model'
/** Free text on one line: a line break in a detail must not start a heading or a list item of the brief. */
const line = (s: string) => s.replace(/\s*\n\s*/g, ' ')
export function brief(p: Project) {
  const g = p.graph
  const sources = (ids: string[]) =>
    ids
      .map((id) => g.log.findIndex((s) => s.id === id) + 1)
      .filter(Boolean)
      .map((n) => '[S' + n + ']')
      .join(' ')
  const name = (id: string) =>
    t(
      g.nodes.find((n) => n.id === id)?.name ??
        g.app?.pages.find((x) => x.id === id || x.blocks.some((b) => b.id === id))?.name ??
        g.app?.roles.find((r) => r.id === id)?.name ??
        '',
    )
  const rows = (list: string[]) => (list.length ? list.join('\n') : t('None recorded.'))
  const fields = (item: Pick<Item, 'fields'>) =>
    item.fields
      .map(
        (f) =>
          '\n  - ' +
          [
            t(f.name),
            line(t(f.value || 'Unspecified')),
            f.type && t(f.type),
            f.required !== undefined && t(f.required ? 'Required' : 'Optional'),
            f.rule && line(f.rule),
          ]
            .filter(Boolean)
            .join(' · '),
      )
      .join('')
  const statement = (s: (typeof g.log)[number]) => line(s.mode === 'example' ? t(s.text) : s.text)
  return [
    '# ' + t(p.name),
    '## ' + t('Overview'),
    g.nodes.length +
      ' ' +
      t('entities') +
      ' · ' +
      g.edges.length +
      ' ' +
      t('flows') +
      ' · ' +
      g.questions.filter((q) => !q.answer).length +
      ' ' +
      t('open questions'),
    g.log[0] ? statement(g.log[0]) : '',
    '## ' + t('Entities and data'),
    rows(
      g.nodes.map(
        (n) =>
          '- ' +
          t(n.name) +
          ' (' +
          t(n.kind[0].toUpperCase() + n.kind.slice(1)) +
          ') [' +
          n.id +
          '] ' +
          (n.group ? ' · ' + n.group + ' · ' : '') +
          line(t(n.detail)) +
          ' ' +
          sources(n.sources) +
          fields(n) +
          g.edges
            .filter((e) => e.from === n.id || e.to === n.id)
            .map(
              (e) =>
                '\n  - ' +
                (e.from === n.id ? t('Outgoing') : t('Incoming')) +
                ' · ' +
                t(e.name) +
                ' · ' +
                name(e.from === n.id ? e.to : e.from) +
                ' [' +
                e.id +
                ']',
            )
            .join(''),
      ),
    ),
    '## ' + t('Workflows and transfers'),
    rows(
      g.edges.map(
        (e) =>
          '- ' +
          name(e.from) +
          ' → ' +
          name(e.to) +
          ' · ' +
          t(e.name) +
          ' [' +
          e.id +
          '] ' +
          ' ' +
          line(t(e.detail)) +
          ' ' +
          sources(e.sources) +
          fields(e),
      ),
    ),
    '## ' + t('Rules and dependencies'),
    rows(
      g.nodes
        .filter((n) => n.kind === 'decision' || n.kind === 'automation')
        .map((n) => '- ' + t(n.name) + ' ' + line(t(n.detail)) + ' ' + sources(n.sources)),
    ),
    // The application's screens, when any have been described.
    ...(g.app?.pages.length || g.app?.roles.length ? [appBrief(p)] : []),
    '## ' + t('Open questions and answers'),
    rows(
      g.questions.map(
        (q) =>
          '- ' +
          (q.subject ? name(q.subject) + ' · ' : '') +
          t(q.text) +
          ' ' +
          sources([q.source]) +
          (q.answer ? '\n  - ' + line(q.answer) : ''),
      ),
    ),
    '## ' + t('Source statements'),
    rows(g.log.map((s, i) => '[S' + (i + 1) + '] “' + statement(s) + '” (' + t(s.mode) + ')')),
  ].join('\n\n')
}
function download(url: string, name: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
}
export async function exportProject(p: Project, format: string, view: 'ops' | 'app' = 'ops') {
  if (format === 'pdf') {
    window.print()
    return
  }
  if (format === 'md' || format === 'json') {
    const url = URL.createObjectURL(
      new Blob([format === 'md' ? brief(p) : JSON.stringify(p, null, 2)], { type: 'text/plain' }),
    )
    download(url, p.name + '.' + format)
    setTimeout(() => URL.revokeObjectURL(url), 5000)
    return
  }
  const { toSvg, toPng } = await import('html-to-image')
  const { left, top, right, bottom } = view === 'app' ? appBounds(p.graph.app ?? emptyApp()) : bounds(p.graph)
  // Navigation arrows and their labels reach past the pages on the screens canvas.
  const pad = view === 'app' ? 170 : 70
  const minX = left - pad,
    minY = top - 70,
    w = right - minX + pad,
    h = bottom - minY + (view === 'app' ? 110 : 70)
  if (!isFinite(w) || w <= 140) throw Error(view === 'app' ? 'Add a page first.' : 'Add a card first.')
  const url = await (format === 'png' ? toPng : toSvg)(
    document.querySelector('.react-flow__viewport') as HTMLElement,
    {
      backgroundColor: '#f8f9fc',
      width: w,
      height: h,
      pixelRatio: Math.min(2, 8000 / Math.max(w, h)),
      style: { width: w + 'px', height: h + 'px', transform: 'translate(' + -minX + 'px,' + -minY + 'px)' },
      filter: (el) => !el.classList?.contains('more'),
    },
  )
  download(url, p.name + '.' + format)
}
