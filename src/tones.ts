import type { CSSProperties } from 'react'
import type { Kind } from '../shared-code/model'

/** One colour per kind of card: `tone` for marks and lines, `soft` for fills. */
export const tones: Record<Kind, { tone: string; soft: string }> = {
  branch: { tone: '#e2553f', soft: '#fff0ec' },
  kitchen: { tone: '#e57a10', soft: '#fff2e2' },
  warehouse: { tone: '#93673f', soft: '#f6eee5' },
  product: { tone: '#c99200', soft: '#fff7d9' },
  payment: { tone: '#17955a', soft: '#e3f6eb' },
  automation: { tone: '#0c968b', soft: '#dff5f2' },
  data: { tone: '#0a8ab0', soft: '#e1f4fa' },
  person: { tone: '#2f76dd', soft: '#e8f1fe' },
  system: { tone: '#4f46e5', soft: '#eceafd' },
  process: { tone: '#9b3fd9', soft: '#f6ebfd' },
  decision: { tone: '#cc3b8f', soft: '#fcebf4' },
  note: { tone: '#6f778c', soft: '#f1f2f6' },
}
/** CSS variables for an element drawn in the colour of a kind. */
export const toneStyle = (kind: Kind) =>
  ({ '--tone': tones[kind].tone, '--soft': tones[kind].soft }) as CSSProperties
/** `hex` mixed with white; `amount` 0 keeps the colour, 1 is white. */
export function lighten(hex: string, amount: number) {
  const v = parseInt(hex.slice(1), 16)
  const mix = (c: number) => Math.round(c + (255 - c) * amount)
  return (
    '#' +
    [mix(v >> 16), mix((v >> 8) & 255), mix(v & 255)].map((c) => c.toString(16).padStart(2, '0')).join('')
  )
}
