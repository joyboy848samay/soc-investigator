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
  expect(await repo.propertyDefinitions.list()).toHaveLength(8)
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
