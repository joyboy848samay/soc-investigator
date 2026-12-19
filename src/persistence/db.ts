import Dexie from 'dexie'
import type { Table } from 'dexie'
import type {
  Attachment, EvidenceReference, InvestigationCase, InvestigationNode, NodeTemplate, PersistedInvestigationGroup,
  PropertyDefinition, Relationship, PresentationSelection, QueryLibraryRecord,
} from '../domain/model'
import { requireValid, timestamp } from '../domain/validation'

const defaultFields: Pick<PropertyDefinition, 'name' | 'dataType' | 'semanticRole'>[] = [
  { name: 'Source IP', dataType: 'ip', semanticRole: 'entity' },
  { name: 'Destination IP', dataType: 'ip', semanticRole: 'entity' },
  { name: 'Username', dataType: 'username', semanticRole: 'entity' },
  { name: 'Hostname', dataType: 'hostname', semanticRole: 'entity' },
  { name: 'Destination Port', dataType: 'port', semanticRole: 'attribute' },
  { name: 'File Hash', dataType: 'hash', semanticRole: 'entity' },
  { name: 'Observation', dataType: 'longText', semanticRole: 'observation' },
]

export class InvestigationDatabase extends Dexie {
  declare cases: Table<InvestigationCase, string>
  declare attachments: Table<Attachment, string>
  declare contents: Table<{ id: string; blob: Blob }, string>
  declare eventTypes: Table<{ name: string }, string>
  declare nodes: Table<InvestigationNode, string>
  declare groups: Table<PersistedInvestigationGroup, string>
  declare relationships: Table<Relationship, string>
  declare evidenceReferences: Table<EvidenceReference, string>
  declare propertyDefinitions: Table<PropertyDefinition, string>
  declare nodeTemplates: Table<NodeTemplate, string>
  declare presentations: Table<PresentationSelection, string>
  declare queryLibrary: Table<QueryLibraryRecord, string>

  constructor(name = 'soc-investigator', clock: () => number = Date.now) {
    super(name, { autoOpen: false })
    this.version(1).stores({
      cases: 'id, updatedAt',
      nodes: 'id, caseId, [caseId+updatedAt]',
      relationships: 'id, caseId, [caseId+sourceNodeId], [caseId+targetNodeId]',
      evidenceReferences: 'id, caseId, [caseId+updatedAt]',
      propertyDefinitions: 'id, updatedAt',
      nodeTemplates: 'id, updatedAt',
    })

    this.version(2).stores({ attachments: 'id, caseId, [caseId+nodeId]', contents: 'id', eventTypes: 'name' })
      .upgrade(async tx => {
        const types = new Set<string>()
        for (const store of ['nodes', 'nodeTemplates']) {
          await tx.table(store).toCollection().each(row => { if (row.eventType?.trim()) types.add(row.eventType) })
        }
        await tx.table('eventTypes').bulkPut([...types].map(name => ({ name })))
      })

    this.version(3).stores({ presentations: 'caseId' })
    // F003 is deferred, but databases created by it must remain openable and preservable.
    this.version(4).stores({ groups: 'id, caseId, [caseId+updatedAt]' })
    // Global Query Library records are independent of cases and use record revisions for stale-tab protection.
    this.version(5).stores({ queryLibrary: 'id, updatedAt, revision, category' })
    // Populate runs once in the schema creation transaction. Reopening preserves deletions.
    this.on('populate', transaction => {
      const now = clock()
      requireValid(timestamp(now), 'Invalid seed timestamp')
      return transaction.table('propertyDefinitions').bulkAdd(defaultFields.map((field, index) => ({
        ...field,
        id: `5c474500-9ef8-4e31-a856-9aba7700000${index + 1}`,
        createdAt: now,
        updatedAt: now,
      })))
    })
  }
}
