import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { sample } from '../../shared-code/model'
import { appBrief, pageSpec } from './spec'
import { Markdown } from './Markdown'

describe('application design brief', () => {
  const graph = sample(8)
  const text = appBrief({ id: 'p', name: 'Bonze Cafe', rev: 1, graph })
  it('has every section', () => {
    for (const h of ['## Application design', '### Roles', '### Access', '### Pages', '### Navigation'])
      expect(text).toContain(h)
    expect(text).toContain('2 roles · 5 pages · 8 links between pages')
  })
  it('describes roles with their sources, home page and access', () => {
    expect(text).toContain('- **Branch Manager**: Confirms deliveries and watches stock [S6]')
    expect(text).toContain('  - Home page: Dashboard')
    expect(text).toContain('| Dashboard | ✓ |  |')
  })
  it('sets out tables, forms, buttons and navigation', () => {
    expect(text).toContain('#### Dashboard (Dashboard)')
    expect(text).toContain('| Status | Status | Options: On the way, Delivered, Confirmed |  |  |  |')
    expect(text).toContain('| Name | Text | ✓ |  |')
    expect(text).toContain('  - New product (Toolbar) → Product form')
    expect(text).toContain('| Dashboard | Open delivery (Row click) | Delivery Details |')
  })
  it('escapes pipes in cells and marks placeholder pages', () => {
    const app = structuredClone(graph.app!)
    app.pages[0].name = 'Sales | Reports'
    app.pages.push({ ...app.pages[1], id: 'p_later', name: 'Later', blocks: [], stub: true })
    expect(appBrief({ id: 'p', name: 'Bonze Cafe', rev: 1, graph: { ...graph, app } })).toContain(
      '| Sales \\| Reports | ✓ |  |',
    )
    expect(pageSpec(app, 'p_later')).toContain('Not specified yet.')
  })
})

describe('brief renderer', () => {
  it('renders headings, nested lists, bold text and tables', () => {
    const html = renderToStaticMarkup(
      <Markdown
        text={
          '# Title\n\n## Part\n\n- **Role**: does\n  - nested\n\n| a | b |\n| --- | --- |\n| 1 \\| 2 | ✓ |'
        }
      />,
    )
    expect(html).toContain('<h1><span dir="auto">Title</span></h1>')
    expect(html).toContain('<li><span dir="auto"><strong>Role</strong>: does</span><ul><li>')
    expect(html).toContain('<th><span dir="auto">a</span></th>')
    expect(html).toContain('<td><span dir="auto">1 | 2</span></td>')
    expect(html).toContain('<td class="tick">')
  })
})
