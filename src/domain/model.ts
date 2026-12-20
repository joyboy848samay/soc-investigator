export const dataTypes = [
  'text', 'longText', 'ip', 'hostname', 'username', 'url', 'hash',
  'port', 'number', 'boolean', 'datetime', 'evidenceRef', 'query',
] as const
export const queryLanguages = ['AQL', 'SPL', 'KQL', 'SQL', 'Lucene', 'EQL', 'Other'] as const

export const semanticRoles = ['attribute', 'entity', 'observation', 'evidence'] as const
export const evidenceKinds = ['siem-event', 'url', 'file-reference', 'note', 'other'] as const

export type DataType = typeof dataTypes[number]
export type QueryLanguage = typeof queryLanguages[number]
export type SemanticRole = typeof semanticRoles[number]
export type EvidenceKind = typeof evidenceKinds[number]
export interface QueryValue {
  language: QueryLanguage
  customLanguage: string
  text: string
}
export type PropertyValue = string | number | boolean | QueryValue | null

export function propertyValueText(value: PropertyValue) {
  return value && typeof value === 'object' ? value.text : value === null ? '' : String(value)
}

export function propertyValueLabel(value: PropertyValue) {
  if (value === null) return ''
  return typeof value === 'object'
    ? `${value.language === 'Other' ? value.customLanguage || 'Other' : value.language}\n${value.text}`
    : String(value)
}

export interface RecordMetadata {
  id: string
  createdAt: number
  updatedAt: number
}

export interface Position {
  x: number
  y: number
}

export interface Viewport extends Position {
  zoom: number
}

export interface InvestigationCase extends RecordMetadata {
  name: string
  description: string
  offenseReference: string | null
  revision: number
  viewport: Viewport
  conclusion?: AnalystConclusion
  checklist?: InvestigationChecklistTask[]
  analysisDocuments?: InvestigationDocuments
  standaloneIndicators?: StandaloneIndicator[]
  missingTelemetryMarkers?: MissingTelemetryMarker[]
  mitreMappings?: MitreMapping[]
}

export interface StandaloneIndicator extends RecordMetadata {
  caseId: string
  dataType: DataType
  value: string
  description: string
  source: string
  revision: number
}

export interface MissingTelemetryMarker extends RecordMetadata {
  caseId: string
  title: string
  expectedSource: string
  reason: string
  affectedPeriod: EventTime
  position: Position
  revision: number
}

export interface MitreMapping extends RecordMetadata {
  caseId: string
  eventId: string
  tacticId: string
  tacticName: string
  techniqueId: string
  techniqueName: string
  subtechnique: boolean
  revision: number
}

export const conclusionVerdicts = ['Not determined', 'True Positive', 'False Positive', 'Benign True Positive', 'Inconclusive'] as const
export type ConclusionVerdict = typeof conclusionVerdicts[number]

export interface AnalystConclusion {
  verdict: ConclusionVerdict
  summary: string
  reasoning: string
  recommendations: string
}

export interface InvestigationChecklistTask {
  id: string
  title: string
  notes: string
  completed: boolean
}

// Native BlockNote JSON is kept as case-owned data. Unsupported custom/media blocks
// are rejected by validation rather than silently rewritten or executed.
export type InvestigationDocumentBlock = Record<string, unknown>
export interface InvestigationDocuments {
  analysis: InvestigationDocumentBlock[]
  roughWork: InvestigationDocumentBlock[]
}

export interface PresentationSelection extends RecordMetadata {
  caseId: string
  timelineNodeIds: string[]
  eventDetails: { nodeId: string; propertyIds: string[]; observationIds: string[] }[]
}

export interface FieldSnapshot {
  rawPayload?: boolean
  definitionId: string | null
  name: string
  dataType: DataType
  semanticRole: SemanticRole
}

export interface PropertyInstance extends FieldSnapshot {
  id: string
  timeSource?: { originalText: string; sourceZone: string }
  value: PropertyValue
  ioc: { markedAt: number } | null
}

type EventTimeSource = { originalText?: string; sourceZone?: string }

export type EventTime = EventTimeSource & (
  | { kind: 'unknown' }
  | { kind: 'exact'; utcMs: number }
  | { kind: 'approximate'; utcMs: number; earliestUtcMs?: number; latestUtcMs?: number }
)

export interface InvestigationNode extends RecordMetadata {
  caseId: string
  title: string
  eventType: string | null
  properties: PropertyInstance[]
  position: Position
  eventTime: EventTime
  occurrenceCount: number | null
  lastOccurrenceTime: EventTime | null
  significant: boolean
  provenance: { kind: 'manual' | 'template' | 'copy'; templateId?: string; sourceNodeId?: string }
}

// Persistence-only compatibility record for databases created by deferred F003.
// The accepted UI does not expose or edit this record.
export interface PersistedInvestigationGroup extends RecordMetadata {
  caseId: string
  name: string
  memberNodeIds: string[]
}

export interface Relationship extends RecordMetadata {
  caseId: string
  sourceNodeId: string
  targetNodeId: string
  label: string | null
  kind: 'association'
}

export interface EvidenceReference extends RecordMetadata {
  caseId: string
  label: string
  kind: EvidenceKind
  locator: string
  description: string
}

export interface PropertyDefinition extends RecordMetadata {
  name: string
  dataType: DataType
  semanticRole: SemanticRole
}

export interface QueryLibraryRecord extends RecordMetadata {
  revision: number
  name: string
  query: QueryValue
  description: string
  category: string
  tags: string[]
}

export interface NodeTemplate extends RecordMetadata {
  name: string
  description: string
  eventType: string | null
  fields: FieldSnapshot[]
}

export interface Attachment extends RecordMetadata {
  caseId: string
  nodeId: string | null
  filename: string
  mediaType: string
  size: number
  description: string
}
