import { encodeBackup, parseBackup, maxBytes, stores } from '../domain/backup'
import type { Table } from 'dexie'
import type { Change, CaseRecordRepository, InvestigationRepositories, LibraryRepository } from '../application/ports'
import type { InvestigationCase, InvestigationDocuments, PresentationSelection, QueryLibraryRecord, RecordMetadata } from '../domain/model'
import { emptyConclusion } from '../domain/conclusion'
import {
  requireValid, revision, timestamp, uuid, validateAttachment, validateCase, validateChecklist, validateConclusion, validateDocuments, validateEvidenceReference, validateNode, validateMissingTelemetryMarker, validateMitreMapping,
  validateNodeTemplate, validatePropertyDefinition, validateQueryLibraryRecord, validateRelationship, validateViewport, validatePresentation,
} from '../domain/validation'
import { withWorkspaceLock } from '../platform/workspaceLock'
import type { WorkspaceLockManager, WorkspaceWrites } from '../platform/workspaceLock'
import { InvestigationDatabase } from './db'
import { networkProperties, networkTemplates } from '../domain/networkBuiltins'

import { RevisionConflictError } from '../application/ports'
export { RevisionConflictError }

interface PersistenceOptions {
  name?: string
  clock?: () => number
  newId?: () => string
  locks?: WorkspaceLockManager
}

export async function withInvestigationPersistence<T>(
  runSession: (repositories: InvestigationRepositories) => Promise<T>,
  { name, clock = Date.now, newId = () => crypto.randomUUID(), locks }: PersistenceOptions = {},
): Promise<T> {
  const db = new InvestigationDatabase(name, clock)
  try {
    return await withWorkspaceLock(async writes => {
      await writes.run(() => db.open())
      const repositories = createRepositories(db, writes, clock, newId)
      await ensureBuiltins(db, writes, clock, newId)
      return runSession(repositories)
    }, locks)
  } finally {
    db.close()
  }
}

async function ensureBuiltins(
  db: InvestigationDatabase,
  writes: WorkspaceWrites,
  clock: () => number,
  newId: () => string,
) {
  await writes.run(() => db.transaction('rw', db.propertyDefinitions, db.nodeTemplates, db.nodes, db.eventTypes, async () => {
    const definitions = await db.propertyDefinitions.toArray()
    const byKey = new Map(definitions.map(item => [`${item.name.trim().toLowerCase()}|${item.dataType}`, item]))
    const now = clock()
    for (const property of networkProperties) {
      const key = `${property.name.trim().toLowerCase()}|${property.dataType}`
      const existing = byKey.get(key)
      if (existing) {
        if (uuid(existing.id)) continue
        const repaired = { ...existing, id: newId() }
        validatePropertyDefinition(repaired)
        await db.propertyDefinitions.delete(existing.id)
        await db.propertyDefinitions.add(repaired)
        const nodes = await db.nodes.toArray()
        for (const node of nodes) {
          if (!node.properties.some(field => field.definitionId === existing.id)) continue
          const updated = { ...node, properties: node.properties.map(field =>
            field.definitionId === existing.id ? { ...field, definitionId: repaired.id } : field) }
          validateNode(updated)
          await db.nodes.put(updated)
        }
        const templates = await db.nodeTemplates.toArray()
        for (const template of templates) {
          if (!template.fields.some(field => field.definitionId === existing.id)) continue
          const updated = { ...template, fields: template.fields.map(field =>
            field.definitionId === existing.id ? { ...field, definitionId: repaired.id } : field) }
          validateNodeTemplate(updated)
          await db.nodeTemplates.put(updated)
        }
        byKey.set(key, repaired)
        continue
      }
      const record = { ...property, id: newId(), createdAt: now, updatedAt: now }
      validatePropertyDefinition(record)
      await db.propertyDefinitions.add(record)
      byKey.set(key, record)
    }
    const existing = await db.nodeTemplates.toArray()
    const names = new Set(existing.map(item => item.name.trim().toLowerCase()))
    for (const template of networkTemplates) {
      const key = template.name.trim().toLowerCase()
      if (names.has(key)) continue
      const fields = template.properties.map(name => {
        const expected = networkProperties.find(item => item.name.trim().toLowerCase() === name.trim().toLowerCase())
        requireValid(expected, `Missing built-in property definition: ${name}`)
        const definition = byKey.get(`${expected.name.trim().toLowerCase()}|${expected.dataType}`)
        requireValid(definition, `Missing built-in property definition: ${name}`)
        return { definitionId: definition.id, name: definition.name, dataType: definition.dataType, semanticRole: definition.semanticRole }
      })
      const record = { id: newId(), name: template.name, description: template.description, eventType: template.eventType,
        fields, createdAt: now, updatedAt: now }
      validateNodeTemplate(record)
      await db.nodeTemplates.add(record)
      await db.eventTypes.put({ name: template.eventType })
      names.add(key)
    }
  }))
}

type CaseRecord = RecordMetadata & { caseId: string }
function emptyPresentation(record: InvestigationCase): PresentationSelection {
  return { id: record.id, caseId: record.id, timelineNodeIds: [], eventDetails: [], createdAt: record.createdAt, updatedAt: record.updatedAt }
}
function emptyDocuments(): InvestigationDocuments {
  return { analysis: [{ type: 'paragraph', content: '' }], roughWork: [{ type: 'paragraph', content: '' }] }
}
function createRepositories(
  db: InvestigationDatabase,
  writes: WorkspaceWrites,
  clock: () => number,
  newId: () => string,
): InvestigationRepositories {
  const caseTables = [db.cases, db.nodes, db.groups, db.relationships, db.evidenceReferences, db.attachments, db.contents, db.eventTypes, db.presentations]
  const inCase = <T extends CaseRecord>(table: Table<T, string>, caseId: string) =>
    table.where('caseId').equals(caseId)

  function now() {
    const time = clock()
    requireValid(timestamp(time), 'Invalid update timestamp')
    return time
  }

  async function requireCase(id: string, expectedRevision?: number) {
    const record = await db.cases.get(id)
    requireValid(record, 'Case does not exist')
    if (expectedRevision !== undefined && record.revision !== expectedRevision) {
      throw new RevisionConflictError('Case revision has changed')
    }
    return record
  }

  async function requireOwned<T extends CaseRecord>(table: Table<T, string>, caseId: string, id: string) {
    const record = await table.get(id)
    requireValid(record && record.caseId === caseId, 'Record does not exist in this case')
    return record
  }

  function writeCase<T>(
    caseId: string,
    expectedRevision: number,
    change: (current: InvestigationCase) => Promise<T>,
  ): Promise<T> {
    return writes.run(() => db.transaction('rw', caseTables, async () => {
      requireValid(revision(expectedRevision), 'Invalid expected case revision')
      return change(await requireCase(caseId, expectedRevision))
    }))
  }

  function editCase(
    caseId: string,
    expectedRevision: number,
    change: (current: InvestigationCase, updatedAt: number) => Promise<InvestigationCase>,
  ) {
    return writeCase(caseId, expectedRevision, async current => {
      requireValid(revision(current.revision + 1), 'Case revision limit reached')
      const updatedAt = now()
      const changes = await change(current, updatedAt)
      const updated = { ...changes, updatedAt, revision: current.revision + 1 }
      await db.cases.put(updated)
      return updated
    })
  }

  function scopedRepository<T extends CaseRecord>(
    table: Table<T, string>,
    validate: (record: T, previous?: T, history?: boolean) => Promise<T>,
    beforeDelete?: (record: T) => Promise<void>,
  ) {
    async function apply(caseId: string, change: Change<T>, updatedAt: number, history = false) {
      const { before, after } = change
      if (before) {
        requireValid(before.caseId === caseId, 'Record belongs to another case')
        const previous = await requireOwned(table, caseId, before.id)
        if (!after) {
          await beforeDelete?.(previous)
          await table.delete(previous.id)
          return
        }
        requireValid(after.caseId === caseId && after.id === previous.id, 'Record identity changed during update')
        const validated = await validate(after, previous, history)
        await table.put({ ...validated, createdAt: previous.createdAt, updatedAt })
      } else {
        requireValid(after && after.caseId === caseId, 'Record belongs to another case')
        await table.add(await validate(after))
      }
    }

    const repository: CaseRecordRepository<T> = {
      async get(caseId, id) {
        const record = await table.get(id)
        return record?.caseId === caseId ? record : undefined
      },
      async list(caseId) {
        return inCase(table, caseId).toArray()
      },
      create(caseId, expectedRevision, record) {
        return editCase(caseId, expectedRevision, async current => {
          await apply(caseId, { after: record }, record.createdAt)
          return current
        })
      },
      update(caseId, expectedRevision, record) {
        return editCase(caseId, expectedRevision, async (current, updatedAt) => {
          await apply(caseId, { before: record, after: record }, updatedAt)
          return current
        })
      },
      delete(caseId, expectedRevision, id) {
        return editCase(caseId, expectedRevision, async current => {
          const record = await requireOwned(table, caseId, id)
          await beforeDelete?.(record)
          await table.delete(id)
          return current
        })
      },
    }
    return { repository, apply }
  }

  function libraryRepository<T extends RecordMetadata>(
    table: Table<T, string>,
    validate: (value: unknown) => void,
    rememberType?: (item: T) => string | null,
  ): LibraryRepository<T> {
    const tables = rememberType ? [table, db.eventTypes] : [table]
    async function register(record: T) {
      const name = rememberType?.(record)
      if (name?.trim()) await db.eventTypes.put({ name })
    }
    return {
      async get(id) {
        return table.get(id)
      },
      async list() {
        return table.orderBy('updatedAt').reverse().toArray()
      },
      create(record) {
        return writes.run(() => db.transaction('rw', tables, async () => {
          validate(record)
          const snapshot = structuredClone(record)
          await register(snapshot)
          await table.add(snapshot)
          return snapshot
        }))
      },
      update(record) {
        return writes.run(() => db.transaction('rw', tables, async () => {
          validate(record)
          const snapshot = structuredClone(record)
          const previous = await table.get(snapshot.id)
          requireValid(previous, 'Library record does not exist')
          const updated = { ...snapshot, createdAt: previous.createdAt, updatedAt: now() }
          await register(updated)
          await table.put(updated)
          return updated
        }))
      },
      delete(id) {
        return writes.run(() => table.delete(id))
      },
    }
  }

  const queryLibrary = {
    async get(id: string) { return db.queryLibrary.get(id) },
    async list() { return db.queryLibrary.orderBy('updatedAt').reverse().toArray() },
    create(record: QueryLibraryRecord) {
      return writes.run(() => db.transaction('rw', db.queryLibrary, async () => {
        validateQueryLibraryRecord(record)
        const snapshot = structuredClone(record)
        await db.queryLibrary.add(snapshot)
        return snapshot
      }))
    },
    update(record: QueryLibraryRecord) {
      return writes.run(() => db.transaction('rw', db.queryLibrary, async () => {
        validateQueryLibraryRecord(record)
        const previous = await db.queryLibrary.get(record.id)
        requireValid(previous, 'Query Library record does not exist')
        requireValid(previous.revision === record.revision, 'Query Library record changed elsewhere')
        const updated = { ...structuredClone(record), createdAt: previous.createdAt, updatedAt: now(), revision: previous.revision + 1 }
        validateQueryLibraryRecord(updated)
        await db.queryLibrary.put(updated)
        return updated
      }))
    },
    delete(id: string, expectedRevision?: number) {
      return writes.run(() => db.transaction('rw', db.queryLibrary, async () => {
        const previous = await db.queryLibrary.get(id)
        requireValid(previous, 'Query Library record does not exist')
        if (expectedRevision !== undefined) requireValid(previous.revision === expectedRevision, 'Query Library record changed elsewhere')
        await db.queryLibrary.delete(id)
      }))
    },
  }

  async function deleteFiles(ids: string[]) {
    await db.contents.bulkDelete(ids)
    await db.attachments.bulkDelete(ids)
  }

  const attachments = scopedRepository(db.attachments, async file => {
    validateAttachment(file)
    if (file.nodeId) await requireOwned(db.nodes, file.caseId, file.nodeId)
    return file
  }, async file => { await db.contents.delete(file.id) })

  const nodes = scopedRepository(db.nodes, async (record, previous, history) => {
    const node = structuredClone(validateNode(record, history ? undefined : previous))
    const evidenceIds = new Set<string>()
    for (const property of node.properties) {
      if (property.dataType === 'evidenceRef' && typeof property.value === 'string') {
        evidenceIds.add(property.value)
      }
    }
    const evidence = await db.evidenceReferences.bulkGet([...evidenceIds])
    requireValid(evidence.every(reference => reference?.caseId === node.caseId),
      'Evidence reference does not exist in this case')

    // Embedded IDs have no index in schema v1. Check only IDs introduced by this edit.
    const existingIds = new Set(previous?.properties.map(property => property.id))
    const newIds = new Set(node.properties.map(property => property.id).filter(id => !existingIds.has(id)))
    if (newIds.size > 0) {
      const collision = await db.nodes.filter(other => other.id !== node.id &&
        other.properties.some(property => newIds.has(property.id))).first()
      requireValid(!collision, 'Duplicate property ID')
    }
    if (node.eventType?.trim()) await db.eventTypes.put({ name: node.eventType })
    return node
  }, async ({ caseId, id }) => {
    await deleteFiles(await db.attachments.where('[caseId+nodeId]').equals([caseId, id]).primaryKeys())
    await db.relationships.where('[caseId+sourceNodeId]').equals([caseId, id]).delete()
    await db.relationships.where('[caseId+targetNodeId]').equals([caseId, id]).delete()
    const groups = await inCase(db.groups, caseId).filter(group => group.memberNodeIds.includes(id)).toArray()
    for (const group of groups) {
      const members = group.memberNodeIds.filter(memberId => memberId !== id)
      if (members.length) await db.groups.put({ ...group, memberNodeIds: members, updatedAt: now() })
      else await db.groups.delete(group.id)
    }
  })
  const relationships = scopedRepository(db.relationships, async record => {
    validateRelationship(record)
    const snapshot = { ...record }
    const { id, caseId, sourceNodeId, targetNodeId } = snapshot
    const sourceNode = await db.nodes.get(sourceNodeId)
    const targetNode = await db.nodes.get(targetNodeId)
    const markers = new Set((await requireCase(caseId)).missingTelemetryMarkers?.map(marker => marker.id) ?? [])
    requireValid((sourceNode?.caseId === caseId || markers.has(sourceNodeId)) && (targetNode?.caseId === caseId || markers.has(targetNodeId)), 'Relationship endpoint is not in this case')
    const duplicate = await db.relationships.where('[caseId+sourceNodeId]').equals([caseId, sourceNodeId])
      .filter(edge => edge.id !== id && edge.targetNodeId === targetNodeId).first()
    requireValid(!duplicate, 'Duplicate directed relationship')
    return snapshot
  })
  const evidenceReferences = scopedRepository(db.evidenceReferences, async record => {
    validateEvidenceReference(record)
    return { ...record }
  }, async ({ caseId, id }) => {
    const linked = await inCase(db.nodes, caseId).filter(node => node.properties.some(
      property => property.dataType === 'evidenceRef' && property.value === id,
    )).first()
    requireValid(!linked, 'Evidence reference is still linked to a node')
  })

  return {
    eventTypes: () => db.eventTypes.toCollection().primaryKeys(),
    async readAttachment(caseId, id) {
      return db.transaction('r', db.attachments, db.contents, async () => {
        await requireOwned(db.attachments, caseId, id)
        const row = await db.contents.get(id)
        requireValid(row, 'Missing attachment contents')
        return row.blob
      })
    },
    async exportBackup() {
      const snapshot = await db.transaction('r', db.tables, async () => {
        const [cases, nodes, relationships, evidenceReferences, propertyDefinitions, nodeTemplates,
          attachments, contents, eventTypes, presentationSelections, groups, queryLibrary] = await Promise.all([
          db.cases.toArray(), db.nodes.toArray(), db.relationships.toArray(),
          db.evidenceReferences.toArray(), db.propertyDefinitions.toArray(), db.nodeTemplates.toArray(),
          db.attachments.toArray(), db.contents.toArray(), db.eventTypes.toCollection().primaryKeys(), db.presentations.toArray(), db.groups.toArray(), db.queryLibrary.toArray(),
        ])
        return { cases, nodes, relationships, evidenceReferences, propertyDefinitions, nodeTemplates, attachments, contents, eventTypes, presentationSelections, groups, queryLibrary }
      })
      const { attachments: files, contents, ...records } = snapshot
      const blobs = new Map(contents.map(row => [row.id, row.blob]))
      const attachments = []
      let encodedSize = 0
      for (const file of files) {
        encodedSize += Math.ceil(file.size / 3) * 4
        requireValid(encodedSize <= maxBytes, 'Backup exceeds 25 MiB')
        const bytes = new Uint8Array(await blobs.get(file.id)!.arrayBuffer())
        const chunks = []
        for (let i = 0; i < bytes.length; i += 8192) chunks.push(String.fromCharCode(...bytes.subarray(i, i + 8192)))
        attachments.push({ ...file, base64: btoa(chunks.join('')) })
      }
      return encodeBackup({ ...records, attachments })
    },
    restoreBackup(json) {
      return writes.run(async () => {
        const data = parseBackup(json)
        return db.transaction('rw', db.tables, async () => {
          for (const key of stores) {
            const table = db.table(key)
            await table.clear()
            await table.bulkAdd(data[key])
          }
          await db.groups.clear()
          await db.groups.bulkAdd(data.groups ?? [])
          if (Object.hasOwn(data, 'queryLibrary')) {
            await db.queryLibrary.clear()
            await db.queryLibrary.bulkAdd(data.queryLibrary ?? [])
          }
          await db.attachments.clear()
          await db.contents.clear()
          await db.eventTypes.clear()
          await db.presentations.clear()
          const names = new Set(data.eventTypes ?? [])
          for (const row of [...data.nodes, ...data.nodeTemplates]) if (row.eventType?.trim()) names.add(row.eventType)
          await db.eventTypes.bulkAdd([...names].map(name => ({ name })))
          await db.presentations.bulkAdd(data.presentationSelections ?? [])
          for (const { base64, ...file } of data.attachments ?? []) {
            const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0))
            await db.attachments.add(file)
            await db.contents.add({ id: file.id, blob: new Blob([bytes], { type: file.mediaType }) })
          }
          return data
        })
      })
    },
    cases: {
      create({ name, description = '', offenseReference = null }) {
        return writes.run(async () => {
          const time = now()
          const record: InvestigationCase = {
            id: newId(), name: typeof name === 'string' ? name.trim() : name, description, offenseReference,
            createdAt: time, updatedAt: time, revision: 0, viewport: { x: 0, y: 0, zoom: 1 }, conclusion: emptyConclusion(), checklist: [], analysisDocuments: emptyDocuments(),
          }
          validateCase(record)
          await db.cases.add(record)
          return record
        })
      },
      async get(id) {
        return db.cases.get(id)
      },
      async list() {
        return db.cases.orderBy('updatedAt').reverse().toArray()
      },
      load(id) {
        return db.transaction('r', caseTables, async () => {
          const record = await db.cases.get(id)
          if (!record) return undefined
          const [nodes, relationships, evidenceReferences, presentation] = await Promise.all([
            inCase(db.nodes, id).toArray(),
            inCase(db.relationships, id).toArray(),
            inCase(db.evidenceReferences, id).toArray(),
            db.presentations.get(id),
          ])
          return { case: record, nodes, relationships, evidenceReferences, presentation: presentation ?? emptyPresentation(record), conclusion: record.conclusion ?? emptyConclusion(), checklist: record.checklist ?? [], documents: record.analysisDocuments ?? emptyDocuments(), attachments: await inCase(db.attachments, id).toArray(), ...(record.missingTelemetryMarkers ? { missingTelemetryMarkers: record.missingTelemetryMarkers } : {}), ...(record.mitreMappings ? { mitreMappings: record.mitreMappings } : {}) }
        })
      },
      update(id, expectedRevision, details) {
        return editCase(id, expectedRevision, async current => {
          const { name, description, offenseReference } = details
          const updated = { ...current, name: typeof name === 'string' ? name.trim() : name, description, offenseReference }
          validateCase(updated)
          return updated
        })
      },
      updateViewport(id, viewport) {
        return writes.run(() => db.transaction('rw', db.cases, async () => {
          validateViewport(viewport)
          const snapshot = { ...viewport }
          await requireCase(id)
          await db.cases.update(id, { viewport: snapshot })
        }))
      },
      delete(id, expectedRevision) {
        return writeCase(id, expectedRevision, async () => {
          await inCase(db.relationships, id).delete()
          await inCase(db.nodes, id).delete()
          await inCase(db.groups, id).delete()
          await inCase(db.evidenceReferences, id).delete()
          await db.presentations.delete(id)
          await deleteFiles(await inCase(db.attachments, id).primaryKeys())
          await db.cases.delete(id)
        })
      },
    },
    nodes: { ...nodes.repository, count: caseId => inCase(db.nodes, caseId).count() },
    relationships: relationships.repository,
    evidenceReferences: evidenceReferences.repository,
    presentation: {
      async get(caseId) { const item = await db.presentations.get(caseId); const record = await requireCase(caseId); return item ?? emptyPresentation(record) },
      update(caseId, expectedRevision, record) { return editCase(caseId, expectedRevision, async current => { requireValid(record.id === caseId && record.caseId === caseId, 'Invalid presentation identity'); validatePresentation(record, await inCase(db.nodes, caseId).toArray()); await db.presentations.put(record); return current }) },
    },
    commitGraph(caseId, expectedRevision, patch, history) {
      return editCase(caseId, expectedRevision, async (current, updatedAt) => {
        if (patch.missingTelemetryMarkers) {
          current.missingTelemetryMarkers = patch.missingTelemetryMarkers.after
          for (const marker of patch.missingTelemetryMarkers.after ?? []) validateMissingTelemetryMarker(marker)
          validateCase(current)
          await db.cases.put({ ...current, updatedAt })
        }
        if (patch.mitreMappings) {
          current.mitreMappings = patch.mitreMappings.after
          for (const mapping of patch.mitreMappings.after ?? []) validateMitreMapping(mapping)
          validateCase(current)
          const nodeIds = new Set(await inCase(db.nodes, caseId).primaryKeys() as string[])
          for (const change of patch.nodes ?? []) {
            if (change.after) nodeIds.add(change.after.id)
            else if (change.before) nodeIds.delete(change.before.id)
          }
          requireValid((patch.mitreMappings.after ?? []).every(mapping => mapping.caseId === caseId && nodeIds.has(mapping.eventId)), 'MITRE mapping must reference an event in this case')
          await db.cases.put({ ...current, updatedAt })
        }
        for (const change of patch.attachments ?? []) {
          if (!change.after) await attachments.apply(caseId, change, updatedAt)
        }
        // Resolve dependencies in both directions, including undo of a cascading deletion.
        for (const change of patch.relationships ?? []) {
          if (!change.after) await relationships.apply(caseId, change, updatedAt)
        }
        for (const change of patch.evidenceReferences ?? []) {
          if (change.after) await evidenceReferences.apply(caseId, change, updatedAt)
        }
        for (const change of patch.nodes ?? []) await nodes.apply(caseId, change, updatedAt, history)
        if (patch.presentation) {
          const item = patch.presentation.after
          if (item) { validatePresentation(item, await inCase(db.nodes, caseId).toArray()); await db.presentations.put({ ...item, updatedAt }) }
          else await db.presentations.delete(patch.presentation.before?.id ?? caseId)
        }
        if (patch.conclusion) {
          const item = patch.conclusion.after
          if (item) validateConclusion(item)
          current.conclusion = item
        }
        if (patch.checklist) {
          current.checklist = validateChecklist(patch.checklist.after)
        }
        if (patch.documents) {
          current.analysisDocuments = validateDocuments(patch.documents.after)
        }
        if (patch.standaloneIndicators) {
          current.standaloneIndicators = patch.standaloneIndicators.after
          validateCase(current)
        }
        for (const change of patch.relationships ?? []) {
          if (change.after) await relationships.apply(caseId, change, updatedAt)
        }
        for (const change of patch.evidenceReferences ?? []) {
          if (!change.after) await evidenceReferences.apply(caseId, change, updatedAt)
        }
        for (const change of patch.attachments ?? []) {
          const file = change.after
          if (!file) continue
          await attachments.apply(caseId, change, updatedAt)
          if (!change.before) {
            const blob = patch.contents?.[file.id]
            requireValid(blob instanceof Blob && blob.size === file.size, 'Invalid file contents')
            await db.contents.add({ id: file.id, blob })
          } else {
            const row = await db.contents.get(file.id)
            requireValid(row && row.blob.size === file.size, 'Attachment size changed')
          }
        }
        return current
      })
    },
    propertyDefinitions: libraryRepository(db.propertyDefinitions, validatePropertyDefinition),
    nodeTemplates: libraryRepository(db.nodeTemplates, validateNodeTemplate, item => item.eventType),
    queryLibrary,
  }
}
