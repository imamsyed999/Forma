/** A link label: where its route starts and ends, and the size of the label. */
export type Label = { id: string; sx: number; sy: number; tx: number; ty: number; w: number; h: number }
type Box = { x: number; y: number; w: number; h: number }
// React Flow draws the down-across-down route only when the target starts this far below the source
// (twice the 28 px step offset plus the 5 px arrow gap). Other routes are left where React Flow puts them.
const REGULAR = 61
const GAP = 6,
  STEP = 6,
  REACH = 480
/** The approximate rendered size of a link label (see `.edgeLabel` in style.css). */
export function labelSize(text: string, badge: boolean) {
  return { w: Math.min(181, 50 + [...text].length * 6.7 + (badge ? 22 : 0)), h: 31 }
}
/**
 * Links between the same two rows share a horizontal run, so their labels can land on one another, and a
 * link that spans several rows has its midpoint among the cards of the rows between.
 * Returns, for each label that had to move, an offset that keeps it on its own route: first along the
 * shared run, then along the vertical legs into its target or out of its source. `cards` are centre boxes.
 */
export function spreadLabels(labels: Label[], cards: Box[] = []) {
  const placed: Box[] = [...cards]
  const moves = new Map<string, { dx: number; dy: number }>()
  const clear = (x: number, y: number, w: number, h: number) =>
    placed.every((p) => Math.abs(p.x - x) * 2 >= p.w + w + GAP * 2 || Math.abs(p.y - y) * 2 >= p.h + h + GAP)
  // The most constrained labels (shortest runs) choose first.
  const order = [...labels].sort(
    (a, b) => (a.sy + a.ty) / 2 - (b.sy + b.ty) / 2 || Math.abs(a.sx - a.tx) - Math.abs(b.sx - b.tx),
  )
  for (const l of order) {
    const x = (l.sx + l.tx) / 2,
      y = (l.sy + l.ty) / 2
    if (l.ty - l.sy <= REGULAR) {
      placed.push({ x, y, w: l.w, h: l.h })
      continue
    }
    const lo = Math.min(l.sx, l.tx),
      hi = Math.max(l.sx, l.tx)
    let spot: { x: number; y: number } | undefined
    for (let d = 0; d <= REACH && !spot; d += STEP) {
      const options = [
        { x: x + d, y },
        { x: x - d, y },
        // The vertical legs, while the label stays clear of both cards.
        { x: l.tx, y: y + d },
        { x: l.sx, y: y - d },
      ]
      spot = options.find(
        (o, i) =>
          (i < 2 ? o.x >= lo - 0.5 && o.x <= hi + 0.5 : d > 0 && o.y > l.sy + l.h && o.y < l.ty - l.h) &&
          clear(o.x, o.y, l.w, l.h),
      )
    }
    const at = spot ?? { x, y }
    placed.push({ ...at, w: l.w, h: l.h })
    if (at.x !== x || at.y !== y) moves.set(l.id, { dx: at.x - x, dy: at.y - y })
  }
  return moves
}
