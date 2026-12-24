import Dexie from 'dexie'
import { expect, it, vi } from 'vitest'
import { createGraph } from '../../src/application/graph'
import type { InvestigationRepositories } from '../../src/application/ports'
import { withInvestigationPersistence } from '../../src/persistence/repositories'
import type { WorkspaceLockManager } from '../../src/platform/workspaceLock'
import { parseValue, suggestions } from '../../src/features/canvas/fields'
import type { InvestigationDocuments, PropertyInstance } from '../../src/domain/model'
import { serializeDocumentBlocks } from '../../src/features/analysis/documentSerialization'

const locks: WorkspaceLockManager = {
  async request<T>(name: string, _: LockOptions, callback: LockGrantedCallback<T>): Promise<Awaited<T>> {
    return await callback({ name, mode: 'exclusive' })
  },
}

type PageGate = Parameters<typeof createGraph>[3]

async function setup(repo: InvestigationRepositories, enabled?: PageGate) {
  const record = await repo.cases.create({ name: 'Synthetic investigation' })
  let snapshot = (await repo.cases.load(record.id))!
  const graph = createGraph(repo, snapshot, next => { snapshot = next }, enabled)
  async function flush() {
    graph.flush()
    await vi.waitFor(() => expect(graph.feedback.getState().pending).toBe(false))
    return (await repo.cases.load(record.id))!
  }
  return { graph, flush, state: () => snapshot, repo, id: record.id }
}

async function investigation(run: (context: Awaited<ReturnType<typeof setup>>) => Promise<void>, enabled?: PageGate) {
  const name = crypto.randomUUID()
  try {
    await withInvestigationPersistence(async repo => {
      const context = await setup(repo, enabled)
      try { await run(context) }
      finally { context.graph.dispose() }
    }, { name, locks })
  } finally {
    await Dexie.delete(name)
  }
}

const origin = { x: 0, y: 0 }
const reference = { label: 'Ticket', locator: 'SYN-9', description: '', kind: 'note' as const }

it('persists missing telemetry markers independently, supports relationships and undo/redo', () =>
  investigation(async ({ graph, flush }) => {
    const event = graph.add(origin)!
    const marker = { title: 'Authentication gap', expectedSource: 'Identity provider', reason: 'No records were retained for the affected period.', affectedPeriod: { kind: 'unknown' as const }, position: { x: 350, y: 0 } }
    graph.missingTelemetryMarker(marker)
    let saved = await flush()
    const created = saved.missingTelemetryMarkers?.[0]
    expect(created).toBeDefined()
    expect(created).toMatchObject({ title: marker.title, caseId: saved.case.id })
    expect(saved.nodes).toHaveLength(1)
    graph.connect(event.id, created!.id)
    saved = await flush()
    expect(saved.relationships[0]).toMatchObject({ sourceNodeId: event.id, targetNodeId: created.id })
    graph.removeMissingTelemetryMarker(created!.id, created)
    expect((await flush()).missingTelemetryMarkers).toEqual([])
    graph.history('undo')
    expect((await flush()).missingTelemetryMarkers).toHaveLength(1)
  }))

it('persists manual MITRE mappings with event identity and undo/redo', () =>
  investigation(async ({ graph, flush }) => {
    const event = graph.add(origin)!
    graph.mitreMapping({ eventId: event.id, tacticId: 'TA0001', tacticName: 'Initial Access', techniqueId: 'T1566', techniqueName: 'Phishing', subtechnique: false })
    const saved = await flush()
    expect(saved.mitreMappings?.[0]).toMatchObject({ eventId: event.id, techniqueId: 'T1566' })
    graph.history('undo')
    expect((await flush()).mitreMappings).toEqual([])
    graph.history('redo')
    expect((await flush()).mitreMappings).toHaveLength(1)
  }))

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

it('persists conclusion edits and restores them with undo and redo', () =>
  investigation(async ({ graph, flush, state }) => {
    const initial = state().conclusion
    const updated = { ...initial, verdict: 'Inconclusive' as const, summary: 'The available telemetry is incomplete.' }
    graph.conclusion(updated)
    expect((await flush()).conclusion).toEqual(updated)
    graph.history('undo')
    expect((await flush()).conclusion).toEqual(initial)
    graph.history('redo')
    expect((await flush()).conclusion).toEqual(updated)
  }))

it('persists structured Query properties, preserves multiline text and restores undo', () =>
  investigation(async ({ graph, flush }) => {
    const event = graph.add(origin)!
    const query: PropertyInstance = {
      id: crypto.randomUUID(), definitionId: null, name: 'Process hunt', dataType: 'query', semanticRole: 'attribute',
      value: { language: 'KQL', customLanguage: '', text: 'DeviceProcessEvents\n| where FileName == "powershell.exe"' }, ioc: null,
    }
    graph.property(event.id, query)
    expect((await flush()).nodes[0]?.properties[0]).toEqual(query)
    graph.history('undo')
    expect((await flush()).nodes[0]?.properties).toEqual([])
    graph.history('redo')
    expect((await flush()).nodes[0]?.properties[0]?.value).toEqual(query.value)
  }))

it('persists checklist task edits, ordering, completion, deletion and undo', () =>
  investigation(async ({ graph, flush, state }) => {
    const first = { id: crypto.randomUUID(), title: 'Review authentication events', notes: 'Check source and timing.', completed: false }
    const second = { id: crypto.randomUUID(), title: 'Document the outcome', notes: '', completed: false }
    expect(() => graph.checklist([{ ...first, title: '' }])).toThrow('Invalid checklist task')
    graph.checklist([first, second])
    expect((await flush()).checklist).toEqual([first, second])
    graph.checklist([{ ...second, completed: true }, first])
    expect((await flush()).checklist).toEqual([{ ...second, completed: true }, first])
    graph.history('undo')
    expect((await flush()).checklist).toEqual([first, second])
    graph.checklist([second])
    expect((await flush()).checklist).toEqual([second])
    expect(state().checklist[0]?.id).toBe(second.id)
  }))

it('persists independent analysis documents without adding them to graph undo history', () =>
  investigation(async ({ graph, flush, state }) => {
    const initial = state().documents
    const analysis = { analysis: [{ type: 'heading', props: { level: 1 }, content: 'Working analysis' }], roughWork: initial.roughWork }
    graph.documents(analysis)
    expect((await flush()).documents).toEqual(analysis)
    expect(graph.feedback.getState().undo).toBe(false)
    graph.history('undo')
    expect((await flush()).documents).toEqual(analysis)
    const roughWork = { analysis: analysis.analysis, roughWork: [{ type: 'paragraph', content: 'Separate scratchpad' }] }
    graph.documents(roughWork)
    expect((await flush()).documents).toEqual(roughWork)
    expect(() => graph.documents({ analysis: [{ type: 'image', props: { url: 'attachment:image-1' } }], roughWork: [] })).not.toThrow()
  }))

it('keeps native image block references and local image bytes through reload and backup restore', () =>
  investigation(async ({ graph, repo, id, flush }) => {
    const image = new File(['synthetic PNG bytes'], 'evidence.png', { type: 'image/png' })
    const attachmentId = graph.attach(null, image, true)
    expect(typeof attachmentId).toBe('string')
    const imageBlock = { id: crypto.randomUUID(), type: 'image', props: { textAlignment: 'left', backgroundColor: 'default', name: image.name, url: `attachment:${attachmentId}`, caption: 'Synthetic evidence', previewWidth: undefined }, children: [] }
    const documents: InvestigationDocuments = { analysis: serializeDocumentBlocks([imageBlock]), roughWork: [] }
    expect(documents.analysis[0]?.props).not.toHaveProperty('previewWidth')
    graph.documents(documents)
    const saved = await flush()
    expect(saved.documents).toEqual(documents)
    expect(await (await repo.readAttachment(id, attachmentId as string)).text()).toBe('synthetic PNG bytes')

    const backup = await repo.exportBackup()
    graph.documents({ analysis: [], roughWork: [] })
    await flush()
    await repo.restoreBackup(backup)
    const restored = await repo.cases.load(id)
    expect(restored?.documents).toEqual(documents)
    expect(await (await repo.readAttachment(id, attachmentId as string)).text()).toBe('synthetic PNG bytes')

    const other = await repo.cases.create({ name: 'Other synthetic investigation' })
    await expect(repo.readAttachment(other.id, attachmentId as string)).rejects.toThrow()
  }))

it('allows image attachment uploads from the Analysis editor page only when analysis mutations are enabled', () =>
  investigation(async ({ graph, id, repo, flush }) => {
    const file = new File(['synthetic image bytes'], 'evidence.png', { type: 'image/png' })
    const attachmentId = graph.attach(null, file, true, 'analysis')
    expect(typeof attachmentId).toBe('string')
    expect((await flush()).attachments).toContainEqual(expect.objectContaining({ id: attachmentId, caseId: id, nodeId: null }))
    expect(await (await repo.readAttachment(id, attachmentId as string)).text()).toBe('synthetic image bytes')
  }, page => page === 'analysis'))

it('rejects image attachment uploads when Analysis mutations are not enabled', () =>
  investigation(async ({ graph }) => {
    expect(graph.attach(null, new File(['blocked'], 'blocked.png', { type: 'image/png' }), true, 'analysis')).toBe(false)
  }, () => false))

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

it('persists attachment content separately, enforces ownership, and replays node deletion with its files', () =>
  investigation(async ({ graph, repo, id, flush }) => {
    const event = graph.add(origin)!
    graph.update(event.id, { eventType: 'Synthetic custom type' })
    graph.attach(event.id, new File(['screenshot'], 'image.png', { type: 'image/png' }))
    graph.attach(null, new File(['summary'], 'summary.txt'))
    const snapshot = await flush()
    const file = snapshot.attachments.find(a => a.nodeId === event.id)!
    expect(file).not.toHaveProperty('blob')
    expect(await (await repo.readAttachment(id, file.id)).text()).toBe('screenshot')
    const other = await repo.cases.create({ name: 'Other' })
    await expect(repo.readAttachment(other.id, file.id)).rejects.toThrow()
    await expect(repo.commitGraph(other.id, 0, { attachments: [{ after: { ...file, id: crypto.randomUUID(), caseId: other.id } }] })).rejects.toThrow()
    expect((await repo.cases.load(other.id))?.attachments).toEqual([])
    graph.changeAttachment(file.id, 'Sign-in alert')
    await flush()
    const backup = await repo.exportBackup()
    graph.remove(event.id)
    expect((await flush()).attachments).toHaveLength(1)
    await expect(repo.readAttachment(id, file.id)).rejects.toThrow()
    graph.history('undo')
    expect((await flush()).attachments).toHaveLength(2)
    expect(await (await repo.readAttachment(id, file.id)).text()).toBe('screenshot')
    graph.history('redo')
    expect((await flush()).attachments).toHaveLength(1)
    expect(await repo.eventTypes()).toContain('Synthetic custom type')
    await repo.restoreBackup(backup)
    expect((await repo.cases.load(id))?.attachments).toContainEqual({ ...file, updatedAt: expect.any(Number), description: 'Sign-in alert' })
    expect(await (await repo.readAttachment(id, file.id)).text()).toBe('screenshot')
    const tampered = JSON.parse(backup)
    tampered.data.attachments.find((a: { id: string }) => a.id === file.id).caseId = other.id
    await expect(repo.restoreBackup(JSON.stringify(tampered))).rejects.toThrow()
    expect(await (await repo.readAttachment(id, file.id)).text()).toBe('screenshot')
    await repo.cases.delete(id, (await repo.cases.get(id))!.revision)
    expect(JSON.parse(await repo.exportBackup()).data.attachments).toEqual([])
  }))

it('rejects oversized files before enqueue and retains pending bytes across a failed save', () =>
  investigation(async ({ graph, repo, flush, id }) => {
    const large = new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'large.bin')
    expect(() => graph.attach(null, large)).toThrow('8 MiB')
    expect(graph.feedback.getState().pending).toBe(false)
    vi.spyOn(repo, 'commitGraph').mockRejectedValueOnce(new DOMException('Storage full', 'QuotaExceededError'))
    graph.attach(null, new File(['local'], 'note.txt'))
    await graph.flush()
    expect(graph.feedback.getState()).toMatchObject({ pending: true, error: expect.stringContaining('Save failed') })
    expect((await repo.cases.load(id))?.attachments).toEqual([])
    graph.retry()
    const snapshot = await flush()
    expect(await (await repo.readAttachment(id, snapshot.attachments[0]!.id)).text()).toBe('local')
  }))

it('persists standalone indicators with revision-safe graph undo and redo', () =>
  investigation(async ({ graph, flush, state }) => {
    const draft = { dataType: 'ip' as const, value: '203.0.113.9', description: 'Watchlist', source: 'Analyst' }
    expect(graph.standaloneIndicator(draft)).toBe(true)
    let snapshot = await flush()
    expect(snapshot.case.standaloneIndicators).toHaveLength(1)
    const indicator = snapshot.case.standaloneIndicators![0]!
    expect(graph.standaloneIndicator({ ...indicator, description: 'Updated' }, indicator)).toBe(true)
    snapshot = await flush()
    expect(snapshot.case.standaloneIndicators![0]!.description).toBe('Updated')
    graph.history('undo')
    snapshot = await flush()
    expect(snapshot.case.standaloneIndicators![0]!.description).toBe('Watchlist')
    graph.history('redo')
    snapshot = await flush()
    expect(snapshot.case.standaloneIndicators![0]!.description).toBe('Updated')
    expect(state().case.standaloneIndicators).toHaveLength(1)
  }))
