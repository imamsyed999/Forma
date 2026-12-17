import { deviceOnly } from './device'
import { HardDrive, Pencil } from 'lucide-react'
import { bounds } from './viewport'
import { t, useArabic, toggleLanguage } from './lang'
import React, { useEffect, useState, useRef, useCallback } from 'react'
import { createRoot } from 'react-dom/client'
import { ReactFlowProvider, useReactFlow, useStore } from '@xyflow/react'
import {
  CloudCheck,
  CloudAlert,
  ChevronDown,
  Share2,
  Download,
  Settings,
  AudioLines,
  FileText,
  LayoutGrid,
  Undo2,
  Redo2,
  MousePointer2,
  Hand,
  Plus,
  Minus,
  Type,
  Scan,
  Map as MapIcon,
  Play,
  Pause,
  ArrowUp,
  History,
  Group,
  HelpCircle,
  LoaderCircle,
  Square,
  RotateCcw,
  Trash2,
  Check,
  X,
  Lock,
  Unlock,
  ArrowRight,
  Search,
  FolderOpen,
  FilePlus2,
  Upload,
  LogOut,
  UserPlus,
  Copy,
  Link2,
  Unlink,
  ChevronRight,
  Network,
  GitFork,
  Radio,
  Heart,
} from 'lucide-react'
import {
  type Graph,
  type Item,
  type Project,
  type Entry,
  type Settings as Config,
  type Kind,
  uid,
  displayFields,
  width,
  defaults,
  empty,
  merge,
  sample,
  kinds,
  exampleLines,
  firstScreenStep,
  projectSchema,
  patchSchema,
  FIELD_LIMIT,
  type Patch,
} from '../shared-code/model'
import { local } from '../shared-code/local'
import { Art, Board, icons, names, useCanvas } from './Canvas'
import { layout } from './layout'
import { api, listen, browserMode } from './io'
import { interpret } from './interpret'
import { brief, exportProject } from './exports'
import { ProviderForm } from './Providers'
import { portrait, scene, arrangeFan } from './viewport'
import { tangled } from './dock'
import { AppWindow, UsersRound, MonitorPlay } from 'lucide-react'
import { ScreensBoard } from './screens/ScreensBoard'
import { layoutScreens } from './screens/layout'
import { Preview } from './screens/Preview'
import { PageInspector, RolesPanel } from './screens/Inspector'
import { Markdown } from './screens/Markdown'
import { pageIcons, pageNames } from './screens/icons'
import {
  appBounds,
  locate,
  addPage,
  dropPage,
  dropBlock,
  emptyApp,
  steadyIds,
  pageSize,
  pageTypes,
  type App,
  type PageType,
} from '../shared-code/app'
import './style.css'
import './panels.css'
import './screens/screens.css'
type Initial = {
  project: Project
  list: Pick<Project, 'id' | 'name'>[]
  config: Config
  user: { name: string; admin: boolean }
  guest: boolean
}
const hash = new URLSearchParams(location.hash.slice(1))
const share = deviceOnly ? null : hash.get('view'),
  invite = hash.get('invite')
const viewer = !!share
const blank: Initial = {
  project: { id: '', name: '', graph: empty(), rev: 0 },
  list: [],
  config: defaults,
  user: { name: 'Viewer', admin: false },
  guest: false,
}
function Language() {
  const ar = useArabic()
  return (
    <button type="button" className="language" onClick={toggleLanguage} lang={ar ? 'en' : 'ar'}>
      {ar ? 'EN' : 'العربية'}
    </button>
  )
}
function Logo() {
  return (
    <div className="brand">
      <img src="/mark.svg" alt="" />
      Forma
    </div>
  )
}
// Forma is free and open source. Self-hosters can point this elsewhere or hide it with VITE_DONATE_URL=off.
const donateSetting = (import.meta.env.VITE_DONATE_URL ?? '').trim()
const donateUrl =
  donateSetting.toLowerCase() === 'off' ? '' : donateSetting || 'https://donate.stripe.com/cNidRa0r91b39mH5yaawo00'
function Support() {
  if (!donateUrl) return null
  return (
    <a className="support" href={donateUrl} target="_blank" rel="noopener noreferrer" title={t('Support Forma')}>
      <Heart size={16} />
      <span>{t('Support')}</span>
    </a>
  )
}
function Icon({
  title,
  children,
  active,
  onClick,
  disabled,
  className = '',
}: {
  title: string
  children: React.ReactNode
  active?: boolean
  onClick: () => void
  disabled?: boolean
  className?: string
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      className={'icon ' + className + (active ? ' active' : '')}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
function Login() {
  const [error, setError] = useState('')
  return (
    <main className="loading">
      <form
        className="login stack"
        onSubmit={async (e) => {
          e.preventDefault()
          try {
            await api('login', {
              ...Object.fromEntries(new FormData(e.currentTarget)),
              invite: invite ?? undefined,
            })
            location.replace(location.pathname)
          } catch (e: any) {
            setError(e.message)
          }
        }}
      >
        <Logo />
        <Language />
        <h2>{invite ? t('Accept your invitation') : t('Sign in to your workspace')}</h2>
        {invite && <input name="name" required placeholder={t('Name')} />}
        <input name="email" type="email" placeholder={t('Email')} required />
        <input
          name="password"
          required
          minLength={10}
          type="password"
          placeholder={t('Password (10+ characters)')}
        />
        <button className="primary">{invite ? t('Join team') : t('Sign in')}</button>
        <p>{t(error)}</p>
      </form>
    </main>
  )
}
function Root() {
  useArabic()
  const [data, set] = useState<Initial>(),
    [error, err] = useState(''),
    [login, sign] = useState(false)
  useEffect(() => {
    if (!share) {
      api('init')
        .then((r) => (r.login ? sign(true) : set(r)))
        .catch((e) => err(e.message))
      return
    }
    let alive = true,
      rev = 0,
      timer = 0
    async function poll() {
      try {
        const next = await api('watch/' + encodeURIComponent(share!) + '?rev=' + rev)
        if (!alive) return
        if (next.revoked) {
          set(undefined)
          err('This link is no longer active.')
          return
        }
        err('')
        if (!next.unchanged) {
          rev = next.rev
          set({ ...blank, project: next })
        }
      } catch {
        err('Reconnecting…')
      }
      if (alive) timer = window.setTimeout(poll, 1500)
    }
    void poll()
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [])
  if (login) return <Login />
  if (!data)
    return (
      <main className="loading">
        <div className="stack">
          <Logo />
          {t(error || 'Opening canvas…')}
        </div>
      </main>
    )
  return (
    <ReactFlowProvider>
      <App data={data} />
      {error && <div className="toast">{t(error)}</div>}
    </ReactFlowProvider>
  )
}
function Zoom() {
  const rf = useReactFlow()
  const zoom = useStore((state) => state.transform[2])
  return (
    <div className="zoom">
      <Icon title={t('Zoom out')} onClick={() => rf.zoomOut({ duration: 180 })}>
        <Minus size={17} />
      </Icon>
      <button title={t('Actual size')} className="pct" onClick={() => rf.zoomTo(1, { duration: 220 })}>
        {Math.round(zoom * 100)}%
      </button>
      <Icon title={t('Zoom in')} onClick={() => rf.zoomIn({ duration: 180 })}>
        <Plus size={17} />
      </Icon>
    </div>
  )
}
const panelNames: Record<string, string> = {
  projects: 'Projects',
  settings: 'Settings',
  add: 'Add a card',
  history: 'Version history',
  share: 'Share canvas',
  export: 'Export',
  transcript: 'Transcript',
  brief: 'Requirements brief',
  help: 'Canvas guide',
  find: 'Find a card',
  details: 'Details',
  account: 'Workspace',
  delete: 'Delete project?',
  questions: 'Open questions',
  group: 'Group cards',
  addPage: 'Add a page',
  roles: 'Roles',
}
function App({ data }: { data: Initial }) {
  const rf = useReactFlow()
  useArabic()
  const [p, render] = useState(data.project),
    [list, setList] = useState(data.list),
    [config, setConfig] = useState(data.config)
  const current = useRef(p),
    rev = useRef(p.rev),
    chain = useRef(Promise.resolve()),
    failed = useRef(false),
    writes = useRef(0)
  const [saved, setSaved] = useState('Saved'),
    [panel, setPanel] = useState(''),
    [message, msg] = useState(''),
    [query, setQuery] = useState(''),
    [group, setGroup] = useState<string[]>([])
  const { tool, map, anim, focus, set } = useCanvas()
  // The canvas shown: the operations diagram, or the screens of the application being designed.
  const [view, setViewState] = useState<'ops' | 'app'>('ops'),
    viewRef = useRef<'ops' | 'app'>('ops'),
    switched = useRef(0),
    [unseen, setUnseen] = useState(0),
    [role, setRole] = useState(''),
    [prototype, setPrototype] = useState<{ page?: string } | null>(null)
  const [draft, setDraft] = useState<Graph>(),
    [partial, caption] = useState(''),
    [listening, setListening] = useState(false),
    [busy, loading] = useState(false),
    [input, type] = useState('')
  const [follow, setFollow] = useState(true),
    [versions, history] = useState<any[]>([]),
    [link, setLink] = useState(''),
    [step, setStep] = useState(0),
    [playing, play] = useState(false)
  const stop = useRef<() => void>(null),
    undo = useRef<Graph[]>([]),
    redo = useRef<Graph[]>([]),
    mic = useRef(0)
  const inputRef = useRef<HTMLInputElement>(null),
    fileRef = useRef<HTMLInputElement>(null),
    timer = useRef<number>(0),
    queue = useRef(Promise.resolve()),
    seq = useRef(0),
    pending = useRef(0)
  const [replay, setReplay] = useState<{
    frames: number[]
    idx: number
    paused: boolean
    graph: Graph
  } | null>(null)
  const g = replay?.graph ?? draft ?? p.graph
  const stat = useRef({ calls: 0, ms: 0, errors: 0 })

  const notify = useCallback((s: string) => {
    msg(s)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => msg(''), 4400)
  }, [])
  function trouble(e: any) {
    notify(e.message || String(e))
  }
  const show = useCallback((name: string) => {
    setPanel(name)
    setQuery('')
    if (name !== 'details') set({ focus: '' })
    if (name !== 'add') set({ tool: 'select' })
  }, [])
  const inspect = useCallback((id: string) => {
    set({ focus: id })
    setPanel(id ? 'details' : '')
  }, [])
  const fit = useCallback(
    (graph: Graph = current.current.graph, smooth = true, side = false) => {
      const { left: l, top: t, right, bottom } =
        viewRef.current === 'app' ? appBounds(graph.app ?? emptyApp()) : bounds(graph)
      if (!isFinite(l)) return
      const w = Math.max(1, right - l),
        h = Math.max(1, bottom - t)
      const mobile = innerWidth < 760,
        available = innerWidth - (side && !mobile ? 370 : 0)
      const spaceY = innerHeight - (mobile ? 336 : 236)
      const z = Math.max(0.12, Math.min((available - (mobile ? 38 : 202)) / w, spaceY / h, 1.14))
      rf.setViewport(
        {
          zoom: z,
          x: (available - w * z) / 2 - l * z,
          y: (innerHeight - (mobile ? 188 : 178) - h * z) / 2 - t * z,
        },
        { duration: smooth && useCanvas.getState().anim ? 320 : 0 },
      )
    },
    [rf],
  )
  /** Shows the operations diagram or the screens, and fits the canvas once the other board is drawn. */
  function setView(next: 'ops' | 'app', manual = false) {
    if (manual) switched.current = Date.now()
    setUnseen(0)
    if (viewRef.current === next) return
    viewRef.current = next
    setViewState(next)
    set({ focus: '', hover: '', tool: 'select' })
    setPanel((open) => (['details', 'add', 'addPage', 'find', 'group'].includes(open) ? '' : open))
    setTimeout(() => fit(current.current.graph, false), 40)
  }
  /**
   * After a statement changed only one of the two canvases, show that one, unless the person chose a view in the
   * last ten seconds or is inspecting something: then the other tab counts what changed.
   */
  function autoSwitch(target: 'ops' | 'app', first: boolean, count = true) {
    if (viewRef.current === target) return
    if (first || (Date.now() - switched.current > 10000 && !useCanvas.getState().focus)) setView(target)
    // The badge counts statements, not the drafts drawn while one is spoken.
    else if (count) setUnseen((n) => n + 1)
  }
  const reposition = () => {
    set({ moving: true })
    setTimeout(() => set({ moving: false }), 390)
  }
  const lastFit = useRef('')
  useEffect(() => {
    if (!replay || replay.paused) return
    let alive = true
    const id = setTimeout(async () => {
      const next = replay.idx + 1
      if (next >= replay.frames.length) {
        setReplay(null)
        fit()
        return
      }
      const frame = replay.frames[next]
      try {
        const graph =
          frame === rev.current
            ? current.current.graph
            : (await api('projects/' + p.id + '/history/' + frame)).graph
        if (alive) {
          setReplay({ ...replay, idx: next, graph })
          fit(graph)
        }
      } catch (e) {
        if (alive) {
          setReplay(null)
          trouble(e)
          fit()
        }
      }
    }, 2000)
    return () => {
      alive = false
      clearTimeout(id)
    }
  }, [replay])
  async function replayHistory() {
    const frames = [...versions.map((v) => v.rev).reverse(), rev.current]
    const first = await api('projects/' + p.id + '/history/' + frames[0])
    show('')
    setReplay({ frames, idx: 0, paused: false, graph: first.graph })
    fit(first.graph)
  }
  useEffect(() => {
    if (!rf.viewportInitialized) return
    if (lastFit.current !== p.id) {
      lastFit.current = p.id
      setUnseen(0)
      // Another project opens on the canvas it has: its operations, or only screens.
      const has = { ops: p.graph.nodes.length > 0, app: !!p.graph.app?.pages.length }
      if (viewRef.current === 'app' && !has.app) setView('ops')
      else if (viewRef.current === 'ops' && !has.ops && has.app) setView('app')
      fit(g, false)
      // A project with cards on top of each other or links behind cards (arranged before chips existed, or before
      // a card grew) is arranged once on opening, as an undoable change. A card the user drops is stored where it
      // is drawn and loses the routes it no longer fits (see settle), so manual arrangements are left alone.
      const opened = current.current.graph
      if (!viewer && !step && !replay && opened.edges.length && opened.nodes.length < 100 && tangled(opened))
        auto('ops').catch(() => {})
    }
    const resize = () => requestAnimationFrame(() => fit(current.current.graph, false))
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [rf.viewportInitialized, fit, p.id])
  const wasInspecting = useRef(false)
  // Whether the details panel is open, for drafts drawn from callbacks that outlive a render.
  const inspecting = useRef(false)
  inspecting.current = panel === 'details'
  useEffect(() => {
    if (innerWidth < 860 || !follow || step) return
    const entering = panel === 'details'
    if (wasInspecting.current !== entering) {
      wasInspecting.current = entering
      fit(current.current.graph, true, entering)
    }
  }, [panel])
  useEffect(() => {
    if (viewer) {
      const before = current.current
      current.current = data.project
      render(data.project)
      // A viewer follows the canvas the host is changing: the screens or the operations.
      const a = before.graph,
        b = data.project.graph
      const opsMoved = a.nodes.length !== b.nodes.length || a.edges.length !== b.edges.length
      const appMoved = JSON.stringify(a.app ?? null) !== JSON.stringify(b.app ?? null)
      // The badge counts statements and added or removed pages, not every move or edit the host makes.
      const said = (x?: App) =>
        JSON.stringify([(x?.pages ?? []).map((p) => p.id + p.sources.length), x?.roles.length ?? 0])
      if (appMoved && !opsMoved && b.app?.pages.length) autoSwitch('app', !a.app?.pages.length, said(a.app) !== said(b.app))
      else if (opsMoved && !appMoved) autoSwitch('ops', false)
      if (opsMoved || (a.app?.pages.length ?? 0) !== (b.app?.pages.length ?? 0)) fit(b)
    }
  }, [data])
  useEffect(() => {
    const unload = (e: BeforeUnloadEvent) => {
      if (writes.current || failed.current || pending.current) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', unload)
    return () => window.removeEventListener('beforeunload', unload)
  }, [])
  const save = useCallback((next: Project) => {
    if (viewer) return
    current.current = next
    render(next)
    setSaved('Saving…')
    writes.current++
    chain.current = chain.current.then(async () => {
      try {
        if (failed.current) return
        const result = await api(
          'projects/' + next.id,
          { graph: next.graph, name: next.name, rev: rev.current },
          'PUT',
        )
        rev.current = result.rev
        if (writes.current === 1) setSaved('Saved')
      } catch (e: any) {
        failed.current = true
        setSaved('Unsaved')
        notify(e.message)
      } finally {
        writes.current--
      }
    })
  }, [])
  const change = useCallback((fn: (g: Graph) => Graph) => {
    if (viewer) return
    const now = current.current,
      graph = fn(now.graph)
    if (graph === now.graph) return
    undo.current = [...undo.current.slice(-59), now.graph]
    redo.current = []
    setDraft(undefined)
    save({ ...now, graph })
  }, [])
  function travel(back = true) {
    const from = back ? undo : redo,
      to = back ? redo : undo,
      next = from.current.pop()
    if (next) {
      to.current.push(current.current.graph)
      save({ ...current.current, graph: next })
      show('')
      setDraft(undefined)
    }
  }
  const [switching, setSwitching] = useState(false)
  async function switchTo(id?: string, create?: { name: string; graph: Graph }) {
    if (switching) return
    setSwitching(true)
    try {
      await openProject(id, create)
    } finally {
      setSwitching(false)
    }
  }
  async function openProject(id?: string, create?: { name: string; graph: Graph }) {
    stop.current?.()
    mic.current++
    setListening(false)
    seq.current++
    play(false)
    setStep(0)
    await chain.current
    if (failed.current) {
      notify('Export unsaved changes before switching.')
      return
    }
    previewIds.current.clear()
    token.current++
    round.current++
    asking.current.text = ''
    const next: Project = id ? await api('projects/' + id) : await api('projects', create)
    rev.current = next.rev
    undo.current = []
    redo.current = []
    current.current = next
    render(next)
    setDraft(undefined)
    caption('')
    setLink('')
    type('')
    show('')
    setList((ls) => [next, ...ls.filter((a) => a.id !== next.id)])
  }
  const token = useRef(0)
  const previewIds = useRef(new Map<string, string>())
  const drawn = useRef(0)
  // Interim readings of the utterance in progress: one request at a time, dropped when the utterance ends.
  const round = useRef(0)
  const asking = useRef({ busy: false, text: '' })
  // The latest final statement. Its streamed cards take precedence over interim readings.
  const finals = useRef(0)
  /** Shows a change set as a dashed draft over `base` for as long as `valid` holds. */
  function draw(base: Graph, patch: Patch, valid: () => boolean, arrange = false) {
    if (!valid() || current.current.graph !== base) return
    const next = merge(base, patch, { mode: 'speech', time: Date.now(), text: '', id: 'partial' })
    // Interim transcripts can change many times in one utterance. Reuse visual identities.
    const oldIds = new Map<string, string>()
    const stable = (key: string, id: string) => {
      const value = previewIds.current.get(key) ?? id
      previewIds.current.set(key, value)
      return value
    }
    next.nodes = next.nodes.map((node, i) => {
      if (i < base.nodes.length) return node
      const id = stable('n' + node.kind + node.variant, node.id)
      oldIds.set(node.id, id)
      return { ...node, id }
    })
    next.edges = next.edges.map((e, i) => {
      const from = oldIds.get(e.from) ?? e.from,
        to = oldIds.get(e.to) ?? e.to
      return i < base.edges.length ? { ...e, from, to } : { ...e, id: stable('e' + i, e.id), from, to }
    })
    if (next.app) next.app = steadyIds(base.app, next.app, stable)
    const more = next.nodes.length > base.nodes.length || next.edges.length > base.edges.length
    const pages = (next.app?.pages.length ?? 0) > (base.app?.pages.length ?? 0)
    const step = ++drawn.current
    const show = (graph: Graph) => {
      if (!valid() || current.current.graph !== base || drawn.current !== step) return
      setDraft(graph)
      // Screens described while the operations diagram is open come into view as they are drawn.
      if (patch.app && !patch.nodes.length && !patch.edges.length) autoSwitch('app', !base.app?.pages.length, false)
      // Only the canvas on screen follows what is drawn on it.
      if (follow && ((more && viewRef.current === 'ops') || (pages && viewRef.current === 'app')))
        fit(graph, true, inspecting.current)
    }
    const screens = (graph: Graph) => (pages ? layoutScreens(graph).catch(() => graph) : Promise.resolve(graph))
    const fan = more ? arrangeFan(next) : undefined
    // Streamed answers are arranged like the final result so cards do not jump when it lands.
    if (arrange && more && !fan && next.edges.length && next.nodes.length < 100)
      layout(next).then(screens).then(show, () => show(next))
    else if (pages) screens(fan ?? next).then(show)
    else show(fan ?? next)
  }
  function preview(text: string) {
    caption(text)
    const n = ++token.current,
      base = current.current.graph
    if (!text.trim()) {
      round.current++
      asking.current.text = ''
      setDraft(undefined)
      previewIds.current.clear()
      return
    }
    // Without a model, the local rules sketch the words at once. With one, only the model's reading is drawn,
    // so the canvas never shows cards that the final answer then takes away.
    if (!config.hasKey) return draw(base, local(base, text, true), () => token.current === n)
    asking.current.text = text
    ask()
  }
  /** Reads the words spoken so far. Requests run one after another, so the preview follows a long utterance. */
  function ask() {
    const a = asking.current
    if (a.busy || !a.text) return
    a.busy = true
    setTimeout(async () => {
      const text = a.text,
        r = round.current,
        base = current.current.graph
      try {
        // While a final statement is being read, its own streamed cards are shown instead.
        if (text && !pending.current) {
          const patch = patchSchema.parse(
            await api('interpret', {
              graph: base,
              text,
              partial: true,
              focus: useCanvas.getState().focus || undefined,
            }),
          )
          draw(base, patch, () => round.current === r && !pending.current)
        }
      } catch {}
      a.busy = false
      if (a.text !== text) ask()
    }, 450)
  }
  function submit(raw: string, mode: Entry['mode'] = 'typed') {
    const text = raw.trim().slice(0, 8000)
    if (!text || viewer) return
    const s: Entry = { id: uid(), time: Date.now(), mode, text },
      session = seq.current
    if (config.hasKey) {
      caption(text)
      round.current++
      asking.current.text = ''
    }
    if (mode === 'typed') type('')
    loading(true)
    pending.current++
    const n = ++token.current,
      latest = ++finals.current
    queue.current = queue.current
      .then(async () => {
        if (seq.current !== session) return
        const before = current.current.graph
        let patch = local(before, text)
        // One of the two readings failed (operations or screens): said once the other one is applied.
        let warning = ''
        if (config.hasKey) {
          const start = performance.now()
          stat.current.calls++
          try {
            patch = await interpret(
              { graph: before, text, focus: useCanvas.getState().focus || undefined },
              (step) => draw(before, step, () => finals.current === latest, true),
              undefined,
              (w) => (warning = w),
            )
            stat.current.ms = Math.round(performance.now() - start)
          } catch (e: any) {
            stat.current.errors++
            notify(t(e.message) + ' ' + t('Using local rules.'))
          }
        }
        if (seq.current !== session) return
        const base = current.current.graph
        if (base !== before) {
          // Moving a card or arranging the canvas is not a change of what a card or link says.
          const content = (x: object) => {
            const { x: _x, y: _y, route: _r, ...rest } = x as Record<string, unknown>
            return JSON.stringify(rest)
          }
          const earlier = new Map([...before.nodes, ...before.edges].map((x) => [x.id, x]))
          const changed = new Set(
            [...base.nodes, ...base.edges]
              .filter((x) => {
                const old = earlier.get(x.id)
                return old !== x && (!old || content(old) !== content(x))
              })
              .map((x) => x.id),
          )
          const conflict = (id?: string) => !!id && changed.has(id)
          if (
            patch.nodes.some(
              (x) => conflict(x.id) || conflict(base.nodes.find((n) => n.name === x.name)?.id),
            ) ||
            patch.edges.some(
              (x) =>
                conflict(x.id) ||
                conflict(
                  base.edges.find(
                    (e) => e.name === x.name && base.nodes.find((n) => n.id === e.to)?.name === x.to,
                  )?.id,
                ),
            ) ||
            patch.remove?.some((key) => conflict(key)) ||
            before.nodes.some((x) => !base.nodes.some((a) => a.id === x.id)) ||
            before.edges.some((x) => !base.edges.some((a) => a.id === x.id))
          ) {
            // The screens part of the statement is judged on its own below.
            patch = {
              nodes: [],
              edges: [],
              questions: ['Review this statement against your latest manual changes.'],
              ...(patch.app ? { app: patch.app } : {}),
            }
          }
          // The same for the screens: moving pages is not a change of what they say.
          const screens = (a?: App) =>
            JSON.stringify([a?.roles ?? [], (a?.pages ?? []).map(({ x: _x, y: _y, ...rest }) => rest)])
          if (patch.app && screens(before.app) !== screens(base.app))
            patch = {
              ...patch,
              app: undefined,
              questions: [...patch.questions, 'Review this statement against your latest changes to the screens.'],
            }
        }
        let next = merge(base, patch, s)
        const added = next.nodes.length > base.nodes.length || next.edges.length > base.edges.length
        // Cards widen for long values; arrange again so that a wider card never overlaps its neighbour.
        const widened = next.nodes.some((n) => {
          const old = base.nodes.find((b) => b.id === n.id)
          return !!old && width(n) > width(old)
        })
        // Cards grow as fields arrive, and a card can turn into a chip or back: arrange again when a card covers
        // another or a link now runs behind a card.
        if ((added || widened || tangled(next)) && next.edges.length && next.nodes.length < 100) {
          try {
            const arranged = await layout(next)
            if (current.current.graph === base) next = arranged
          } catch {
            notify('Automatic layout unavailable. Cards can be dragged manually.')
          }
        }
        const pagesAdded = (next.app?.pages.length ?? 0) > (base.app?.pages.length ?? 0)
        if (pagesAdded && next.app!.pages.length < 150) {
          try {
            const arranged = await layoutScreens(next)
            if (current.current.graph === base) next = arranged
          } catch {}
        }
        if (seq.current !== session) return
        if (base !== current.current.graph)
          next = merge(
            current.current.graph,
            { nodes: [], edges: [], questions: ['Review this statement against your latest edits.'] },
            s,
          )
        if (added || pagesAdded) reposition()
        change(() => next)
        const said = (x: { sources: string[] }) => x.sources.includes(s.id)
        const opsChanged =
          next.nodes.some(said) ||
          next.edges.some(said) ||
          next.nodes.length < base.nodes.length ||
          next.edges.length < base.edges.length
        const appChanged =
          !!next.app &&
          (next.app.pages.some(said) ||
            next.app.roles.some(said) ||
            next.app.pages.length < (base.app?.pages.length ?? 0) ||
            next.app.roles.length < (base.app?.roles.length ?? 0))
        if (appChanged && !opsChanged) autoSwitch('app', !base.app?.pages.length)
        else if (opsChanged && !appChanged) autoSwitch('ops', false)
        // Only the canvas on screen is fitted, and only when what it shows grew.
        const grew =
          viewRef.current === 'app'
            ? pagesAdded
            : added ||
              next.nodes.some(
                (node, i) =>
                  !base.nodes[i] ||
                  displayFields(next, node).length !== displayFields(base, base.nodes[i]).length,
              )
        if (follow && grew) fit(next, true, panel === 'details')
        const asked = next.questions.length > base.questions.length
        if (warning) {
          // "The screens were not updated. <reason>": each part is translated on its own.
          const [, head = warning, reason = ''] = warning.match(/^(.+? not updated\.)\s*(.*)$/s) ?? []
          notify(
            [t(head), t(reason), asked ? t('A new question was added to the brief.') : ''].filter(Boolean).join(' '),
          )
        }
        else if (asked) notify('A new question was added to the brief.')
      })
      .catch(trouble)
      .finally(() => {
        if (n === token.current || (config.hasKey && finals.current === latest)) {
          if (n === token.current) caption('')
          setDraft(undefined)
          previewIds.current.clear()
        }
        if (--pending.current === 0) loading(false)
      })
  }
  async function speak() {
    if (listening) {
      if (!stop.current) mic.current++
      stop.current?.()
      stop.current = null
      setListening(false)
      return
    }
    const id = ++mic.current
    stop.current = null
    setListening(true)
    // Spelling hints for the recognizer: the selected card, then the newest cards, their former names and links.
    const graph = current.current.graph,
      focus = useCanvas.getState().focus,
      chosen = graph.nodes.find((n) => n.id === focus) ?? graph.edges.find((e) => e.id === focus)
    const terms = [
      ...(chosen ? [chosen.name] : []),
      ...[...graph.nodes].reverse().flatMap((n) => [n.name, ...(n.aliases ?? [])]),
      ...graph.edges.map((e) => e.name),
      ...(graph.app?.pages ?? []).map((p) => p.name),
      ...(graph.app?.roles ?? []).map((r) => r.name),
    ]
    const recent = graph.log
      .slice(-8)
      .map((e) => e.text)
      .join('\n')
    // Words spoken just before Stop still arrive afterwards. Keep them for the project they were spoken in,
    // unless the session was abandoned before it started.
    const project = seq.current
    let abandoned = false
    try {
      const cancel = await listen(
        config,
        {
          partial: (t) => {
            if (mic.current === id && (t || !pending.current)) preview(t)
          },
          final: (t) => {
            if (!abandoned && seq.current === project) submit(t, 'speech')
          },
          done: () => {
            if (mic.current === id) {
              setListening(false)
              if (!pending.current) preview('')
            }
          },
          error: notify,
        },
        { terms, text: recent },
      )
      if (mic.current === id) stop.current = cancel
      else {
        abandoned = true
        cancel()
      }
    } catch (e) {
      setListening(false)
      trouble(e)
    }
  }
  async function auto(target = viewRef.current) {
    const base = current.current.graph
    const next = target === 'app' ? await layoutScreens(base) : await layout(base)
    if (current.current.graph !== base) return
    reposition()
    change(() => next)
    fit(next)
    show('')
  }
  function add(kind: Kind) {
    const center = rf.screenToFlowPosition({ x: innerWidth * 0.43 - 120, y: innerHeight * 0.46 - 60 })
    const id = uid(),
      variant = g.nodes.filter((n) => n.kind === kind).length + 1
    while (g.nodes.some((n) => Math.abs(n.x - center.x) < 200 && Math.abs(n.y - center.y) < 120))
      center.y += 160
    const node: Item = {
      id,
      kind,
      name: (kind === 'kitchen' ? t('Kitchen') : t(names[kind])) + ' ' + variant,
      variant,
      detail: '',
      fields: [],
      sources: [],
      ...center,
    }
    change((g) => ({ ...g, nodes: [...g.nodes, node] }))
    inspect(id)
    fit(current.current.graph, true, true)
  }
  function addScreen(type: PageType) {
    if ((current.current.graph.app?.pages.length ?? 0) >= 300) {
      notify('Too many pages. Remove unused pages first.')
      return
    }
    const result = addPage(current.current.graph.app ?? emptyApp(), type, t(pageNames[type]))
    change((g) => ({ ...g, app: result.app }))
    focusOn(result.page.id, result.app)
  }
  async function demo() {
    if (step) {
      play(!playing)
      return
    }
    await switchTo(undefined, { name: t('Bonze Cafe walkthrough'), graph: sample(1) })
    setView('ops')
    setStep(1)
    play(true)
  }
  useEffect(() => {
    if (!step || !playing) return
    const id = setTimeout(() => {
      if (step >= exampleLines.length) {
        play(false)
        setStep(0)
        caption('')
        notify('Walkthrough complete. Explore the canvas or add your own requirements.')
        return
      }
      const next = sample(step + 1)
      reposition()
      change(() => next)
      if (step + 1 >= firstScreenStep) setView('app')
      fit(next)
      setStep(step + 1)
    }, 3600)
    return () => clearTimeout(id)
  }, [step, playing])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (replay) {
        if (e.key === 'Escape') {
          setReplay(null)
          fit()
        }
        return
      }
      if (e.key === 'Escape') {
        show('')
        set({ tool: 'select' })
        return
      }
      if ((e.target as HTMLElement).closest('input,textarea,select,[contenteditable]')) return
      if (e.isComposing || e.altKey) return
      const key = e.code.startsWith('Key') ? e.code.slice(3).toLowerCase() : e.key
      if (e.ctrlKey || e.metaKey) {
        if (!viewer && !step && (key === 'z' || key === 'y')) {
          e.preventDefault()
          travel(key === 'z' && !e.shiftKey)
        }
        return
      }
      if (key === '0') {
        fit()
        return
      }
      if (viewer || step || switching) return
      if ((key === 'Delete' || key === 'Backspace') && (selected || spot) && !e.repeat) {
        e.preventDefault()
        removeItem()
        return
      }
      // Sketching is on the operations canvas only.
      if (key === 'p' && viewRef.current === 'app') return
      if (key === 'p' || key === 'v' || key === 'h') {
        show('')
        set({ tool: key === 'p' ? 'sketch' : key === 'v' ? 'select' : 'pan' })
      }
      if (key === 'a') show(viewRef.current === 'app' ? 'addPage' : 'add')
      if (key === '/' || e.code === 'Slash') {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const card = p.graph.nodes.find((n) => n.id === focus),
    edge = p.graph.edges.find((e) => e.id === focus)
  const unresolved = p.graph.questions.filter((q) => !q.answer)
  const selected = card || edge
  // A page or a block of a page selected on the screens canvas.
  const spot = locate(p.graph.app, focus)

  function editItem(changes: Partial<Item>, id = focus) {
    change((g) => ({
      ...g,
      nodes: g.nodes.map((n) => (n.id === id ? { ...n, ...changes } : n)),
      edges: g.edges.map((e) => (e.id === id ? { ...e, ...changes } : e)),
    }))
  }
  function removeItem() {
    if (spot && !viewer && !step && !replay) {
      if (spot.page.locked) {
        notify('Unlock this page before deleting it.')
        return
      }
      const id = spot.block?.id ?? spot.page.id
      change((g) => ({ ...g, app: (spot.block ? dropBlock : dropPage)(g.app ?? emptyApp(), id) }))
      show('')
      return
    }
    if (!selected || viewer || step || replay) return
    if (selected.locked) {
      notify('Unlock this item before deleting it.')
      return
    }
    if (current.current.graph.edges.some((e) => e.locked && (e.from === focus || e.to === focus))) {
      notify('Unlock the connected flow before deleting this card.')
      return
    }
    change((g) => ({
      ...g,
      nodes: g.nodes.filter((n) => n.id !== focus),
      edges: g.edges.filter((e) => e.id !== focus && e.from !== focus && e.to !== focus),
    }))
    show('')
  }
  function focusOn(id: string, app = current.current.graph.app) {
    const at = locate(app, id)
    if (at) {
      if (viewRef.current !== 'app') setView('app', true)
      const { w, h } = pageSize(at.page)
      setTimeout(
        () => rf.setCenter(at.page.x + w / 2 + 140, at.page.y + Math.min(h / 2, 320), { duration: 360, zoom: 0.9 }),
        60,
      )
      inspect(id)
      return
    }
    const edge = g.edges.find((e) => e.id === id)
    const switching = viewRef.current !== 'ops' && (!!edge || g.nodes.some((n) => n.id === id))
    if (switching) setView('ops', true)
    // A link is shown by the card it starts from; after a switch, once the diagram is drawn again.
    const n = scene(g).nodes.find((n) => n.id === (edge ? edge.from : id))
    const center = () => n && rf.setCenter(n.x + width(n) / 2 + 140, n.y + 85, { duration: 360, zoom: 1 })
    if (switching) setTimeout(center, 60)
    else center()
    inspect(id)
  }
  const groupSelection = useCallback((ids: string[]) => {
    if (useCanvas.getState().tool === 'group' && ids.length) {
      setGroup(ids)
      show('group')
    }
  }, [])
  async function runExport(format: string) {
    if (['png', 'svg'].includes(format)) {
      set({ exporting: true })
      await new Promise((r) => setTimeout(r, 300))
    }
    try {
      await chain.current
      await exportProject({ ...current.current, rev: rev.current }, format, viewRef.current)
      if (format !== 'pdf') notify('Export ready.')
    } finally {
      set({ exporting: false })
    }
  }
  return (
    <main className={replay ? 'screen replay' : 'screen'}>
      {replay && (
        <div className="replayOverlay">
          <div className="capture demo">
            <Icon
              title={replay.paused ? t('Play') : t('Pause')}
              onClick={() => setReplay({ ...replay, paused: !replay.paused })}
            >
              {replay.paused ? <Play /> : <Pause />}
            </Icon>
            <div>
              <small>
                {t('Session replay · Version')} {replay.frames[replay.idx]}
              </small>
              {replay.graph.log.at(-1)?.text.slice(0, 160) || p.name}
            </div>
            <Icon
              title={t('End replay')}
              onClick={() => {
                setReplay(null)
                fit()
              }}
            >
              <X size={18} />
            </Icon>
          </div>
        </div>
      )}
      <header>
        <div className="row leftHead">
          <Language />
          <Logo />
          <div className="sep" />
          <button className="title" onClick={() => !viewer && show(panel === 'projects' ? '' : 'projects')}>
            <span>{t(p.name)}</span>
            {!viewer && <ChevronDown size={16} />}
          </button>
          {!viewer && (
            <span
              className="saved"
              title={t(saved)}
              aria-label={deviceOnly && saved === 'Saved' ? t('Saved on this device') : t(saved)}
            >
              {saved === 'Unsaved' ? (
                <button
                  onClick={() => {
                    failed.current = false
                    save(current.current)
                  }}
                >
                  <CloudAlert color="red" size={19} />
                  {t('Retry')}
                </button>
              ) : saved === 'Saved' ? (
                deviceOnly ? <HardDrive size={19} /> : <CloudCheck size={19} />
              ) : (
                <LoaderCircle className="spin" size={17} />
              )}
            </span>
          )}
        </div>
        <div className="tabs">
          {(
            [
              [LayoutGrid, 'Operations', 'ops'],
              [AppWindow, 'Screens', 'app'],
            ] as const
          ).map(([I, name, key]) => (
            <button
              key={key}
              className={'view' + (view === key && !['transcript', 'brief'].includes(panel) ? ' active' : '')}
              title={t(name)}
              onClick={() => {
                if (['transcript', 'brief'].includes(panel)) show('')
                setView(key, true)
              }}
            >
              <I size={16} />
              <span>{t(name)}</span>
              {view !== key && unseen > 0 && <i className="unseen">{unseen}</i>}
            </button>
          ))}
          {!viewer && (
            <>
              <div className="sep" />
              {[
                [AudioLines, 'Transcript', 'transcript'],
                [FileText, 'Brief', 'brief'],
              ].map(([I, name, key]: any) => (
                <button
                  key={name}
                  className={panel === key ? 'active' : ''}
                  title={t(name)}
                  onClick={() => show(panel === key ? '' : key)}
                >
                  <I size={16} />
                  <span>{t(name)}</span>
                </button>
              ))}
            </>
          )}
        </div>
        {!viewer ? (
          <>
            <div className="row rightHead">
              <Support />
              <Icon title={t('Settings')} onClick={() => show('settings')}>
                <Settings size={20} />
              </Icon>
              <button className="btn exportBtn" onClick={() => show('export')} aria-label={t('Export')}>
                <Download size={16} />
                <span>{t('Export')}</span>
              </button>
              {!deviceOnly && (
                <button className="primary" onClick={() => show('share')} aria-label={t('Share')}>
                  <Share2 size={16} />
                  <span>{t('Share')}</span>
                </button>
              )}
              <div className="sep" />
              <button title={t('Workspace')} onClick={() => show('account')} className="avatar">
                {data.guest ? 'G' : data.user.name.slice(0, 2).toUpperCase()}
              </button>
            </div>
          </>
        ) : (
          <div className="row">
            <Radio size={17} color="#19ad88" />
            {t('Live · View only')}
          </div>
        )}
      </header>
      {view === 'app' ? (
        <ScreensBoard
          g={g}
          onEdit={change}
          inspect={inspect}
          readOnly={viewer || switching || !!step || !!replay}
          role={role}
          setRole={setRole}
          preview={(page) => setPrototype({ page })}
        />
      ) : (
        <Board
          g={g}
          onEdit={change}
          inspect={inspect}
          readOnly={viewer || switching || !!step || !!replay}
          selectGroup={groupSelection}
        />
      )}
      {!viewer && (
        <>
          <div className="bar">
            <Icon
              title={t('Undo (Ctrl Z)')}
              disabled={!undo.current.length || !!step}
              onClick={() => travel()}
            >
              <Undo2 size={17} />
            </Icon>
            <Icon
              title={t('Redo (Ctrl Shift Z)')}
              disabled={!redo.current.length || !!step}
              onClick={() => travel(false)}
            >
              <Redo2 size={17} />
            </Icon>
            <div className="sep" />
            <Icon
              title={t('Version history')}
              onClick={() => {
                history([])
                show('history')
                chain.current
                  .then(() => api('projects/' + p.id + '/history'))
                  .then(history)
                  .catch(trouble)
              }}
            >
              <History size={18} />
            </Icon>
          </div>
          <div className="hint">
            {unresolved.length > 0 && (
              <button className="btn" onClick={() => show('questions')}>
                <HelpCircle size={15} />
                {unresolved.length} {t('open')}
              </button>
            )}
            <button className="btn" onClick={() => demo().catch(trouble)}>
              {playing ? <Pause size={15} /> : <Play size={15} fill="currentColor" />}
              {playing ? t('Pause demo') : step ? t('Resume demo') : t('Play demo')}
            </button>
          </div>
        </>
      )}
      <div className="tool">
        <Icon
          title={t('Select (V)')}
          active={tool === 'select'}
          onClick={() => {
            show('')
            set({ tool: 'select' })
          }}
        >
          <MousePointer2 size={20} />
        </Icon>
        <Icon
          title={t('Pan (H)')}
          active={tool === 'pan'}
          onClick={() => {
            show('')
            set({ tool: 'pan' })
          }}
        >
          <Hand size={20} />
        </Icon>
        {view === 'app' && (
          <>
            <div className="sep" />
            {!viewer && !step && (
              <Icon
                title={t('Add page (A)')}
                active={panel === 'addPage'}
                onClick={() => show(panel === 'addPage' ? '' : 'addPage')}
              >
                <Plus size={23} />
              </Icon>
            )}
            <Icon title={t('Roles')} active={panel === 'roles'} onClick={() => show(panel === 'roles' ? '' : 'roles')}>
              <UsersRound size={20} />
            </Icon>
            <Icon
              title={t('Preview the app')}
              disabled={!g.app?.pages.length}
              onClick={() => setPrototype({ page: spot?.page.id })}
            >
              <MonitorPlay size={20} />
            </Icon>
            {!viewer && !step && (
              <>
                <div className="sep" />
                <Icon title={t('Auto layout')} onClick={() => auto().catch(trouble)}>
                  <Network size={20} />
                </Icon>
              </>
            )}
          </>
        )}
        {view === 'ops' && !viewer && !step && (
          <>
            <div className="sep" />
            <Icon
              title={t('Add card (A)')}
              active={panel === 'add'}
              onClick={() => show(panel === 'add' ? '' : 'add')}
            >
              <Plus size={23} />
            </Icon>
            <Icon
              title={t('Connect cards')}
              active={tool === 'connect'}
              onClick={() => {
                show('')
                set({ tool: 'connect' })
                notify('Drag from the bottom of one card to the top of another.')
              }}
            >
              <GitFork size={20} />
            </Icon>
            <Icon
              title={t('Sketch (P)')}
              active={tool === 'sketch'}
              onClick={() => {
                show('')
                set({ tool: tool === 'sketch' ? 'select' : 'sketch' })
              }}
            >
              <Pencil size={19} />
            </Icon>
            <Icon title={t('Add text')} onClick={() => add('note')}>
              <Type size={20} />
            </Icon>
            <Icon
              title={t('Group cards')}
              active={tool === 'group'}
              onClick={() => {
                show('')
                set({ tool: 'group' })
                notify('Drag a box around the cards to group.')
              }}
            >
              <Group size={20} />
            </Icon>
            <div className="sep" />
            <Icon title={t('Auto layout')} onClick={() => auto().catch(trouble)}>
              <Network size={20} />
            </Icon>
          </>
        )}
        <Icon title={view === 'app' ? t('Find a page') : t('Find a card')} onClick={() => show('find')}>
          <Search size={19} />
        </Icon>
      </div>
      {view === 'app' && !g.app?.pages.length && (
        <div className="start screensStart">
          <div className="spark">
            <AppWindow size={29} />
          </div>
          <h1>{t("Describe your app's screens")}</h1>
          <p>{t('Say which pages each kind of user needs, what they show and where each button goes.')}</p>
          {!viewer &&
            // Without a model only page requests are understood, so the examples are simpler.
            (config.hasKey
              ? [
                  'The admin needs a dashboard with total orders, revenue this month and new customers as cards, and a line chart of daily revenue for the last 30 days.',
                  'The orders page shows a table with order number, customer, date, total and status, filtered by status, sorted by date, 25 per page.',
                  'Clicking an order opens the order details page with Edit and Cancel order buttons.',
                ]
              : ['We need an orders page.', 'Add a customer details page.', 'Create a login page.']
            ).map((line) => (
              <button key={line} className="example" dir="auto" onClick={() => submit(t(line))}>
                “{t(line)}”
              </button>
            ))}
          {!viewer && config.hasKey && g.nodes.length > 0 && (
            <button
              className="primary"
              onClick={() =>
                submit(
                  t(
                    'Design the app for this operation: a role for each kind of user and the pages each of them needs to manage the data on the cards.',
                  ),
                  'manual',
                )
              }
            >
              <AppWindow size={16} />
              {t('Design screens from operations')}
            </button>
          )}
        </div>
      )}
      {view === 'ops' && !g.nodes.length && !g.sketches?.length && tool !== 'sketch' && (
        <div className="start">
          <div className="spark">
            <AudioLines size={29} />
          </div>
          <h1>{t('Describe your system')}</h1>
          <p>{t('Speak or type a requirement to start your canvas.')}</p>
          <button className="btn" onClick={() => demo().catch(trouble)}>
            <Play size={15} />
            {t('Try the Bonze Cafe example')}
          </button>
        </div>
      )}
      <Zoom />
      <div className="foot">
        <Icon title={t('Minimap')} active={map} onClick={() => set({ map: !map })}>
          <MapIcon size={18} />
        </Icon>
        <Icon title={t('Fit canvas (0)')} onClick={() => fit()}>
          <Scan size={18} />
        </Icon>
        <Icon title={t('Help')} onClick={() => show('help')}>
          <HelpCircle size={18} />
        </Icon>
      </div>
      {!viewer &&
        (step ? (
          <div className="capture demo">
            <Icon title={playing ? t('Pause') : t('Play')} onClick={() => play(!playing)}>
              {playing ? <Pause /> : <Play />}
            </Icon>
            <div>
              <small>
                {t('Bonze Cafe walkthrough ·')} {step} / {exampleLines.length}
              </small>
              <div>{t(exampleLines[step - 1])}</div>
            </div>
            <Icon
              title={t('End demo')}
              onClick={() => {
                setStep(0)
                play(false)
              }}
            >
              <X size={18} />
            </Icon>
          </div>
        ) : (
          <form
            className="capture"
            onSubmit={(e) => {
              e.preventDefault()
              submit(input)
            }}
          >
            {(listening || busy || partial) && (
              <div className="caption">
                <AudioLines size={17} />
                <span dir="auto">{partial || (busy ? t('Updating the canvas…') : t('Listening…'))}</span>
                {busy && <LoaderCircle size={16} className="spin" />}
              </div>
            )}
            <button
              aria-label={listening ? t('Stop listening') : t('Start speaking')}
              type="button"
              title={
                browserMode(config) ? t('Browser speech recognition') : t('Speak with') + ' ' + config.speech
              }
              className={'speak ' + (listening ? 'live' : '')}
              disabled={switching}
              onClick={speak}
            >
              {listening ? <Square size={15} fill="currentColor" /> : <AudioLines size={21} />}
              <span>{listening ? t('Stop listening') : t('Start speaking')}</span>
            </button>
            <div className="sep" />
            <input
              ref={inputRef}
              disabled={switching}
              aria-label={t('Describe a requirement')}
              dir="auto"
              placeholder={t('Or type a requirement...')}
              value={input}
              maxLength={8000}
              onChange={(e) => type(e.target.value)}
            />
            <button className="icon submit" title={t('Send requirement')} disabled={!input.trim()}>
              <ArrowUp size={21} />
            </button>
          </form>
        ))}
      {message && (
        <div className="toast" role="status">
          {t(message)}
        </div>
      )}
      {panel && (
        <aside className={'panel ' + panel} key={panel + focus}>
          <div className="row panelHead">
            <h2>{t(panelNames[panel])}</h2>
            <Icon title={t('Close panel')} onClick={() => show('')}>
              <X size={19} />
            </Icon>
          </div>
          <div className="panelBody stack">
            {panel === 'add' && (
              <div className="grid">
                {kinds.map((k) => {
                  const I = icons[k]
                  return (
                    <button key={k} onClick={() => add(k)}>
                      <I size={18} />
                      {k === 'kitchen' ? t('Kitchen') : t(names[k])}
                    </button>
                  )
                })}
              </div>
            )}
            {panel === 'addPage' && (
              <div className="grid">
                {pageTypes.map((k) => {
                  const I = pageIcons[k]
                  return (
                    <button key={k} onClick={() => addScreen(k)}>
                      <I size={18} />
                      {t(pageNames[k])}
                    </button>
                  )
                })}
              </div>
            )}
            {panel === 'roles' && (
              <RolesPanel
                g={g}
                change={change}
                readOnly={viewer || !!step || !!replay}
                role={role}
                setRole={setRole}
                inspect={focusOn}
              />
            )}
            {panel === 'details' && spot && (
              <PageInspector
                g={g}
                id={focus}
                change={change}
                readOnly={viewer || !!step || !!replay}
                inspect={inspect}
                preview={(page) => setPrototype({ page })}
                notify={notify}
                remove={removeItem}
              />
            )}
            {panel === 'group' && (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  change((g) => ({
                    ...g,
                    nodes: g.nodes.map((n) =>
                      group.includes(n.id) && !n.locked ? { ...n, group: query.trim() } : n,
                    ),
                  }))
                  show('')
                }}
              >
                <p>
                  {group.length}{' '}
                  {t('selected. Grouped cards move together. Leave the name empty to ungroup.')}
                </p>
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('Group name')}
                  maxLength={100}
                />
                <button className="primary">{t('Apply')}</button>
              </form>
            )}
            {panel === 'find' && (
              <>
                <input
                  placeholder={t('Search the canvas')}
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {view === 'app' &&
                  (g.app?.pages ?? [])
                    .filter((pg) =>
                      [pg.name, t(pg.name), t(pageNames[pg.type]), pg.detail, ...pg.blocks.map((b) => b.title)]
                        .join(' ')
                        .toLowerCase()
                        .includes(query.toLowerCase()),
                    )
                    .map((pg) => {
                      const I = pageIcons[pg.type]
                      return (
                        <button className="listItem" key={pg.id} onClick={() => focusOn(pg.id)}>
                          <I size={18} />
                          {t(pg.name)}
                          <ChevronRight size={16} />
                        </button>
                      )
                    })}
                {view === 'ops' &&
                  g.nodes
                  .filter((n) =>
                    (n.name + ' ' + t(n.name) + ' ' + t(names[n.kind]) + ' ' + n.kind + ' ' + n.detail)
                      .toLowerCase()
                      .includes(query.toLowerCase()),
                  )
                  .map((n) => (
                    <button className="listItem" key={n.id} onClick={() => focusOn(n.id)}>
                      <Art n={n} />
                      {t(n.name)}
                      <ChevronRight size={16} />
                    </button>
                  ))}
              </>
            )}
            {panel === 'projects' && (
              <>
                <label>
                  {t('Project name')}
                  <Editable
                    value={t(p.name)}
                    update={(name) => {
                      if (name.trim()) {
                        save({ ...p, name: name.trim() })
                        setList(list.map((x) => (x.id === p.id ? { ...x, name } : x)))
                      }
                    }}
                  />
                </label>
                <button
                  className="primary"
                  onClick={() =>
                    switchTo(undefined, { name: t('Untitled project'), graph: empty() }).catch(trouble)
                  }
                >
                  <FilePlus2 size={17} />
                  {t('New project')}
                </button>
                <button className="btn" onClick={() => fileRef.current?.click()}>
                  <Upload size={16} />
                  {t('Import project')}
                </button>
                <input
                  type="file"
                  accept=".json"
                  hidden
                  ref={fileRef}
                  onChange={async (e) => {
                    const f = e.target.files?.[0]
                    if (!f) return
                    try {
                      const obj = projectSchema.parse(JSON.parse(await f.text()))
                      await switchTo(undefined, obj)
                    } catch {
                      notify('Choose a valid Forma project JSON file.')
                    }
                  }}
                />
                <h3>{t('Saved projects')}</h3>
                {list.map((row) => (
                  <button
                    className="listItem"
                    onClick={() => (row.id === p.id ? show('') : switchTo(row.id).catch(trouble))}
                    key={row.id}
                  >
                    <FolderOpen size={18} />
                    {t(row.name)}
                    {row.id === p.id && <Check size={16} />}
                  </button>
                ))}
                <button className="danger btn" onClick={() => show('delete')}>
                  <Trash2 size={16} />
                  {t('Delete current project')}
                </button>
              </>
            )}
            {panel === 'delete' && (
              <>
                <p>
                  {t('Deleting “')}
                  {p.name}
                  {t(
                    '” permanently removes its diagram, transcript and version history. Viewer links will stop working.',
                  )}
                </p>
                <button
                  className="danger btn"
                  onClick={async () => {
                    try {
                      await chain.current
                      await api('projects/' + p.id, undefined, 'DELETE')
                      location.reload()
                    } catch (e) {
                      trouble(e)
                    }
                  }}
                >
                  {t('Delete permanently')}
                </button>
                <button className="btn" onClick={() => show('projects')}>
                  {t('Cancel')}
                </button>
              </>
            )}
            {panel === 'details' && selected && (
              <>
                <div className="row">
                  {card ? (
                    <Art n={card} />
                  ) : (
                    <div className="art">
                      <GitFork />
                    </div>
                  )}
                  <div>
                    <small>{card ? t(names[card.kind]) : t('Connection')}</small>
                    <h2 dir="auto">{t(selected.name)}</h2>
                  </div>
                  {!viewer && !step && !replay && (
                    <Icon
                      title={selected.locked ? t('Unlock') : t('Lock against changes')}
                      active={selected.locked}
                      onClick={() => editItem({ locked: !selected.locked })}
                    >
                      {selected.locked ? <Lock size={18} /> : <Unlock size={18} />}
                    </Icon>
                  )}
                </div>
                {edge && (
                  <div className="row endpoints" dir="ltr">
                    {[edge.from, edge.to].map((id, i) => (
                      <React.Fragment key={id}>
                        {i > 0 && <ArrowRight size={16} />}
                        <button onClick={() => focusOn(id)}>
                          {t(g.nodes.find((n) => n.id === id)?.name ?? '')}
                        </button>
                      </React.Fragment>
                    ))}
                  </div>
                )}
                <fieldset className="stack" disabled={viewer || selected.locked || !!step || !!replay}>
                  <label>
                    {t('Name')}
                    <Editable
                      value={t(selected.name)}
                      update={(name) => name.trim() && editItem({ name: name.trim() })}
                    />
                  </label>
                  {card && (
                    <label>
                      {t('Card type')}
                      <select value={card.kind} onChange={(e) => editItem({ kind: e.target.value as Kind })}>
                        {kinds.map((k) => (
                          <option value={k} key={k}>
                            {k === 'kitchen' ? t('Kitchen') : t(names[k])}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label>
                    {t('Details and business rules')}
                    <Editable area value={t(selected.detail)} update={(detail) => editItem({ detail })} />
                  </label>
                  <div className="stack tight">
                    <h3>{t('Data fields')}</h3>
                    {selected.fields.map((f, i) => (
                      <div className="fieldEditor" key={i}>
                        <div className="row tight">
                          <Editable
                            value={t(f.name)}
                            update={(name) =>
                              name.trim() &&
                              editItem({
                                fields: selected.fields.map((x, j) => (j === i ? { ...x, name } : x)),
                              })
                            }
                          />
                          <Editable
                            value={t(f.value)}
                            update={(value) =>
                              editItem({
                                fields: selected.fields.map((x, j) => (j === i ? { ...x, value } : x)),
                              })
                            }
                          />
                          {!viewer && (
                            <Icon
                              title={t('Remove field')}
                              onClick={() => editItem({ fields: selected.fields.filter((_, j) => i !== j) })}
                            >
                              <X size={16} />
                            </Icon>
                          )}
                        </div>
                        <div className="row tight">
                          <select
                            aria-label={t('Type')}
                            value={f.type ?? ''}
                            onChange={(e) =>
                              editItem({
                                fields: selected.fields.map((x, j) =>
                                  i === j
                                    ? { ...x, type: (e.target.value || undefined) as typeof f.type }
                                    : x,
                                ),
                              })
                            }
                          >
                            <option value="">{t('Type')}</option>
                            {['Text', 'Number', 'Date', 'Boolean', 'Reference'].map((type) => (
                              <option value={type} key={type}>
                                {t(type)}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label={t('Required')}
                            value={String(f.required ?? '')}
                            onChange={(e) =>
                              editItem({
                                fields: selected.fields.map((x, j) =>
                                  i === j
                                    ? {
                                        ...x,
                                        required:
                                          e.target.value === '' ? undefined : e.target.value === 'true',
                                      }
                                    : x,
                                ),
                              })
                            }
                          >
                            <option value="">{t('Unspecified')}</option>
                            <option value="true">{t('Required')}</option>
                            <option value="false">{t('Optional')}</option>
                          </select>
                        </div>
                        <label>
                          {t('Rule or format')}
                          <Editable
                            value={f.rule ?? ''}
                            update={(rule) =>
                              editItem({
                                fields: selected.fields.map((x, j) => (i === j ? { ...x, rule } : x)),
                              })
                            }
                          />
                        </label>
                      </div>
                    ))}
                    {!viewer && selected.fields.length < FIELD_LIMIT && (
                      <button
                        className="btn"
                        onClick={() =>
                          editItem({
                            fields: [
                              ...selected.fields,
                              { name: t('Field') + ' ' + (selected.fields.length + 1), value: '' },
                            ],
                          })
                        }
                      >
                        <Plus size={15} />
                        {t('Add field')}
                      </button>
                    )}
                  </div>
                </fieldset>
                {card &&
                  g.edges
                    .filter((e) => e.from === card.id || e.to === card.id)
                    .map((e) => (
                      <button key={e.id} className="relation" onClick={() => inspect(e.id)}>
                        <span>
                          <strong>{t(e.name)}</strong> {e.from === card.id ? t('to') : t('from')}{' '}
                          {t(g.nodes.find((n) => n.id === (e.from === card.id ? e.to : e.from))?.name ?? '')}
                          <p>{e.fields.map((f) => t(f.name) + ' ' + t(f.value)).join(' · ')}</p>
                        </span>
                        <ChevronRight size={16} />
                      </button>
                    ))}
                {p.graph.log
                  .filter((s) => selected.sources.includes(s.id))
                  .map((s) => (
                    <blockquote key={s.id} dir="auto">
                      {s.mode === 'example' ? t(s.text) : s.text}
                    </blockquote>
                  ))}
                {!viewer && !selected.locked && !step && !replay && (
                  <button className="btn danger" onClick={removeItem}>
                    <Trash2 size={16} />
                    {t('Delete')} {card ? t('card') : t('connection')}
                  </button>
                )}
              </>
            )}
            {panel === 'history' && (
              <>
                {versions.length > 0 && (
                  <button
                    className="primary"
                    disabled={listening || busy || !!step}
                    onClick={() => replayHistory().catch(trouble)}
                  >
                    <Play size={15} />
                    {t('Replay session')}
                  </button>
                )}
                <p>
                  {t(
                    'Each saved update creates a new revision. Restoring a revision keeps your current one in history.',
                  )}
                </p>
                <strong>
                  {t('Current version ·')} {rev.current}
                </strong>
                {versions.length === 0 && <p>{t('No earlier versions yet.')}</p>}
                {versions.map((v) => (
                  <button
                    className="listItem"
                    key={v.rev}
                    title={t('Restore revision')}
                    onClick={async () => {
                      try {
                        const old = await api('projects/' + p.id + '/history/' + v.rev)
                        change(() => old.graph)
                        show('')
                        fit(old.graph)
                        notify(t('Restored version') + ' ' + v.rev)
                      } catch (e) {
                        trouble(e)
                      }
                    }}
                  >
                    <History size={16} />v{v.rev} ·{' '}
                    {new Date(v.created).toLocaleString(document.documentElement.lang)}
                    <RotateCcw size={16} />
                  </button>
                ))}
              </>
            )}
            {panel === 'share' && (
              <>
                <h3>{t('Live view')}</h3>
                <p>
                  {t(
                    'Anyone with this link can watch this canvas and inspect its cards. Transcripts, questions and editing controls stay private. Creating a new link revokes earlier links.',
                  )}
                </p>
                {link && <CopyLink value={link} notify={notify} />}
                <button
                  className="primary"
                  onClick={async () => {
                    try {
                      await chain.current
                      const r = await api('projects/' + p.id + '/share', {})
                      setLink(location.origin + '/#view=' + r.share)
                    } catch (e) {
                      trouble(e)
                    }
                  }}
                >
                  <Link2 size={16} />
                  {link ? t('Replace link') : t('Create viewer link')}
                </button>
                <button
                  className="btn"
                  onClick={async () => {
                    try {
                      await api('projects/' + p.id + '/share', { revoke: true })
                      setLink('')
                      notify('Viewer access revoked.')
                    } catch (e) {
                      trouble(e)
                    }
                  }}
                >
                  <Unlink size={16} />
                  {t('Revoke viewer access')}
                </button>
              </>
            )}
            {panel === 'transcript' && (
              <>
                <p>
                  {g.log.length} {t('statements ·')}{' '}
                  {config.hasKey ? config.engine : t('Local interpretation')}
                </p>
                {g.log.map((s, i) => (
                  <div className="statement stack tight" key={s.id}>
                    <small>
                      S{i + 1} · {t(s.mode)} ·{' '}
                      {new Date(s.time).toLocaleTimeString(document.documentElement.lang)}
                    </small>
                    <div dir="auto">{s.mode === 'example' ? t(s.text) : s.text}</div>
                    <div className="refs">
                      {[...g.nodes, ...g.edges, ...(g.app?.pages ?? [])]
                        .filter((n) => n.sources.includes(s.id))
                        .map((n) => (
                          <button key={n.id} onClick={() => focusOn(n.id)}>
                            {t(n.name)}
                          </button>
                        ))}
                    </div>
                  </div>
                ))}
                {!g.log.length && (
                  <p>{t('Start speaking or type a requirement to capture your first statement.')}</p>
                )}
                <button className="btn" onClick={() => show('brief')}>
                  {t('Review requirements')}
                  <ArrowRight size={16} />
                </button>
              </>
            )}
            {panel === 'brief' && (
              <>
                <div className="row">
                  <button className="btn" onClick={() => show('questions')}>
                    {unresolved.length} {t('open questions')}
                  </button>
                  <button className="primary" onClick={() => show('export')}>
                    {t('Export')}
                  </button>
                </div>
                <Brief p={p} />
              </>
            )}
            {panel === 'questions' && (
              <>
                {!p.graph.questions.length && <p>{t('No questions recorded.')}</p>}
                {p.graph.questions.map((q) => (
                  <div key={q.id} className="stack tight">
                    <h3>
                      {q.subject && t(g.nodes.find((n) => n.id === q.subject)?.name ?? '')} {t(q.text)}
                    </h3>
                    <p dir="auto">{p.graph.log.find((s) => s.id === q.source)?.text}</p>
                    <label>
                      {t('Answer')}
                      <Editable
                        area
                        value={q.answer ?? ''}
                        update={(answer) =>
                          change((g) => ({
                            ...g,
                            questions: g.questions.map((x) => (x.id === q.id ? { ...x, answer } : x)),
                          }))
                        }
                      />
                    </label>
                  </div>
                ))}
                <button className="btn" onClick={() => show('brief')}>
                  {t('Back to brief')}
                </button>
              </>
            )}
            {panel === 'export' && (
              <>
                <h3>{t('Requirements brief')}</h3>
                {['pdf', 'md', 'png', 'svg', 'json'].map((format, i) => (
                  <React.Fragment key={format}>
                    {i === 2 && <h3>{t('Canvas')}</h3>}
                    {i === 4 && <h3>{t('Editable project')}</h3>}
                    <button
                      className="listItem"
                      disabled={!!draft}
                      onClick={() => runExport(format).catch(trouble)}
                    >
                      <Download size={17} />
                      {t(
                        ['Print / Save as PDF', 'Markdown (.md)', 'PNG image', 'SVG image', 'Project JSON'][
                          i
                        ],
                      )}
                    </button>
                  </React.Fragment>
                ))}
                <p>
                  {t(
                    'The project file includes the original statements and open questions. It excludes credentials.',
                  )}
                </p>
              </>
            )}
            {panel === 'help' && (
              <>
                <h3>{t('Capture an idea')}</h3>
                <p>
                  {t(
                    'Use the microphone or press / to type. Try “Add a warehouse” or “The second branch receives 5 kg of sweets.” Connect an AI model in Settings for full language understanding.',
                  )}
                </p>
                <h3>{t('Explore and edit')}</h3>
                <p>
                  {t(
                    'Click a card or a delivery to inspect its data. Double-click a title to rename and lock it. Drag cards to move them. Select Connect and drag between ports to draw a flow.',
                  )}
                </p>
                <h3>{t('Shortcuts')}</h3>
                {[
                  'V · Select',
                  'H · Pan',
                  'A · Add a card',
                  '0 · Fit canvas',
                  'Delete · Remove selection',
                  'P · Sketch',
                  'Ctrl / ⌘ Shift Z · Redo',
                  'Ctrl / ⌘ Z · Undo',
                  'Esc · Close panel',
                ].map((s) => (
                  <div className="key" key={s}>
                    {t(s)}
                  </div>
                ))}
              </>
            )}
            {panel === 'settings' && (
              <>
                <h3>{t('Canvas')}</h3>
                <label className="toggle">
                  {t('Animate flows')}
                  <input type="checkbox" checked={anim} onChange={() => set({ anim: !anim })} />
                </label>
                <label className="toggle">
                  {t('Follow new requirements')}
                  <input type="checkbox" checked={follow} onChange={() => setFollow(!follow)} />
                </label>
                {data.user.admin ? (
                  <ProviderForm config={config} save={setConfig} notify={notify} stats={stat.current} />
                ) : (
                  <p>{t('Your administrator manages AI providers.')}</p>
                )}
              </>
            )}
            {panel === 'account' && (
              <>
                <h3>{data.guest ? t('Personal preview') : data.user.name}</h3>
                <p>
                  {deviceOnly
                    ? t('Projects and history are saved in this browser. Export projects before clearing site data.')
                    : data.guest
                    ? t(
                        'Projects are tied to this browser session. Configure an administrator on the server to enable private team accounts.',
                      )
                    : data.user.admin
                      ? t('Team administrator')
                      : t('Host')}
                </p>
                {data.user.admin && !data.guest && <Invite notify={notify} />}
                <button className="btn" onClick={() => show('projects')}>
                  <FolderOpen size={16} />
                  {t('Projects')}
                </button>
                <button className="btn" onClick={() => show('settings')}>
                  <Settings size={16} />
                  {t('Settings')}
                </button>
                {!data.guest && (
                  <button
                    className="btn"
                    onClick={() =>
                      api('logout', {})
                        .then(() => location.reload())
                        .catch(trouble)
                    }
                  >
                    <LogOut size={16} />
                    {t('Sign out')}
                  </button>
                )}
              </>
            )}
          </div>
        </aside>
      )}
      {prototype && (
        <Preview
          app={g.app ?? emptyApp()}
          name={p.name}
          page={prototype.page}
          role={role || undefined}
          onClose={() => setPrototype(null)}
        />
      )}
      {!viewer && (
        <div className="print">
          <Brief p={p} />
        </div>
      )}
    </main>
  )
}
function Editable({
  value,
  update,
  area = false,
}: {
  value: string
  update: (v: string) => void
  area?: boolean
}) {
  const [v, set] = useState(value)
  useEffect(() => set(value), [value])
  const props = {
    dir: 'auto',
    value: v,
    onChange: (e: any) => set(e.target.value),
    onBlur: () => {
      if (value !== v) {
        update(v)
        if (!v && !area) set(value)
      }
    },
    onKeyDown: (e: any) => {
      if (e.key === 'Enter' && !area) e.currentTarget.blur()
    },
  }
  return area ? <textarea rows={3} maxLength={2000} {...props} /> : <input maxLength={160} {...props} />
}
function CopyLink({ value, notify }: { value: string; notify: (s: string) => void }) {
  return (
    <div className="row">
      <input value={value} aria-label={t('Link')} readOnly onClick={(e) => e.currentTarget.select()} />
      <Icon
        title={t('Copy link')}
        onClick={() =>
          navigator.clipboard
            .writeText(value)
            .then(() => notify('Copied link.'))
            .catch(() => notify('Select the link to copy it.'))
        }
      >
        <Copy size={17} />
      </Icon>
    </div>
  )
}
function Invite({ notify }: { notify: (s: string) => void }) {
  const [link, setLink] = useState('')
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        try {
          const result = await api('invite', Object.fromEntries(new FormData(e.currentTarget)))
          setLink(location.origin + '/#invite=' + result.invite)
        } catch (e: any) {
          notify(e.message)
        }
      }}
    >
      <input name="email" type="email" placeholder={t('Host email')} required />
      <button className="btn">
        <UserPlus size={16} />
        {t('Create invitation')}
      </button>
      {link && <CopyLink value={link} notify={notify} />}
    </form>
  )
}
function Brief({ p }: { p: Project }) {
  return <Markdown text={brief(p)} />
}
createRoot(document.getElementById('root')!).render(<Root />)
