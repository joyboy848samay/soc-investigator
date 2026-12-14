import Dexie from 'dexie'
import type { Table } from 'dexie'
import type {
  EvidenceReference, InvestigationCase, InvestigationNode, NodeTemplate,
  PropertyDefinition, Relationship,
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
  { name: 'Evidence', dataType: 'evidenceRef', semanticRole: 'evidence' },
]

export class InvestigationDatabase extends Dexie {
  declare cases: Table<InvestigationCase, string>
  declare nodes: Table<InvestigationNode, string>
  declare relationships: Table<Relationship, string>
  declare evidenceReferences: Table<EvidenceReference, string>
  declare propertyDefinitions: Table<PropertyDefinition, string>
  declare nodeTemplates: Table<NodeTemplate, string>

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
