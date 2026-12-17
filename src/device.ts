import { openDB, type DBSchema } from 'idb'
import { sample, sampleProjectName, uid, projectSchema, type Project } from '../shared-code/model'

// Static deployments never need to probe /api or create a guest session.
export const deviceOnly =
  import.meta.env?.MODE !== 'server' &&
  import.meta.env?.VITE_FORMA_SERVER !== 'true' &&
  typeof document !== 'undefined'

type Summary = Omit<Project, 'graph'> & { updated: number }
type Revision = { id: string; rev: number; created: number }
interface Workspace extends DBSchema {
  projects: { key: string; value: Summary }
  graphs: { key: [string, number]; value: Project['graph'] }
  history: { key: [string, number]; value: Revision }
}
function openWorkspace() {
  return openDB<Workspace>('forma-workspace', 1, {
    upgrade(db) {
      db.createObjectStore('projects', { keyPath: 'id' })
      db.createObjectStore('graphs')
      db.createObjectStore('history', { keyPath: ['id', 'rev'] })
    },
  })
}
let workspace: ReturnType<typeof openWorkspace> | undefined
export async function projects(path: string, data: unknown, method: string) {
  const db = await (workspace ??= openWorkspace())
  const [, id = '', history, rev] = path.split('/')
  const tx = db.transaction(['projects', 'graphs', 'history'], 'readwrite')
  const list = tx.objectStore('projects'),
    graphs = tx.objectStore('graphs'),
    versions = tx.objectStore('history')
  const range = IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER])
  async function create(body: unknown) {
    const { name, graph } = projectSchema.parse(body)
    const summary = { id: uid(), name, rev: 1, updated: Date.now() }
    await list.add(summary)
    await graphs.add(graph, [summary.id, 1])
    return { ...summary, graph }
  }
  async function read(summary: Summary) {
    const graph = await graphs.get([summary.id, summary.rev])
    if (!graph) throw Error('Project unavailable.')
    return { ...summary, graph }
  }
  async function run() {
    if (path === 'init') {
      const summaries = (await list.getAll()).sort((a, b) => b.updated - a.updated)
      const project = summaries.length
        ? await read(summaries[0])
        : await create({ name: sampleProjectName, graph: sample() })
      return {
        guest: true,
        user: { name: 'Guest', admin: true },
        project,
        list: summaries.length ? summaries : [{ id: project.id, name: project.name, rev: 1 }],
      }
    }
    if (path === 'projects') return create(data)
    const current = await list.get(id)
    if (!current) throw Error('Project unavailable.')
    if (method === 'DELETE') {
      await graphs.delete(range)
      await versions.delete(range)
      await list.delete(id)
      return {}
    }
    if (method === 'PUT') {
      const { graph, name } = projectSchema.parse(data)
      if ((data as Project).rev !== current.rev)
        throw Error('Project changed in another tab. Export your changes before reloading.')
      const next = current.rev + 1
      await graphs.add(graph, [id, next])
      await versions.add({ id, rev: current.rev, created: Date.now() })
      await list.put({ id, name, rev: next, updated: Date.now() })
      if (next > 101) {
        await graphs.delete([id, next - 101])
        await versions.delete([id, next - 101])
      }
      return { rev: next }
    }
    if (history === 'history') {
      if (!rev) return (await versions.getAll(range)).reverse()
      return read({ ...current, rev: Number(rev) })
    }
    return read(current)
  }
  try {
    const result = await run()
    await tx.done
    return result
  } catch (error) {
    try {
      tx.abort()
    } catch {}
    await tx.done.catch(() => {})
    throw error
  }
}
