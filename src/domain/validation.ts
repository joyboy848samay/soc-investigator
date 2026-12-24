import { conclusionVerdicts, dataTypes, evidenceKinds, queryLanguages, semanticRoles } from './model'
import type { AnalystConclusion, DataType, InvestigationChecklistTask, InvestigationDocuments, InvestigationNode, MissingTelemetryMarker, MitreMapping, PersistedInvestigationGroup, PresentationSelection, PropertyInstance, PropertyValue, QueryLibraryRecord, QueryValue, StandaloneIndicator } from './model'

export class ValidationError extends Error {}

export function requireValid(condition: unknown, message: string): asserts condition {
  if (!condition) throw new ValidationError(message)
}

type Check = (value: unknown) => boolean

function shape(value: unknown, fields: Record<string, Check>, optional: Record<string, Check> = {}) {
  if (value === null || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) {
    return false
  }

  const descriptors = Object.getOwnPropertyDescriptors(value)
  return Reflect.ownKeys(descriptors).every(key => {
    if (typeof key !== 'string') return false
    const check = Object.hasOwn(fields, key) ? fields[key] : Object.hasOwn(optional, key) && optional[key]
    const descriptor = descriptors[key]
    return !!check && !!descriptor.enumerable && Object.hasOwn(descriptor, 'value') && check(descriptor.value)
  }) && Object.keys(fields).every(key => Object.hasOwn(descriptors, key))
}

const text = (value: unknown): value is string => typeof value === 'string'
const nonempty = (value: unknown) => text(value) && value.trim().length > 0
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const boolean = (value: unknown) => typeof value === 'boolean'
const nullable = (check: Check): Check => value => value === null || check(value)
const oneOf = (options: readonly string[]): Check => value => text(value) && options.includes(value)

function arrayOf(check: Check): Check {
  return value => Array.isArray(value) && Object.getPrototypeOf(value) === Array.prototype
    && Reflect.ownKeys(value).length === value.length + 1
    && Array.from(value.keys()).every(index => {
      const descriptor = Object.getOwnPropertyDescriptor(value, index)
      return !!descriptor?.enumerable && Object.hasOwn(descriptor, 'value') && check(descriptor.value)
    })
}

export const uuid = (value: unknown) => text(value)
  && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)
export const timestamp = (value: unknown): value is number => finite(value)
  && Number.isInteger(value) && Math.abs(value) <= 8.64e15
export const revision = (value: unknown) => finite(value) && Number.isSafeInteger(value) && value >= 0

const metadata = { id: uuid, createdAt: timestamp, updatedAt: timestamp }
const position = { x: finite, y: finite }
const viewport = { ...position, zoom: (value: unknown) => finite(value) && value > 0 }
const caseFields = {
  name: (value: unknown) => text(value) && value.length > 0 && value === value.trim(),
  description: text,
  offenseReference: nullable(text),
}
const conclusion = (value: unknown) => shape(value, {
  verdict: oneOf(conclusionVerdicts), summary: text, reasoning: text, recommendations: text,
})
const checklistTask = { id: uuid, title: nonempty, notes: text, completed: boolean }
const documentBlockTypes = new Set(['paragraph', 'heading', 'bulletListItem', 'numberedListItem', 'checkListItem', 'quote', 'codeBlock', 'table', 'toggleListItem', 'image'])
const documentValue = (value: unknown, depth = 0): boolean => {
  if (depth > 8) return false
  if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return true
  if (Array.isArray(value)) return value.length <= 1000 && value.every(item => documentValue(item, depth + 1))
  if (typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) return false
  return Object.keys(value).every(key => key !== '__proto__' && key !== 'constructor' && documentValue((value as Record<string, unknown>)[key], depth + 1))
}
const documentBlock = (value: unknown): value is Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const block = value as Record<string, unknown>
  return typeof block.type === 'string' && documentBlockTypes.has(block.type) && documentValue(block)
}
const documentArray = (value: unknown): value is Record<string, unknown>[] => Array.isArray(value) && value.length <= 1000 && value.every(documentBlock)
const documents = (value: unknown): value is InvestigationDocuments => {
  if (!shape(value, { analysis: documentArray, roughWork: documentArray })) return false
  try { return new TextEncoder().encode(JSON.stringify(value)).length <= 5 * 1024 * 1024 } catch { return false }
}
const caseRecord = { ...metadata, ...caseFields, revision, viewport: (value: unknown) => shape(value, viewport) }
const standaloneIndicator = { ...metadata, caseId: uuid, dataType: oneOf(dataTypes), value: nonempty, description: text, source: text, revision }
const fieldStructure = { name: nonempty, dataType: oneOf(dataTypes), semanticRole: oneOf(semanticRoles) }
const fieldSnapshot = { ...fieldStructure, definitionId: nullable(uuid) }
export const queryTextLimit = 100_000
export const queryLanguageNameLimit = 100

function validQueryValue(value: unknown): value is QueryValue {
  if (!shape(value, {
    language: oneOf(queryLanguages), customLanguage: text, text: value => text(value) && value.length <= queryTextLimit && value.trim().length > 0,
  })) return false
  const query = value as QueryValue
  return query.customLanguage.length <= queryLanguageNameLimit
    && (query.language !== 'Other' || query.customLanguage.trim().length > 0)
}

function roleMatches({ dataType, semanticRole }: Pick<PropertyInstance, 'dataType' | 'semanticRole'>) {
  return (dataType === 'evidenceRef') === (semanticRole === 'evidence')
    && (semanticRole !== 'observation' || dataType === 'text' || dataType === 'longText')
    && (dataType !== 'query' || semanticRole !== 'observation')
}

function isIp(value: string) {
  if (/^(?:0|[1-9][0-9]{0,2})(?:\.(?:0|[1-9][0-9]{0,2})){3}$/.test(value)) {
    return value.split('.').every(octet => Number(octet) <= 255)
  }

  return value.includes(':') && /^[a-f\d:.]+$/i.test(value) && URL.canParse(`http://[${value}]/`)
}

function isHostname(value: string) {
  const name = value.replace(/\.$/, '')
  return name.length <= 253 && name.split('.').every(
    label => /^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i.test(label),
  )
}

export function validPropertyValue(type: DataType, value: unknown): value is PropertyValue {
  if (value === null) return true

  switch (type) {
    case 'text':
    case 'longText':
    case 'username': return text(value)
    case 'ip': return text(value) && isIp(value)
    case 'hostname': return text(value) && isHostname(value)
    case 'url': return text(value) && /^https?:\/\//i.test(value)
      && !/[\s\\]/.test(value)
      && Array.from(value).every(character => character >= ' ' && character.charCodeAt(0) !== 127)
      && URL.canParse(value)
    case 'hash': return text(value) && [32, 40, 64, 128].includes(value.length) && /^[a-f\d]+$/i.test(value)
    case 'port': return finite(value) && Number.isInteger(value) && value >= 0 && value <= 65535
    case 'number': return finite(value)
    case 'boolean': return boolean(value)
    case 'datetime': return timestamp(value)
    case 'evidenceRef': return uuid(value)
    case 'query': return value === null || validQueryValue(value)
    default: return false
  }
}

const iocTypes: readonly DataType[] = ['text', 'ip', 'hostname', 'username', 'url', 'hash']

function isProperty(value: unknown) {
  if (!shape(value, {
    ...fieldSnapshot,
    id: uuid,
    value: () => true,
    ioc: nullable(marker => shape(marker, { markedAt: timestamp })),
  }, { rawPayload: boolean, timeSource: v => shape(v, { originalText: text, sourceZone: text }) })) return false

  const property = value as PropertyInstance
  return (!property.timeSource || (property.dataType === 'datetime' && property.value !== null)) && (!property.rawPayload || property.dataType === 'longText') && roleMatches(property) && validPropertyValue(property.dataType, property.value)
}

function validIoc(property: PropertyInstance) {
  return property.ioc === null || (
      property.semanticRole !== 'observation' && property.semanticRole !== 'evidence'
      && iocTypes.includes(property.dataType) && nonempty(property.value)
    )
}

const timeSource = { originalText: text, sourceZone: text }

function isEventTime(value: unknown) {
  if (shape(value, { kind: oneOf(['unknown']) }, timeSource)) return true
  const dated = { utcMs: timestamp }
  if (shape(value, { kind: oneOf(['exact']), ...dated }, timeSource)) return true
  if (!shape(value, { kind: oneOf(['approximate']), ...dated }, {
    ...timeSource, earliestUtcMs: timestamp, latestUtcMs: timestamp,
  })) return false

  const { utcMs, earliestUtcMs = utcMs, latestUtcMs = utcMs } =
    value as { utcMs: number; earliestUtcMs?: number; latestUtcMs?: number }
  return earliestUtcMs <= utcMs && utcMs <= latestUtcMs
}

const isOccurrenceCount = (value: unknown) => value === null || (typeof value === 'number' && Number.isSafeInteger(value) && value > 0)
const isOccurrenceEnd = (value: unknown) => value === null || isEventTime(value)

export function validateCase(value: unknown) {
  requireValid(shape(value, caseRecord, { conclusion, checklist: value => Array.isArray(value) && value.every(item => shape(item, checklistTask)), analysisDocuments: documents, standaloneIndicators: value => Array.isArray(value) && value.every(item => shape(item, standaloneIndicator)), missingTelemetryMarkers: value => Array.isArray(value) && value.every(item => shape(item, missingTelemetryMarker)), mitreMappings: value => Array.isArray(value) && value.every(item => shape(item, mitreMapping)) }), 'Invalid case')
  const record = value as { id: string; checklist?: InvestigationChecklistTask[]; mitreMappings?: MitreMapping[] }
  if (record.checklist) {
    const ids = new Set<string>()
    for (const task of record.checklist) {
      requireValid(!ids.has(task.id), 'Duplicate checklist task ID')
      ids.add(task.id)
    }
  }
  if (record.mitreMappings) {
    const ids = new Set<string>()
    const combinations = new Set<string>()
    for (const mapping of record.mitreMappings) {
      const combination = `${mapping.eventId}|${mapping.tacticId}|${mapping.techniqueId}`
      requireValid(mapping.caseId === record.id && !ids.has(mapping.id) && !combinations.has(combination), 'Duplicate or foreign MITRE mapping')
      ids.add(mapping.id)
      combinations.add(combination)
    }
  }
}

export function validateStandaloneIndicator(value: unknown): StandaloneIndicator { requireValid(shape(value, standaloneIndicator), 'Invalid standalone indicator'); return value as StandaloneIndicator }

const missingTelemetryMarker = {
  ...metadata, caseId: uuid, title: nonempty, expectedSource: text, reason: nonempty,
  affectedPeriod: isEventTime, position: (value: unknown) => shape(value, position), revision,
}

export function validateMissingTelemetryMarker(value: unknown): MissingTelemetryMarker {
  requireValid(shape(value, missingTelemetryMarker), 'Invalid missing telemetry marker')
  return value as MissingTelemetryMarker
}

const mitreMapping = { ...metadata, caseId: uuid, eventId: uuid, tacticId: nonempty, tacticName: nonempty, techniqueId: nonempty, techniqueName: nonempty, subtechnique: boolean, revision }
export function validateMitreMapping(value: unknown): MitreMapping {
  requireValid(shape(value, mitreMapping), 'Invalid MITRE mapping')
  return value as MitreMapping
}

export function validateDocuments(value: unknown): InvestigationDocuments {
  requireValid(documents(value), 'Invalid investigation analysis document')
  return value as InvestigationDocuments
}

export function validateConclusion(value: unknown): AnalystConclusion {
  requireValid(conclusion(value), 'Invalid analyst conclusion')
  return value as AnalystConclusion
}

export function validateChecklist(value: unknown): InvestigationChecklistTask[] {
  requireValid(Array.isArray(value), 'Invalid investigation checklist')
  const ids = new Set<string>()
  for (const task of value) {
    requireValid(shape(task, checklistTask), 'Invalid checklist task')
    requireValid(!ids.has(task.id), 'Duplicate checklist task ID')
    ids.add(task.id)
  }
  return value as InvestigationChecklistTask[]
}

export function validateViewport(value: unknown) {
  requireValid(shape(value, viewport), 'Invalid case viewport')
}

export function validateNode(value: unknown, previous?: InvestigationNode): InvestigationNode {
  const compatible = value && typeof value === 'object' ? { ...(value as Record<string, unknown>),
    occurrenceCount: Object.hasOwn(value, 'occurrenceCount') ? (value as Record<string, unknown>).occurrenceCount : 1,
    lastOccurrenceTime: Object.hasOwn(value, 'lastOccurrenceTime') ? (value as Record<string, unknown>).lastOccurrenceTime : null,
  } : value
  requireValid(shape(compatible, {
    ...metadata,
    caseId: uuid,
    title: nonempty,
    eventType: nullable(text),
    properties: arrayOf(isProperty),
    position: value => shape(value, position),
    eventTime: isEventTime,
    occurrenceCount: isOccurrenceCount,
    lastOccurrenceTime: isOccurrenceEnd,
    significant: boolean,
    provenance: value => shape(value, { kind: oneOf(['manual', 'template', 'copy']) }, {
      templateId: uuid, sourceNodeId: uuid,
    }),
  }), 'Invalid node')

  const node = compatible as InvestigationNode
  if (node.lastOccurrenceTime && node.eventTime.kind !== 'unknown' && node.lastOccurrenceTime.kind !== 'unknown') {
    requireValid(node.lastOccurrenceTime.utcMs >= node.eventTime.utcMs, 'Last occurrence cannot precede first occurrence')
  }
  const validated = previous ? clearChangedIocMarkers(node, previous) : node
  const { properties } = validated
  requireValid(new Set(properties.map(property => property.id)).size === properties.length, 'Duplicate property ID')
  requireValid(properties.every(validIoc), 'Invalid IOC marker')
  return validated
}

export function validatePersistedGroup(value: unknown): PersistedInvestigationGroup {
  requireValid(shape(value, { ...metadata, caseId: uuid, name: nonempty, memberNodeIds: arrayOf(uuid) }), 'Invalid persisted group')
  const group = value as PersistedInvestigationGroup
  requireValid(group.name === group.name.trim(), 'Persisted group name must not have surrounding whitespace')
  requireValid(new Set(group.memberNodeIds).size === group.memberNodeIds.length && group.memberNodeIds.length > 0, 'Persisted group needs unique members')
  return group
}

export function validatePresentation(value: unknown, nodes: InvestigationNode[]): PresentationSelection {
  requireValid(shape(value, { ...metadata, caseId: uuid, timelineNodeIds: arrayOf(uuid),
    eventDetails: arrayOf(item => shape(item, { nodeId: uuid, propertyIds: arrayOf(uuid), observationIds: arrayOf(uuid) })) }), 'Invalid presentation selection')
  const selection = value as PresentationSelection
  const nodeMap = new Map(nodes.filter(node => node.caseId === selection.caseId).map(node => [node.id, node]))
  requireValid(new Set(selection.timelineNodeIds).size === selection.timelineNodeIds.length && selection.timelineNodeIds.every(id => nodeMap.has(id)), 'Invalid presentation timeline reference')
  const details = new Set<string>()
  for (const item of selection.eventDetails) {
    const node = nodeMap.get(item.nodeId)
    requireValid(node && !details.has(item.nodeId), 'Invalid presentation event reference')
    details.add(item.nodeId)
    const properties = new Set(node.properties.map(property => property.id))
    requireValid(item.propertyIds.every(id => properties.has(id)) && item.observationIds.every(id => properties.has(id)), 'Invalid presentation property reference')
    requireValid(item.observationIds.every(id => node.properties.find(property => property.id === id)?.semanticRole === 'observation'), 'Invalid presentation observation reference')
    requireValid(new Set(item.propertyIds).size === item.propertyIds.length && new Set(item.observationIds).size === item.observationIds.length, 'Duplicate presentation property reference')
  }
  return selection
}

export function validateRelationship(value: unknown) {
  requireValid(shape(value, {
    ...metadata, caseId: uuid, sourceNodeId: uuid, targetNodeId: uuid,
    label: nullable(text), kind: oneOf(['association']),
  }), 'Invalid relationship')
  const endpoints = value as { sourceNodeId: string; targetNodeId: string }
  requireValid(endpoints.sourceNodeId !== endpoints.targetNodeId, 'Self relationships are invalid')
}

export function validateEvidenceReference(value: unknown) {
  requireValid(shape(value, {
    ...metadata, caseId: uuid, label: nonempty, kind: oneOf(evidenceKinds),
    locator: nonempty, description: text,
  }), 'Invalid evidence reference')
}

export function validatePropertyDefinition(value: unknown) {
  requireValid(shape(value, { ...metadata, ...fieldStructure }) &&
    roleMatches(value as PropertyInstance), 'Invalid property definition')
}

export function validateQueryLibraryRecord(value: unknown): QueryLibraryRecord {
  requireValid(shape(value, {
    ...metadata, revision, name: nonempty, query: validQueryValue,
    description: text, category: nonempty, tags: arrayOf(nonempty),
  }), 'Invalid Query Library record')
  const record = value as QueryLibraryRecord
  requireValid(record.name === record.name.trim() && record.category === record.category.trim(), 'Query Library names must not have surrounding whitespace')
  requireValid(record.name.length <= 100000 && record.description.length <= 100000 && record.category.length <= 100,
    'Query Library metadata exceeds limits')
  requireValid(new Set(record.tags).size === record.tags.length && record.tags.every(tag => tag === tag.trim() && tag.length <= 100),
    'Invalid Query Library tags')
  return record
}

export function validateNodeTemplate(value: unknown) {
  requireValid(shape(value, {
    ...metadata, name: nonempty, description: text, eventType: nullable(text),
    fields: arrayOf(field => shape(field, fieldSnapshot, { rawPayload: boolean }) && roleMatches(field as PropertyInstance)
      && (!(field as PropertyInstance).rawPayload || (field as PropertyInstance).dataType === 'longText')),
  }), 'Invalid node template')
}

function clearChangedIocMarkers(node: InvestigationNode, previous: InvestigationNode): InvestigationNode {
  const oldProperties = new Map(previous.properties.map(property => [property.id, property]))
  return {
    ...node,
    properties: node.properties.map(property => {
      const old = oldProperties.get(property.id)
      return old && (old.value !== property.value || old.dataType !== property.dataType
        || old.semanticRole !== property.semanticRole) ? { ...property, ioc: null } : property
    }),
  }
}

export const attachmentLimit = 8 * 1024 * 1024
export function validateAttachment(value: unknown) {
  requireValid(shape(value, {
    ...metadata, caseId: uuid, nodeId: nullable(uuid), filename: nonempty, mediaType: text, description: text,
    size: size => typeof size === 'number' && Number.isSafeInteger(size) && size >= 0 && size <= attachmentLimit,
  }), 'Invalid attachment or file exceeds 8 MiB')
}
