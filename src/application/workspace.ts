import { createStore } from 'zustand/vanilla'
import { createGraph, type Graph } from './graph'
import type { InvestigationCase, NodeTemplate, PropertyDefinition } from '../domain/model'
import { RevisionConflictError, type CaseDetails, type CaseSnapshot, type InvestigationRepositories } from './ports'

type Session = (run: (repositories: InvestigationRepositories) => Promise<void>) => Promise<void>
type Phase = 'draft' | 'initializing' | 'loading' | 'ready' | 'opening' | 'saving' | 'saved' | 'failed' | 'blocked'

interface Workspace {
  phase: Phase
  cases: InvestigationCase[]
  counts: Record<string, number>
  active?: CaseSnapshot
  graph?: Graph
  templates: NodeTemplate[]
  definitions: PropertyDefinition[]
  dashboard: boolean
  error?: string
  warning?: string
  conflict?: boolean
}

interface Preference {
  read(): string | null
  write(id?: string): void
}

const initial: Workspace = { phase: 'initializing', templates: [], definitions: [], cases: [], counts: {}, dashboard: true }

export function createWorkspace(session: Session, preference: Preference, startupError: (error: unknown) => string) {
  const store = createStore<Workspace>(() => initial)
  const { getState, setState } = store
  let repositories: InvestigationRepositories | undefined
  let release: (() => void) | undefined
  let generation = 0
  let lifetime = Promise.resolve()

  function attach(repo: InvestigationRepositories, data?: CaseSnapshot) {
    getState().graph?.dispose()
    if (!data) return undefined
    return createGraph(repo, data, (active, phase) => {
      const { counts, cases, active: previous } = getState()
      if (previous?.case.revision === active.case.revision) {
        setState({ active, phase })
        return
      }
      setState({
        active, phase,
        counts: { ...counts, [active.case.id]: active.nodes.length },
        cases: cases.map(item => item.id === active.case.id ? active.case : item)
          .sort((a, b) => b.updatedAt - a.updatedAt),
      })
    })
  }

  function busy() {
    const state = getState().graph?.feedback.getState()
    return !!(state?.pending || state?.invalid.length || state?.error)
  }

  function remember(id?: string) {
    try {
      preference.write(id)
    } catch {
      setState({ warning: 'Could not remember the last open case on this device.' })
    }
  }

  function stop() {
    getState().graph?.dispose()
    generation++
    repositories = undefined
    release?.()
    release = undefined
    setState(initial, true)
    return lifetime
  }

  function start() {
    if (release) return
    const current = ++generation
    const closed = new Promise<void>(resolve => { release = resolve })
    setState(initial, true)
    lifetime = lifetime.then(async () => {
      if (current !== generation) return
      try {
        await session(async repo => {
          if (current !== generation) return
          setState({ phase: 'loading' })
          let lastId: string | null = null
          try {
            lastId = preference.read()
          } catch {
            setState({ warning: 'Could not read the last open case preference.' })
          }
          const [cases, definitions, templates] = await Promise.all([
            repo.cases.list(), repo.propertyDefinitions.list(), repo.nodeTemplates.list(),
          ])
          const [active, counts] = await Promise.all([
            cases.some(item => item.id === lastId) && lastId ? repo.cases.load(lastId) : undefined,
            Promise.all(cases.map(async item => [item.id, await repo.nodes.count(item.id)] as const)),
          ])
          if (current !== generation) return
          if (lastId && !active) remember()
          repositories = repo
          setState({ phase: 'ready', cases, definitions, templates, graph: attach(repo, active), counts: Object.fromEntries(counts), active, dashboard: !active })
          await closed
        })
      } catch (error) {
        if (current !== generation) return
        getState().graph?.dispose()
        repositories = undefined
        release?.()
        release = undefined
        setState({ ...initial, phase: 'blocked', error: startupError(error) }, true)
      }
    })
  }

  function available() {
    return repositories && !busy() && ['ready', 'saved', 'failed'].includes(getState().phase)
  }

  async function command(phase: 'saving' | 'opening', action: (repo: InvestigationRepositories) => Promise<Partial<Workspace>>) {
    const repo = repositories
    if (!repo || !available() || getState().conflict) return false
    const current = generation
    setState({ phase, error: undefined })
    try {
      const changes = await action(repo)
      if (current !== generation || repo !== repositories) return false
      if ('active' in changes) changes.graph = attach(repo, changes.active)
      setState({ ...changes, phase: phase === 'saving' ? 'saved' : 'ready' })
      if ('active' in changes) remember(changes.active?.case.id)
      return true
    } catch (error) {
      if (current !== generation || repo !== repositories) return false
      const conflict = error instanceof RevisionConflictError
      const message = phase === 'saving' ? 'Could not save changes. Check local storage space and try again.'
        : 'Could not open this case. Retry or reload the workspace.'
      setState({ phase: 'failed', conflict, error: conflict
        ? 'This case changed. Copy any edits you need, then reload before trying again.' : message })
      return false
    }
  }

  function open(id: string) {
    return command('opening', async repo => {
      const active = await repo.cases.load(id)
      if (!active) throw new Error('Missing case')
      return { active, dashboard: false }
    })
  }

  function save(details: CaseDetails, record?: InvestigationCase) {
    if (!details.name.trim()) return Promise.resolve(false)
    return command('saving', async repo => {
      const saved = record
        ? await repo.cases.update(record.id, record.revision, details)
        : await repo.cases.create(details)
      const { cases, counts, active } = getState()
      const updated = [saved, ...cases.filter(item => item.id !== saved.id)]
        .sort((a, b) => b.updatedAt - a.updatedAt)
      if (!record) {
        // A newly committed case has no associated records yet.
        return {
          cases: updated, counts: { ...counts, [saved.id]: 0 }, dashboard: false,
          active: { case: saved, nodes: [], relationships: [], evidenceReferences: [] },
        }
      }
      return { cases: updated, active: active?.case.id === saved.id ? { ...active, case: saved } : active }
    })
  }

  function remove(record: InvestigationCase) {
    return command('saving', async repo => {
      await repo.cases.delete(record.id, record.revision)
      const { cases, counts, active } = getState()
      const remaining = { ...counts }
      delete remaining[record.id]
      return {
        cases: cases.filter(item => item.id !== record.id), counts: remaining, dashboard: true,
        active: active?.case.id === record.id ? undefined : active,
      }
    })
  }

  function navigate(dashboard: boolean) {
    if (!available() || getState().conflict) return
    dismissError()
    if (dashboard || getState().active) setState({ dashboard })
  }

  function dismissError() {
    if (getState().phase === 'failed' && !getState().conflict) setState({ phase: 'ready', error: undefined })
  }

  return { store, start, stop, open, save, remove, navigate, dismissError }
}

export type WorkspaceController = ReturnType<typeof createWorkspace>
