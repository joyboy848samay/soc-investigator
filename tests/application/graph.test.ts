import Dexie from 'dexie'
import { expect, it, vi } from 'vitest'
import { createGraph } from '../../src/application/graph'
import type { InvestigationRepositories } from '../../src/application/ports'
import { withInvestigationPersistence } from '../../src/persistence/repositories'
import type { WorkspaceLockManager } from '../../src/platform/workspaceLock'
import { parseValue, suggestions } from '../../src/features/canvas/fields'
import type { PropertyInstance } from '../../src/domain/model'

const locks: WorkspaceLockManager = {
  async request<T>(name: string, _: LockOptions, callback: LockGrantedCallback<T>): Promise<Awaited<T>> {
    return await callback({ name, mode: 'exclusive' })
  },
}

async function setup(repo: InvestigationRepositories) {
  const record = await repo.cases.create({ name: 'Synthetic investigation' })
  let snapshot = (await repo.cases.load(record.id))!
  const graph = createGraph(repo, snapshot, next => { snapshot = next })
  async function flush() {
    graph.flush()
    await vi.waitFor(() => expect(graph.feedback.getState().pending).toBe(false))
    return (await repo.cases.load(record.id))!
  }
  return { graph, flush, state: () => snapshot, repo, id: record.id }
}

async function investigation(run: (context: Awaited<ReturnType<typeof setup>>) => Promise<void>) {
  const name = crypto.randomUUID()
  try {
    await withInvestigationPersistence(async repo => {
      const context = await setup(repo)
      try { await run(context) }
      finally { context.graph.dispose() }
    }, { name, locks })
  } finally {
    await Dexie.delete(name)
  }
}

const origin = { x: 0, y: 0 }
const reference = { label: 'Ticket', locator: 'SYN-9', description: '', kind: 'note' as const }

it('commits connected children, cycles and grouped moves once and restores deleted edges', () =>
  investigation(async ({ graph, flush, state }) => {
    const parent = graph.add(origin)!
    const child = graph.add(origin, parent.id)!
    const sibling = graph.add(origin, parent.id)!
    expect(child.position.y).toBeGreaterThan(parent.position.y)
    expect(child.position).not.toEqual(sibling.position)
    expect(() => graph.connect(parent.id, child.id)).toThrow('already connected')
    expect(() => graph.connect(child.id, child.id)).toThrow('Self')
    expect(() => graph.connect(child.id, crypto.randomUUID())).toThrow()
    graph.connect(child.id, parent.id)
    graph.move([{ id: child.id, position: { x: -20, y: 200 } }, { id: sibling.id, position: { x: 350, y: 200 } }])
    const viewport = { x: 14, y: -20, zoom: 1.5 }
    graph.viewport(viewport)
    expect((await flush()).case).toMatchObject({ revision: 5, viewport })
    const first = state().relationships[0]!
    graph.changeEdge(first.id, 'Linked')
    graph.remove(parent.id)
    expect((await flush()).relationships).toHaveLength(0)
    graph.history('undo')
    const restored = await flush()
    expect(restored.relationships).toHaveLength(3)
    expect(restored.relationships.find(item => item.id === first.id)?.label).toBe('Linked')
    graph.history('redo')
    expect((await flush()).nodes).toHaveLength(2)
  }))

it('coalesces typing, validates values and restores explicit markers on undo', () =>
  investigation(async ({ graph, flush, state }) => {
    const event = graph.add(origin)!
    const field: PropertyInstance = {
      id: crypto.randomUUID(), definitionId: null, name: 'Host', dataType: 'hostname',
      semanticRole: 'entity', value: 'Host.example', ioc: { markedAt: 123 },
    }
    graph.property(event.id, field)
    await flush()
    graph.property(event.id, { ...field, value: 'other' }, true)
    graph.property(event.id, { ...field, value: 'other.example', ioc: null }, true)
    expect(state().nodes[0]?.properties[0]?.ioc).toBeNull()
    expect((await flush()).case.revision).toBe(3)
    graph.history('undo')
    expect((await flush()).nodes[0]?.properties[0]).toEqual(field)
    expect(() => graph.property(event.id, { ...field, value: 'not valid' })).toThrow()
    graph.history('redo')
    expect((await flush()).nodes[0]?.properties[0]).toMatchObject({ value: 'other.example', ioc: null })
  }))

it('creates and links shared evidence atomically, retaining unlinked references until deletion', () =>
  investigation(async ({ graph, flush, state }) => {
    const event = graph.add(origin)!
    graph.evidence(event.id, reference)
    const ref = state().evidenceReferences[0]!
    const saved = await flush()
    expect(saved.case.revision).toBe(2)
    expect(saved.nodes[0]?.properties[0]?.value).toBe(ref.id)
    expect(() => graph.deleteEvidence(ref.id)).toThrow('Unlink')
    graph.history('undo')
    const undone = await flush()
    expect(undone.evidenceReferences).toEqual([])
    expect(undone.nodes[0]?.properties).toEqual([])
    graph.history('redo')
    await flush()
    graph.evidence(event.id, { ...reference, label: 'Updated' }, ref)
    graph.update(event.id, { properties: [] })
    expect((await flush()).evidenceReferences[0]?.label).toBe('Updated')
    graph.deleteEvidence(ref.id)
    expect((await flush()).evidenceReferences).toEqual([])
  }))

it('rolls back an invalid child and stops dependent edits after a failed write until retry', () =>
  investigation(async ({ graph, flush, repo, id }) => {
    const event = graph.add(origin)!
    await flush()
    const child = { ...event, id: crypto.randomUUID() }
    await expect(repo.commitGraph(id, 1, {
      nodes: [{ after: child }],
      relationships: [{ after: {
        id: crypto.randomUUID(), caseId: id, sourceNodeId: child.id, targetNodeId: crypto.randomUUID(),
        kind: 'association', label: null, createdAt: 1, updatedAt: 1,
      } }],
    })).rejects.toThrow()
    expect(await repo.nodes.count(id)).toBe(1)
    const commit = vi.spyOn(repo, 'commitGraph').mockRejectedValueOnce(new Error('Quota'))
    graph.update(event.id, { title: 'Retain me' })
    graph.update(event.id, { significant: true })
    await vi.waitFor(() => expect(graph.feedback.getState().error).toBeTruthy())
    expect(graph.node(event.id).title).toBe('Retain me')
    expect(commit).toHaveBeenCalledTimes(1)
    graph.retry()
    expect((await flush()).nodes[0]).toMatchObject({ title: 'Retain me', significant: true })
  }))

it('stops stale commands and never retries revision conflicts', () =>
  investigation(async ({ graph, repo, id }) => {
    await repo.cases.update(id, 0, { name: 'Changed', description: '', offenseReference: null })
    graph.add(origin)
    await vi.waitFor(() => expect(graph.feedback.getState().conflict).toBe(true))
    graph.retry()
    graph.dispose()
    expect(graph.add(origin)).toBeUndefined()
    expect(await repo.nodes.count(id)).toBe(0)
  }))

it('limits suggestions to matching active fields and parses false, zero and UTC times', () =>
  investigation(async ({ graph, state, flush }) => {
    const source = graph.add(origin)!
    const field: PropertyInstance = {
      id: crypto.randomUUID(), definitionId: null, name: 'Source IP', dataType: 'ip',
      semanticRole: 'entity', value: '203.0.113.45', ioc: { markedAt: 1 },
    }
    graph.property(source.id, field)
    const other = { ...field, id: crypto.randomUUID(), ioc: null, value: null }
    expect(suggestions(state().nodes, other)).toEqual(['203.0.113.45'])
    expect(suggestions([], other)).toEqual([])
    expect(suggestions(state().nodes, { ...other, name: 'Password' })).toEqual([])
    expect(parseValue('boolean', 'false')).toBe(false)
    expect(parseValue('port', '0')).toBe(0)
    expect(parseValue('datetime', '1970-01-01T00:00')).toBe(0)
    expect(() => parseValue('port', '65536')).toThrow()
    await flush()
  }))

it('advances history only after replay commits and clears redo after a new edit', () =>
  investigation(async ({ graph, repo, state, flush }) => {
    const event = graph.add(origin)!
    graph.update(event.id, { significant: true })
    await flush()
    vi.spyOn(repo, 'commitGraph').mockRejectedValueOnce(new Error('Quota'))
    graph.history('undo')
    await vi.waitFor(() => expect(graph.feedback.getState().error).toBeTruthy())
    expect(state().nodes[0]?.significant).toBe(true)
    expect(graph.feedback.getState().redo).toBe(false)
    graph.retry()
    expect((await flush()).nodes[0]?.significant).toBe(false)
    expect(graph.feedback.getState().redo).toBe(true)
    graph.update(event.id, { title: 'New direction' })
    expect(graph.feedback.getState().redo).toBe(false)
    await flush()
    graph.history('redo')
    expect(graph.node(event.id).title).toBe('New direction')
  }))
