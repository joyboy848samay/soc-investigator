import type {
  EvidenceReference, InvestigationCase, InvestigationNode, NodeTemplate,
  PropertyDefinition, Relationship, Viewport,
} from '../domain/model'

export interface CaseSnapshot {
  case: InvestigationCase
  nodes: InvestigationNode[]
  relationships: Relationship[]
  evidenceReferences: EvidenceReference[]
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

export interface InvestigationRepositories {
  cases: CaseRepository
  nodes: CaseRecordRepository<InvestigationNode>
  relationships: CaseRecordRepository<Relationship>
  evidenceReferences: CaseRecordRepository<EvidenceReference>
  propertyDefinitions: LibraryRepository<PropertyDefinition>
  nodeTemplates: LibraryRepository<NodeTemplate>
}
