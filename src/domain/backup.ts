import type { Attachment, EvidenceReference, InvestigationCase, InvestigationNode, NodeTemplate, PersistedInvestigationGroup, PresentationSelection, PropertyDefinition, QueryLibraryRecord, Relationship } from './model'
import {
  requireValid, timestamp, validateAttachment, validateCase, validateEvidenceReference, validateNode, validateNodeTemplate, validatePersistedGroup,
  validatePropertyDefinition, validateQueryLibraryRecord, validateRelationship, validatePresentation,
} from './validation'

export interface WorkspaceData {
  attachments?: (Attachment & { base64: string })[]
  eventTypes?: string[]
  cases: InvestigationCase[]
  nodes: InvestigationNode[]
  groups?: PersistedInvestigationGroup[]
  relationships: Relationship[]
  evidenceReferences: EvidenceReference[]
  propertyDefinitions: PropertyDefinition[]
  nodeTemplates: NodeTemplate[]
  queryLibrary?: QueryLibraryRecord[]
  presentationSelections?: PresentationSelection[]
}

export const maxBytes = 25 * 1024 * 1024
const validators = {
  cases: validateCase, nodes: validateNode, relationships: validateRelationship,
  evidenceReferences: validateEvidenceReference, propertyDefinitions: validatePropertyDefinition,
  nodeTemplates: validateNodeTemplate,
}
export const stores = Object.keys(validators) as (keyof typeof validators)[]

const queryLibraryKey = 'queryLibrary' as const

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

function validateData(input: unknown, extended: boolean): asserts input is WorkspaceData {
  const source = input as object
  const optional = [
    ...(Object.hasOwn(source, 'presentationSelections') ? ['presentationSelections'] : []),
    ...(Object.hasOwn(source, 'groups') ? ['groups'] : []),
    ...(Object.hasOwn(source, queryLibraryKey) ? [queryLibraryKey] : []),
  ]
  exactKeys(input, extended ? [...stores, 'attachments', 'eventTypes', ...optional] : [...stores, ...optional])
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
  if (data.queryLibrary !== undefined) {
    requireValid(Array.isArray(data.queryLibrary), 'Invalid Query Library collection')
    count += data.queryLibrary.length
    requireValid(count <= 50000, 'More than 50,000 records')
    const ids = new Set<string>()
    for (const record of data.queryLibrary) {
      limits(record)
      validateQueryLibraryRecord(record)
      requireValid(!ids.has(record.id), 'Duplicate Query Library record ID')
      ids.add(record.id)
    }
  }
  const cases = new Set(data.cases.map(item => item.id))
  const presentationCases = new Set<string>()
  for (const presentation of data.presentationSelections ?? []) {
    requireValid(presentation.id === presentation.caseId && cases.has(presentation.caseId), 'Invalid presentation case ownership')
    requireValid(!presentationCases.has(presentation.caseId), 'Duplicate presentation selection')
    presentationCases.add(presentation.caseId)
    validatePresentation(presentation, data.nodes)
  }
  const owners = new Map(data.nodes.map(item => [item.id, item.caseId]))
  for (const record of data.cases) {
    for (const mapping of record.mitreMappings ?? []) {
      requireValid(mapping.caseId === record.id && owners.get(mapping.eventId) === record.id, 'Invalid MITRE mapping ownership')
    }
  }
  const groupIds = new Set<string>()
  const groupedMembers = new Set<string>()
  for (const group of data.groups ?? []) {
    validatePersistedGroup(group)
    requireValid(!groupIds.has(group.id) && cases.has(group.caseId)
      && group.memberNodeIds.every(id => owners.get(id) === group.caseId), 'Invalid persisted group ownership or ID')
    groupIds.add(group.id)
    for (const memberId of group.memberNodeIds) requireValid(!groupedMembers.has(memberId), 'Event belongs to multiple persisted groups')
    group.memberNodeIds.forEach(memberId => groupedMembers.add(memberId))
  }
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
  if (extended) {
    requireValid(Array.isArray(data.attachments) && Array.isArray(data.eventTypes), 'Invalid workspace collections')
    requireValid(count + data.attachments.length + data.eventTypes.length <= 50000, 'More than 50,000 records')
    const ids = new Set<string>()
    for (const { base64, ...file } of data.attachments) {
      validateAttachment(file)
      limits(file)
      requireValid(!ids.has(file.id) && cases.has(file.caseId)
        && (file.nodeId === null || owners.get(file.nodeId) === file.caseId), 'Invalid attachment ownership or ID')
      ids.add(file.id)
      requireValid(typeof base64 === 'string' && base64.length === Math.ceil(file.size / 3) * 4
        && btoa(atob(base64)) === base64 && atob(base64).length === file.size, 'Invalid attachment contents')
    }
    requireValid(data.eventTypes.every(name => typeof name === 'string' && name.trim() && name.length <= 100000)
      && new Set(data.eventTypes).size === data.eventTypes.length, 'Invalid event types')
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
  const version = data.queryLibrary ? 5 : data.groups || data.presentationSelections || data.attachments || data.eventTypes ? (data.groups ? 4 : 3) : 1
  const normalized = version >= 2 ? { ...data, attachments: data.attachments ?? [], eventTypes: data.eventTypes ?? [] } : data
  validateData(normalized, version >= 2)
  const json = JSON.stringify({
    format: 'soc-investigator-backup', formatVersion: version, databaseSchemaVersion: version, exportedAt: Date.now(), data: normalized,
  })
  checkSize(json)
  return json
}

export function parseBackup(json: string): WorkspaceData {
  checkSize(json)
  const document: unknown = JSON.parse(json)
  exactKeys(document, ['format', 'formatVersion', 'databaseSchemaVersion', 'exportedAt', 'data'])
  requireValid(document.format === 'soc-investigator-backup' && (document.formatVersion === 1 || document.formatVersion === 2 || document.formatVersion === 3 || document.formatVersion === 4 || document.formatVersion === 5)
    && document.databaseSchemaVersion === document.formatVersion && timestamp(document.exportedAt), 'Unsupported backup format or version')
  if (document.formatVersion === 5) requireValid(Object.hasOwn(document.data as object, 'queryLibrary'), 'Version 5 backup is missing Query Library records')
  validateData(document.data, document.formatVersion >= 2)
  const data = document.data
  data.nodes = data.nodes.map(node => validateNode(node))
  return data
}
