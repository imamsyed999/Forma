import { expect, it } from 'vitest'
import { empty, graphSchema, merge, sample } from '../shared-code/model'
import { local } from '../shared-code/local'
import { asset } from '../shared-code/catalog'
import { suggest } from '../src/suggestions'
import { brief } from '../src/exports'
const create = (text: string) =>
  merge(empty(), local(empty(), text), { id: 'source', time: 1, text, mode: 'speech' })
it('recognizes bilingual employee groups and requested headcounts live', () => {
  for (const text of ['12 employees', '١٢ موظفين']) {
    const g = create(text)
    expect(g.nodes).toHaveLength(1)
    expect(asset(g.nodes[0].name)).toBe('Users')
    expect(g.nodes[0].fields[0].value).toBe('12')
    expect(suggest(g)?.id).toBe(g.nodes[0].id)
    expect(g.questions).toEqual([])
    expect(local(empty(), text, true).nodes).toHaveLength(1)
  }
})
it('maps common sector assets and connections', () => {
  for (const [name, icon] of [
    ['المستشفى', 'Hospital'],
    ['clinic', 'Hospital'],
    ['المدرسة', 'School'],
    ['الطبيب', 'Stethoscope'],
    ['airport', 'Plane'],
    ['سائق', 'Truck'],
    ['bank', 'Landmark'],
  ])
    expect(asset(name)).toBe(icon)
  expect(create('Doctor → Laboratory').edges).toHaveLength(1)
  expect(create('المريض يطلب موعد من الطبيب').edges[0].name).toBe('يطلب')
})
it('keeps sketches and field constraints through corrections and exports', () => {
  const graph = sample()
  graph.sketches = [
    [
      [2, 4],
      [3, 9],
    ],
  ]
  graph.edges[1].fields[0].required = true
  const text = 'الفرع الثاني يستلم ٥ كجم حلويات'
  const next = graphSchema.parse(merge(graph, local(graph, text), { id: 's', text, time: 2, mode: 'typed' }))
  expect(next.sketches).toEqual(graph.sketches)
  expect(next.edges[1].fields[0]).toMatchObject({ value: '5 kg', required: true })
  expect(brief({ id: 'project', name: 'Bonze Cafe', rev: 1, graph: next })).toContain('5 kg · Required')
})
