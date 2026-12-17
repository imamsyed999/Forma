import { PAGE, pageLayout, type Page, type Route } from '../../shared-code/app'

export type Box = { x: number; y: number; w: number; h: number }
type Point = [number, number]
/**
 * The path of a navigation arrow and where its label sits. `start` labels begin at the point instead of being
 * centred on it, beside a vertical run. `back` arrows return to a page further left.
 */
export type Path = { points: Point[]; label: Point; start: boolean; back: boolean }

/** Arrows enter a page at the middle of its header, where its name is. */
export const ENTRY = PAGE.chrome + PAGE.head / 2
/** Height on the page where an arrow leaves: the middle of the block holding its button. */
export function exit(page: Page, block: string) {
  const placed = pageLayout(page).placed.find((p) => p.block.id === block)
  if (!placed) return ENTRY
  return PAGE.chrome + PAGE.head + PAGE.pad + placed.y + Math.min(placed.h / 2, 60)
}

/** Where an arrow to a page further right turns towards it: mid-gap, or close to the page across long gaps. */
const turn = (x1: number, x2: number) => Math.round(x2 - Math.min(70, (x2 - x1) / 2))
/**
 * How an arrow runs from the right side of page `s`, `sy` below its top, to page `t`, entering `ty` below its top.
 * Pages to the right are entered from the left, along `via` when pages in between cover the direct run; a page
 * above or below is joined along the right side; a page further left is reached under both pages, `lane` or lower.
 */
export function route(
  s: Box,
  t: Box,
  sy: number,
  ty: number,
  lane = 0,
  via?: { x: number; y: number },
): Path {
  const x1 = s.x + s.w,
    y1 = s.y + sy,
    y2 = t.y + ty
  if (t.x >= x1 + 36) {
    const x2 = t.x,
      mx = turn(x1, x2)
    if (via) {
      const points: Point[] = [
        [x1, y1],
        [via.x, y1],
        [via.x, via.y],
        [mx, via.y],
        [mx, y2],
        [x2, y2],
      ]
      const label: Point = Math.abs(y2 - via.y) > 40 ? [mx, (via.y + y2) / 2] : [(via.x + mx) / 2, via.y]
      return { points, label, start: false, back: false }
    }
    const points: Point[] =
      Math.abs(y2 - y1) < 2
        ? [
            [x1, y2],
            [x2, y2],
          ]
        : [
            [x1, y1],
            [mx, y1],
            [mx, y2],
            [x2, y2],
          ]
    return { points, label: [mx, (y1 + y2) / 2], start: false, back: false }
  }
  if (t.x + t.w > s.x - 36) {
    const side = Math.max(x1, t.x + t.w) + 34
    return {
      points: [
        [x1, y1],
        [side, y1],
        [side, y2],
        [t.x + t.w, y2],
      ],
      label: [side + 8, (y1 + y2) / 2],
      start: true,
      back: false,
    }
  }
  const under = Math.max(lane, s.y + s.h + 40, t.y + t.h + 40),
    a = x1 + 30,
    b = t.x - 30
  return {
    points: [
      [x1, y1],
      [a, y1],
      [a, under],
      [b, under],
      [b, y2],
      [t.x, y2],
    ],
    label: [(a + b) / 2, under],
    start: false,
    back: true,
  }
}
/**
 * For an arrow to a page further right whose direct run would pass behind pages in between: where it turns off
 * and the height of a clear run between those pages. Undefined when the direct run is clear.
 */
export function detour(from: Box, to: Box, sy: number, ty: number, boxes: Box[]) {
  const x1 = from.x + from.w,
    y1 = from.y + sy,
    y2 = to.y + ty
  if (to.x < x1 + 36) return
  const mx = turn(x1, to.x)
  const between = boxes.filter((b) => b !== from && b !== to && b.x < mx && b.x + b.w > x1)
  const covered = (y: number) => between.some((b) => b.y - 16 < y && b.y + b.h + 16 > y)
  if (!covered(y1)) return
  const cost = (y: number) => Math.abs(y - y1) + Math.abs(y - y2)
  const y = between
    .flatMap((b) => [b.y - 40, b.y + b.h + 40])
    .filter((y) => !covered(y))
    .sort((a, b) => cost(a) - cost(b))[0]
  if (y === undefined) return
  // The turn sits in the gap after the source, clear of a wider page above or below it in the same column.
  let x = x1 + 30
  for (const b of boxes)
    if (b !== from && b.x < x && b.x + b.w > x && b.y < Math.max(y, y1) && b.y + b.h > Math.min(y, y1))
      x = Math.max(x, b.x + b.w + 30)
  return x < mx - 20 ? { x, y } : undefined
}
/** The lowest page between two pages, so a returning arrow runs under every page in its way. */
export function laneUnder(from: Box, to: Box, boxes: Box[]) {
  const left = to.x - 40,
    right = from.x + from.w + 40
  let y = Math.max(from.y + from.h, to.y + to.h) + 40
  for (let moved = true; moved;) {
    moved = false
    for (const b of boxes)
      if (b.x < right && b.x + b.w > left && b.y < y && b.y + b.h + 40 > y) {
        y = b.y + b.h + 40
        moved = true
      }
  }
  return y
}
/** The path through right-angled points, with rounded corners. */
export function rounded(points: Point[], radius = 14) {
  const sign = (v: number) => (Math.abs(v) < 0.5 ? 0 : Math.sign(v))
  let d = 'M' + points[0][0] + ',' + points[0][1]
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i - 1],
      [x, y] = points[i],
      [nx, ny] = points[i + 1]
    const r = Math.min(radius, Math.hypot(x - px, y - py) / 2, Math.hypot(nx - x, ny - y) / 2)
    d +=
      ' L' +
      (x - sign(x - px) * r) +
      ',' +
      (y - sign(y - py) * r) +
      ' Q' +
      x +
      ',' +
      y +
      ' ' +
      (x + sign(nx - x) * r) +
      ',' +
      (y + sign(ny - y) * r)
  }
  const [lx, ly] = points[points.length - 1]
  return d + ' L' + lx + ',' + ly
}
/** An arrowhead with its tip on the last point, pointing along the last run. */
export function head(points: Point[], size = 7) {
  const [tx, ty] = points[points.length - 1],
    [px, py] = points[points.length - 2]
  const dx = Math.sign(tx - px),
    dy = Math.sign(ty - py)
  const bx = tx - dx * size,
    by = ty - dy * size
  const w = size * 0.62
  return (
    'M' +
    tx +
    ',' +
    ty +
    ' L' +
    (bx - dy * w) +
    ',' +
    (by + dx * w) +
    ' L' +
    (bx + dy * w) +
    ',' +
    (by - dx * w) +
    'Z'
  )
}
/** The points with the last run shortened, so a line ends at the base of its arrowhead. */
export function trim(points: Point[], by: number): Point[] {
  const out = points.map((p) => [...p] as Point)
  const n = out.length,
    [tx, ty] = out[n - 1],
    [px, py] = out[n - 2]
  out[n - 1] = [tx - Math.sign(tx - px) * by, ty - Math.sign(ty - py) * by]
  return out
}
/** Label text of a route: the names of the buttons and rows that follow it. */
export const labelOf = (r: Route | undefined) => [...new Set((r?.actions ?? []).map((a) => a.action.name))]
