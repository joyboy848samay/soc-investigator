import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { InvestigationRepositories } from '../../src/application/ports'
import type { EvidenceReference, InvestigationNode, NodeTemplate, PropertyInstance, QueryLibraryRecord, Relationship } from '../../src/domain/model'
import { createNode } from '../../src/domain/nodeFactory'
import type { WorkspaceLockManager } from '../../src/platform/workspaceLock'
import { RevisionConflictError, withInvestigationPersistence } from '../../src/persistence/repositories'

const id = () => crypto.randomUUID()
const time = 1_700_000_000_000

function metadata() {
  return { id: id(), createdAt: time, updatedAt: time }
}

function node(caseId: string, properties: PropertyInstance[] = []): InvestigationNode {
  return {
    ...createNode(caseId, { x: 12, y: -4 }, { kind: 'manual', title: 'Synthetic alert' }, time, id),
    properties,
  }
}

function evidence(caseId: string): EvidenceReference {
  return { ...metadata(), caseId, label: 'Synthetic evidence', kind: 'note', locator: 'Synthetic citation', description: '' }
}

function linkTo(value: string): PropertyInstance {
  return { id: id(), definitionId: null, name: 'Evidence', dataType: 'evidenceRef', semanticRole: 'evidence', value, ioc: null }
}

function edge(caseId: string, sourceNodeId: string, targetNodeId: string): Relationship {
  return { ...metadata(), caseId, sourceNodeId, targetNodeId, kind: 'association', label: null }
}

function fakeLocks(): WorkspaceLockManager {
  let held = false
  return {
    async request<T>(name: string, options: LockOptions, callback: LockGrantedCallback<T>): Promise<Awaited<T>> {
      expect(options).toEqual({ mode: 'exclusive', ifAvailable: true })
      if (held) return await callback(null)
      held = true
      try {
        return await callback({ name, mode: 'exclusive' })
      } finally {
        held = false
      }
    },
  }
}

describe('Investigation persistence', () => {
  let name: string
  let locks: ReturnType<typeof fakeLocks>
  let clock: number

  beforeEach(() => {
    name = `investigation-test-${id()}`
    locks = fakeLocks()
    clock = time
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await Dexie.delete(name)
  })

  function workspace<T>(use: (repositories: InvestigationRepositories) => Promise<T>) {
    return withInvestigationPersistence(use, { name, locks, clock: () => clock })
  }

  it('initializes network built-ins once with valid IDs and compatible template fields', async () => {
    const first = await workspace(async ({ propertyDefinitions, nodeTemplates }) => ({
      definitions: await propertyDefinitions.list(), templates: await nodeTemplates.list(),
    }))
    const second = await workspace(async ({ propertyDefinitions, nodeTemplates }) => ({
      definitions: await propertyDefinitions.list(), templates: await nodeTemplates.list(),
    }))
    expect(first.definitions).toHaveLength(42)
    expect(first.templates).toHaveLength(8)
    expect(first.definitions.every(item => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(item.id))).toBe(true)
    expect(second.definitions).toHaveLength(first.definitions.length)
    expect(second.templates).toHaveLength(first.templates.length)
    const http = first.templates.find(item => item.name === 'HTTP Request')!
    expect(http.fields.find(field => field.name === 'URL')).toMatchObject({ dataType: 'url' })
  })

  it('upgrades the original database under lock and preserves linked legacy records', async () => {
    const old = new Dexie(name)
    old.version(1).stores({
      cases: 'id, updatedAt', nodes: 'id, caseId, [caseId+updatedAt]',
      relationships: 'id, caseId, [caseId+sourceNodeId], [caseId+targetNodeId]',
      evidenceReferences: 'id, caseId, [caseId+updatedAt]', propertyDefinitions: 'id, updatedAt', nodeTemplates: 'id, updatedAt',
    })
    const record = { ...metadata(), name: 'Legacy', revision: 0, viewport: { x: 0, y: 0, zoom: 1 }, description: '', offenseReference: null }
    const ref = evidence(record.id)
    const event = { ...node(record.id, [linkTo(ref.id)]), eventType: 'Legacy type' }
    await old.table('cases').add(record)
    await old.table('evidenceReferences').add(ref)
    await old.table('nodes').add(event)
    old.close()
    await workspace(async repo => {
      expect(await repo.cases.load(record.id)).toMatchObject({ nodes: [event], evidenceReferences: [ref], attachments: [], presentation: { timelineNodeIds: [], eventDetails: [] } })
      expect(await repo.eventTypes()).toContain(event.eventType)
      const backup = JSON.parse(await repo.exportBackup())
      delete backup.data.attachments
      delete backup.data.eventTypes
      backup.formatVersion = backup.databaseSchemaVersion = 1
      await repo.restoreBackup(JSON.stringify(backup))
      expect(await repo.nodes.get(record.id, event.id)).toEqual(event)
      expect(await repo.eventTypes()).toContain(event.eventType)
    })
  })

  it('migrates a version 2 database to presentation storage with empty defaults', async () => {
    const old = new Dexie(name)
    old.version(2).stores({
      cases: 'id, updatedAt', attachments: 'id, caseId, [caseId+nodeId]', contents: 'id', eventTypes: 'name',
      nodes: 'id, caseId, [caseId+updatedAt]', relationships: 'id, caseId, [caseId+sourceNodeId], [caseId+targetNodeId]',
      evidenceReferences: 'id, caseId, [caseId+updatedAt]', propertyDefinitions: 'id, updatedAt', nodeTemplates: 'id, updatedAt',
    })
    const record = { ...metadata(), name: 'V2 case', revision: 0, viewport: { x: 0, y: 0, zoom: 1 }, description: '', offenseReference: null }
    await old.table('cases').add(record)
    await old.table('nodes').add(node(record.id))
    old.close()
    await workspace(async repo => {
      const loaded = await repo.cases.load(record.id)
      expect(loaded?.nodes).toHaveLength(1)
      expect(loaded?.presentation).toMatchObject({ caseId: record.id, timelineNodeIds: [], eventDetails: [] })
    })
  })

  it('opens F003 version 4 databases, preserves dormant groups in backup, and cleans them on deletion', async () => {
    const old = new Dexie(name)
    old.version(4).stores({
      cases: 'id, updatedAt', nodes: 'id, caseId, [caseId+updatedAt]', groups: 'id, caseId, [caseId+updatedAt]',
      relationships: 'id, caseId, [caseId+sourceNodeId], [caseId+targetNodeId]',
      evidenceReferences: 'id, caseId, [caseId+updatedAt]', propertyDefinitions: 'id, updatedAt', nodeTemplates: 'id, updatedAt',
      attachments: 'id, caseId, [caseId+nodeId]', contents: 'id', eventTypes: 'name', presentations: 'caseId',
    })
    const record = { ...metadata(), name: 'Deferred groups', revision: 0, viewport: { x: 0, y: 0, zoom: 1 }, description: '', offenseReference: null }
    const first = node(record.id)
    const second = node(record.id)
    const group = { ...metadata(), caseId: record.id, name: 'Dormant group', memberNodeIds: [first.id, second.id] }
    await old.table('cases').add(record)
    await old.table('nodes').bulkAdd([first, second])
    await old.table('groups').add(group)
    old.close()

    await workspace(async repo => {
      const loaded = await repo.cases.load(record.id)
      expect(loaded?.nodes).toHaveLength(2)
      const backup = JSON.parse(await repo.exportBackup())
      expect(backup.formatVersion).toBe(5)
      expect(backup.data.groups).toEqual([group])

      await repo.nodes.delete(record.id, record.revision, first.id)
      const afterNodeDelete = JSON.parse(await repo.exportBackup())
      expect(afterNodeDelete.data.groups[0].memberNodeIds).toEqual([second.id])

      const current = await repo.cases.get(record.id)
      await repo.cases.delete(record.id, current!.revision)
      const afterCaseDelete = JSON.parse(await repo.exportBackup())
      expect(afterCaseDelete.data.groups).toEqual([])
    })
  })

  it('persists global Query Library records independently with revision conflict protection', async () => {
    await workspace(async repo => {
      const record: QueryLibraryRecord = {
        ...metadata(), revision: 0, name: 'Shared hunt',
        query: { language: 'Other', customLanguage: 'XQL', text: 'dataset = endpoint | filter host == "WIN-DC01"' },
        description: 'Reusable global query', category: 'Threat hunting', tags: ['endpoint', 'shared'],
      }
      const created = await repo.queryLibrary.create(record)
      expect(await repo.queryLibrary.list()).toEqual([created])
      clock += 1
      const updated = await repo.queryLibrary.update({ ...created, description: 'Edited globally' })
      expect(updated).toMatchObject({ id: created.id, revision: 1, description: 'Edited globally', createdAt: created.createdAt, updatedAt: clock })
      await expect(repo.queryLibrary.update({ ...created, name: 'Stale overwrite' })).rejects.toThrow('changed elsewhere')
      await expect(repo.queryLibrary.delete(updated.id, created.revision)).rejects.toThrow('changed elsewhere')
      await repo.queryLibrary.delete(updated.id, updated.revision)
      expect(await repo.queryLibrary.list()).toEqual([])
    })
  })

  it('allows duplicate Query Library names as independent stable records', async () => {
    await workspace(async repo => {
      const first: QueryLibraryRecord = {
        ...metadata(), revision: 0, name: 'Shared hunt',
        query: { language: 'KQL', customLanguage: '', text: 'DeviceProcessEvents' },
        description: '', category: 'Detection', tags: [],
      }
      const second = { ...structuredClone(first), id: id(), query: { ...first.query, text: 'DeviceNetworkEvents' } }
      const savedFirst = await repo.queryLibrary.create(first)
      const savedSecond = await repo.queryLibrary.create(second)
      expect(savedFirst.name).toBe(savedSecond.name)
      expect(savedFirst.id).not.toBe(savedSecond.id)
      expect((await repo.queryLibrary.list()).map(item => item.id)).toEqual(expect.arrayContaining([savedFirst.id, savedSecond.id]))
    })
  })

  it('round-trips Query Library backups and preserves the library when restoring a legacy backup', async () => {
    await workspace(async repo => {
      const record: QueryLibraryRecord = {
        ...metadata(), revision: 0, name: 'Backup hunt',
        query: { language: 'KQL', customLanguage: '', text: 'DeviceProcessEvents\n| where FileName == "powershell.exe"' },
        description: '', category: 'Detection', tags: [],
      }
      await repo.queryLibrary.create(record)
      const backup = JSON.parse(await repo.exportBackup())
      expect(backup.formatVersion).toBe(5)
      expect(backup.data.queryLibrary).toEqual([record])
      await repo.restoreBackup(await repo.exportBackup())
      expect(await repo.queryLibrary.get(record.id)).toEqual(record)

      const legacy = structuredClone(backup)
      delete legacy.data.queryLibrary
      legacy.formatVersion = legacy.databaseSchemaVersion = 4
      await repo.restoreBackup(JSON.stringify(legacy))
      expect(await repo.queryLibrary.get(record.id)).toEqual(record)
    })
  })

  it('creates, reads, updates, reopens and deletes cases with revision checks', async () => {
    const initial = await workspace(async ({ cases }) => {
      await expect(cases.create({ name: '   ' })).rejects.toThrow('Invalid case')
      const record = await cases.create({ name: '  Synthetic investigation  ' })
      expect(record).toMatchObject({
        name: 'Synthetic investigation', description: '', offenseReference: null,
        revision: 0, viewport: { x: 0, y: 0, zoom: 1 },
      })
      expect(await cases.list()).toEqual([record])

      const viewport = { x: 5, y: 10, zoom: 0.8 }
      await expect(cases.updateViewport(record.id, { ...viewport, zoom: 0 })).rejects.toThrow('Invalid case viewport')
      await cases.updateViewport(record.id, viewport)
      expect(await cases.get(record.id)).toMatchObject({ revision: 0, viewport })

      clock += 1
      const details = { name: 'Renamed', offenseReference: 'SOC-123', description: 'Follow-up' }
      const updated = await cases.update(record.id, 0, details)
      expect(updated).toMatchObject({ ...details, createdAt: time, updatedAt: clock, revision: 1, viewport })
      await expect(cases.delete(record.id, 0)).rejects.toBeInstanceOf(RevisionConflictError)
      return updated
    })

    await workspace(async ({ cases }) => {
      expect(await cases.load(initial.id)).toEqual({
        case: initial, attachments: [], nodes: [], relationships: [], evidenceReferences: [],
        conclusion: { verdict: 'Not determined', summary: '', reasoning: '', recommendations: '' },
        checklist: [],
        documents: { analysis: [{ type: 'paragraph', content: '' }], roughWork: [{ type: 'paragraph', content: '' }] },
        presentation: expect.objectContaining({ caseId: initial.id, timelineNodeIds: [], eventDetails: [] }),
      })
      await cases.delete(initial.id, 1)
      expect(await cases.load(initial.id)).toBeUndefined()
    })
  })

  it('persists isolated analysis documents, preserves them in backup round-trips, and accepts native image blocks', async () => {
    await workspace(async repo => {
      const first = await repo.cases.create({ name: 'Analysis one' })
      const second = await repo.cases.create({ name: 'Analysis two' })
      const firstSnapshot = (await repo.cases.load(first.id))!
      const secondSnapshot = (await repo.cases.load(second.id))!
      const documents = { analysis: [{ type: 'table', content: { type: 'tableContent', rows: [{ cells: ['Evidence', 'Assessment'] }] } }], roughWork: [{ type: 'codeBlock', content: 'scratch' }] }
      const saved = await repo.commitGraph(first.id, first.revision, { documents: { before: firstSnapshot.documents, after: documents } })
      expect((await repo.cases.load(first.id))?.documents).toEqual(documents)
      expect((await repo.cases.load(second.id))?.documents).toEqual(secondSnapshot.documents)
      await repo.restoreBackup(await repo.exportBackup())
      expect((await repo.cases.load(first.id))?.documents).toEqual(documents)
      const imageDocuments = { analysis: [{ type: 'image', props: { url: 'attachment:image-1' } }], roughWork: [] }
      await expect(repo.commitGraph(first.id, saved.revision, { documents: { before: documents, after: imageDocuments } })).resolves.toBeTruthy()
    })
  })

  it('persists and reloads occurrence ranges through graph commits', async () => {
    await workspace(async repo => {
      const record = await repo.cases.create({ name: 'Occurrence', description: '', offenseReference: null })
      const original = node(record.id)
      const afterCreate = await repo.nodes.create(record.id, record.revision, original)
      await repo.commitGraph(record.id, afterCreate.revision, { nodes: [{ before: original, after: {
        ...original, occurrenceCount: 3, eventTime: { kind: 'exact', utcMs: time },
        lastOccurrenceTime: { kind: 'exact', utcMs: time + 2000 },
      } }] })
      const reloaded = await repo.nodes.list(record.id)
      expect(reloaded[0]).toMatchObject({ occurrenceCount: 3, lastOccurrenceTime: { utcMs: time + 2000 } })
    })
  })

  it('isolates node, edge and evidence operations and rejects invalid graph edits', async () => {
    await workspace(async ({ cases, nodes, relationships, evidenceReferences }) => {
      const first = await cases.create({ name: 'First' })
      const second = await cases.create({ name: 'Second' })
      const reference = evidence(first.id)
      await evidenceReferences.create(first.id, 0, reference)
      const updatedReference = { ...reference, description: 'New description', createdAt: time + 50 }
      await evidenceReferences.update(first.id, 1, updatedReference)
      expect(await evidenceReferences.get(first.id, reference.id))
        .toMatchObject({ description: 'New description', createdAt: time })
      expect(await evidenceReferences.get(second.id, reference.id)).toBeUndefined()
      await expect(evidenceReferences.delete(second.id, 0, reference.id)).rejects.toThrow('in this case')
      await expect(nodes.create(second.id, 0, node(second.id, [linkTo(reference.id)]))).rejects.toThrow('Evidence reference')
      await expect(nodes.create(second.id, 0, node(second.id, [linkTo(id())]))).rejects.toThrow('Evidence reference')

      const firstNode = node(first.id, [linkTo(reference.id)])
      const other = node(first.id)
      const foreign = node(second.id)
      await nodes.create(first.id, 2, firstNode)
      await nodes.create(first.id, 3, other)
      await nodes.create(second.id, 0, foreign)
      await expect(nodes.create(second.id, 1, node(second.id, [{ ...firstNode.properties[0]!, value: null }])))
        .rejects.toThrow('Duplicate property ID')
      expect(await nodes.get(second.id, firstNode.id)).toBeUndefined()
      expect(await nodes.list(second.id)).toEqual([foreign])
      await expect(nodes.update(second.id, 1, { ...firstNode, caseId: second.id })).rejects.toThrow('in this case')
      await expect(nodes.update(first.id, 4, { ...firstNode, caseId: second.id })).rejects.toThrow('another case')
      await expect(nodes.delete(second.id, 1, firstNode.id)).rejects.toThrow('in this case')

      await expect(relationships.create(first.id, 4, edge(first.id, firstNode.id, foreign.id))).rejects.toThrow('in this case')
      await expect(relationships.create(first.id, 4, edge(first.id, firstNode.id, id()))).rejects.toThrow('in this case')
      await expect(relationships.create(first.id, 4, edge(first.id, firstNode.id, firstNode.id))).rejects.toThrow('Self')
      const relationship = edge(first.id, firstNode.id, other.id)
      const reverse = edge(first.id, other.id, firstNode.id)
      await relationships.create(first.id, 4, relationship)
      await expect(relationships.create(first.id, 5, edge(first.id, firstNode.id, other.id))).rejects.toThrow('Duplicate')
      await relationships.create(first.id, 5, reverse)
      expect(await relationships.list(second.id)).toEqual([])
      expect(await relationships.get(second.id, relationship.id)).toBeUndefined()
      await expect(relationships.update(second.id, 1, { ...relationship, caseId: second.id })).rejects.toThrow('in this case')
      await relationships.update(first.id, 6, { ...relationship, label: 'Related alerts' })
      expect(await relationships.get(first.id, relationship.id)).toMatchObject({ label: 'Related alerts' })
      await relationships.delete(first.id, 7, reverse.id)

      await expect(evidenceReferences.delete(first.id, 8, reference.id)).rejects.toThrow('still linked')
      await nodes.update(first.id, 8, { ...firstNode, properties: [], title: 'Edited alert', createdAt: clock + 50 })
      expect(await nodes.get(first.id, firstNode.id)).toMatchObject({ title: 'Edited alert', createdAt: time })
      expect(await evidenceReferences.get(first.id, reference.id)).toBeDefined()
      await evidenceReferences.delete(first.id, 9, reference.id)
      expect(await cases.load(first.id)).toMatchObject({ case: { revision: 10 }, evidenceReferences: [] })
      expect(await cases.get(second.id)).toMatchObject({ revision: 1 })
    })
  })

  it('keeps one revision per successful graph edit and clears a stale IOC marker', async () => {
    await workspace(async ({ cases, nodes }) => {
      const record = await cases.create({ name: 'Synthetic' })
      const property: PropertyInstance = {
        id: id(), definitionId: null, name: 'Source IP', dataType: 'ip', semanticRole: 'entity',
        value: '203.0.113.45', ioc: { markedAt: time },
      }
      const stored = node(record.id, [property])
      const parallel = await Promise.allSettled([
        nodes.create(record.id, 0, stored),
        nodes.create(record.id, 0, node(record.id)),
      ])
      expect(parallel[0]?.status).toBe('fulfilled')
      expect(parallel[1]).toMatchObject({ status: 'rejected', reason: expect.any(RevisionConflictError) })

      const changed: PropertyInstance = { ...property, dataType: 'boolean', semanticRole: 'attribute', value: false }
      await expect(nodes.update(record.id, 1, { ...stored, properties: [{ ...changed, value: 'false' }] }))
        .rejects.toThrow('Invalid node')
      await nodes.update(record.id, 1, { ...stored, properties: [changed] })
      expect(await nodes.get(record.id, stored.id)).toMatchObject({ properties: [{ value: false, ioc: null }] })
      expect(await cases.get(record.id)).toMatchObject({ revision: 2 })
    })
  })

  it('cascades node and case deletion, retaining evidence after node deletion and keeping globals', async () => {
    await workspace(async ({ cases, nodes, relationships, evidenceReferences, nodeTemplates, propertyDefinitions }) => {
      const record = await cases.create({ name: 'Synthetic' })
      const otherCase = await cases.create({ name: 'Other synthetic' })
      const otherCaseNode = node(otherCase.id)
      await nodes.create(otherCase.id, 0, otherCaseNode)
      const reference = evidence(record.id)
      await evidenceReferences.create(record.id, 0, reference)
      const first = node(record.id, [linkTo(reference.id)])
      const second = node(record.id)
      const third = node(record.id)
      await nodes.create(record.id, 1, first)
      await nodes.create(record.id, 2, second)
      await nodes.create(record.id, 3, third)
      await relationships.create(record.id, 4, edge(record.id, first.id, second.id))
      await relationships.create(record.id, 5, edge(record.id, third.id, first.id))
      const retained = edge(record.id, second.id, third.id)
      await relationships.create(record.id, 6, retained)

      await nodes.delete(record.id, 7, first.id)
      expect(await nodes.get(record.id, first.id)).toBeUndefined()
      expect(await relationships.list(record.id)).toEqual([retained])
      expect(await evidenceReferences.list(record.id)).toEqual([reference])
      await nodes.update(record.id, 8, { ...second, properties: [linkTo(reference.id)] })

      const template = { ...metadata(), name: 'Reusable', description: '', eventType: null, fields: [] }
      await nodeTemplates.create(template)
      await cases.delete(record.id, 9)
      expect(await cases.get(record.id)).toBeUndefined()
      expect(await nodes.list(record.id)).toEqual([])
      expect(await relationships.list(record.id)).toEqual([])
      expect(await evidenceReferences.list(record.id)).toEqual([])
      expect(await nodes.list(otherCase.id)).toEqual([otherCaseNode])
      expect(await nodeTemplates.get(template.id)).toEqual(template)
      expect(await propertyDefinitions.list()).toHaveLength(42)
    })
  })

  it('rolls back a cascade when a later delete fails', async () => {
    await workspace(async ({ cases, nodes, relationships, evidenceReferences }) => {
      const record = await cases.create({ name: 'Synthetic' })
      const first = node(record.id)
      const second = node(record.id)
      await nodes.create(record.id, 0, first)
      await nodes.create(record.id, 1, second)
      await relationships.create(record.id, 2, edge(record.id, first.id, second.id))
      await evidenceReferences.create(record.id, 3, evidence(record.id))
      const before = await cases.load(record.id)
      const remove = IDBObjectStore.prototype.delete
      const spy = vi.spyOn(IDBObjectStore.prototype, 'delete').mockImplementation(function (this: IDBObjectStore, key) {
        if (this.name === 'cases') throw new Error('Injected delete failure')
        return remove.call(this, key)
      })
      await expect(cases.delete(record.id, 4)).rejects.toThrow('Injected delete failure')
      spy.mockRestore()
      expect(await cases.load(record.id)).toEqual(before)
    })
  })

  it('seeds the library once and keeps snapshots independent of edited or deleted globals', async () => {
    const saved = await workspace(async ({ cases, nodes, propertyDefinitions, nodeTemplates }) => {
      const fields = await propertyDefinitions.list()
      expect(fields).toHaveLength(42)
      expect(fields.map(field => field.name)).toEqual(expect.arrayContaining([
        'Destination IP', 'Destination Port', 'File Hash', 'Hostname', 'Observation',
        'Source IP', 'Username', 'Source MAC', 'HTTP method', 'JA3', 'Severity',
      ]))
      const definition = fields.find(field => field.name === 'Source IP')!
      const template: NodeTemplate = {
        ...metadata(), name: 'Alert', description: '', eventType: null,
        fields: [{ definitionId: definition.id, name: definition.name, dataType: 'ip', semanticRole: 'entity' }],
      }
      const invalidTemplate = { ...template, fields: [{ ...template.fields[0]!, value: 'case data' }] }
      await expect(nodeTemplates.create(invalidTemplate)).rejects.toThrow('Invalid node template')
      await nodeTemplates.create(template)
      const record = await cases.create({ name: 'Synthetic' })
      const fromTemplate = createNode(record.id, { x: 0, y: 0 }, { kind: 'template', title: 'Event', template }, time, id)
      await nodes.create(record.id, 0, fromTemplate)
      await nodeTemplates.update({ ...template, name: 'Edited template' })
      expect(await nodeTemplates.list()).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'Edited template' })]))

      const custom = { ...definition, ...metadata(), name: 'Custom IP' }
      await expect(propertyDefinitions.create({ ...custom, dataType: 'evidenceRef' })).rejects.toThrow('Invalid property definition')
      await propertyDefinitions.create(custom)
      await propertyDefinitions.update({ ...definition, name: 'Edited definition' })
      expect(await propertyDefinitions.get(definition.id)).toMatchObject({ name: 'Edited definition' })
      await propertyDefinitions.delete(definition.id)
      await nodeTemplates.delete(template.id)
      return { definition, custom, fromTemplate, template }
    })

    await workspace(async ({ nodes, propertyDefinitions, nodeTemplates }) => {
      expect(await propertyDefinitions.get(saved.definition.id)).toBeUndefined()
      expect(await propertyDefinitions.list()).toHaveLength(43)
      expect(await propertyDefinitions.get(saved.custom.id)).toEqual(saved.custom)
      expect(await nodeTemplates.get(saved.template.id)).toBeUndefined()
      expect(await nodes.get(saved.fromTemplate.caseId, saved.fromTemplate.id)).toEqual(saved.fromTemplate)
    })
  })

  it('persists presentation selections and cleans references through graph mutations', async () => {
    await workspace(async repo => {
      const record = await repo.cases.create({ name: 'Presentation', description: '', offenseReference: null })
      const event = node(record.id)
      const afterNode = await repo.nodes.create(record.id, record.revision, event)
      const property = { id: id(), definitionId: null, name: 'Note', dataType: 'text' as const, semanticRole: 'observation' as const, value: 'synthetic', ioc: null }
      const unrelated = { id: id(), definitionId: null, name: 'Keep', dataType: 'text' as const, semanticRole: 'attribute' as const, value: 'retained', ioc: null }
      const updated = { ...event, properties: [property, unrelated] }
      const afterProperty = await repo.commitGraph(record.id, afterNode.revision, { nodes: [{ before: event, after: updated }] })
      const selection = { id: record.id, caseId: record.id, timelineNodeIds: [event.id], eventDetails: [{ nodeId: event.id, propertyIds: [property.id, unrelated.id], observationIds: [property.id] }], createdAt: record.createdAt, updatedAt: record.updatedAt }
      const afterSelection = await repo.presentation.update(record.id, afterProperty.revision, selection)
      expect((await repo.cases.load(record.id))?.presentation).toMatchObject({ timelineNodeIds: [event.id] })
      const propertyDeleted = { ...updated, properties: [unrelated] }
      const afterPropertyDelete = { ...selection, eventDetails: [{ ...selection.eventDetails[0]!, propertyIds: [unrelated.id], observationIds: [] }] }
      const afterDelete = await repo.commitGraph(record.id, afterSelection.revision, { nodes: [{ before: updated, after: propertyDeleted }], presentation: { before: selection, after: afterPropertyDelete } })
      expect((await repo.cases.load(record.id))?.presentation).toMatchObject({ eventDetails: [{ propertyIds: [unrelated.id], observationIds: [] }] })
      await repo.commitGraph(record.id, afterDelete.revision, { nodes: [{ before: propertyDeleted }], presentation: { before: afterPropertyDelete, after: { ...afterPropertyDelete, timelineNodeIds: [], eventDetails: [] } } })
      expect((await repo.cases.load(record.id))?.presentation).toMatchObject({ timelineNodeIds: [], eventDetails: [] })
    })
  })

  it('round-trips conclusions, isolates them by case and clears them with case deletion', async () => {
    await workspace(async repo => {
      const first = await repo.cases.create({ name: 'Conclusion one' })
      const second = await repo.cases.create({ name: 'Conclusion two' })
      const snapshot = (await repo.cases.load(first.id))!
      const conclusion = { verdict: 'True Positive' as const, summary: 'Observed repeated authentication failures.', reasoning: 'The source and timing align with the alert.', recommendations: 'Review account controls.' }
      const saved = await repo.commitGraph(first.id, snapshot.case.revision, { conclusion: { before: snapshot.conclusion, after: conclusion } })
      expect((await repo.cases.load(first.id))?.conclusion).toEqual(conclusion)
      expect((await repo.cases.load(second.id))?.conclusion).toMatchObject({ verdict: 'Not determined', summary: '' })

      const backup = await repo.exportBackup()
      await repo.restoreBackup(backup)
      expect((await repo.cases.load(first.id))?.conclusion).toEqual(conclusion)
      await repo.cases.delete(first.id, saved.revision)
      expect(await repo.cases.get(first.id)).toBeUndefined()
      expect((await repo.cases.load(second.id))?.conclusion).toMatchObject({ verdict: 'Not determined' })
    })
  })

  it('round-trips checklists, preserves stable order and isolates case-owned tasks', async () => {
    await workspace(async repo => {
      const first = await repo.cases.create({ name: 'Checklist one' })
      const second = await repo.cases.create({ name: 'Checklist two' })
      const tasks = [
        { id: id(), title: 'Review evidence', notes: 'Keep the original timestamps.', completed: false },
        { id: id(), title: 'Record conclusion', notes: '', completed: true },
      ]
      const saved = await repo.commitGraph(first.id, first.revision, { checklist: { before: [], after: tasks } })
      expect((await repo.cases.load(first.id))?.checklist).toEqual(tasks)
      expect((await repo.cases.load(second.id))?.checklist).toEqual([])

      await repo.restoreBackup(await repo.exportBackup())
      expect((await repo.cases.load(first.id))?.checklist).toEqual(tasks)
      await repo.cases.delete(first.id, saved.revision)
      expect(await repo.cases.get(first.id)).toBeUndefined()
      expect((await repo.cases.load(second.id))?.checklist).toEqual([])
    })
  })

  it('protects presentation revisions, restores cleanup through undo/redo, and isolates case deletion', async () => {
    await workspace(async repo => {
      const first = await repo.cases.create({ name: 'Presentation one' })
      const second = await repo.cases.create({ name: 'Presentation two' })
      const event = node(first.id)
      const firstWithNode = await repo.nodes.create(first.id, first.revision, event)
      const property = { id: id(), definitionId: null, name: 'Value', dataType: 'text' as const, semanticRole: 'attribute' as const, value: 'synthetic', ioc: null }
      const updated = { ...event, properties: [property] }
      const afterProperty = await repo.commitGraph(first.id, firstWithNode.revision, { nodes: [{ before: event, after: updated }] })
      const selection = { id: first.id, caseId: first.id, timelineNodeIds: [event.id], eventDetails: [{ nodeId: event.id, propertyIds: [property.id], observationIds: [] }], createdAt: first.createdAt, updatedAt: first.updatedAt }
      const saved = await repo.presentation.update(first.id, afterProperty.revision, selection)
      await expect(repo.presentation.update(first.id, saved.revision - 1, selection)).rejects.toBeInstanceOf(RevisionConflictError)
      const cleaned = { ...selection, timelineNodeIds: [], eventDetails: [] }
      const removed = await repo.commitGraph(first.id, saved.revision, { nodes: [{ before: updated }], presentation: { before: selection, after: cleaned } })
      expect((await repo.cases.load(first.id))?.presentation).toMatchObject(cleaned)
      const restored = await repo.commitGraph(first.id, removed.revision, { nodes: [{ after: updated }], presentation: { before: cleaned, after: selection } }, true)
      expect((await repo.cases.load(first.id))?.presentation).toMatchObject(selection)
      await repo.commitGraph(first.id, restored.revision, { nodes: [{ before: updated }], presentation: { before: selection, after: cleaned } }, true)
      expect((await repo.cases.load(first.id))?.presentation).toMatchObject(cleaned)
      await repo.cases.delete(second.id, second.revision)
      expect(await repo.presentation.get(first.id)).toMatchObject({ caseId: first.id })
      await repo.cases.delete(first.id, (await repo.cases.get(first.id))!.revision)
      await expect(repo.presentation.get(first.id)).rejects.toThrow('Case does not exist')
    })
  })

  it('rolls back a compound presentation mutation when validation fails', async () => {
    await workspace(async repo => {
      const record = await repo.cases.create({ name: 'Atomic presentation' })
      const event = node(record.id)
      const afterCreate = await repo.nodes.create(record.id, record.revision, event)
      const invalid = { id: record.id, caseId: record.id, timelineNodeIds: [crypto.randomUUID()], eventDetails: [], createdAt: record.createdAt, updatedAt: record.updatedAt }
      await expect(repo.commitGraph(record.id, afterCreate.revision, { nodes: [{ after: { ...event, title: 'Should roll back' } }], presentation: { after: invalid } })).rejects.toThrow()
      expect(await repo.nodes.get(record.id, event.id)).toEqual(event)
      expect((await repo.cases.load(record.id))?.presentation).toMatchObject({ timelineNodeIds: [], eventDetails: [] })
    })
  })

  it('fails closed before opening or seeding when Web Locks are unavailable or occupied', async () => {
    const use = vi.fn(async () => undefined)
    await expect(withInvestigationPersistence(use, {
      name, locks: {},
    })).rejects.toMatchObject({ reason: 'unavailable' })
    expect(await Dexie.exists(name)).toBe(false)

    await workspace(async () => {
      const contenderName = `${name}-contender`
      await expect(withInvestigationPersistence(use, { name: contenderName, locks }))
        .rejects.toMatchObject({ reason: 'occupied' })
      expect(await Dexie.exists(contenderName)).toBe(false)
    })
    expect(use).not.toHaveBeenCalled()
  })

  it('drains admitted writes and rejects writes through an expired workspace', async () => {
    const stale = await workspace(async repositories => {
      // Keep the transaction pending as the workspace callback returns.
      const pending = repositories.cases.create({ name: 'Admitted write' })
      return { repositories, pending }
    })
    await expect(stale.pending).resolves.toMatchObject({ name: 'Admitted write' })
    await expect(stale.repositories.cases.create({ name: 'Expired write' }))
      .rejects.toMatchObject({ reason: 'released' })
    await workspace(async ({ cases }) => {
      expect(await cases.list()).toMatchObject([{ name: 'Admitted write' }])
    })
  })
})
