import { useEffect, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { t } from '../lang'
/**
 * A text box that saves when it loses focus or on Enter, like the card inspector's. A required value that is
 * cleared goes back to what it was instead of being saved empty.
 */
export function Editable({
  value,
  update,
  area = false,
  max = 160,
  required = false,
  label,
  placeholder,
  autoFocus,
  disabled,
}: {
  value: string
  update: (v: string) => void
  area?: boolean
  max?: number
  required?: boolean
  label?: string
  placeholder?: string
  autoFocus?: boolean
  disabled?: boolean
}) {
  const [v, set] = useState(value)
  useEffect(() => set(value), [value])
  const props = {
    dir: 'auto',
    value: v,
    maxLength: max,
    placeholder,
    autoFocus,
    disabled,
    'aria-label': label,
    onChange: (e: { target: { value: string } }) => set(e.target.value),
    onFocus: (e: { target: HTMLInputElement | HTMLTextAreaElement }) => autoFocus && e.target.select(),
    onBlur: () => {
      if (v === value) return
      if (required && !v.trim()) set(value)
      else update(v.trim())
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !area) e.currentTarget.blur()
    },
  }
  return area ? <textarea rows={2} {...props} /> : <input {...props} />
}
/** A small icon button for rows of a list: move, remove, open. */
export function Tool({
  title,
  onClick,
  children,
  disabled,
  className = '',
}: {
  title: string
  onClick: () => void
  children: ReactNode
  disabled?: boolean
  className?: string
}) {
  return (
    <button
      type="button"
      className={'insMini ' + className}
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
    >
      {children}
    </button>
  )
}
/** A labelled on/off switch. */
export function Switch({
  label,
  hint,
  on,
  set,
  disabled,
}: {
  label: string
  hint?: string
  on: boolean
  set: (on: boolean) => void
  disabled?: boolean
}) {
  return (
    <label className="insSwitch">
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={on}
        disabled={disabled}
        onChange={(e) => set(e.target.checked)}
      />
    </label>
  )
}
/** Moves the item at `i` by `by` places. */
export function move<T>(list: T[], i: number, by: number) {
  const j = i + by
  if (j < 0 || j >= list.length) return list
  const next = list.slice()
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}
/** Move up, move down and remove, stacked beside an item of a list. */
export function Rail({
  i,
  count,
  shift,
  remove,
}: {
  i: number
  count: number
  shift: (by: number) => void
  remove: () => void
}) {
  return (
    <div className="insRail">
      <Tool title={t('Move up')} disabled={!i} onClick={() => shift(-1)}>
        <ArrowUp size={14} />
      </Tool>
      <Tool title={t('Move down')} disabled={i === count - 1} onClick={() => shift(1)}>
        <ArrowDown size={14} />
      </Tool>
      <Tool title={t('Remove')} className="insDanger" onClick={remove}>
        <X size={15} />
      </Tool>
    </div>
  )
}
