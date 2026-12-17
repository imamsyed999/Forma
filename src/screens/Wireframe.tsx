import { memo, useMemo } from 'react'
import { House, LockKeyhole, X } from 'lucide-react'
import { PAGE, pageLayout, type Page } from '../../shared-code/app'
import { t, useArabic } from '../lang'
import { blockIcons, blockNames, pageIcons, pageNames } from './icons'
import { BlockBody } from './wire-blocks'

/** Where a block spanning `span` of the 12 columns from `col` starts, and how wide it is. */
export function columns(w: number, col: number, span: number) {
  const unit = (w - PAGE.pad * 2 + PAGE.gap) / 12
  return { x: PAGE.pad + col * unit, w: span * unit - PAGE.gap }
}

/**
 * A page drawn as a labelled wireframe, every block in the box pageLayout() gives it. Compact pages are a
 * silhouette with a large name, legible when the canvas is zoomed far out.
 */
export const Wireframe = memo(function Wireframe({
  page,
  roles,
  homes,
  everyone,
  compact,
  focus,
  pick,
}: {
  page: Page
  /** Names of the roles that may open the page. */
  roles: string[]
  /** Names of the roles that land on this page after signing in. */
  homes: string[]
  /** The page is open to every role of an app that has roles. */
  everyone: boolean
  compact: boolean
  /** The selected block of this page, or ''. */
  focus: string
  pick: (id: string) => void
}) {
  useArabic()
  const { w, placed } = useMemo(() => pageLayout(page), [page])
  const I = pageIcons[page.type]
  const modal = page.type === 'modal'
  const name = t(page.name)
  const body = placed.map(({ block, span, col, y, h }) => {
    const c = columns(w, col, span)
    const B = blockIcons[block.type]
    return (
      <div
        key={block.id}
        className={'wb wb-' + block.type + (focus === block.id ? ' on' : '')}
        style={{ top: PAGE.pad + y, insetInlineStart: c.x, width: c.w, height: h }}
        title={compact ? t(blockNames[block.type]) + (block.title ? ' · ' + t(block.title) : '') : undefined}
        onClick={(e) => {
          e.stopPropagation()
          pick(block.id)
        }}
      >
        {compact ? (
          <B size={Math.min(30, h * 0.4)} strokeWidth={1.6} />
        ) : (
          <BlockBody b={block} span={span} w={c.w} page={page} />
        )}
      </div>
    )
  })
  const empty = !page.blocks.length && (
    <div className="wfEmpty">{t(page.stub ? 'Not specified yet' : 'Nothing on this page yet')}</div>
  )
  if (compact)
    return (
      <>
        <div className="wfBig">
          <I size={40} strokeWidth={1.8} />
          <b dir="auto">{name}</b>
        </div>
        <div className="wfBody">
          {body}
          {empty}
        </div>
      </>
    )
  const shown = roles.slice(0, 2)
  return (
    <>
      <div className="wfChrome">
        {modal ? (
          <span className="wfDialog">{t('Dialog')}</span>
        ) : (
          <span className="wfDots">
            <i />
            <i />
            <i />
          </span>
        )}
        <span className="wfAddress" dir="auto">
          {name}
        </span>
        {modal && <X size={12} className="wfClose" />}
      </div>
      <div className="wfHead">
        <span className="wfIcon">
          <I size={15} />
        </span>
        <span className="wfName">
          <b dir="auto" title={name + (page.detail ? '\n' + t(page.detail) : '')}>
            {name}
          </b>
          <small>
            {homes.length > 0 && (
              <span className="wfHome" title={t('Home page for') + ' ' + homes.map(t).join(', ')}>
                <House size={10} />
              </span>
            )}
            {t(pageNames[page.type])}
          </small>
        </span>
        <span className="wfRoles">
          {shown.map((r, i) => (
            <span key={i} className="wfRole" dir="auto" title={t(r)}>
              {t(r)}
            </span>
          ))}
          {roles.length > shown.length && (
            <span className="wfRole" title={roles.slice(shown.length).map(t).join(', ')}>
              +{roles.length - shown.length}
            </span>
          )}
          {everyone && <span className="wfRole all">{t('Everyone')}</span>}
        </span>
        {page.locked && (
          <span className="wfLock" title={t('Locked')}>
            <LockKeyhole size={13} />
          </span>
        )}
      </div>
      <div className="wfBody">
        {body}
        {empty}
      </div>
    </>
  )
})
