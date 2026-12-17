import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Construction,
  LockKeyhole,
  Menu,
  MonitorPlay,
  UserRound,
  X,
} from 'lucide-react'
import { access, has, spanOf, type Action, type App, type Block, type Page } from '../../shared-code/app'
import { t, useArabic } from '../lang'
import { pageIcons } from './icons'
import { BlockView, TabBar } from './preview-blocks'
import { Avatar, Buttons, EnvContext, looks, type Env } from './preview-parts'
import { norm, somebody, split, type Cells } from './sample'
import './preview.css'

/**
 * One page visited: the record it was opened with, whether the button that opened it edits that record (so a form
 * is filled in), and a key that gives each visit fresh state.
 */
type Stop = { id: string; record?: Cells; edit?: boolean; key: number }
const editing = /edit|update|change|modify|rename|تعديل|تحديث|تغيير/
/** "Asks Are you sure?" or a bare question: the button asks before it acts. */
const question = (detail = '') => {
  const d = detail.trim()
  if (/^(asks? for confirmation|asks? to confirm|confirms? first)\b/i.test(d)) return 'Are you sure?'
  // "Asks for a comment" wants input rather than a yes or no, so it stays a note.
  const asked = d.match(/^(?:asks?|confirms? with)\s*:?\s*(?!for\b)(.+)$/i)?.[1]
  return asked ?? (/[?؟]$/.test(d) ? d : undefined)
}
/** "Shows Patient saved": the message the button shows. */
const message = (detail = '') => detail.match(/^(?:shows?|displays?|says|message)\s*:?\s*(.+)$/i)?.[1]
type Run = (a: Action, record: Cells | undefined, from: Page) => void

const draft = (p: Page) => p.sources.includes('partial')
/** Options of every status and select in the app, so a "Status" stated once colours the same everywhere. */
function lexicon(app: App) {
  const out = new Map<string, string>()
  for (const p of app.pages)
    for (const b of p.blocks)
      for (const d of b.items)
        if (['status', 'select', 'tags'].includes(d.type) && split(d.value).length && !out.has(norm(d.name)))
          out.set(norm(d.name), d.value!)
  return out
}
/** Blocks packed into rows as on the canvas; a row of automatic KPI cards shares the full width, as dashboards do. */
function arrange(blocks: Block[], single: boolean) {
  const out: { block: Block; span: number }[] = []
  let row: { block: Block; span: number }[] = [],
    used = 0
  const flush = () => {
    if (
      row.length > 1 &&
      used < 12 &&
      12 % row.length === 0 &&
      row.every((x) => x.block.type === 'kpi' && !x.block.size)
    )
      for (const x of row) x.span = 12 / row.length
    out.push(...row)
    row = []
    used = 0
  }
  for (const block of blocks) {
    const span = single || block.type === 'tabs' ? 12 : spanOf(block)
    if (used + span > 12) flush()
    row.push({ block, span })
    used += span
  }
  flush()
  return out
}
const loose = (s: string) => norm(s).replace(/s$/, '')
/** A block with "Visible to" shows only to the roles it names. */
function visible(b: Block, role?: string) {
  const v = has(b, 'visible to')?.value.trim()
  if (!v || !role) return true
  return [v, ...split(v)].some((n) => loose(n) === loose(role))
}
const setting = (b: Block, name: string) => has(b, name)?.value.trim() || undefined
const unique = (list: (string | undefined)[]) => {
  const seen = new Set<string>()
  return list.filter((s): s is string => !!s && !seen.has(norm(s)) && !!seen.add(norm(s)))
}

export function Preview({
  app,
  name,
  page,
  role,
  onClose,
}: {
  app: App
  name: string
  page?: string
  role?: string
  onClose: () => void
}) {
  const ar = useArabic()
  const root = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const byId = useMemo(() => new Map(app.pages.map((p) => [p.id, p])), [app])
  const options = useMemo(() => lexicon(app), [app])
  const [roleId, setRoleId] = useState(() => (role && app.roles.some((r) => r.id === role) ? role : ''))
  const roleOf = app.roles.find((r) => r.id === roleId)
  const menu = roleId ? access(app, roleId).menu : app.pages.filter((p) => p.menu)
  /** Where a role lands: its home page, else its first menu page, else any page it may open. */
  const home = (id: string) => {
    const pages = id ? access(app, id).pages : app.pages
    const r = app.roles.find((x) => x.id === id)
    const menuPages = pages.filter((p) => p.menu && p.type !== 'modal')
    return (
      (r?.home ? pages.find((p) => p.id === r.home) : undefined) ??
      menuPages[0] ??
      pages.find((p) => p.type !== 'modal') ??
      pages[0]
    )
  }
  const counter = useRef(0)
  const stop = (id: string, record?: Cells, edit = false): Stop => ({
    id,
    record,
    edit,
    key: ++counter.current,
  })
  const opening = page ? byId.get(page) : undefined
  const [trail, setTrail] = useState<Stop[]>(() => {
    if (opening && opening.type !== 'modal') return [stop(opening.id)]
    const h = home(roleId)
    return h ? [stop(h.id)] : []
  })
  const [dialog, setDialog] = useState<Stop | null>(() =>
    opening?.type === 'modal' && home(roleId)?.id !== opening.id ? stop(opening.id) : null,
  )
  const [drawer, setDrawer] = useState(false)
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null)
  const [ask, setAsk] = useState<{ text: string; then: () => void } | null>(null)
  // Pages removed while the preview is open drop out of the trail; with none left the role's home shows.
  const live = trail.filter((s) => byId.has(s.id))
  const fallback = home(roleId)
  const current = live[live.length - 1] ?? (fallback ? { id: fallback.id, key: 0 } : undefined)
  const shown = current ? byId.get(current.id) : undefined
  const dialogPage = dialog ? byId.get(dialog.id) : undefined

  const note = (text: string) => setToast({ text, key: ++counter.current })
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 2600)
    return () => clearTimeout(id)
  }, [toast])
  const go = (id: string, record?: Cells, root = false, edit = false) => {
    const p = byId.get(id)
    if (!p) return
    setDrawer(false)
    // A dialog opens over the page; on its own (the only page there is) it shows as a page.
    if (p.type === 'modal' && shown && shown.id !== id) {
      setDialog(stop(id, record, edit))
      return
    }
    setDialog(null)
    if (root) setTrail([stop(id, record, edit)])
    else {
      const i = live.findIndex((s) => s.id === id)
      // Returning to a page already in the trail goes back to it rather than piling up a loop.
      const again = i >= 0 ? live[i] : undefined
      const next = stop(id, record ?? again?.record, record ? edit : !!again?.edit)
      setTrail(again ? [...live.slice(0, i), next] : [...live, next])
    }
    scroller.current?.scrollTo({ top: 0 })
  }
  const run: Run = (a, record, from) => {
    const target = a.to ? byId.get(a.to) : undefined
    const said = message(a.detail)
    const text = said ? t(said) : t(a.name) + (a.detail ? ' · ' + t(a.detail) : '')
    const act = () => {
      if (target) {
        if (a.detail) note(text)
        go(target.id, record, false, editing.test(norm(a.name)))
        return
      }
      // Signing in leads to the role's home; any other button acknowledges the click.
      if (from.type === 'auth' && fallback) {
        go(fallback.id, undefined, true)
        return
      }
      if (from.type === 'modal' && dialog) setDialog(null)
      note(text)
    }
    const asking = question(a.detail)
    if (asking) setAsk({ text: t(asking), then: act })
    else act()
  }
  const back = () => {
    if (dialog) setDialog(null)
    else if (live.length > 1) setTrail(live.slice(0, -1))
  }
  const switchRole = (id: string) => {
    setRoleId(id)
    setDialog(null)
    setDrawer(false)
    const h = home(id)
    setTrail(h ? [stop(h.id)] : [])
  }

  // Esc closes an open dialog or drawer first, then the preview. Keys never reach the editor behind the overlay,
  // where Delete would remove the selected page and letters switch tools.
  const state = useRef({ ask, dialog, drawer, onClose })
  state.current = { ask, dialog, drawer, onClose }
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    root.current?.focus()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        e.preventDefault()
        if (state.current.ask) setAsk(null)
        else if (state.current.dialog) setDialog(null)
        else if (state.current.drawer) setDrawer(false)
        else state.current.onClose()
        return
      }
      if (!root.current?.contains(e.target as Node)) e.stopPropagation()
    }
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('keydown', key, true)
      before?.focus?.()
    }
  }, [])

  const bare = !!shown && ['auth', 'landing'].includes(shown.type)
  const user = somebody('user' + (roleId || 'everyone'), ar)
  const initial = (name.trim()[0] ?? 'A').toUpperCase()
  const view = (p: Page, s: Stop, modal = false) => (
    <PageView
      key={s.key}
      app={app}
      page={p}
      stop={s}
      modal={modal}
      run={run}
      note={note}
      options={options}
      roleName={roleOf?.name}
      denied={!!roleId && !!p.roles.length && !p.roles.includes(roleId)}
      brand={name}
      go={go}
    />
  )
  return (
    <div
      className={'proto' + (bare ? ' bare' : '') + (drawer ? ' drawer' : '')}
      ref={root}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={t('Preview the app')}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {!bare && (
        <aside className="pvSide" aria-label={t('Menu')}>
          <div className="pvBrand">
            <span className="pvLogo">{initial}</span>
            <b>{name}</b>
          </div>
          <nav className="pvNav">
            {menu.map((p) => {
              const Icon = pageIcons[p.type]
              return (
                <button
                  type="button"
                  key={p.id}
                  className={(p.id === shown?.id ? 'on' : '') + (draft(p) ? ' pvDraft' : '')}
                  aria-current={p.id === shown?.id ? 'page' : undefined}
                  onClick={() => go(p.id, undefined, true)}
                >
                  <Icon size={18} />
                  <span>{t(p.name)}</span>
                </button>
              )
            })}
            {!menu.length && <p className="pvMuted">{t('No pages in the menu yet')}</p>}
          </nav>
          <div className="pvUser">
            <Avatar name={user.name} size={34} />
            <div>
              <b>{user.name}</b>
              <span>{roleOf ? t(roleOf.name) : t('Everyone')}</span>
            </div>
          </div>
        </aside>
      )}
      {drawer && <div className="pvScrim" onClick={() => setDrawer(false)} />}
      <div className="pvMain">
        <div className="pvTop">
          <span className="pvMode" title={t('Preview the app')}>
            <MonitorPlay size={16} />
          </span>
          {!bare && (
            <button
              type="button"
              className="pvIconBtn pvGhost pvBurger"
              aria-label={t('Menu')}
              aria-expanded={drawer}
              onClick={() => setDrawer(!drawer)}
            >
              <Menu size={18} />
            </button>
          )}
          <button
            type="button"
            className="pvBtn pvGhost pvBack"
            disabled={!dialog && live.length < 2}
            onClick={back}
          >
            <ArrowLeft size={16} className="pvFlip" />
            <span>{t('Back')}</span>
          </button>
          <nav className="pvCrumbs" aria-label={t('Breadcrumbs')}>
            {live.map((s, i) => {
              const p = byId.get(s.id)!
              const last = i === live.length - 1
              return (
                <span key={s.key} className={last ? 'last' : ''}>
                  {i > 0 && <ChevronRight size={14} className="pvFlip" />}
                  {last ? (
                    <b aria-current="page">{t(p.name)}</b>
                  ) : (
                    <button type="button" onClick={() => go(s.id)}>
                      {t(p.name)}
                    </button>
                  )}
                </span>
              )
            })}
          </nav>
          <span className="pvGrow" />
          {app.roles.length > 0 && (
            <label className="pvRole">
              <UserRound size={15} />
              <span>{t('View as')}</span>
              <select value={roleId} onChange={(e) => switchRole(e.target.value)} aria-label={t('View as')}>
                <option value="">{t('Everyone')}</option>
                {app.roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {t(r.name)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button type="button" className="pvBtn pvClose" title={t('Close (Esc)')} onClick={onClose}>
            <X size={16} />
            <span>{t('Close')}</span>
          </button>
        </div>
        <div className="pvScroll" ref={scroller}>
          {shown && current ? (
            view(shown, current)
          ) : (
            <Empty
              icon={<MonitorPlay size={26} />}
              title={t('No pages yet')}
              text={t('Describe a page to preview it here.')}
            />
          )}
        </div>
      </div>
      {dialogPage && dialog && (
        <div className="pvBackdrop" onClick={() => setDialog(null)}>
          <div
            className={'pvDialog' + (draft(dialogPage) ? ' pvDraft' : '')}
            role="dialog"
            aria-modal="true"
            aria-label={t(dialogPage.name)}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pvDialogHead">
              <h2>{t(dialogPage.name)}</h2>
              <button
                type="button"
                className="pvIconBtn pvGhost"
                aria-label={t('Close')}
                onClick={() => setDialog(null)}
              >
                <X size={18} />
              </button>
            </div>
            {view(dialogPage, dialog, true)}
          </div>
        </div>
      )}
      {ask && (
        <div className="pvBackdrop top" onClick={() => setAsk(null)}>
          <div
            className="pvAsk"
            role="alertdialog"
            aria-modal="true"
            aria-label={ask.text}
            onClick={(e) => e.stopPropagation()}
          >
            <p>{ask.text}</p>
            <div className="pvFormFoot">
              <button type="button" className="pvBtn pvSecondary" onClick={() => setAsk(null)}>
                {t('Cancel')}
              </button>
              <button
                type="button"
                className="pvBtn pvPrimary"
                autoFocus
                onClick={() => {
                  setAsk(null)
                  ask.then()
                }}
              >
                {t('Confirm')}
              </button>
            </div>
          </div>
        </div>
      )}
      {toast && (
        <div className="pvToast" role="status" key={toast.key}>
          <Check size={15} />
          {toast.text}
        </div>
      )}
    </div>
  )
}

function Empty({
  icon,
  title,
  text,
  children,
}: {
  icon: ReactNode
  title: string
  text?: string
  children?: ReactNode
}) {
  return (
    <div className="pvEmpty">
      <span className="pvEmptyIcon">{icon}</span>
      <h2>{title}</h2>
      {text && <p>{text}</p>}
      {children}
    </div>
  )
}
/** The default sign-in form of an auth page nobody described yet. */
const signIn = (id: string): Block => ({
  id: id + '-sign-in',
  type: 'form',
  title: '',
  items: [
    { name: 'Email', type: 'email', flags: ['required'] },
    { name: 'Password', type: 'password', flags: ['required'] },
  ],
  settings: [],
  actions: [{ name: 'Sign in', place: 'footer' }],
})

function PageView({
  app,
  page,
  stop,
  modal,
  run,
  note,
  options,
  roleName,
  denied,
  brand,
  go,
}: {
  app: App
  page: Page
  stop: Stop
  modal: boolean
  run: Run
  note: (s: string) => void
  options: Map<string, string>
  roleName?: string
  denied: boolean
  brand: string
  go: (id: string, record?: Cells, root?: boolean) => void
}) {
  const ar = useArabic()
  const [filters, setFilters] = useState<Record<string, string>>({})
  const [tab, setTab] = useState('')
  const [step, setStep] = useState(0)
  const env: Env = {
    ar,
    sample: { ar, about: page.name, options },
    run: (a, record) => run(a, record, page),
    note,
    record: stop.record,
    edit: !!stop.edit,
    filters,
    setFilter: (key, value) => setFilters((f) => ({ ...f, [key]: value })),
    target: (id) => app.pages.find((p) => p.id === id),
  }
  const Icon = pageIcons[page.type]
  const blocks = page.blocks.filter((b) => visible(b, roleName))
  // Tabs: the names of a tabs block and of every block's "Tab" setting; blocks of other tabs are hidden.
  const tabsBlock = blocks.find((b) => b.type === 'tabs')
  const tabNames = unique([
    ...(tabsBlock?.items.map((d) => d.name) ?? []),
    ...blocks.map((b) => setting(b, 'tab')),
  ])
  const activeTab = tabNames.find((n) => norm(n) === norm(tab)) ?? tabNames[0] ?? ''
  const onTab = (b: Block) => !setting(b, 'tab') || norm(setting(b, 'tab')!) === norm(activeTab)
  const tabbed = blocks.some((b) => setting(b, 'tab'))
  // Wizard steps: the "Step" settings in order, else one step per block.
  const stepNames = unique(blocks.map((b) => setting(b, 'step')))
  const wizard = page.type === 'wizard' && blocks.length > 0
  const steps = stepNames.length ? stepNames : blocks.map((b, i) => b.title || t('Step') + ' ' + (i + 1))
  const at = Math.min(step, steps.length - 1)
  const inStep = (b: Block) =>
    stepNames.length
      ? !setting(b, 'step') || norm(setting(b, 'step')!) === norm(steps[at])
      : blocks.indexOf(b) === at
  const content = blocks.filter((b) => onTab(b) && (!wizard || inStep(b)))
  const finish = wizard ? blocks.flatMap((b) => b.actions.filter((a) => a.place === 'footer')) : []
  const grid = (list: Block[], single = modal) => (
    <div className="pvGrid">
      {!tabsBlock && tabNames.length > 1 && (
        <div className="pvCell s12">
          <TabBar names={tabNames} active={activeTab} pick={setTab} />
        </div>
      )}
      {arrange(list, single).map(({ block, span }) => (
        <div key={block.id} className={'pvCell s' + span}>
          {block.type === 'tabs' ? (
            <TabBar names={tabNames} active={activeTab} pick={setTab} />
          ) : (
            <BlockView b={block} span={span} list={page.type === 'list'} footer={!wizard} />
          )}
        </div>
      ))}
      {tabbed && !content.some((b) => setting(b, 'tab')) && (
        <div className="pvCell s12">
          <p className="pvEmptyNote">{t('Nothing on this tab yet')}</p>
        </div>
      )}
    </div>
  )
  let body: ReactNode
  if (page.stub)
    body = (
      <Empty
        icon={<Construction size={26} />}
        title={t('This page has not been described yet')}
        text={t('Describe what this page shows to design it.')}
      />
    )
  else if (!blocks.length && page.type !== 'auth')
    body = (
      <Empty
        icon={<Icon size={26} />}
        title={t('Nothing on this page yet')}
        text={page.detail ? t(page.detail) : t('Add blocks to this page to see them here.')}
      />
    )
  else if (wizard)
    body = (
      <>
        <ol className="pvSteps">
          {steps.map((s, i) => (
            <li key={s} className={i < at ? 'done' : i === at ? 'on' : ''}>
              <button type="button" onClick={() => setStep(i)}>
                <i>{i < at ? <Check size={14} /> : i + 1}</i>
                <span>{t(s)}</span>
              </button>
            </li>
          ))}
        </ol>
        {grid(content, true)}
        <div className="pvWizardNav">
          <button type="button" className="pvBtn pvSecondary" disabled={!at} onClick={() => setStep(at - 1)}>
            {t('Back')}
          </button>
          <span className="pvMuted">
            {t('Step')} {at + 1} / {steps.length}
          </span>
          {at < steps.length - 1 ? (
            <button type="button" className="pvBtn pvPrimary" onClick={() => setStep(at + 1)}>
              {t('Next')}
            </button>
          ) : finish.length ? (
            <span className="pvRowGap">
              <Buttons
                actions={[...finish].sort(
                  (x, y) =>
                    Number(looks(finish)(x) === 'pvPrimary') - Number(looks(finish)(y) === 'pvPrimary'),
                )}
              />
            </span>
          ) : (
            <button type="button" className="pvBtn pvPrimary" onClick={() => note(t('Finish'))}>
              {t('Finish')}
            </button>
          )}
        </div>
      </>
    )
  else if (page.type === 'auth')
    body = (
      <div className="pvAuthBody">
        {grid(blocks.some((b) => b.type === 'form') ? content : [signIn(page.id), ...content], true)}
      </div>
    )
  else body = grid(content)

  const draftClass = draft(page) ? ' pvDraft' : ''
  const head = !modal && page.type !== 'auth' && (
    <div className="pvHead">
      <h1>{t(page.name)}</h1>
      {page.detail && <p>{t(page.detail)}</p>}
    </div>
  )
  const banner = denied && (
    <div className="pvBanner">
      <LockKeyhole size={16} />
      <span>
        {t('This page is not available to')} <b>{t(roleName ?? '')}</b>
      </span>
    </div>
  )
  let out: ReactNode
  if (modal)
    out = (
      <div className={'pvDialogBody' + draftClass}>
        {page.detail && <p className="pvLead">{t(page.detail)}</p>}
        {banner}
        {body}
      </div>
    )
  else if (page.type === 'auth')
    out = (
      <div className={'pvAuth' + draftClass}>
        <div className="pvAuthCard">
          <div className="pvBrand center">
            <span className="pvLogo">{(brand.trim()[0] ?? 'A').toUpperCase()}</span>
            <b>{brand}</b>
          </div>
          <h1>{t(page.name)}</h1>
          {page.detail && <p className="pvLead">{t(page.detail)}</p>}
          {banner}
          {body}
        </div>
      </div>
    )
  else if (page.type === 'landing') {
    const auth = app.pages.find((p) => p.type === 'auth')
    out = (
      <div className={'pvLanding' + draftClass}>
        <div className="pvSiteNav">
          <div className="pvBrand">
            <span className="pvLogo">{(brand.trim()[0] ?? 'A').toUpperCase()}</span>
            <b>{brand}</b>
          </div>
          <span className="pvGrow" />
          {auth && (
            <button type="button" className="pvBtn pvPrimary" onClick={() => go(auth.id)}>
              {t('Sign in')}
            </button>
          )}
        </div>
        <div className="pvHero">
          <h1>{brand}</h1>
          <p>{page.detail ? t(page.detail) : t(page.name)}</p>
        </div>
        <div className="pvPage">
          {banner}
          {body}
        </div>
      </div>
    )
  } else
    out = (
      <div className={'pvPage' + draftClass + (['form', 'wizard'].includes(page.type) ? ' narrow' : '')}>
        {head}
        {banner}
        {body}
      </div>
    )
  return <EnvContext.Provider value={env}>{out}</EnvContext.Provider>
}
