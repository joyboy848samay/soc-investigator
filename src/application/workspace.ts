import { createStore } from 'zustand/vanilla'
import { createGraph, type Graph } from './graph'
import type { InvestigationCase, NodeTemplate, PropertyDefinition, QueryLibraryRecord } from '../domain/model'
import { RevisionConflictError, type CaseDetails, type CaseSnapshot, type InvestigationRepositories } from './ports'
import type { ScenarioId } from '../devtools/scenarios'
import type { AnalystConclusion } from '../domain/model'
import { emptyConclusion } from '../domain/conclusion'
import { validateConclusion } from '../domain/validation'

type Session = (run: (repositories: InvestigationRepositories) => Promise<void>) => Promise<void>
type Phase = 'exporting' | 'draft' | 'initializing' | 'loading' | 'ready' | 'opening' | 'saving' | 'saved' | 'failed' | 'blocked'

export type OutputPage = 'IOC collection' | 'Observations' | 'Significant events' | 'Attachments' | 'Timeline'
export type Page = OutputPage | 'Investigation Analysis' | 'Property library' | 'Node templates' | 'Query Library' | 'Backup and settings' | 'Developer Tools'

interface Workspace {
  page?: Page
  focusId?: string
  phase: Phase
  cases: InvestigationCase[]
  counts: Record<string, number>
  active?: CaseSnapshot
  graph?: Graph
  templates: NodeTemplate[]
  definitions: PropertyDefinition[]
  queryLibrary: QueryLibraryRecord[]
  dashboard: boolean
  error?: string
  warning?: string
  conflict?: boolean
}

interface Preference {
  read(): string | null
  write(id?: string): void
}

const initial: Workspace = { phase: 'initializing', templates: [], definitions: [], queryLibrary: [], cases: [], counts: {}, dashboard: true }

export function createWorkspace(session: Session, preference: Preference, startupError: (error: unknown) => string) {
  const store = createStore<Workspace>(() => initial)
  const { getState, setState } = store
  let repositories: InvestigationRepositories | undefined
  let release: (() => void) | undefined
  let generation = 0
  let lifetime = Promise.resolve()

  let commandRunning = false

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
    }, (specialPage) => specialPage === 'conclusion'
      ? !commandRunning && !getState().conflict && ['ready', 'saved', 'failed'].includes(getState().phase)
      : specialPage === 'analysis'
        ? !commandRunning && !getState().conflict && getState().page === 'Investigation Analysis' && ['ready', 'saved', 'failed'].includes(getState().phase)
        : specialPage === 'ioc'
          ? !commandRunning && !getState().conflict && getState().page === 'IOC collection' && ['ready', 'saved', 'failed'].includes(getState().phase)
          : specialPage === true
            ? !commandRunning && !getState().conflict && ((!getState().dashboard && !getState().page)
              || getState().page === 'Attachments' || getState().page === 'IOC collection')
            : !commandRunning && ((!getState().dashboard && !getState().page)
              || (!!specialPage && getState().page === 'Attachments')))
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
    commandRunning = false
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
          const [cases, definitions, templates, queryLibrary] = await Promise.all([
            repo.cases.list(), repo.propertyDefinitions.list(), repo.nodeTemplates.list(), repo.queryLibrary.list(),
          ])
          const [active, counts] = await Promise.all([
            cases.some(item => item.id === lastId) && lastId ? repo.cases.load(lastId) : undefined,
            Promise.all(cases.map(async item => [item.id, await repo.nodes.count(item.id)] as const)),
          ])
          if (current !== generation) return
          if (lastId && !active) remember()
          repositories = repo
          setState({ phase: 'ready', cases, definitions, templates, queryLibrary, graph: attach(repo, active), counts: Object.fromEntries(counts), active, dashboard: !active })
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
    return !!repositories && !commandRunning && !busy() && ['ready', 'saved', 'failed'].includes(getState().phase)
  }

  async function command(phase: 'saving' | 'opening', action: (repo: InvestigationRepositories) => Promise<Partial<Workspace>>) {
    const repo = repositories
    if (!repo || !available() || getState().conflict) return false
    const current = generation
    commandRunning = true
    setState({ phase, error: undefined })
    try {
      const changes = await action(repo)
      if (current !== generation || repo !== repositories) return false
      commandRunning = false
      if ('active' in changes) {
        changes.page = undefined
        changes.focusId = undefined
        changes.graph = attach(repo, changes.active)
      }
      setState({ ...changes, phase: phase === 'saving' ? 'saved' : 'ready' })
      if ('active' in changes) remember(changes.active?.case.id)
      return true
    } catch (error) {
      if (current !== generation || repo !== repositories) return false
      commandRunning = false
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

  async function reloadActive() {
    const repo = repositories
    const id = getState().active?.case.id
    if (!repo || !id || commandRunning) return Promise.resolve(false)
    const current = generation
    commandRunning = true
    setState({ phase: 'opening', error: undefined })
    try {
      const active = await repo.cases.load(id)
      if (!active) throw new Error('Missing case')
      if (current !== generation || repo !== repositories) return false
      commandRunning = false
      setState({ active, graph: attach(repo, active), dashboard: false, page: undefined, focusId: undefined,
        conflict: false, error: undefined, phase: 'ready' })
      return true
    } catch {
      if (current !== generation || repo !== repositories) return false
      commandRunning = false
      setState({ phase: 'failed', error: 'Could not reload this case. Retry or return to Cases.' })
      return false
    }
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
        active: { attachments: [], case: saved, nodes: [], relationships: [], evidenceReferences: [], conclusion: saved.conclusion!, checklist: saved.checklist ?? [], documents: saved.analysisDocuments!, presentation: { id: saved.id, caseId: saved.id, timelineNodeIds: [], eventDetails: [], createdAt: saved.createdAt, updatedAt: saved.updatedAt } },
        }
      }
      if (active?.case.id !== saved.id) return { cases: updated }
      return { cases: updated, active: { ...active, case: saved } }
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
        ...(active?.case.id === record.id ? { active: undefined } : {}),
      }
    })
  }

  function saveConclusion(record: InvestigationCase, conclusion: AnalystConclusion) {
    validateConclusion(conclusion)
    const active = getState().active
    if (active?.case.id === record.id) {
      const graph = getState().graph
      if (!graph) return Promise.resolve(false)
      if (!graph.conclusion(conclusion)) return Promise.resolve(false)
      const feedback = graph.feedback
      return (async () => {
        await graph.flush()
        return !feedback.getState().error
      })()
    }
    return command('saving', async repo => {
      const current = getState().cases.find(item => item.id === record.id)
      if (!current) throw new Error('Case no longer exists')
      const saved = await repo.commitGraph(current.id, current.revision, {
        conclusion: { before: current.conclusion ?? emptyConclusion(), after: conclusion },
      })
      return { cases: getState().cases.map(item => item.id === saved.id ? saved : item) }
    })
  }

  function navigate(dashboard: boolean) {
    if (!available() || getState().conflict) return
    dismissError()
    if (dashboard || getState().active) setState({ dashboard, page: undefined, focusId: undefined })
  }

  function dismissError() {
    if (getState().phase === 'failed' && !getState().conflict) setState({ phase: 'ready', error: undefined })
  }

  function visit(page: Page) {
    if (!available() || getState().conflict) return
    dismissError()
    setState({ page, focusId: undefined })
  }

  function focus(id: string) {
    if (!available() || !getState().active?.nodes.some(node => node.id === id)) return
    setState({ page: undefined, dashboard: false, focusId: id })
  }

  function definition(item: PropertyDefinition, action: 'create' | 'update' | 'delete') {
    return command('saving', async repo => {
      const remaining = getState().definitions.filter(field => field.id !== item.id)
      if (action === 'delete') await repo.propertyDefinitions.delete(item.id)
      else remaining.unshift(await repo.propertyDefinitions[action](item))
      return { definitions: remaining }
    })
  }

  function template(item: NodeTemplate, action: 'create' | 'update' | 'delete') {
    return command('saving', async repo => {
      const remaining = getState().templates.filter(template => template.id !== item.id)
      if (action === 'delete') await repo.nodeTemplates.delete(item.id)
      else remaining.unshift(await repo.nodeTemplates[action](item))
      return { templates: remaining }
    })
  }

  function query(item: QueryLibraryRecord, action: 'create' | 'update' | 'delete') {
    return command('saving', async repo => {
      const remaining = getState().queryLibrary.filter(record => record.id !== item.id)
      if (action === 'delete') await repo.queryLibrary.delete(item.id, item.revision)
      else remaining.unshift(await repo.queryLibrary[action](item))
      return { queryLibrary: remaining }
    })
  }

  async function exportBackup() {
    const repo = repositories
    const { graph, conflict } = getState()
    const pending = graph?.feedback.getState()
    if (!repo || commandRunning || conflict || pending?.invalid.length || pending?.error) {
      throw new Error('Resolve pending changes before exporting.')
    }
    const current = generation
    commandRunning = true
    try {
      if (pending?.pending) await graph?.flush()
      if (current !== generation || repo !== repositories) throw new Error('Workspace closed')
      if (busy()) throw new Error('Resolve pending changes before exporting.')
      const previous = getState().phase
      setState({ phase: 'exporting' })
      try {
        const json = await repo.exportBackup()
        if (current !== generation || repo !== repositories) throw new Error('Workspace closed')
        return json
      } finally {
        if (current === generation && repo === repositories) setState({ phase: previous })
      }
    } finally {
      if (current === generation) commandRunning = false
    }
  }

  function restoreBackup(json: string) {
    return command('saving', async repo => {
      const data = await repo.restoreBackup(json)
      const counts = Object.fromEntries(data.cases.map(item => [item.id, 0]))
      for (const node of data.nodes) counts[node.caseId]++
      return {
        counts, cases: data.cases.sort((a, b) => b.updatedAt - a.updatedAt), queryLibrary: data.queryLibrary ?? getState().queryLibrary,
        active: undefined, dashboard: true, definitions: data.propertyDefinitions, templates: data.nodeTemplates,
      }
    })
  }

  async function generateScenario(id: ScenarioId) {
    const repo = repositories
    if (!repo || !available() || getState().conflict) throw new Error('Workspace is not ready for scenario generation.')
    const { buildScenario, scenarios } = await import('../devtools/scenarios')
    const definition = scenarios.find(item => item.id === id)
    if (!definition) throw new Error('Unknown developer scenario.')
    const current = generation
    commandRunning = true
    setState({ phase: 'saving', error: undefined })
    let createdId: string | undefined
    try {
      const record = await repo.cases.create({ name: `[Synthetic] ${definition.name} ${new Date().toISOString()}`, description: definition.description, offenseReference: 'DEV-SYNTHETIC' })
      createdId = record.id
      const built = buildScenario(id, record.id)
      let revision = record.revision
      for (const node of built.nodes) revision = (await repo.nodes.create(record.id, revision, node)).revision
      for (const relationship of built.relationships) revision = (await repo.relationships.create(record.id, revision, relationship)).revision
      const active = await repo.cases.load(record.id)
      if (!active || current !== generation || repo !== repositories) throw new Error('Workspace closed during scenario generation.')
      commandRunning = false
      setState({ active, graph: attach(repo, active), dashboard: false, page: undefined, focusId: undefined, phase: 'ready' })
      return active.case.id
    } catch (error) {
      if (createdId) {
        try { const created = await repo.cases.get(createdId); if (created) await repo.cases.delete(created.id, created.revision) } catch { /* Preserve the original generation error. */ }
      }
      commandRunning = false
      setState({ phase: 'failed', error: (error as Error).message })
      throw error
    }
  }

  return {
    store, start, stop, open, reloadActive, save, saveConclusion, remove, navigate, dismissError, visit, focus,
    eventTypes: () => repositories?.eventTypes() ?? Promise.resolve([]),
    definition, template, query, exportBackup, restoreBackup, generateScenario,
  }
}

export type WorkspaceController = ReturnType<typeof createWorkspace>
