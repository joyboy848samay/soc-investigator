import { encodeBackup, parseBackup, stores } from '../domain/backup'
import type { Table } from 'dexie'
import type { Change, CaseRecordRepository, InvestigationRepositories, LibraryRepository } from '../application/ports'
import type { InvestigationCase, RecordMetadata } from '../domain/model'
import {
  requireValid, revision, timestamp, validateCase, validateEvidenceReference, validateNode,
  validateNodeTemplate, validatePropertyDefinition, validateRelationship, validateViewport,
} from '../domain/validation'
import { withWorkspaceLock } from '../platform/workspaceLock'
import type { WorkspaceLockManager, WorkspaceWrites } from '../platform/workspaceLock'
import { InvestigationDatabase } from './db'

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
      return runSession(createRepositories(db, writes, clock, newId))
    }, locks)
  } finally {
    db.close()
  }
}

type CaseRecord = RecordMetadata & { caseId: string }

function createRepositories(
  db: InvestigationDatabase,
  writes: WorkspaceWrites,
  clock: () => number,
  newId: () => string,
): InvestigationRepositories {
  const caseTables = [db.cases, db.nodes, db.relationships, db.evidenceReferences]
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
  ): LibraryRepository<T> {
    return {
      async get(id) {
        return table.get(id)
      },
      async list() {
        return table.orderBy('updatedAt').reverse().toArray()
      },
      create(record) {
        return writes.run(async () => {
          validate(record)
          await table.add(record)
          return record
        })
      },
      update(record) {
        return writes.run(() => db.transaction('rw', table, async () => {
          validate(record)
          const snapshot = structuredClone(record)
          const previous = await table.get(snapshot.id)
          requireValid(previous, 'Library record does not exist')
          const updated = { ...snapshot, createdAt: previous.createdAt, updatedAt: now() }
          await table.put(updated)
          return updated
        }))
      },
      delete(id) {
        return writes.run(() => table.delete(id))
      },
    }
  }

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
    return node
  }, async ({ caseId, id }) => {
    await db.relationships.where('[caseId+sourceNodeId]').equals([caseId, id]).delete()
    await db.relationships.where('[caseId+targetNodeId]').equals([caseId, id]).delete()
  })
  const relationships = scopedRepository(db.relationships, async record => {
    validateRelationship(record)
    const snapshot = { ...record }
    const { id, caseId, sourceNodeId, targetNodeId } = snapshot
    await requireOwned(db.nodes, caseId, sourceNodeId)
    await requireOwned(db.nodes, caseId, targetNodeId)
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
    exportBackup() {
      return db.transaction('r', stores, async () => {
        const [cases, nodes, relationships, evidenceReferences, propertyDefinitions, nodeTemplates] = await Promise.all([
          db.cases.toArray(), db.nodes.toArray(), db.relationships.toArray(),
          db.evidenceReferences.toArray(), db.propertyDefinitions.toArray(), db.nodeTemplates.toArray(),
        ])
        return encodeBackup({ cases, nodes, relationships, evidenceReferences, propertyDefinitions, nodeTemplates })
      })
    },
    restoreBackup(json) {
      return writes.run(async () => {
        const data = parseBackup(json)
        return db.transaction('rw', stores, async () => {
          for (const key of stores) {
            const table = db.table(key)
            await table.clear()
            await table.bulkAdd(data[key])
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
            createdAt: time, updatedAt: time, revision: 0, viewport: { x: 0, y: 0, zoom: 1 },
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
          const [nodes, relationships, evidenceReferences] = await Promise.all([
            inCase(db.nodes, id).toArray(),
            inCase(db.relationships, id).toArray(),
            inCase(db.evidenceReferences, id).toArray(),
          ])
          return { case: record, nodes, relationships, evidenceReferences }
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
          await inCase(db.evidenceReferences, id).delete()
          await db.cases.delete(id)
        })
      },
    },
    nodes: { ...nodes.repository, count: caseId => inCase(db.nodes, caseId).count() },
    relationships: relationships.repository,
    evidenceReferences: evidenceReferences.repository,
    commitGraph(caseId, expectedRevision, patch, history) {
      return editCase(caseId, expectedRevision, async (current, updatedAt) => {
        // Resolve dependencies in both directions, including undo of a cascading deletion.
        for (const change of patch.relationships ?? []) {
          if (!change.after) await relationships.apply(caseId, change, updatedAt)
        }
        for (const change of patch.evidenceReferences ?? []) {
          if (change.after) await evidenceReferences.apply(caseId, change, updatedAt)
        }
        for (const change of patch.nodes ?? []) await nodes.apply(caseId, change, updatedAt, history)
        for (const change of patch.relationships ?? []) {
          if (change.after) await relationships.apply(caseId, change, updatedAt)
        }
        for (const change of patch.evidenceReferences ?? []) {
          if (!change.after) await evidenceReferences.apply(caseId, change, updatedAt)
        }
        return current
      })
    },
    propertyDefinitions: libraryRepository(db.propertyDefinitions, validatePropertyDefinition),
    nodeTemplates: libraryRepository(db.nodeTemplates, validateNodeTemplate),
  }
}
