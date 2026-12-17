import { useRef, useState } from 'react'
import { useReactFlow, ViewportPortal } from '@xyflow/react'
import type { Graph } from '../shared-code/model'
type Line = NonNullable<Graph['sketches']>[number]
export function Sketch({
  lines = [],
  active,
  commit,
}: {
  lines?: Line[]
  active: boolean
  commit: (line: Line) => void
}) {
  const rf = useReactFlow()
  const points = useRef<Line>([])
  const [drawing, draw] = useState<Line>([])
  function append(e: React.PointerEvent) {
    const { x, y } = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY })
    const last = points.current.at(-1)
    if (points.current.length >= 2000 || (last && Math.hypot(x - last[0], y - last[1]) < 1.5)) return
    points.current.push([Math.round(x), Math.round(y)])
    draw([...points.current])
  }
  function reset() {
    points.current = []
    draw([])
  }
  return (
    <>
      <ViewportPortal>
        <svg
          width="1"
          height="1"
          style={{ overflow: 'visible', position: 'absolute', pointerEvents: 'none' }}
          fill="none"
          stroke="#6643de"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {[...lines, drawing].map(
            (line, i) => line.length > 1 && <polyline key={i} points={line.join(' ')} />,
          )}
        </svg>
      </ViewportPortal>
      {active && (
        <div
          className="ink nodrag nopan nowheel"
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return
            e.currentTarget.setPointerCapture(e.pointerId)
            reset()
            append(e)
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) append(e)
          }}
          onPointerCancel={reset}
          onPointerUp={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
            append(e)
            if (points.current.length > 1) commit(points.current)
            reset()
          }}
        />
      )}
    </>
  )
}
