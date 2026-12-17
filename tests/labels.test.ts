import { describe, expect, it } from 'vitest'
import { spreadLabels, labelSize, type Label } from '../src/labels'
const box = (a: { x: number; y: number; w: number; h: number }, b: typeof a) =>
  Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.y - b.y) * 2 < a.h + b.h
const at = (l: Label, m: Map<string, { dx: number; dy: number }>) => ({
  x: (l.sx + l.tx) / 2 + (m.get(l.id)?.dx ?? 0),
  y: (l.sy + l.ty) / 2 + (m.get(l.id)?.dy ?? 0),
  w: l.w,
  h: l.h,
})
describe('Link labels', () => {
  it('leaves separate labels where they are', () => {
    const l: Label[] = [
      { id: 'a', sx: 100, sy: 100, tx: 100, ty: 300, ...labelSize('Supplies', false) },
      { id: 'b', sx: 600, sy: 100, tx: 600, ty: 300, ...labelSize('Supplies', false) },
    ]
    expect(spreadLabels(l).size).toBe(0)
  })
  it('moves a label off a card that its long route passes', () => {
    // A link across two rows: its midpoint falls on a card of the middle row.
    const l: Label = { id: 'a', sx: 400, sy: 100, tx: 400, ty: 600, ...labelSize('Operates', false) }
    const card = { x: 400, y: 350, w: 248, h: 120 }
    const m = spreadLabels([l], [card])
    const s = at(l, m)
    expect(box(s, card)).toBe(false)
    expect(s.x).toBe(400)
  })
  it('separates labels on a shared run and keeps each on its own route', () => {
    // Two links from neighbouring cards cross to targets on the other side: their midpoints coincide.
    const l: Label[] = [
      { id: 'a', sx: 300, sy: 100, tx: 700, ty: 320, ...labelSize('Delivers', false) },
      { id: 'b', sx: 700, sy: 100, tx: 300, ty: 320, ...labelSize('Operates', true) },
      { id: 'c', sx: 500, sy: 100, tx: 500, ty: 320, ...labelSize('Manages', false) },
    ]
    const m = spreadLabels(l)
    const spots = l.map((x) => at(x, m))
    for (let i = 0; i < spots.length; i++)
      for (let j = i + 1; j < spots.length; j++) expect(box(spots[i], spots[j])).toBe(false)
    for (const [i, x] of l.entries()) {
      const s = spots[i]
      const onRun = s.y === (x.sy + x.ty) / 2 && s.x >= Math.min(x.sx, x.tx) && s.x <= Math.max(x.sx, x.tx)
      const onLeg = (s.x === x.tx || s.x === x.sx) && s.y > x.sy && s.y < x.ty
      expect(onRun || onLeg).toBe(true)
    }
  })
  it('leaves labels of links that point upwards where React Flow draws them', () => {
    const back: Label = { id: 'b', sx: 300, sy: 500, tx: 300, ty: 100, ...labelSize('Returns', false) }
    const down: Label = { id: 'd', sx: 300, sy: 100, tx: 300, ty: 500, ...labelSize('Sends', false) }
    const m = spreadLabels([back, down])
    expect(m.has('b')).toBe(false)
    const s = at(down, m)
    expect(box(s, at(back, m))).toBe(false)
  })
})
