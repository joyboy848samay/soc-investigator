export const dataTypes = [
  'text', 'longText', 'ip', 'hostname', 'username', 'url', 'hash',
  'port', 'number', 'boolean', 'datetime', 'evidenceRef',
] as const

export const semanticRoles = ['attribute', 'entity', 'observation', 'evidence'] as const
export const evidenceKinds = ['siem-event', 'url', 'file-reference', 'note', 'other'] as const

export type DataType = typeof dataTypes[number]
export type SemanticRole = typeof semanticRoles[number]
export type EvidenceKind = typeof evidenceKinds[number]
export type PropertyValue = string | number | boolean | null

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
