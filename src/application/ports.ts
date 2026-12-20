import type { WorkspaceData } from '../domain/backup'
import type {
  AnalystConclusion, Attachment, EvidenceReference, InvestigationCase, InvestigationChecklistTask, InvestigationNode, MissingTelemetryMarker, MitreMapping, NodeTemplate, PresentationSelection,
  PropertyDefinition, Relationship, Viewport, InvestigationDocuments, QueryLibraryRecord, RecordMetadata, StandaloneIndicator,
} from '../domain/model'

export class RevisionConflictError extends Error {}

export interface CaseSnapshot {
  attachments: Attachment[]
  case: InvestigationCase
  nodes: InvestigationNode[]
  relationships: Relationship[]
  evidenceReferences: EvidenceReference[]
  presentation: PresentationSelection
  conclusion: AnalystConclusion
  checklist: InvestigationChecklistTask[]
  documents: InvestigationDocuments
  standaloneIndicators?: StandaloneIndicator[]
  missingTelemetryMarkers?: MissingTelemetryMarker[]
  mitreMappings?: MitreMapping[]
}

export interface CaseDetails {
  name: string
  description: string
  offenseReference: string | null
}

export interface CaseRepository {
  create(details: Pick<CaseDetails, 'name'> & Partial<CaseDetails>): Promise<InvestigationCase>
  get(id: string): Promise<InvestigationCase | undefined>
  list(): Promise<InvestigationCase[]>
  load(id: string): Promise<CaseSnapshot | undefined>
  update(id: string, expectedRevision: number, details: CaseDetails): Promise<InvestigationCase>
  updateViewport(id: string, viewport: Viewport): Promise<void>
  delete(id: string, expectedRevision: number): Promise<void>
}

export interface CaseRecordRepository<T> {
  get(caseId: string, id: string): Promise<T | undefined>
  list(caseId: string): Promise<T[]>
  create(caseId: string, expectedRevision: number, record: T): Promise<InvestigationCase>
  update(caseId: string, expectedRevision: number, record: T): Promise<InvestigationCase>
  delete(caseId: string, expectedRevision: number, id: string): Promise<InvestigationCase>
}

export interface LibraryRepository<T> {
  get(id: string): Promise<T | undefined>
  list(): Promise<T[]>
  create(record: T): Promise<T>
  update(record: T): Promise<T>
  delete(id: string): Promise<void>
}

export type Change<T> = { before?: T; after?: T }
export interface GraphPatch {
  attachments?: Change<Attachment>[]
  contents?: Record<string, Blob>
  nodes?: Change<InvestigationNode>[]
  relationships?: Change<Relationship>[]
  evidenceReferences?: Change<EvidenceReference>[]
  presentation?: Change<PresentationSelection>
  conclusion?: Change<AnalystConclusion>
  checklist?: Change<InvestigationChecklistTask[]>
  documents?: Change<InvestigationDocuments>
  standaloneIndicators?: Change<StandaloneIndicator[]>
  missingTelemetryMarkers?: Change<MissingTelemetryMarker[]>
  mitreMappings?: Change<MitreMapping[]>
}

export interface InvestigationRepositories {
  readAttachment(caseId: string, id: string): Promise<Blob>
  eventTypes(): Promise<string[]>
  exportBackup(): Promise<string>
  restoreBackup(json: string): Promise<WorkspaceData>
  commitGraph(caseId: string, revision: number, patch: GraphPatch, history?: boolean): Promise<InvestigationCase>
  cases: CaseRepository
  nodes: CaseRecordRepository<InvestigationNode> & { count(caseId: string): Promise<number> }
  relationships: CaseRecordRepository<Relationship>
  evidenceReferences: CaseRecordRepository<EvidenceReference>
  presentation: { get(caseId: string): Promise<PresentationSelection>; update(caseId: string, expectedRevision: number, record: PresentationSelection): Promise<InvestigationCase> }
  propertyDefinitions: LibraryRepository<PropertyDefinition>
  nodeTemplates: LibraryRepository<NodeTemplate>
  queryLibrary: RevisionedLibraryRepository<QueryLibraryRecord>
}

export interface RevisionedLibraryRepository<T extends RecordMetadata & { revision: number }> extends LibraryRepository<T> {
  update(record: T): Promise<T>
  delete(id: string, expectedRevision?: number): Promise<void>
}
