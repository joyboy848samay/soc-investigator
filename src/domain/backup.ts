import type { EvidenceReference, InvestigationCase, InvestigationNode, NodeTemplate, PropertyDefinition, Relationship } from './model'
import {
  requireValid, timestamp, validateCase, validateEvidenceReference, validateNode, validateNodeTemplate,
  validatePropertyDefinition, validateRelationship,
} from './validation'

export interface WorkspaceData {
  cases: InvestigationCase[]
  nodes: InvestigationNode[]
  relationships: Relationship[]
  evidenceReferences: EvidenceReference[]
  propertyDefinitions: PropertyDefinition[]
  nodeTemplates: NodeTemplate[]
}

export const maxBytes = 25 * 1024 * 1024
const validators = {
  cases: validateCase, nodes: validateNode, relationships: validateRelationship,
  evidenceReferences: validateEvidenceReference, propertyDefinitions: validatePropertyDefinition,
  nodeTemplates: validateNodeTemplate,
}
export const stores = Object.keys(validators) as (keyof WorkspaceData)[]

function exactKeys(value: unknown, keys: string[]): asserts value is Record<string, unknown> {
  requireValid(value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)),
  'Unexpected or missing backup fields')
}

function limits(value: unknown, depth = 0) {
  requireValid(depth <= 8, 'Invalid nesting')
  if (typeof value === 'string') requireValid(value.length <= 100000, 'Text exceeds 100,000 characters')
  if (Array.isArray(value)) requireValid(value.length <= 1000, 'More than 1,000 nested fields')
  if (value && typeof value === 'object') {
    for (const nested of Object.values(value)) limits(nested, depth + 1)
  }
}

function validateData(input: unknown): asserts input is WorkspaceData {
  exactKeys(input, stores)
  let count = 0
  for (const key of stores) {
    const records = input[key]
    requireValid(Array.isArray(records), 'Invalid record collection')
    count += records.length
    requireValid(count <= 50000, 'More than 50,000 records')
    const ids = new Set<string>()
    for (const record of records) {
      limits(record)
      validators[key](record)
      requireValid(!ids.has(record.id), 'Duplicate record ID')
      ids.add(record.id)
    }
  }

  const data = input as unknown as WorkspaceData
  const cases = new Set(data.cases.map(item => item.id))
  const owners = new Map(data.nodes.map(item => [item.id, item.caseId]))
  const refs = new Map(data.evidenceReferences.map(item => [item.id, item.caseId]))
  for (const owner of refs.values()) requireValid(cases.has(owner), 'Missing evidence case')
  const fields = new Set<string>()
  for (const node of data.nodes) {
    requireValid(cases.has(node.caseId), 'Missing node case')
    for (const field of node.properties) {
      requireValid(!fields.has(field.id), 'Duplicate property ID')
      fields.add(field.id)
      if (field.dataType === 'evidenceRef' && typeof field.value === 'string') {
        requireValid(refs.get(field.value) === node.caseId, 'Invalid evidence ownership')
      }
    }
  }
  const pairs = new Set<string>()
  for (const edge of data.relationships) {
    requireValid(owners.get(edge.sourceNodeId) === edge.caseId && owners.get(edge.targetNodeId) === edge.caseId,
      'Missing or foreign relationship endpoint')
    const pair = edge.sourceNodeId + ':' + edge.targetNodeId
    requireValid(!pairs.has(pair), 'Duplicate directed relationship')
    pairs.add(pair)
  }
}

function checkSize(json: string) {
  requireValid(new TextEncoder().encode(json).length <= maxBytes, 'Backup exceeds 25 MiB')
}

export function encodeBackup(data: WorkspaceData) {
  validateData(data)
  const json = JSON.stringify({
    format: 'soc-investigator-backup', formatVersion: 1, databaseSchemaVersion: 1, exportedAt: Date.now(), data,
  })
  checkSize(json)
  return json
}

export function parseBackup(json: string): WorkspaceData {
  checkSize(json)
  const document: unknown = JSON.parse(json)
  exactKeys(document, ['format', 'formatVersion', 'databaseSchemaVersion', 'exportedAt', 'data'])
  requireValid(document.format === 'soc-investigator-backup' && document.formatVersion === 1
    && document.databaseSchemaVersion === 1 && timestamp(document.exportedAt), 'Unsupported backup format or version')
  validateData(document.data)
  return document.data
}
