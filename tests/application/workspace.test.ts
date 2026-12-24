import Dexie from 'dexie'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createWorkspace, type WorkspaceController } from '../../src/application/workspace'
import type { InvestigationRepositories } from '../../src/application/ports'
import { withInvestigationPersistence } from '../../src/persistence/repositories'
import type { WorkspaceLockManager } from '../../src/platform/workspaceLock'

const details = { name: 'Synthetic case', description: 'Test record', offenseReference: 'SOC-002' }
let name: string
let remembered: string | undefined
let held: boolean
let workspace: WorkspaceController
let repo: InvestigationRepositories

const locks: WorkspaceLockManager = {
  async request<T>(name: string, options: LockOptions, callback: LockGrantedCallback<T>): Promise<Awaited<T>> {
    expect(options.mode).toBe('exclusive')
    if (held) return await callback(null)
    held = true
    try {
      return await callback({ name, mode: 'exclusive' })
    } finally {
      held = false
    }
  },
}

function controller() {
  return createWorkspace(run => withInvestigationPersistence(repositories => {
    repo = repositories
    return run(repositories)
  }, { name, locks }), {
    read: () => remembered ?? null,
    write: id => { remembered = id },
  }, error => String(error))
}

beforeEach(() => {
  name = crypto.randomUUID()
  remembered = undefined
  held = false
  workspace = controller()
})

afterEach(async () => {
  await workspace.stop()
  await Dexie.delete(name)
})

async function start() {
  workspace.start()
  await vi.waitFor(() => expect(workspace.store.getState().phase).toBe('ready'))
}

it('starts once, creates and edits, then reopens a consistent active snapshot', async () => {
  workspace.start()
  await start()
  const state = workspace.store.getState
  expect(state()).toMatchObject({ cases: [], dashboard: true })
  expect(await repo.propertyDefinitions.list()).toHaveLength(42)
  expect(await workspace.save(details)).toBe(true)
  const record = state().cases[0]!
  expect(state()).toMatchObject({ active: { case: record }, dashboard: false, phase: 'saved' })
  expect(remembered).toBe(record.id)
  workspace.navigate(true)
  const changes = { ...details, name: 'Renamed', description: 'Edited', offenseReference: null }
  expect(await workspace.save(changes, record)).toBe(true)
  expect(state().active?.case).toMatchObject({ ...changes, id: record.id, revision: 1 })
  await workspace.stop()
  expect(held).toBe(false)
  await start()
  expect(state().active?.case).toEqual(state().cases[0])
  expect(state().dashboard).toBe(false)
  expect(await workspace.open(record.id)).toBe(true)
  expect(await workspace.remove(state().cases[0]!)).toBe(true)
  expect(state()).toMatchObject({ cases: [], dashboard: true, active: undefined })
  expect(remembered).toBeUndefined()
  expect(await repo.cases.list()).toEqual([])
})

it('clears stale references and loads cases and counts after restart', async () => {
  await start()
  await workspace.save(details)
  const id = remembered!
  await workspace.stop()
  remembered = crypto.randomUUID()
  await start()
  expect(workspace.store.getState()).toMatchObject({ dashboard: true, counts: { [id]: 0 }, active: undefined })
  expect(remembered).toBeUndefined()
  await workspace.open(id)
  expect(remembered).toBe(id)
})

it('blocks competing workspaces and stale commands and retries with fresh data', async () => {
  await start()
  const contender = controller()
  try {
    contender.start()
    await vi.waitFor(() => expect(contender.store.getState().phase).toBe('blocked'))
    expect(await contender.save(details)).toBe(false)
    await workspace.save(details)
    await workspace.stop()
    expect(await workspace.save(details)).toBe(false)
    contender.start()
    await vi.waitFor(() => expect(contender.store.getState().phase).toBe('ready'))
    expect(contender.store.getState().cases).toHaveLength(1)
  } finally {
    await contender.stop()
  }
})

it('rejects blank names and simultaneous submissions before persistence', async () => {
  await start()
  const create = vi.spyOn(repo.cases, 'create')
  expect(await workspace.save({ ...details, name: '  ' })).toBe(false)
  const first = workspace.save(details)
  expect(workspace.store.getState().phase).toBe('saving')
  expect(await workspace.save(details)).toBe(false)
  expect(await first).toBe(true)
  expect(create).toHaveBeenCalledTimes(1)
})

it('keeps committed metadata on failed writes and allows explicit retry', async () => {
  await start()
  await workspace.save(details)
  const record = workspace.store.getState().cases[0]!
  vi.spyOn(repo.cases, 'update').mockRejectedValueOnce(new Error('storage failure'))
  expect(await workspace.save({ ...details, name: 'Pending' }, record)).toBe(false)
  expect(workspace.store.getState()).toMatchObject({ phase: 'failed', cases: [record], active: { case: record } })
  vi.spyOn(repo.cases, 'delete').mockRejectedValueOnce(new Error('delete failure'))
  expect(await workspace.remove(record)).toBe(false)
  expect(workspace.store.getState().cases).toEqual([record])
  expect(await workspace.remove(record)).toBe(true)
})

it('allows standalone IOC creation and history from its collection page', async () => {
  await start()
  await workspace.save(details)
  const record = workspace.store.getState().active!.case
  workspace.visit('IOC collection')
  const graph = workspace.store.getState().graph!
  expect(graph.standaloneIndicator({ id: '', dataType: 'ip', value: '192.0.2.77', description: 'Pilot source', source: 'Analyst' })).toBe(true)
  await graph.flush()
  expect(graph.feedback.getState().pending).toBe(false)
  expect(workspace.store.getState().active?.case.standaloneIndicators).toHaveLength(1)
  let indicators = (await repo.cases.load(record.id))?.case.standaloneIndicators ?? []
  expect(indicators).toHaveLength(1)
  expect(indicators[0]).toMatchObject({ dataType: 'ip', value: '192.0.2.77' })

  const indicator = indicators[0]!
  expect(graph.standaloneIndicator({ ...indicator, description: 'Edited note' }, indicator)).toBe(true)
  await graph.flush()
  expect((await repo.cases.load(record.id))?.case.standaloneIndicators?.[0]?.description).toBe('Edited note')
  graph.history('undo')
  await graph.flush()
  expect((await repo.cases.load(record.id))?.case.standaloneIndicators?.[0]?.description).toBe('Pilot source')
  graph.history('redo')
  await graph.flush()
  expect((await repo.cases.load(record.id))?.case.standaloneIndicators?.[0]?.description).toBe('Edited note')

  await workspace.stop()
  await start()
  expect(workspace.store.getState().active?.case.standaloneIndicators?.[0]?.value).toBe('192.0.2.77')
})

it('requires reload after a revision conflict', async () => {
  await start()
  await workspace.save(details)
  const record = workspace.store.getState().cases[0]!
  await repo.cases.update(record.id, record.revision, { ...details, name: 'Changed' })
  expect(await workspace.save(details, record)).toBe(false)
  expect(workspace.store.getState().conflict).toBe(true)
  expect(await workspace.remove(record)).toBe(false)
  expect(await repo.cases.get(record.id)).toMatchObject({ name: 'Changed' })
})

it('saves conclusions for inactive cases through the workspace and reflects them after opening', async () => {
  await start()
  await workspace.save(details)
  const first = workspace.store.getState().cases[0]!
  workspace.navigate(true)
  await workspace.save({ name: 'Second case', description: '', offenseReference: null })
  const conclusion = { verdict: 'False Positive' as const, summary: 'Expected maintenance activity.', reasoning: 'The timing matches the approved change window.', recommendations: 'Close the alert with the change reference.' }
  expect(await workspace.saveConclusion(first, conclusion)).toBe(true)
  expect(workspace.store.getState().cases.find(item => item.id === first.id)?.conclusion).toEqual(conclusion)

  await workspace.open(first.id)
  expect(workspace.store.getState().active?.conclusion).toEqual(conclusion)
  const revised = { ...conclusion, recommendations: 'Record the change window in the case notes.' }
  workspace.navigate(true)
  expect(await workspace.saveConclusion(workspace.store.getState().cases.find(item => item.id === first.id)!, revised)).toBe(true)
  expect(workspace.store.getState().active?.conclusion).toEqual(revised)
  expect((await repo.cases.load(first.id))?.conclusion).toEqual(revised)
})

it('reloads the active case after a graph conflict and restores navigation', async () => {
  await start()
  await workspace.save(details)
  const state = workspace.store.getState
  const record = state().active!.case
  const graph = state().graph!
  const event = graph.add({ x: 0, y: 0 })!
  graph.flush()
  await vi.waitFor(() => expect(state().phase).toBe('saved'))
  const freshRecord = state().active!.case
  await repo.cases.update(record.id, freshRecord.revision, { ...details, name: 'Changed elsewhere' })
  graph.update(event.id, { title: 'Local edit' })
  await vi.waitFor(() => expect(state().graph?.feedback.getState().conflict).toBe(true))
  expect(await workspace.reloadActive()).toBe(true)
  expect(state()).toMatchObject({ phase: 'ready', conflict: false, active: { case: { name: 'Changed elsewhere' } } })
  workspace.visit('Property library')
  expect(state().page).toBe('Property library')
  expect(state().active?.nodes).toHaveLength(1)
  expect(event.caseId).toBe(record.id)
})

it('guards navigation with drafts, publishes counts and isolates expired editors', async () => {
  await start()
  const state = workspace.store.getState
  await workspace.save(details)
  const first = state().graph!
  const caseId = state().active!.case.id
  const event = first.add({ x: 15, y: 25 })!
  first.update(event.id, { title: 'First event' }, 'title')
  workspace.navigate(true)
  expect(state().dashboard).toBe(false)
  first.flush()
  await vi.waitFor(() => expect(state().phase).toBe('saved'))
  expect(state().counts[caseId]).toBe(1)
  expect(state().cases[0]?.revision).toBe(2)
  first.invalid('title', true)
  expect(await workspace.save(details)).toBe(false)
  first.invalid('title', false)
  workspace.navigate(true)
  await workspace.save({ ...details, name: 'Other investigation' })
  expect(first.update(event.id, { title: 'Stale' })).toBe(false)
  expect(state().active?.nodes).toEqual([])
  await workspace.open(caseId)
  expect(state().active?.nodes[0]?.title).toBe('First event')
})

it('reconstructs a synthetic incident, preserves snapshots and replaces the workspace under lock', async () => {
  await start()
  const state = workspace.store.getState
  const ip = state().definitions.find(item => item.name === 'Source IP')!
  const template = {
    id: crypto.randomUUID(), name: 'Authentication', eventType: 'Logon', description: '',
    createdAt: 0, updatedAt: 0,
    fields: [{ definitionId: ip.id, name: ip.name, dataType: ip.dataType, semanticRole: ip.semanticRole }],
  }
  await workspace.template(template, 'create')
  await workspace.definition({ ...ip, name: 'Updated IP' }, 'update')
  await workspace.definition(ip, 'delete')
  await workspace.save(details)
  const graph = state().graph!
  const first = graph.add({ x: 0, y: 0 }, undefined, state().templates[0])!
  expect(first.properties[0]?.name).toBe('Source IP')
  graph.update(first.id, { title: 'Unusual sign-in', significant: true, eventTime: { kind: 'exact', utcMs: 123 } })
  graph.property(first.id, { ...first.properties[0]!, value: '203.0.113.45', ioc: { markedAt: 123 } })
  graph.evidence(first.id, { kind: 'siem-event', label: 'Logon', locator: 'SYN-1', description: '' })
  const child = graph.add({ x: 0, y: 0 }, first.id, template)!
  graph.update(child.id, { title: 'Repeated logon' })
  const copy = graph.copy(first.id, 'copyStructure')!
  const duplicate = graph.copy(first.id, 'duplicate')!
  expect(copy.properties.every(field => field.value === null)).toBe(true)
  expect(copy.eventTime.kind).toBe('unknown')
  expect(duplicate.properties[0]).toMatchObject({ value: '203.0.113.45', ioc: null })
  expect(duplicate.properties[1]?.value).toBeNull()
  expect(duplicate.significant).toBe(false)
  expect(duplicate.properties[0]?.id).not.toBe(first.properties[0]?.id)
  expect(state().active?.relationships).toHaveLength(1)
  await vi.waitFor(() => expect(state().phase).toBe('saved'))
  graph.history('undo')
  await vi.waitFor(() => expect(state().active?.nodes).toHaveLength(3))
  graph.history('redo')
  await vi.waitFor(() => expect(state().active?.nodes).toHaveLength(4))
  const backup = await workspace.exportBackup()
  await workspace.template(template, 'delete')
  expect(state().templates).toHaveLength(8)
  const restoring = workspace.restoreBackup(backup)
  expect(graph.remove(first.id)).toBe(false)
  expect(await restoring).toBe(true)
  expect(state().active).toBeUndefined()
  expect(state().templates).toHaveLength(9)
  expect(graph.remove(first.id)).toBe(false)
  expect(remembered).toBeUndefined()
  expect(JSON.parse(await workspace.exportBackup()).data).toEqual(JSON.parse(backup).data)
  await workspace.open(first.caseId)
  expect(state().graph?.feedback.getState().undo).toBe(false)
  expect(state().active?.relationships).toHaveLength(1)
})

it('rolls back all six stores on a late replacement failure and preserves the usable editor', async () => {
  await start()
  const empty = await workspace.exportBackup()
  await workspace.save(details)
  const graph = workspace.store.getState().graph!
  graph.add({ x: 0, y: 0 })
  await vi.waitFor(() => expect(workspace.store.getState().phase).toBe('saved'))
  const before = await workspace.exportBackup()
  const original = IDBObjectStore.prototype.clear
  const fault = vi.spyOn(IDBObjectStore.prototype, 'clear').mockImplementation(function (this: IDBObjectStore) {
    if (this.name === 'nodeTemplates') throw new Error('Injected failure')
    return original.call(this)
  })
  try {
    expect(await workspace.restoreBackup(empty)).toBe(false)
    expect(fault).toHaveBeenCalledTimes(6)
  } finally {
    fault.mockRestore()
  }
  expect(JSON.parse(await workspace.exportBackup()).data).toEqual(JSON.parse(before).data)
  expect(workspace.store.getState().graph).toBe(graph)
  graph.history('undo')
  await vi.waitFor(() => expect(workspace.store.getState().active?.nodes).toHaveLength(0))
})

it('blocks export and replacement with dirty drafts, and rejects expired restore and library commands', async () => {
  await start()
  await workspace.save(details)
  const backup = await workspace.exportBackup()
  const graph = workspace.store.getState().graph!
  graph.invalid('draft', true)
  await expect(workspace.exportBackup()).rejects.toThrow('pending')
  expect(await workspace.restoreBackup(backup)).toBe(false)
  graph.invalid('draft', false)
  const definition = workspace.store.getState().definitions[0]!
  await workspace.stop()
  await expect(repo.restoreBackup(backup)).rejects.toMatchObject({ reason: 'released' })
  await expect(repo.propertyDefinitions.delete(definition.id)).rejects.toMatchObject({ reason: 'released' })
})

it('ignores an expired case load after a session restart', async () => {
  await start()
  await workspace.save(details)
  const snapshot = workspace.store.getState().active!
  let resolve!: (data: typeof snapshot) => void
  vi.spyOn(repo.cases, 'load').mockReturnValueOnce(new Promise(done => { resolve = done }))
  const opening = workspace.open(snapshot.case.id)
  await workspace.stop()
  remembered = undefined
  await start()
  resolve(snapshot)
  expect(await opening).toBe(false)
  expect(workspace.store.getState().active).toBeUndefined()
})

it('rejects invalid replacement before any mutation and keeps edited global snapshots isolated', async () => {
  await start()
  const state = workspace.store.getState
  const original = state().definitions[0]!
  const custom = { ...original, id: crypto.randomUUID(), name: 'Reusable' }
  expect(await workspace.definition(custom, 'create')).toBe(true)
  const template = {
    id: crypto.randomUUID(), name: 'Custom', description: '', eventType: null, createdAt: 1, updatedAt: 1,
    fields: [{ definitionId: custom.id, name: custom.name, semanticRole: custom.semanticRole, dataType: custom.dataType }],
  }
  await workspace.template(template, 'create')
  await workspace.template({ ...template, name: 'Edited template' }, 'update')
  await workspace.definition({ ...custom, name: 'Edited definition' }, 'update')
  expect(state().templates[0]?.fields[0]?.name).toBe(custom.name)
  const backup = await workspace.exportBackup()
  const invalid = JSON.parse(backup)
  invalid.data.nodeTemplates[0].fields[0].value = 'case-specific'
  expect(await workspace.restoreBackup(JSON.stringify(invalid))).toBe(false)
  expect(JSON.parse(await workspace.exportBackup()).data).toEqual(JSON.parse(backup).data)
  expect(state().templates[0]?.name).toBe('Edited template')
})

it('flushes debounced changes and viewport before export and blocks navigation during the read', async () => {
  await start()
  await workspace.save(details)
  const state = workspace.store.getState
  const graph = state().graph!
  const event = graph.add({ x: 10, y: 15 })!
  graph.update(event.id, { title: 'Saved before export' }, 'title')
  graph.viewport({ x: 123, y: 456, zoom: 1.25 })
  const pending = workspace.exportBackup()
  workspace.navigate(true)
  expect(state().dashboard).toBe(false)
  const { data } = JSON.parse(await pending)
  expect(data.nodes[0].title).toBe('Saved before export')
  expect(data.cases[0].viewport.zoom).toBe(1.25)
  expect(state().phase).toBe('saved')
  workspace.visit('Significant events')
  expect(graph.remove(event.id)).toBe(false)
  workspace.focus(event.id)
  expect(state().focusId).toBe(event.id)
})

it('adds a general attachment from the case attachments page and persists undo and redo there', async () => {
  await start()
  await workspace.save(details)
  const { graph, active } = workspace.store.getState()
  workspace.navigate(true)
  workspace.visit('Attachments')
  expect(graph!.attach(null, new File(['summary'], 'summary.txt'))).toBe(true)
  await graph!.flush()
  expect((await repo.cases.load(active!.case.id))!.attachments).toHaveLength(1)
  graph!.history('undo')
  await graph!.flush()
  expect((await repo.cases.load(active!.case.id))!.attachments).toHaveLength(0)
  graph!.history('redo')
  await graph!.flush()
  expect((await repo.cases.load(active!.case.id))!.attachments).toHaveLength(1)
})
